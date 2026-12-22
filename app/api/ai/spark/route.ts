import { NextRequest, after } from "next/server";
import { cairoDayKey } from "@/lib/format";
import { buildSparkPrompt } from "@/lib/ai/promptsBuild";
import { buildSparkProviders, buildTextProviders } from "@/lib/ai/providers";
import { completeText } from "@/lib/ai/router";
import { fallbackSpark } from "@/lib/ai/sparkFallback";
import { parseSparkIdea, sanitizeSparkIdea, sparkIdeaToJson } from "@/lib/ai/sparkIdea";
import { isSparkStoryType } from "@/lib/ai/sparkType";
import { allowRequest } from "@/lib/ai/rateLimit";
import type { AiLanguage } from "@/lib/settings";
import {
  authenticate,
  createEventSink,
  jsonError,
  readJson,
  redactSecrets,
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
 * A `storyType` from the card's chips skips the stored row and is never stored:
 * the day's row keeps one idea, and a typed card is a different shape of idea.
 *
 * The prompt carries the genre and the tone only. No project title, no cast, no
 * world rules, no summary: the spark invents a new world instead of rewriting
 * the writer's own story. Rows stored in the old long format fail to parse and
 * are therefore bypassed.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SparkBody {
  genre?: string;
  tone?: string;
  /** Ask for a new spark even when today's row exists. */
  refresh?: boolean;
  /** The card's chip. `random` (or nothing) keeps the daily stored card. */
  storyType?: string;
  /** Output language from the writer's settings; Arabic when omitted. */
  aiLanguage?: string;
}

const headers = { "Cache-Control": "no-store" };

const GENRES = new Set(["scifi", "superhero", "fantasy", "thriller"]);
const TONES = new Set(["dark", "epic", "mysterious", "satirical"]);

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
  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const body = await readJson<SparkBody>(request);

  const day = cairoDayKey();
  const refresh = body?.refresh === true;
  const genre = body?.genre && GENRES.has(body.genre) ? body.genre : "thriller";
  const tone = body?.tone && TONES.has(body.tone) ? body.tone : "dark";
  // A chosen type is a new idea, not today's stored idea.
  const storyType = isSparkStoryType(body?.storyType) ? body.storyType : null;
  const aiLanguage: AiLanguage =
    body?.aiLanguage === "simple" || body?.aiLanguage === "english"
      ? body.aiLanguage
      : "fusha";

  // Today's stored card is read first: it is the whole point of the daily row.
  // A typed request skips it, because the stored card has no type of its own.
  const cached = refresh || storyType
    ? { data: null, error: null }
    : await auth.supabase
        .from("daily_sparks")
        .select("text, provider")
        .eq("day", day)
        .maybeSingle();

  if (cached.error) {
    // The table may not be migrated yet: degrade to a fresh spark, never a 500.
    console.warn(`[origin] daily_sparks read failed: ${redactSecrets(cached.error.message)}`);
  }

  const cachedRow = cached.data as { text?: string; provider?: string } | null;
  // Only a current-shape row is served. An old truncated row is treated as
  // missing, so it never comes back as today's card.
  const cachedParsed = cachedRow
    ? parseSparkIdea(cachedRow.text, { requireCurrent: true })
    : null;
  const cachedIdea = cachedParsed ? sanitizeSparkIdea(cachedParsed, aiLanguage) : null;
  if (cachedIdea) {
    return Response.json(
      {
        spark: cachedIdea.hook,
        worldName: cachedIdea.worldName,
        heroName: cachedIdea.heroName,
        provider: cachedRow?.provider ?? "ai",
        cached: true,
        storyType: null,
      },
      { headers },
    );
  }

  const variant = refresh ? Math.floor(Date.now() / 1000) % 97 : 0;

  const answer = (idea: ReturnType<typeof fallbackSpark>, provider: string) =>
    Response.json(
      {
        spark: idea.hook,
        worldName: idea.worldName,
        heroName: idea.heroName,
        provider,
        cached: false,
        refreshed: refresh,
        storyType,
      },
      { headers },
    );

  const fallback = () => answer(fallbackSpark(day, variant, storyType), "fallback");

  // The daily card is free; a refresh or typed card calls a paid provider and
  // is rate-limited per user instead of charging the writing quota.
  if (
    (refresh || storyType) &&
    !allowRequest(`spark:${auth.user.id}`, 12, 10 * 60_000)
  ) {
    return jsonError("rate_limit", 429);
  }

  // Speed first: Groq, then the NVIDIA Spark key, then the Gemini orchestrator,
  // then OpenRouter. Any working text key can still answer as a last resort.
  const providers = buildSparkProviders();
  const usable = providers.length > 0 ? providers : buildTextProviders();
  if (usable.length === 0) return fallback();

  const prompt = buildSparkPrompt({
    genre,
    tone,
    angle: pickAngle(day, refresh, variant),
    storyType,
    aiLanguage,
  });
  const log = createEventSink(auth.supabase, auth.user.id);

  try {
    const result = await completeText({
      surface: "spark",
      providers: usable,
      request: {
        system: prompt.system,
        messages: prompt.messages,
        // Creative, but not chaotic: a spark needs one coherent premise, and a
        // hotter temperature is what produced the vague, self-contradicting
        // hooks the prompt now forbids.
        temperature: 0.9,
        // Two labels and one full premise paragraph; room for a model that
        // reasons first without cutting the paragraph.
        maxTokens: 1600,
      },
      requestId: crypto.randomUUID(),
      signal: request.signal,
      log,
    });

    const parsed = parseSparkIdea(result.text);
    const idea = parsed ? sanitizeSparkIdea(parsed, aiLanguage) : null;
    if (!idea) return fallback();

    // A typed card is not the day's card, so it is never stored.
    if (!refresh && !storyType) {
      // The day's row is written once. A stale old-format row still holds the
      // key (it has no delete policy), so the insert is skipped rather than
      // failing in the log; the fresh idea is still returned to the writer.
      if (!cachedRow) {
        // The card does not wait for the cache write.
        after(async () => {
          try {
            const insert = await auth.supabase.from("daily_sparks").insert({
              user_id: auth.user.id,
              day,
              text: sparkIdeaToJson(idea),
              provider: result.provider,
            });
            if (insert.error) {
              console.warn(
                `[origin] daily_sparks insert failed: ${redactSecrets(insert.error.message)}`,
              );
            }
          } catch (error) {
            console.warn(
              `[origin] daily_sparks insert failed: ${redactSecrets(String(error))}`,
            );
          }
        });
      }
    }

    return answer(idea, result.provider);
  } catch (error) {
    console.warn(
      `[origin] spark provider failed: ${redactSecrets(
        error instanceof Error ? error.message : String(error),
      ).slice(0, 200)}`,
    );
    return fallback();
  }
}
