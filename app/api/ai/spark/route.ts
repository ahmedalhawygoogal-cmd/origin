import { NextRequest } from "next/server";
import type { CharacterRow, ProjectRow } from "@/lib/data/supabase/rows";
import { toCharacter, toProject } from "@/lib/data/supabase/rows";
import { cairoDayKey } from "@/lib/format";
import { buildSparkPrompt } from "@/lib/ai/promptsBuild";
import { buildSparkProviders } from "@/lib/ai/providers";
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
 * call generates and stores the day's spark, every later call returns that row.
 * No quota is consumed here, on purpose.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SparkBody {
  projectId?: string;
}

const headers = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest) {
  const body = await readJson<SparkBody>(request);
  if (!body?.projectId) return jsonError("bad_request", 400);

  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const day = cairoDayKey();

  // Four independent reads: the project, today's stored spark, the cast and the
  // writer's memory. They run together instead of one after another.
  const [projectRes, cached, charactersRes, profile] = await Promise.all([
    auth.supabase.from("projects").select("*").eq("id", body.projectId).maybeSingle(),
    auth.supabase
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

  const fallback = () =>
    Response.json(
      {
        spark: fallbackSpark(project, characters, day),
        provider: "fallback",
        cached: false,
      },
      { headers },
    );

  const providers = buildSparkProviders();
  if (providers.length === 0) return fallback();

  const prompt = buildSparkPrompt({
    project,
    characters,
    writerMemory: describeWriterProfile(profile),
  });
  const log = createEventSink(auth.supabase, auth.user.id);

  try {
    const result = await completeText({
      surface: "spark",
      providers,
      request: {
        system: prompt.system,
        messages: prompt.messages,
        temperature: 0.95,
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

    return Response.json(
      { spark, provider: result.provider, cached: false },
      { headers },
    );
  } catch (error) {
    console.warn("[origin] spark provider failed", error);
    return fallback();
  }
}
