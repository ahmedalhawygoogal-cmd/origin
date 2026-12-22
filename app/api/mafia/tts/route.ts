import { z } from "zod";

/**
 * POST /api/mafia/tts — small optional Arabic voice clip for the Mafia game.
 *
 * Input:  { text, voiceRole?: "narrator" | "male" | "female", speakerId? }
 * Output: audio/wav bytes, or { error: "bad_request" } (400) /
 *         { error: "tts_unavailable" } (503).
 *
 * Security:
 * - Strict text cap (260 chars) and tiny body cap.
 * - Provider keys and raw provider errors never reach the response or logs.
 * - Any missing key, upstream error or timeout (~8s) returns 503 so the client
 *   falls back to its silent timer without stalling the game.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const TTS_TIMEOUT_MS = 8_000;
const MAX_BODY_BYTES = 8_192;
const MAX_TEXT_CHARS = 260;
const MAX_CLIPS = 25;
const MAX_AUDIO_BYTES = 6_000_000;
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_TTS_MODEL = "gemini-3.8-flash-lite-tts";

type VoiceRole = "narrator" | "male" | "female";
type WavBytes = Uint8Array<ArrayBuffer>;

/** Distinct calm voices: deep narrator, grounded male seat, soft female seat. */
const VOICE_NAMES: Record<VoiceRole, string> = {
  narrator: "Charon",
  male: "Fenrir",
  female: "Aoede",
};

interface CachedClip {
  audio: WavBytes;
}

/** Small in-memory clip cache keyed by `voiceRole + normalized text`. */
const clipCache = new Map<string, CachedClip>();

const requestSchema = z
  .object({
    text: z.string().trim().min(1).max(MAX_TEXT_CHARS),
    voiceRole: z.enum(["narrator", "male", "female"]).optional(),
    speakerId: z.string().trim().max(40).optional(),
  })
  .strict();

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function getApiKey(): string {
  return (
    process.env.GEMINI_TTS_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GEMINI_ORCHESTRATOR_API_KEY?.trim() ||
    ""
  );
}

function getModel(): string {
  return process.env.GEMINI_TTS_MODEL?.trim() || DEFAULT_TTS_MODEL;
}

function cacheGet(key: string): CachedClip | null {
  const hit = clipCache.get(key);
  if (!hit) return null;
  // Refresh insertion order so the oldest unused clip is evicted first.
  clipCache.delete(key);
  clipCache.set(key, hit);
  return hit;
}

function cacheSet(key: string, clip: CachedClip): void {
  if (clipCache.has(key)) clipCache.delete(key);
  while (clipCache.size >= MAX_CLIPS) {
    const oldest = clipCache.keys().next().value;
    if (oldest === undefined) break;
    clipCache.delete(oldest);
  }
  clipCache.set(key, clip);
}

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index));
  }
}

/** Wrap headerless 16-bit mono PCM in a tiny standard WAV container. */
function pcmToWav(pcm: Uint8Array, sampleRate: number): WavBytes {
  const out = new Uint8Array(44 + pcm.byteLength);
  const view = new DataView(out.buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + pcm.byteLength, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, pcm.byteLength, true);
  out.set(pcm, 44);
  return out;
}

function toWavBytes(raw: Buffer, mimeType: string): WavBytes | null {
  if (raw.byteLength < 44 || raw.byteLength > MAX_AUDIO_BYTES) return null;
  const isRiff =
    raw[0] === 0x52 &&
    raw[1] === 0x49 &&
    raw[2] === 0x46 &&
    raw[3] === 0x46;
  if (isRiff) {
    const out = new Uint8Array(raw.byteLength);
    out.set(raw);
    return out;
  }
  // Older Gemini TTS models return headerless L16 PCM; convert it for <audio>.
  const lower = mimeType.toLowerCase();
  if (!lower.includes("l16") && !lower.includes("pcm") && !lower.includes("wav")) {
    return null;
  }
  const rateMatch = /rate=(\d+)/i.exec(mimeType);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24_000;
  const safeRate =
    Number.isFinite(sampleRate) && sampleRate >= 8_000 && sampleRate <= 48_000
      ? sampleRate
      : 24_000;
  return pcmToWav(raw, safeRate);
}

interface GeminiTtsResponse {
  candidates?: {
    content?: {
      parts?: {
        inlineData?: { mimeType?: string; data?: string };
        inline_data?: { mime_type?: string; data?: string };
      }[];
    };
  }[];
}

function extractAudio(payload: unknown): WavBytes | null {
  if (!payload || typeof payload !== "object") return null;
  const data = payload as GeminiTtsResponse;
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    const inline = part.inlineData ?? part.inline_data;
    const base64 = inline?.data;
    if (!base64 || typeof base64 !== "string") continue;
    const mimeType =
      ("mimeType" in inline && inline.mimeType) ||
      ("mime_type" in inline && inline.mime_type) ||
      "";
    const raw = Buffer.from(base64, "base64");
    const wav = toWavBytes(raw, typeof mimeType === "string" ? mimeType : "");
    if (wav) return wav;
  }
  return null;
}

async function synthesizeSpeech(
  text: string,
  voiceRole: VoiceRole,
  signal: AbortSignal,
): Promise<WavBytes | null> {
  const apiKey = getApiKey();
  if (!apiKey) return null;

  const timeout = AbortSignal.timeout(TTS_TIMEOUT_MS);
  const composed = AbortSignal.any([signal, timeout]);
  const body = {
    contents: [
      {
        role: "user",
        parts: [{ text }],
      },
    ],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: VOICE_NAMES[voiceRole] },
        },
      },
    },
  };

  try {
    const response = await fetch(
      `${ENDPOINT}/${encodeURIComponent(getModel())}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(body),
        signal: composed,
      },
    );
    if (!response.ok) {
      // Drain without reading details into logs or responses.
      await response.arrayBuffer().catch(() => undefined);
      console.warn("[origin] mafia tts provider unavailable");
      return null;
    }
    const payload: unknown = await response.json().catch(() => null);
    const audio = extractAudio(payload);
    if (!audio) console.warn("[origin] mafia tts returned no audio");
    return audio;
  } catch {
    // Timeout, abort or network failure: stay generic and let the client fall back.
    console.warn("[origin] mafia tts request failed");
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: "bad_request" }, 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "bad_request" }, 400);
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return jsonResponse({ error: "bad_request" }, 400);

  const text = normalizeText(parsed.data.text);
  if (text.length > MAX_TEXT_CHARS) {
    return jsonResponse({ error: "bad_request" }, 400);
  }
  const voiceRole: VoiceRole = parsed.data.voiceRole ?? "narrator";
  const cacheKey = `${voiceRole}:${text}`;

  const cached = cacheGet(cacheKey);
  if (cached) {
    return new Response(cached.audio, {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Content-Length": String(cached.audio.byteLength),
        "Cache-Control": "no-store",
        "X-Mafia-TTS-Cache": "hit",
      },
    });
  }

  const audio = await synthesizeSpeech(text, voiceRole, request.signal);
  if (!audio) return jsonResponse({ error: "tts_unavailable" }, 503);

  cacheSet(cacheKey, { audio });
  return new Response(audio, {
    status: 200,
    headers: {
      "Content-Type": "audio/wav",
      "Content-Length": String(audio.byteLength),
      "Cache-Control": "no-store",
      "X-Mafia-TTS-Cache": "miss",
    },
  });
}
