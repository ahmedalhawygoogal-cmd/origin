"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, Square } from "lucide-react";
import {
  Narrator,
  NARRATOR_UNAVAILABLE_NOTICE,
  buildSpeechSegments,
  cycleNarrationSpeed,
  formatNarrationSpeed,
  type NarratorBlock,
} from "@/lib/audio/narrator";
import { cn } from "@/lib/utils";

export function NarrationBar({
  blocks,
  className,
}: {
  blocks: readonly NarratorBlock[];
  className?: string;
}) {
  const [narrator] = useState(() => new Narrator());
  const [attemptedPlay, setAttemptedPlay] = useState(false);
  const segments = useMemo(() => buildSpeechSegments(blocks), [blocks]);
  const snapshot = useSyncExternalStore(
    narrator.subscribe,
    narrator.getSnapshot,
    narrator.getServerSnapshot,
  );

  useEffect(() => {
    narrator.mount();
    return () => narrator.destroy();
  }, [narrator]);

  useEffect(() => {
    narrator.load(segments);
  }, [narrator, segments]);

  if (segments.length === 0) return null;

  const isPlaying = snapshot.playback === "playing";
  const isPaused = snapshot.playback === "paused";
  const isActive = isPlaying || isPaused;
  const voiceUnavailable =
    snapshot.voiceStatus === "no_arabic_voice" ||
    snapshot.voiceStatus === "unsupported";
  const showNotice = attemptedPlay && voiceUnavailable;
  const showProgress =
    snapshot.total > 0 &&
    (snapshot.playback !== "idle" || snapshot.index > 0);
  const progressLabel = `${Math.min(snapshot.index + 1, Math.max(1, snapshot.total))} / ${snapshot.total}`;
  const canGoPrevious = snapshot.total > 0 && snapshot.index > 0;
  const canGoNext = snapshot.total > 0 && snapshot.index < snapshot.total - 1;

  const handlePlayPause = () => {
    setAttemptedPlay(true);
    if (isPlaying) {
      narrator.pause();
      return;
    }
    narrator.play();
  };

  return (
    <div dir="rtl" className={cn("no-print w-full", className)}>
      <div className="flex min-h-11 items-center gap-1.5 rounded-2xl border border-line bg-surface px-2 py-1.5 shadow-sm">
        <button
          type="button"
          onClick={handlePlayPause}
          aria-label={isPlaying ? "إيقاف مؤقت" : "استماع"}
          title={isPlaying ? "إيقاف مؤقت" : "استماع"}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 text-[12px] font-bold text-accent-fg transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Play className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="whitespace-nowrap">
            {isPlaying ? "إيقاف مؤقت" : "استماع"}
          </span>
        </button>

        {isActive ? (
          <button
            type="button"
            onClick={() => narrator.stop()}
            aria-label="إيقاف"
            title="إيقاف"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-paper-2 text-ink-soft transition-colors hover:border-ink/25 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <Square className="h-3 w-3 shrink-0" />
          </button>
        ) : null}

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px shrink-0 bg-line"
        />

        <button
          type="button"
          onClick={() => narrator.previous()}
          disabled={!canGoPrevious}
          aria-label="المقطع السابق"
          title="المقطع السابق"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <ChevronRight className="h-4 w-4 shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => narrator.next()}
          disabled={!canGoNext}
          aria-label="المقطع التالي"
          title="المقطع التالي"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <ChevronLeft className="h-4 w-4 shrink-0" />
        </button>

        <span className="min-w-0 flex-1" />

        {showProgress ? (
          <span
            aria-live="polite"
            className="shrink-0 text-[11px] font-bold tabular-nums text-muted"
          >
            {progressLabel}
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => narrator.setSpeed(cycleNarrationSpeed(snapshot.speed))}
          aria-label={`سرعة القراءة ${formatNarrationSpeed(snapshot.speed)}`}
          title="سرعة القراءة"
          className="inline-flex h-8 min-w-[3.4rem] shrink-0 items-center justify-center rounded-full border border-line bg-paper-2 px-2 text-[11px] font-bold tabular-nums text-ink-soft transition-colors hover:border-ink/25 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          {formatNarrationSpeed(snapshot.speed)}
        </button>
      </div>

      {showNotice ? (
        <p
          role="status"
          className="mt-1.5 px-1 text-[11.5px] leading-relaxed text-ink-soft"
        >
          {NARRATOR_UNAVAILABLE_NOTICE}
        </p>
      ) : null}
    </div>
  );
}
