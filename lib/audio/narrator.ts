export type VoiceStatus = "ready" | "unsupported";
export type NarratorPlaybackState = "idle" | "playing" | "paused";

export const NARRATOR_SPEEDS = [0.85, 1, 1.25] as const;
export type NarratorSpeed = (typeof NARRATOR_SPEEDS)[number];

export const NARRATOR_BASE_RATE = 0.94;
export const NARRATOR_BASE_PITCH = 1.0;
export const NARRATOR_DIALOGUE_RATE = 0.97;
export const NARRATOR_DIALOGUE_PITCH = 1.06;

export const PAUSE_PARAGRAPH_MS = 380;
export const PAUSE_SENTENCE_MS = 260;
export const PAUSE_CLAUSE_MS = 140;
export const MAX_SEGMENT_CHARS = 170;
export const CANCEL_SETTLE_MS = 70;

export const NARRATOR_PLAYBACK_ERROR_NOTICE =
  "تعذّر تشغيل الصوت العربي — يمكنك تثبيت الصوت العربي من إعدادات الجهاز.";

export interface NarratorBlock {
  type?: string;
  text: string;
  speaker_name?: string | null;
}

export interface SpeechChunk {
  text: string;
  pauseAfterMs: number;
  isDialogue: boolean;
}

export interface SpeechSegment extends SpeechChunk {
  rate: number;
  pitch: number;
}

export interface NarratorVoice {
  name: string;
  lang: string;
  default?: boolean;
  localService?: boolean;
  voiceURI?: string;
}

export interface NarratorSnapshot {
  playback: NarratorPlaybackState;
  index: number;
  total: number;
  voiceStatus: VoiceStatus;
  voiceName: string | null;
  speed: number;
  error: string | null;
}

const NATURAL_VOICE_KEYWORDS = [
  "natural",
  "neural",
  "enhanced",
  "premium",
  "wavenet",
  "online",
] as const;

