"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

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

function pickArabicVoice(synth: SpeechSynthesis): SpeechSynthesisVoice | null {
  const arabic = getVoices(synth).filter((voice) =>
    (voice.lang || "").toLowerCase().startsWith("ar"),
  );
  if (arabic.length === 0) return null;
  // Prefer an offline Arabic voice when one exists, otherwise use the first ar-* voice.
  return arabic.find((voice) => voice.localService) ?? arabic[0];
}

export function useNarratorVoice() {
  const pendingRef = useRef<{
    finish: () => void;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  /** Resolve the active line immediately and clear its safety timer. */
  const settle = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    clearTimeout(pending.timer);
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

  /** Call inside a user gesture (ابدأ الجيم / play again) to unlock mobile speech. */
  const unlock = useCallback(() => {
    const synth = getSynth();
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") return;
    try {
      // Reading voices warms them up on browsers that load them lazily.
      getVoices(synth);
      if (synth.paused) synth.resume();
      const primer = new SpeechSynthesisUtterance(" ");
      primer.volume = 0;
      primer.lang = "ar-SA";
      synth.speak(primer);
    } catch {
      // Audio is blocked; the silent timer fallback keeps the game moving.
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
            clearTimeout(pending.timer);
          }
          resolve();
        };

        const waitSilently = (ms: number) => {
          const timer = setTimeout(finish, ms);
          pendingRef.current = { finish, timer };
        };

        const synth = getSynth();
        if (options.muted || !synth || typeof SpeechSynthesisUtterance === "undefined") {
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

        // No Arabic voice installed: keep progression silent instead of mangling Arabic.
        if (!arabicVoice && voices.length > 0) {
          waitSilently(estimateSilentMs(text));
          return;
        }

        const profile = getProfile(options.speakerId);
        utterance.lang = arabicVoice?.lang ?? "ar-SA";
        if (arabicVoice) utterance.voice = arabicVoice;
        utterance.pitch = profile.pitch;
        utterance.rate = profile.rate;
        utterance.volume = 1;
        utterance.onend = finish;
        utterance.onerror = finish;

        utteranceRef.current = utterance;
        const timer = setTimeout(finish, estimateLineMs(text));
        pendingRef.current = { finish, timer };

        try {
          if (synth.paused) synth.resume();
          synth.speak(utterance);
        } catch {
          finish();
        }
      });
    },
    [cancel],
  );

  // Warm up voices and always cancel speech when the hook unmounts.
  useEffect(() => {
    const synth = getSynth();
    if (!synth) return;
    const loadVoices = () => {
      getVoices(synth);
    };
    loadVoices();
    try {
      synth.addEventListener("voiceschanged", loadVoices);
    } catch {
      // Older browsers do not support the event target API here.
    }
    return () => {
      try {
        synth.removeEventListener("voiceschanged", loadVoices);
      } catch {
        // Ignore cleanup errors.
      }
      cancel();
    };
  }, [cancel]);

  return useMemo(
    () => ({ speak, cancel, unlock }),
    [speak, cancel, unlock],
  );
}
