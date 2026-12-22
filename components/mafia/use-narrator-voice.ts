"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type NarratorVoiceStatus = "unknown" | "ready" | "unavailable";

export interface SpeakNarratorOptions {
  text: string;
  /** Character id, used to pick narrator vs male/female voice role. */
  speakerId?: string | null;
  /** When true, skip speech and wait for a smooth silent timer. */
  muted?: boolean;
}

const TTS_URL = "/api/mafia/tts";
const TTS_MAX_CHARS = 260;
const TTS_FETCH_TIMEOUT_MS = 8_000;
const TTS_HARD_SAFETY_MS = 22_000;
const TTS_BACKOFF_MS = 60_000;
const CLIENT_CACHE_MAX = 15;

/** A tiny valid silent WAV, played once inside a gesture to unlock <audio>. */
const SILENT_WAV_DATA_URL =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAABErAAABAAgAZGF0YQAAAAA=";

const FEMALE_SPEAKERS = new Set(["noura", "maya", "salma"]);

function getVoiceRole(speakerId?: string | null): "narrator" | "male" | "female" {
  if (!speakerId) return "narrator";
  if (FEMALE_SPEAKERS.has(speakerId)) return "female";
  if (speakerId === "you") return "male";
  if (speakerId === "narrator") return "narrator";
  return "male";
}

/** Keep the TTS request inside the server cap and collapse whitespace. */
function normalizeTtsText(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, TTS_MAX_CHARS);
}

/** Timer used when sound is muted, skipped or unavailable. */
function estimateSilentMs(text: string): number {
  return Math.min(6500, Math.max(1500, text.length * 36 + 700));
}

/** Safety ceiling for an audio line so auto-play never waits forever. */
function estimateAudioSafetyMs(text: string): number {
  return Math.min(18000, Math.max(4000, text.length * 85 + 2500));
}

interface PendingLine {
  token: number;
  finish: () => void;
  abort: () => void;
  timers: number[];
}

