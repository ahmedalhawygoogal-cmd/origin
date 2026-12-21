"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type NarratorVoiceStatus = "ready" | "no_arabic_voice" | "unsupported";

export interface NarratorVoiceProfile {
  pitch: number;
  rate: number;
}

export interface SpeakNarratorOptions {
  text: string;
  /** Character id, used to vary pitch/rate so speakers sound distinct. */
  speakerId?: string | null;
  /** When true, skip speech and wait for a silent reading timer. */
  muted?: boolean;
}

/** Slight pitch/rate differences per persona so each speaker sounds unique. */
const VOICE_PROFILES: Record<string, NarratorVoiceProfile> = {
  youssef: { pitch: 0.92, rate: 0.96 },
  noura: { pitch: 1.16, rate: 0.92 },
  tariq: { pitch: 0.8, rate: 1.06 },
  maya: { pitch: 1.26, rate: 1.05 },
  omar: { pitch: 0.72, rate: 0.98 },
  salma: { pitch: 1.08, rate: 0.95 },
  karim: { pitch: 0.96, rate: 1.0 },
  you: { pitch: 1.0, rate: 1.0 },
};

const DEFAULT_PROFILE: NarratorVoiceProfile = { pitch: 1, rate: 1 };

/** Android Chrome drops utterances queued too soon after cancel(). */
const CANCEL_SETTLE_MS = 70;

function getProfile(speakerId?: string | null): NarratorVoiceProfile {
  if (!speakerId) return DEFAULT_PROFILE;
  return VOICE_PROFILES[speakerId] ?? DEFAULT_PROFILE;
}

/** Safety ceiling for a spoken line. Progression never waits longer than this. */
function estimateLineMs(text: string): number {
  return Math.min(16000, Math.max(2800, text.length * 72 + 1400));
}

/** Timer used when speech is muted or no Arabic voice is available. */
function estimateSilentMs(text: string): number {
  return Math.min(6500, Math.max(1500, text.length * 36 + 700));
}

function getSynth(): SpeechSynthesis | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  return window.speechSynthesis;
}

function getVoices(synth: SpeechSynthesis): SpeechSynthesisVoice[] {
  try {
    return synth.getVoices() ?? [];
  } catch {
    return [];
  }
}

function normalizeLang(lang: string | undefined): string {
  return (lang || "").replace("_", "-").toLowerCase();
}

function isArabicVoice(voice: SpeechSynthesisVoice): boolean {
  return normalizeLang(voice.lang).startsWith("ar");
}

/**
 * Pick the best Arabic voice: prefer ar-EG, then ar-SA, then any ar-* voice.
 * Case-insensitive and tolerant of underscore locales such as ar_SA.
 */
function pickArabicVoice(synth: SpeechSynthesis): SpeechSynthesisVoice | null {
  const arabic = getVoices(synth).filter(isArabicVoice);
  if (arabic.length === 0) return null;

  const preferred = ["ar-eg", "ar-sa"];
  for (const code of preferred) {
    const match = arabic.find((voice) => {
      const lang = normalizeLang(voice.lang);
      return lang === code || lang.startsWith(`${code}-`);
    });
    if (match) return match;
  }

  return arabic.find((voice) => voice.localService) ?? arabic[0];
}

function computeVoiceStatus(synth: SpeechSynthesis | null): NarratorVoiceStatus {
  if (!synth) return "unsupported";
  return pickArabicVoice(synth) ? "ready" : "no_arabic_voice";
}

interface PendingLine {
  finish: () => void;
  timers: ReturnType<typeof setTimeout>[];
}

