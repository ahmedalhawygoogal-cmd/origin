import { NextRequest } from "next/server";
import type { CharacterRow, ProjectRow } from "@/lib/data/supabase/rows";
import { toCharacter, toProject } from "@/lib/data/supabase/rows";
import { cairoDayKey } from "@/lib/format";
import { buildSparkPrompt } from "@/lib/ai/promptsBuild";
import { buildSparkProviders, buildTextProviders } from "@/lib/ai/providers";
import { completeText } from "@/lib/ai/router";
import { fallbackSpark } from "@/lib/ai/sparkFallback";
import {
  describeWriterProfile,
  loadWriterProfile,
  recordActiveCharacters,
} from "@/lib/ai/writerProfile";
import {
  authenticate,
  createEventSink,
  jsonError,
  readJson,
} from "@/lib/ai/server";

/**
 * POST /api/ai/spark — the free daily spark.
 *
 * The daily guard is the `daily_sparks` primary key (user_id, day): the first
 * call generates and stores the day's spark, every later plain call returns
 * that row. No quota is consumed here, on purpose.
 *
 * `refresh: true` is the "another one" button: it skips the stored row and asks
 * a live provider for a different angle. A refresh is not stored, because the
 * day's row has no update policy and the next plain call must still answer.
 *
 * The prompt never carries the writer's story. It carries the frame (genre,
 * tone), the names of the fixed rules and the voices — so the model invents a
 * new hook instead of rephrasing the writer's own plot.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SparkBody {
  projectId?: string;
  /** Ask for a new spark even when today's row exists. */
  refresh?: boolean;
}

const headers = { "Cache-Control": "no-store" };

/**
 * Angles are rotated per call so two sparks on the same day never share a
 * groove. They steer the idea, not the world.
 */
const ANGLES = [
  "ثمن دُفع في الخفاء قبل أن تبدأ الحكاية، وظهر الآن على السطح.",
  "عاقبة تأتي من زمن أو مكان آخر وتصل إلى الحاضر بيد شخص لا يعرف ما يحمل.",
  "حليف يبدو مخلصًا، وينكشف أن مصلحته كانت دائمًا في الاتجاه المعاكس.",
  "قاعدة من قوانين العالم تعمل بشكل لم يتوقعه أحد، وبطريقة لا يمكن التراجع عنها.",
  "شيء صغير جدًا (عَلم، عادة، رقم، مفتاح) يتحول إلى دليل يقلب فهم بطل الحكاية.",
  "أحدهم يعرف سرًا عن البطل، ويطلب شيئًا بسيطًا مقابل الصمت.",
  "لقاء عابر مع شخص لا يخص الحكاية، يكشف أن العالم أوسع مما ظن الجميع.",
  "فرصة ثانية تُعرض على البطل، لكنها تكلفه شيئًا كان يعتبره جزءًا من نفسه.",
] as const;

function pickAngle(day: string, refresh: boolean, variant: number): string {
  if (refresh) {
    return ANGLES[Math.floor(Math.random() * ANGLES.length)];
  }
  const index = (day.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0) + variant) %
    ANGLES.length;
  return ANGLES[index];
}

export async function POST(request: NextRequest) {
  const body = await readJson<SparkBody>(request);
  if (!body?.projectId) return jsonError("bad_request", 400);

  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const day = cairoDayKey();
  const refresh = body.refresh === true;

  // Four independent reads: the project, today's stored spark, the cast and the
  // writer's memory. They run together instead of one after another.
  const [projectRes, cached, charactersRes, profile] = await Promise.all([
    auth.supabase.from("projects").select("*").eq("id", body.projectId).maybeSingle(),
    refresh
      ? Promise.resolve({ data: null, error: null })
      : auth.supabase
          .from("daily_sparks")
          .select("text, provider")
          .eq("day", day)
          .maybeSingle(),
    auth.supabase
      .from("characters")
      .select("*")
      .eq("project_id", body.projectId)
      .order("sort_order"),
    loadWriterProfile(auth.supabase, auth.user.id).catch(() => null),
  ]);

  if (projectRes.error || !projectRes.data) return jsonError("not_found", 404);

  const project = toProject(projectRes.data as ProjectRow);

  const cachedRow = cached.data as { text?: string; provider?: string } | null;
  if (!cached.error && cachedRow && typeof cachedRow.text === "string") {
    return Response.json(
      { spark: cachedRow.text, provider: cachedRow.provider ?? "ai", cached: true },
      { headers },
    );
  }
  if (cached.error) {
    // The table may not be migrated yet: degrade to a fresh spark, never a 500.
    console.warn(`[origin] daily_sparks read failed: ${cached.error.message}`);
  }

  const characters = ((charactersRes.data ?? []) as CharacterRow[]).map(toCharacter);

  // The writer's memory: preferred genres/tones, the cast they work with, and
  // how earlier sparks were received. A missing row just means a fresh writer.
  void recordActiveCharacters(
    auth.supabase,
    auth.user.id,
    characters.map((character) => character.name),
  ).catch(() => {});

  const variant = refresh ? Math.floor(Date.now() / 1000) % 97 : 0;

  const fallback = () =>
    Response.json(
      {
        // A rotating template, so "another one" is never the same card twice.
        spark: fallbackSpark(project, characters, day, variant),
        provider: "fallback",
        cached: false,
        refreshed: refresh,
      },
      { headers },
    );

  // The spark lane falls over to NVIDIA Spark and the Gemini orchestrator key.
  // If none of the three is configured, any working text key can still answer.
  const providers = buildSparkProviders();
  const usable = providers.length > 0 ? providers : buildTextProviders();
  if (usable.length === 0) return fallback();

  const prompt = buildSparkPrompt({
    project,
    characters,
    writerMemory: describeWriterProfile(profile),
    angle: pickAngle(day, refresh, variant),
  });
  const log = createEventSink(auth.supabase, auth.user.id);

  try {
    const result = await completeText({
      surface: "spark",
      providers: usable,
      request: {
        system: prompt.system,
        messages: prompt.messages,
        // High creativity on purpose: a spark is an idea, not a safe answer.
        temperature: 1,
        // A spark is 3-5 full lines, but the free model reasons first; 800 cut
        // the answer out completely on the benchmark.
        maxTokens: 4000,
      },
      requestId: crypto.randomUUID(),
      signal: request.signal,
      log,
    });

    const spark = result.text.trim();
    if (!spark) return fallback();

    if (!refresh) {
      const insert = await auth.supabase.from("daily_sparks").insert({
        user_id: auth.user.id,
        day,
        project_id: project.id,
        text: spark,
        provider: result.provider,
      });
      if (insert.error) {
        console.warn(`[origin] daily_sparks insert failed: ${insert.error.message}`);
      }
    }

    return Response.json(
      {
        spark,
        provider: result.provider,
        cached: false,
        refreshed: refresh,
      },
      { headers },
    );
  } catch (error) {
    console.warn(
      `[origin] spark provider failed: ${
        error instanceof Error ? error.message.slice(0, 200) : String(error)
      }`,
    );
    return fallback();
  }
}