export function useNarratorVoice() {
  const [voiceStatus, setVoiceStatus] = useState<NarratorVoiceStatus>("unknown");
  const statusRef = useRef<NarratorVoiceStatus>("unknown");
  const unavailableUntilRef = useRef(0);
  const pendingRef = useRef<PendingLine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playTokenRef = useRef(0);
  const urlCacheRef = useRef<Map<string, string>>(new Map());
  const mountedRef = useRef(true);

  const setStatus = useCallback((status: NarratorVoiceStatus) => {
    statusRef.current = status;
    if (mountedRef.current) setVoiceStatus(status);
  }, []);

  const ensureAudio = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = "auto";
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  /** Resolve the active line immediately and clear its timers. */
  const settle = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    for (const timer of pending.timers) window.clearTimeout(timer);
    pending.abort();
    pending.finish();
  }, []);

  const cancel = useCallback(() => {
    playTokenRef.current += 1;
    settle();
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // The element may not have loaded a clip yet.
      }
    }
  }, [settle]);

  const evictOldestUrl = useCallback(() => {
    const cache = urlCacheRef.current;
    while (cache.size >= CLIENT_CACHE_MAX) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      const oldUrl = cache.get(oldestKey);
      cache.delete(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
    }
  }, []);

  const cacheUrl = useCallback(
    (key: string, url: string) => {
      const cache = urlCacheRef.current;
      if (cache.has(key)) {
        const existing = cache.get(key);
        if (existing === url) {
          cache.delete(key);
          cache.set(key, url);
          return;
        }
        if (existing) URL.revokeObjectURL(existing);
        cache.delete(key);
      }
      evictOldestUrl();
      cache.set(key, url);
    },
    [evictOldestUrl],
  );

  const getCachedUrl = useCallback((key: string): string | null => {
    const cache = urlCacheRef.current;
    const url = cache.get(key);
    if (!url) return null;
    cache.delete(key);
    cache.set(key, url);
    return url;
  }, []);

  /**
   * Call inside a user gesture (ابدأ الجيم / speaker toggle / play again) to
   * unlock one reused HTMLAudioElement. Returns the current availability
   * status; `unavailable` only after a failed server TTS attempt.
   */
  const unlock = useCallback((): NarratorVoiceStatus => {
    // Always prime the shared element inside the gesture, even if a muted
    // line was waiting on its timer.
    cancel();
    const audio = ensureAudio();
    const token = playTokenRef.current;
    try {
      audio.onended = null;
      audio.onerror = null;
      // The primer WAV is silent but played unmuted so mobile browsers grant
      // audible playback permission to this reused element.
      audio.muted = false;
      audio.volume = 1;
      audio.src = SILENT_WAV_DATA_URL;
      const result = audio.play();
      if (result && typeof result.then === "function") {
        result
          .then(() => {
            if (playTokenRef.current !== token || pendingRef.current) return;
            audio.pause();
            audio.currentTime = 0;
          })
          .catch(() => {
            // Keep the element ready; speak() silently falls back to its timer.
          });
      }
    } catch {
      // Keep the element ready; speak() silently falls back to its timer.
    }
    return statusRef.current;
  }, [cancel, ensureAudio]);

  /**
   * Speak one line. Always resolves: after audio ends, on cancel, or on the
   * silent/audio safety timer. Any TTS failure silently switches to the timer.
   */
  const speak = useCallback(
    (options: SpeakNarratorOptions): Promise<void> => {
      const rawText = options.text.trim();
      if (!rawText) return Promise.resolve();

      cancel();
      const token = playTokenRef.current + 1;
      playTokenRef.current = token;

      return new Promise<void>((resolve) => {
        let settled = false;
        let controller: AbortController | null = null;

        const finish = () => {
          if (settled) return;
          settled = true;
          const pending = pendingRef.current;
          if (pending && pending.token === token) {
            pendingRef.current = null;
            for (const timer of pending.timers) window.clearTimeout(timer);
          }
          const audio = audioRef.current;
          if (audio) {
            try {
              if (!audio.paused) audio.pause();
            } catch {
              // Ignore pause errors from an unloaded element.
            }
          }
          resolve();
        };

        const queueTimer = (ms: number) => {
          const timer = window.setTimeout(finish, ms);
          pendingRef.current?.timers.push(timer);
        };

        pendingRef.current = {
          token,
          finish,
          abort: () => controller?.abort(),
          timers: [
            window.setTimeout(finish, TTS_HARD_SAFETY_MS),
          ],
        };

        const waitSilently = (text: string) => {
          queueTimer(estimateSilentMs(text));
        };

        const isCurrent = () => !settled && playTokenRef.current === token;

        if (options.muted) {
          waitSilently(rawText);
          return;
        }

        const ttsText = normalizeTtsText(rawText);
        if (!ttsText) {
          waitSilently(rawText);
          return;
        }

        const voiceRole = getVoiceRole(options.speakerId);
        const cacheKey = `${voiceRole}:${ttsText}`;

        const markUnavailable = () => {
          if (!isCurrent()) return;
          unavailableUntilRef.current = Date.now() + TTS_BACKOFF_MS;
          setStatus("unavailable");
        };

        const playUrl = (url: string) => {
          if (!isCurrent()) return;
          const audio = ensureAudio();
          audio.muted = false;
          audio.src = url;
          audio.onended = () => finish();
          audio.onerror = () => {
            if (!isCurrent()) return;
            try {
              audio.pause();
            } catch {
              // Ignore pause errors.
            }
            waitSilently(ttsText);
          };
          queueTimer(estimateAudioSafetyMs(ttsText));
          try {
            const result = audio.play();
            if (result && typeof result.then === "function") {
              result.catch(() => {
                if (!isCurrent()) return;
                waitSilently(ttsText);
              });
            }
          } catch {
            waitSilently(ttsText);
          }
        };

        const cachedUrl = getCachedUrl(cacheKey);
        if (cachedUrl) {
          playUrl(cachedUrl);
          return;
        }

        if (Date.now() < unavailableUntilRef.current) {
          waitSilently(ttsText);
          return;
        }

        controller = new AbortController();
        const timeoutTimer = window.setTimeout(
          () => controller?.abort(),
          TTS_FETCH_TIMEOUT_MS,
        );
        pendingRef.current?.timers.push(timeoutTimer);

        void (async () => {
          try {
            const response = await fetch(TTS_URL, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                text: ttsText,
                voiceRole,
                ...(options.speakerId
                  ? { speakerId: options.speakerId }
                  : {}),
              }),
              signal: controller.signal,
            });
            if (!isCurrent()) return;
            if (!response.ok) {
              markUnavailable();
              waitSilently(ttsText);
              return;
            }
            const blob = await response.blob();
            if (!isCurrent()) return;
            if (blob.size < 100) {
              markUnavailable();
              waitSilently(ttsText);
              return;
            }
            const url = URL.createObjectURL(blob);
            if (!mountedRef.current || !isCurrent()) {
              URL.revokeObjectURL(url);
              return;
            }
            cacheUrl(cacheKey, url);
            setStatus("ready");
            playUrl(url);
          } catch {
            if (!isCurrent()) return;
            markUnavailable();
            waitSilently(ttsText);
          }
        })();
      });
    },
    [cacheUrl, cancel, ensureAudio, getCachedUrl, setStatus],
  );

  // Cleanup on unmount: cancel audio, abort fetch, revoke every cached blob URL.
  useEffect(() => {
    mountedRef.current = true;
    const urlCache = urlCacheRef.current;
    return () => {
      mountedRef.current = false;
      playTokenRef.current += 1;
      const pending = pendingRef.current;
      if (pending) {
        pendingRef.current = null;
        for (const timer of pending.timers) window.clearTimeout(timer);
        pending.abort();
        pending.finish();
      }
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.pause();
          audio.onended = null;
          audio.onerror = null;
          audio.removeAttribute("src");
          audio.load();
        } catch {
          // Ignore cleanup errors from an unloaded element.
        }
        audioRef.current = null;
      }
      for (const url of urlCache.values()) URL.revokeObjectURL(url);
      urlCache.clear();
    };
  }, []);

  return useMemo(
    () => ({ speak, cancel, unlock, voiceStatus }),
    [speak, cancel, unlock, voiceStatus],
  );
}