export function useNarratorVoice() {
  const [voiceStatus, setVoiceStatus] = useState<NarratorVoiceStatus>("ready");
  const pendingRef = useRef<PendingLine | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  /** Resolve the active line immediately and clear its timers. */
  const settle = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    for (const timer of pending.timers) clearTimeout(timer);
    pending.finish();
  }, []);

  const cancel = useCallback(() => {
    settle();
    const synth = getSynth();
    if (synth) {
      try {
        synth.cancel();
      } catch {
        // Some browsers throw when speech is not available yet.
      }
    }
    utteranceRef.current = null;
  }, [settle]);

  /**
   * Call inside a user gesture (ابدأ الجيم / speaker toggle / play again) to
   * unlock mobile speech. Returns the current voice availability status.
   */
  const unlock = useCallback((): NarratorVoiceStatus => {
    const synth = getSynth();
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
      setVoiceStatus("unsupported");
      return "unsupported";
    }
    try {
      const arabicVoice = pickArabicVoice(synth);
      const status: NarratorVoiceStatus = arabicVoice
        ? "ready"
        : "no_arabic_voice";
      setVoiceStatus(status);
      getVoices(synth);
      if (synth.paused) synth.resume();
      // Tiny, silent primer utterance spoken inside the user gesture.
      const primer = new SpeechSynthesisUtterance("أهلاً");
      primer.volume = 0;
      primer.rate = 1.5;
      primer.lang = arabicVoice?.lang || "ar-SA";
      if (arabicVoice) primer.voice = arabicVoice;
      utteranceRef.current = primer;
      synth.speak(primer);
      return status;
    } catch {
      const status = computeVoiceStatus(synth);
      setVoiceStatus(status);
      return status;
    }
  }, []);

  /**
   * Speak one line. Always resolves: on `end`, on `error`, on cancel, or when
   * the safety timer fires. It never hangs the game on a stalled speech event.
   */
  const speak = useCallback(
    (options: SpeakNarratorOptions): Promise<void> => {
      const text = options.text.trim();
      if (!text) return Promise.resolve();

      // Stop any previous line before starting the next one.
      cancel();

      return new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          const pending = pendingRef.current;
          if (pending && pending.finish === finish) {
            pendingRef.current = null;
            for (const timer of pending.timers) clearTimeout(timer);
          }
          resolve();
        };

        const waitSilently = (ms: number) => {
          const timer = setTimeout(finish, ms);
          pendingRef.current = { finish, timers: [timer] };
        };

        const synth = getSynth();
        if (
          options.muted ||
          !synth ||
          typeof SpeechSynthesisUtterance === "undefined"
        ) {
          waitSilently(
            options.muted ? estimateSilentMs(text) : estimateLineMs(text),
          );
          return;
        }

        let utterance: SpeechSynthesisUtterance;
        try {
          utterance = new SpeechSynthesisUtterance(text);
        } catch {
          waitSilently(estimateLineMs(text));
          return;
        }

        const voices = getVoices(synth);
        const arabicVoice = pickArabicVoice(synth);

        // Voices are loaded but none is Arabic: stay silent instead of mangling the text.
        if (!arabicVoice && voices.length > 0) {
          waitSilently(estimateSilentMs(text));
          return;
        }

        const profile = getProfile(options.speakerId);
        utterance.lang = arabicVoice?.lang || "ar-SA";
        if (arabicVoice) utterance.voice = arabicVoice;
        utterance.pitch = profile.pitch;
        utterance.rate = profile.rate;
        utterance.volume = 1;
        utterance.onend = finish;
        utterance.onerror = finish;
        utteranceRef.current = utterance;

        // Wait briefly after cancel() so Android Chrome keeps the new utterance.
        const startTimer = setTimeout(() => {
          if (settled) return;
          try {
            if (synth.paused) synth.resume();
            synth.speak(utterance);
          } catch {
            finish();
          }
        }, CANCEL_SETTLE_MS);

        const safetyMs = arabicVoice
          ? estimateLineMs(text)
          : Math.min(estimateLineMs(text), estimateSilentMs(text) + 1500);
        const safetyTimer = setTimeout(finish, safetyMs);

        pendingRef.current = { finish, timers: [startTimer, safetyTimer] };
      });
    },
    [cancel],
  );

  // Warm up voices, watch async voice loading (Android Chrome), and cancel on unmount.
  useEffect(() => {
    const synth = getSynth();
    const refreshStatus = () => {
      setVoiceStatus(computeVoiceStatus(getSynth()));
    };
    if (!synth) {
      const timer = setTimeout(refreshStatus, 0);
      return () => clearTimeout(timer);
    }
    getVoices(synth);
    const loadVoices = () => {
      getVoices(synth);
      refreshStatus();
    };
    const initialTimer = setTimeout(loadVoices, 0);
    try {
      synth.addEventListener("voiceschanged", loadVoices);
    } catch {
      // Older browsers do not support the event target API here.
    }
    return () => {
      clearTimeout(initialTimer);
      try {
        synth.removeEventListener("voiceschanged", loadVoices);
      } catch {
        // Ignore cleanup errors.
      }
      cancel();
    };
  }, [cancel]);

  return useMemo(
    () => ({ speak, cancel, unlock, voiceStatus }),
    [speak, cancel, unlock, voiceStatus],
  );
}