const URL_PATTERN =
  /\b(?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s<>"']*)?/gi;
const EMOJI_PATTERN =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{FE0E}\u{200D}\u{200C}\u{200E}\u{200F}]/gu;
const WRAPPER_PATTERN = /[()[\]{}<>«»“”"'`]/g;
const MARKDOWN_PATTERN = /[*_#~|•·—–\/\\…]+/g;
const PUNCTUATION_PATTERN = /[.,،؛:!?؟;]+/g;
const DISALLOWED_SPEECH_PATTERN = /[^\p{L}\p{M}\p{N}\s]/gu;

const SENTENCE_BREAKS = new Set([".", "!", "?", "؟"]);
const CLAUSE_BREAKS = new Set(["،", "؛", ":"]);

const SERVER_SNAPSHOT: NarratorSnapshot = Object.freeze({
  playback: "idle",
  index: 0,
  total: 0,
  voiceStatus: "ready",
  voiceName: null,
  speed: 1,
  error: null,
});

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeSpeed(speed: number): number {
  if (!Number.isFinite(speed) || speed <= 0) return 1;
  return clamp(speed, 0.5, 2);
}

export function scalePauseMs(basePauseMs: number, speed: number): number {
  return Math.round(basePauseMs / normalizeSpeed(speed));
}

export function cycleNarrationSpeed(current: number): NarratorSpeed {
  const index = NARRATOR_SPEEDS.findIndex(
    (value) => Math.abs(value - current) < 0.001,
  );
  return NARRATOR_SPEEDS[(index + 1) % NARRATOR_SPEEDS.length] ?? 1;
}

export function formatNarrationSpeed(speed: number): string {
  return `${speed}x`;
}

function hasSpeakableContent(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

/**
 * Strip wrappers, markdown, punctuation, emojis and URLs before speaking.
 * The output contains only letters, diacritics, digits and single spaces.
 */
export function cleanTextForSpeech(text: string): string {
  if (typeof text !== "string" || text.trim().length === 0) return "";

  let cleaned = text;
  cleaned = cleaned.replace(URL_PATTERN, " ");
  cleaned = cleaned.replace(EMOJI_PATTERN, " ");
  cleaned = cleaned.replace(WRAPPER_PATTERN, " ");
  cleaned = cleaned.replace(MARKDOWN_PATTERN, " ");
  cleaned = cleaned.replace(/\.{2,}/g, " ");
  cleaned = cleaned.replace(PUNCTUATION_PATTERN, " ");
  cleaned = cleaned.replace(DISALLOWED_SPEECH_PATTERN, " ");
  cleaned = cleaned.replace(/\u0640/g, "");
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  return hasSpeakableContent(cleaned) ? cleaned : "";
}

function splitToMaxChars(text: string, maxChars = MAX_SEGMENT_CHARS): string[] {
  if (text.length <= maxChars) return [text];

  const words = text.split(/\s+/).filter(Boolean);
  const pieces: string[] = [];
  let current = "";

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        pieces.push(current);
        current = "";
      }
      for (let i = 0; i < word.length; i += maxChars) {
        pieces.push(word.slice(i, i + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars) {
      if (current) pieces.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }

  if (current) pieces.push(current);
  return pieces.length > 0 ? pieces : [text.slice(0, maxChars)];
}

interface RawSpeechChunk {
  raw: string;
  boundary: "sentence" | "clause" | "none";
  isDialogue: boolean;
}

function splitParagraphRaw(paragraph: string): RawSpeechChunk[] {
  const chunks: RawSpeechChunk[] = [];
  let buffer = "";
  let inQuote = false;
  let sawQuote = false;

  const flush = (boundary: RawSpeechChunk["boundary"]) => {
    const raw = buffer.trim();
    if (raw && hasSpeakableContent(raw)) {
      chunks.push({ raw, boundary, isDialogue: sawQuote || inQuote });
    }
    buffer = "";
    sawQuote = false;
  };

  for (let i = 0; i < paragraph.length; i += 1) {
    const char = paragraph[i];

    if (char === "«" || char === "“") {
      inQuote = true;
      sawQuote = true;
    } else if (char === "»" || char === "”") {
      inQuote = false;
      sawQuote = true;
    } else if (char === '"') {
      inQuote = !inQuote;
      sawQuote = true;
    }

    if (SENTENCE_BREAKS.has(char)) {
      const previous = paragraph[i - 1] ?? "";
      const next = paragraph[i + 1] ?? "";
      const isDecimalPoint =
        char === "." && /\d/.test(previous) && /\d/.test(next);
      const isEllipsis =
        char === "." && (previous === "." || next === ".");

      if (isDecimalPoint || isEllipsis) {
        buffer += char;
        continue;
      }

      buffer += char;
      flush("sentence");
      continue;
    }

    if (CLAUSE_BREAKS.has(char)) {
      buffer += char;
      flush("clause");
      continue;
    }

    buffer += char;
  }

  flush("none");
  return chunks;
}

/**
 * Split text into short spoken phrases with real pause lengths.
 * Paragraph endings get 380ms, sentences 260ms, clauses 140ms at 1x.
 */
export function splitTextForSpeech(text: string): SpeechChunk[] {
  if (typeof text !== "string" || text.trim().length === 0) return [];

  const paragraphs = text
    .split(/\r?\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const output: SpeechChunk[] = [];

  for (const paragraph of paragraphs) {
    const rawChunks = splitParagraphRaw(paragraph);
    const paragraphChunks: SpeechChunk[] = [];

    for (const rawChunk of rawChunks) {
      const cleaned = cleanTextForSpeech(rawChunk.raw);
      if (!cleaned) continue;

      const boundaryPause =
        rawChunk.boundary === "sentence"
          ? PAUSE_SENTENCE_MS
          : rawChunk.boundary === "clause"
            ? PAUSE_CLAUSE_MS
            : PAUSE_CLAUSE_MS;
      const pieces = splitToMaxChars(cleaned);

      pieces.forEach((piece, pieceIndex) => {
        const isLastPiece = pieceIndex === pieces.length - 1;
        paragraphChunks.push({
          text: piece,
          pauseAfterMs: isLastPiece ? boundaryPause : PAUSE_CLAUSE_MS,
          isDialogue: rawChunk.isDialogue,
        });
      });
    }

    if (paragraphChunks.length > 0) {
      paragraphChunks[paragraphChunks.length - 1].pauseAfterMs =
        PAUSE_PARAGRAPH_MS;
    }

    output.push(...paragraphChunks);
  }

  return output;
}

/**
 * Build playable segments from story blocks. Quoted dialogue and dialogue
 * blocks get a gentle rate and pitch change before quotes are removed.
 */
export function buildSpeechSegments(
  blocks: readonly NarratorBlock[],
): SpeechSegment[] {
  const segments: SpeechSegment[] = [];

  for (const block of blocks) {
    if (!block || typeof block.text !== "string") continue;
    const text = block.text.trim();
    if (!text) continue;

    const speaker =
      block.type === "dialogue" && typeof block.speaker_name === "string"
        ? block.speaker_name.trim()
        : "";
    const combined = speaker ? `${speaker}: ${text}` : text;
    const chunks = splitTextForSpeech(combined);

    for (const chunk of chunks) {
      const isDialogue = chunk.isDialogue || block.type === "dialogue";
      segments.push({
        text: chunk.text,
        pauseAfterMs: chunk.pauseAfterMs,
        isDialogue,
        rate: isDialogue ? NARRATOR_DIALOGUE_RATE : NARRATOR_BASE_RATE,
        pitch: isDialogue ? NARRATOR_DIALOGUE_PITCH : NARRATOR_BASE_PITCH,
      });
    }
  }

  return segments;
}

function normalizeLang(lang: string): string {
  return (lang || "").trim().toLowerCase().replace(/_/g, "-");
}

export function isArabicVoice(voice: Pick<NarratorVoice, "lang">): boolean {
  return normalizeLang(voice.lang).startsWith("ar");
}

export function voiceNaturalnessScore(voice: NarratorVoice): number {
  const name = (voice.name || "").toLowerCase();
  return NATURAL_VOICE_KEYWORDS.some((keyword) => name.includes(keyword))
    ? 100
    : 0;
}

export function voiceRegionScore(voice: NarratorVoice): number {
  const lang = normalizeLang(voice.lang);
  if (lang === "ar-eg" || lang.startsWith("ar-eg-")) return 30;
  if (lang === "ar-sa" || lang.startsWith("ar-sa-")) return 20;
  return isArabicVoice(voice) ? 10 : 0;
}

export function rankArabicVoices<T extends NarratorVoice>(
  voices: readonly T[],
): T[] {
  return voices
    .filter((voice): voice is T => Boolean(voice) && isArabicVoice(voice))
    .map((voice, index) => ({
      voice,
      index,
      score: voiceNaturalnessScore(voice) + voiceRegionScore(voice),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const defaultDelta = Number(Boolean(b.voice.default)) - Number(Boolean(a.voice.default));
      if (defaultDelta !== 0) return defaultDelta;
      return a.index - b.index;
    })
    .map((entry) => entry.voice);
}

export function pickBestArabicVoice<T extends NarratorVoice>(
  voices: readonly T[],
): T | null {
  return rankArabicVoices(voices)[0] ?? null;
}

export function getVoiceStatus(
  supported: boolean,
  voices: readonly NarratorVoice[],
): VoiceStatus {
  if (!supported) return "unsupported";
  // A missing Arabic voice entry does not block playback: Android Chrome can
  // return an empty list while the OS TTS engine still speaks the Arabic lang.
  void voices;
  return "ready";
}

function getSpeechSynthesis(): SpeechSynthesis | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  return window.speechSynthesis ?? null;
}

function getUtteranceCtor(): typeof SpeechSynthesisUtterance | null {
  if (
    typeof window === "undefined" ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    return null;
  }
  return SpeechSynthesisUtterance;
}

/**
 * Browser speech controller with ranked Arabic voice selection, pause-safe
 * gap timers, and Android Chrome cancel-settle handling.
 */
export class Narrator {
  private listeners = new Set<(snapshot: NarratorSnapshot) => void>();
  private snapshot: NarratorSnapshot = SERVER_SNAPSHOT;
  private segments: SpeechSegment[] = [];
  private index = 0;
  private state: NarratorPlaybackState = "idle";
  private speed = 1;
  private voice: SpeechSynthesisVoice | null = null;
  private voiceStatus: VoiceStatus = "ready";
  private error: string | null = null;
  private supported = false;
  private utterance: SpeechSynthesisUtterance | null = null;
  private generation = 0;
  private cancelTimer: number | null = null;
  private gapTimer: number | null = null;
  private gapTargetIndex: number | null = null;
  private gapTimeoutAt = 0;
  private pausedGap: { targetIndex: number; remainingMs: number } | null = null;
  private restartOnResume = false;
  private voicesHandler: (() => void) | null = null;

  subscribe = (listener: (snapshot: NarratorSnapshot) => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): NarratorSnapshot => this.snapshot;

  getServerSnapshot = (): NarratorSnapshot => SERVER_SNAPSHOT;

  private emit(): void {
    const next: NarratorSnapshot = {
      playback: this.state,
      index: this.index,
      total: this.segments.length,
      voiceStatus: this.voiceStatus,
      voiceName: this.voice?.name ?? null,
      speed: this.speed,
      error: this.error,
    };
    const previous = this.snapshot;
    if (
      previous.playback === next.playback &&
      previous.index === next.index &&
      previous.total === next.total &&
      previous.voiceStatus === next.voiceStatus &&
      previous.voiceName === next.voiceName &&
      previous.speed === next.speed &&
      previous.error === next.error
    ) {
      return;
    }
    this.snapshot = next;
    for (const listener of Array.from(this.listeners)) listener(this.snapshot);
  }

  mount(): void {
    const synth = getSpeechSynthesis();
    if (!synth) {
      this.supported = false;
      this.voice = null;
      this.voiceStatus = "unsupported";
      this.emit();
      return;
    }

    this.supported = true;
    if (!this.voicesHandler) {
      this.voicesHandler = () => {
        this.refreshVoices();
      };
      try {
        if (typeof synth.addEventListener === "function") {
          synth.addEventListener("voiceschanged", this.voicesHandler);
        } else {
          synth.onvoiceschanged = this.voicesHandler;
        }
      } catch {
        // The voices list is still read directly on play.
      }
    }
    this.refreshVoices();
  }

  refreshVoices(): VoiceStatus {
    const synth = getSpeechSynthesis();
    if (!synth) {
      this.supported = false;
      this.voice = null;
      this.voiceStatus = "unsupported";
      this.emit();
      return this.voiceStatus;
    }

    this.supported = true;
    let voices: SpeechSynthesisVoice[] = [];
    try {
      voices = synth.getVoices() ?? [];
    } catch {
      voices = [];
    }

    // Keep the best Arabic voice when one is listed. Otherwise stay ready with
    // voice = null and let the OS TTS engine speak the Arabic lang tag.
    this.voice = pickBestArabicVoice(voices);
    this.voiceStatus = "ready";
    this.emit();
    return this.voiceStatus;
  }

  load(segments: SpeechSegment[]): void {
    this.haltSpeech();
    this.segments = segments;
    this.index = 0;
    this.pausedGap = null;
    this.restartOnResume = false;
    this.state = "idle";
    this.error = null;
    this.emit();
  }

  play(): boolean {
    if (this.segments.length === 0) return false;
    this.error = null;
    if (this.refreshVoices() !== "ready") return false;

    const synth = getSpeechSynthesis();
    const utteranceCtor = getUtteranceCtor();
    if (!synth || !utteranceCtor) return false;

    if (this.state === "paused") {
      if (this.restartOnResume) {
        this.restartOnResume = false;
        this.startAt(this.index);
        return true;
      }
      if (this.pausedGap) {
        this.resumeFromGap();
        return true;
      }
      if (!this.utterance) {
        this.startAt(this.index);
        return true;
      }

      try {
        const wasPaused = synth.paused;
        if (wasPaused) synth.resume();
        if (!wasPaused && !synth.speaking && !synth.pending) {
          this.startAt(this.index);
          return true;
        }
      } catch {
        this.startAt(this.index);
        return true;
      }

      this.state = "playing";
      this.emit();
      return true;
    }

    this.startAt(this.index);
    return true;
  }

  pause(): void {
    if (this.state !== "playing") return;

    if (this.gapTimer !== null) {
      const targetIndex =
        this.gapTargetIndex ?? Math.min(this.segments.length - 1, this.index + 1);
      const remainingMs = Math.max(0, this.gapTimeoutAt - Date.now());
      window.clearTimeout(this.gapTimer);
      this.gapTimer = null;
      this.gapTargetIndex = null;
      this.pausedGap = { targetIndex, remainingMs };
      this.state = "paused";
      this.emit();
      return;
    }

    if (this.cancelTimer !== null) {
      window.clearTimeout(this.cancelTimer);
      this.cancelTimer = null;
      this.pausedGap = { targetIndex: this.index, remainingMs: CANCEL_SETTLE_MS };
      this.state = "paused";
      this.emit();
      return;
    }

    this.state = "paused";
    this.emit();

    const synth = getSpeechSynthesis();
    if (synth) {
      try {
        if ((synth.speaking || synth.pending) && !synth.paused) synth.pause();
      } catch {
        // Resume will restart the current segment if pause is unsupported.
      }
    }
  }

  stop(): void {
    this.haltSpeech();
    this.index = 0;
    this.pausedGap = null;
    this.restartOnResume = false;
    this.state = "idle";
    this.error = null;
    this.emit();
  }

  previous(): void {
    this.step(-1);
  }

  next(): void {
    this.step(1);
  }

  setSpeed(speed: number): void {
    const nextSpeed = normalizeSpeed(speed);
    if (Math.abs(nextSpeed - this.speed) < 0.001) return;
    this.speed = nextSpeed;

    if (this.state === "playing") {
      const target = this.gapTargetIndex ?? this.index;
      this.startAt(target);
      return;
    }

    if (this.state === "paused") {
      const target = this.gapTargetIndex ?? this.index;
      this.haltSpeech();
      this.index = clamp(target, 0, Math.max(0, this.segments.length - 1));
      this.restartOnResume = true;
    }

    this.emit();
  }

  destroy(): void {
    this.stop();
    const synth = getSpeechSynthesis();
    if (synth && this.voicesHandler) {
      try {
        if (typeof synth.removeEventListener === "function") {
          synth.removeEventListener("voiceschanged", this.voicesHandler);
        } else if (synth.onvoiceschanged === this.voicesHandler) {
          synth.onvoiceschanged = null;
        }
      } catch {
        // No active listener to detach.
      }
    }
    this.voicesHandler = null;
  }

  private step(delta: number): void {
    if (this.segments.length === 0) return;
    const target = clamp(
      this.index + delta,
      0,
      Math.max(0, this.segments.length - 1),
    );

    if (this.state === "playing" || this.state === "paused") {
      if (target === this.index) return;
      this.startAt(target);
      return;
    }

    if (target === this.index) return;
    this.index = target;
    this.emit();
  }

  private clearTimers(): void {
    if (this.cancelTimer !== null) {
      window.clearTimeout(this.cancelTimer);
      this.cancelTimer = null;
    }
    if (this.gapTimer !== null) {
      window.clearTimeout(this.gapTimer);
      this.gapTimer = null;
    }
    this.gapTargetIndex = null;
    this.gapTimeoutAt = 0;
  }

  private haltSpeech(): void {
    this.clearTimers();
    this.generation += 1;
    this.pausedGap = null;
    this.utterance = null;
    const synth = getSpeechSynthesis();
    if (synth) {
      try {
        synth.cancel();
      } catch {
        // Nothing is playing.
      }
    }
  }

  private startAt(index: number): void {
    const synth = getSpeechSynthesis();
    const utteranceCtor = getUtteranceCtor();
    if (!synth || !utteranceCtor || this.segments.length === 0) return;

    this.clearTimers();
    this.pausedGap = null;
    this.restartOnResume = false;
    const target = clamp(index, 0, Math.max(0, this.segments.length - 1));
    const myGeneration = ++this.generation;
    this.index = target;
    this.state = "playing";
    this.error = null;
    this.emit();
    this.utterance = null;

    try {
      synth.cancel();
    } catch {
      // Cancel is best-effort; the settle timer still runs.
    }

    this.cancelTimer = window.setTimeout(() => {
      this.cancelTimer = null;
      if (myGeneration !== this.generation || this.state !== "playing") return;
      this.speakCurrent(myGeneration);
    }, CANCEL_SETTLE_MS);
  }

  private resumeFromGap(): void {
    const pending = this.pausedGap;
    this.pausedGap = null;
    if (!pending) return;

    const myGeneration = this.generation;
    const targetIndex = clamp(
      pending.targetIndex,
      0,
      Math.max(0, this.segments.length - 1),
    );
    const delay = Math.max(0, Math.min(pending.remainingMs, 5000));
    this.state = "playing";
    this.emit();

    if (delay <= 0) {
      this.index = targetIndex;
      this.emit();
      this.speakCurrent(myGeneration);
      return;
    }

    this.gapTimer = window.setTimeout(() => {
      this.gapTimer = null;
      if (myGeneration !== this.generation || this.state !== "playing") return;
      this.index = targetIndex;
      this.emit();
      this.speakCurrent(myGeneration);
    }, delay);
  }

  private speakCurrent(myGeneration: number): void {
    const synth = getSpeechSynthesis();
    const utteranceCtor = getUtteranceCtor();
    if (
      !synth ||
      !utteranceCtor ||
      myGeneration !== this.generation ||
      this.state !== "playing"
    ) {
      return;
    }

    const segment = this.segments[this.index];
    if (!segment) {
      this.finishPlayback();
      return;
    }

    const utterance = new utteranceCtor(segment.text);
    try {
      utterance.voice = this.voice ?? null;
    } catch {
      // Lang below still lets the OS TTS engine pick an Arabic voice.
    }
    // Android Chrome often hides Arabic voices from getVoices(); a null voice
    // with an Arabic lang tag still uses the device's Arabic OS TTS voice.
    utterance.lang = this.voice?.lang || "ar-SA";
    utterance.rate = clamp(segment.rate * this.speed, 0.5, 2);
    utterance.pitch = clamp(segment.pitch, 0, 2);
    utterance.volume = 1;

    utterance.onend = () => {
      if (myGeneration !== this.generation) return;
      this.utterance = null;
      this.onSegmentEnded(myGeneration);
    };
    utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
      if (myGeneration !== this.generation) return;
      this.utterance = null;
      const reason = event?.error ?? "";
      if (reason === "interrupted" || reason === "canceled") return;
      this.failPlayback();
    };

    this.utterance = utterance;
    try {
      if (synth.paused) synth.resume();
      synth.speak(utterance);
    } catch {
      this.failPlayback();
    }
  }

  private onSegmentEnded(myGeneration: number): void {
    if (myGeneration !== this.generation || this.state !== "playing") return;

    const nextIndex = this.index + 1;
    if (nextIndex >= this.segments.length) {
      this.finishPlayback();
      return;
    }

    const current = this.segments[this.index];
    const pauseMs = scalePauseMs(
      current?.pauseAfterMs ?? PAUSE_SENTENCE_MS,
      this.speed,
    );

    if (pauseMs <= 0) {
      this.index = nextIndex;
      this.emit();
      this.speakCurrent(myGeneration);
      return;
    }

    this.gapTargetIndex = nextIndex;
    this.gapTimeoutAt = Date.now() + pauseMs;
    this.gapTimer = window.setTimeout(() => {
      this.gapTimer = null;
      this.gapTargetIndex = null;
      if (myGeneration !== this.generation || this.state !== "playing") return;
      this.index = nextIndex;
      this.emit();
      this.speakCurrent(myGeneration);
    }, pauseMs);
  }

  private failPlayback(): void {
    this.haltSpeech();
    this.state = "idle";
    this.index = 0;
    this.error = NARRATOR_PLAYBACK_ERROR_NOTICE;
    this.emit();
  }

  private finishPlayback(): void {
    this.clearTimers();
    this.pausedGap = null;
    this.restartOnResume = false;
    this.state = "idle";
    this.index = 0;
    this.utterance = null;
    this.emit();
  }
}
