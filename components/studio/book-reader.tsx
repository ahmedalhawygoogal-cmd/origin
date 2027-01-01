"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Loader2,
  X,
} from "lucide-react";
import type { Block } from "@/lib/data";
import {
  BOOK_VOTE_EVENT,
  getBookVoterKey,
  loadBookProgress,
  loadBookVotes,
  saveBookProgress,
  saveBookVote,
  type BookPollCount,
  type PublishedBook,
  type PublishedChapter,
  type PublishedPoll,
  type PublicBookMode,
} from "@/lib/data/book-publish";
import { voteBookPoll } from "@/lib/data/supabase/book-publish";
import {
  BUBBLE_INK,
  BUBBLE_PAPER,
  BubbleTailSvg,
  CAPTION_PAPER,
  bubbleMinHeight,
  bubblePixelWidth,
  bubbleTextClass,
} from "@/components/studio/panel-with-bubbles";
import { NarrationBar } from "@/components/studio/narration-bar";
import { cn } from "@/lib/utils";

interface ResumeTarget {
  chapterId: string;
  scrollY: number;
  chapterTitle: string;
}

function subscribeBookVotes(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith("origin.book-vote.v1.")) {
      onChange();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(BOOK_VOTE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(BOOK_VOTE_EVENT, onChange);
  };
}

function NovelBlocks({ blocks }: { blocks: Block[] }) {
  if (blocks.length === 0) {
    return (
      <p className="py-6 text-center text-[13.5px] text-muted">
        هذا الفصل لا يحتوي على نص بعد.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {blocks.map((block) => {
        if (block.type === "transition") {
          return (
            <div key={block.id} className="py-3 text-center">
              <p
                className="text-[11px] tracking-[0.25em] text-accent/70"
                aria-hidden
              >
                * * *
              </p>
              <p
                dir="auto"
                className="bidi mt-1 break-words font-literary text-[13px] font-bold text-muted"
              >
                {block.text}
              </p>
            </div>
          );
        }
        if (block.type === "parenthetical") {
          return (
            <p
              key={block.id}
              dir="auto"
              className="bidi break-words text-center font-literary text-[13.5px] italic leading-relaxed text-muted"
            >
              ({block.text})
            </p>
          );
        }
        if (block.type === "dialogue") {
          return (
            <p
              key={block.id}
              dir="auto"
              className="bidi break-words font-literary text-[16px] leading-relaxed text-ink sm:text-[17.5px]"
            >
              {block.speaker_name ? (
                <strong className="font-bold text-ink">
                  — {block.speaker_name}:{" "}
                </strong>
              ) : (
                <span className="text-muted">— </span>
              )}
              «{block.text}»
            </p>
          );
        }
        return (
          <p
            key={block.id}
            dir="auto"
            className="bidi break-words font-literary text-[16px] leading-relaxed text-ink/90 sm:text-[17.5px]"
          >
            {block.text}
          </p>
        );
      })}
    </div>
  );
}

function MangaBlocks({ blocks }: { blocks: Block[] }) {
  if (blocks.length === 0) {
    return (
      <p className="rounded-xl border border-line bg-surface px-4 py-6 text-center text-[13px] text-muted">
        هذا الفصل لا يحتوي على نص بعد.
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {blocks.map((block) => {
        if (block.type === "transition") {
          return (
            <p
              key={block.id}
              dir="auto"
              className="bidi break-words py-1 text-center text-[11px] font-bold tracking-[0.16em] text-muted"
            >
              — {block.text} —
            </p>
          );
        }
        if (block.type === "parenthetical") {
          return (
            <p
              key={block.id}
              dir="auto"
              className="bidi break-words px-3 text-center text-[11.5px] italic text-muted"
            >
              ({block.text})
            </p>
          );
        }
        if (block.type === "dialogue") {
          return (
            <div
              key={block.id}
              className="rounded-xl border border-ink/10 border-s-4 border-s-accent bg-surface px-3.5 py-2"
            >
              {block.speaker_name ? (
                <span className="mb-0.5 block text-[10.5px] font-black text-accent">
                  {block.speaker_name}
                </span>
              ) : null}
              <p
                dir="auto"
                className="bidi break-words text-[13.5px] leading-[1.75] text-ink"
              >
                «{block.text}»
              </p>
            </div>
          );
        }
        return (
          <div
            key={block.id}
            className="rounded-xl border border-ink/15 bg-paper-2 px-3.5 py-2"
          >
            <p
              dir="auto"
              className="bidi break-words text-[13px] leading-[1.75] text-ink-soft"
            >
              {block.text}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function PublishedPanel({ chapter }: { chapter: PublishedChapter }) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const imageUrl = chapter.imageUrl ?? null;
  const showImage = Boolean(imageUrl) && brokenUrl !== imageUrl;
  const visibleBubbles = (chapter.bubbles ?? []).filter(
    (bubble) => bubble.text.trim().length > 0,
  );

  if (!showImage || !imageUrl) return null;

  return (
    <figure className="relative mx-auto w-full overflow-hidden rounded-2xl border border-line bg-ink shadow-sm">
      {/* A signed URL can expire; onError drops the panel and keeps the text. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageUrl}
        alt={chapter.title}
        loading="eager"
        decoding="async"
        onError={() => setBrokenUrl(imageUrl)}
        className="block h-auto w-full"
      />
      {visibleBubbles.length > 0 ? (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {visibleBubbles.map((bubble) => {
            const isSpeech = bubble.kind === "bubble";
            return (
              <div
                key={bubble.id}
                style={{
                  left: `${bubble.x}%`,
                  top: `${bubble.y}%`,
                  width: `${bubblePixelWidth(bubble.width)}px`,
                  minHeight: isSpeech
                    ? `${bubbleMinHeight(bubble.width)}px`
                    : undefined,
                  maxWidth: "45%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxSizing: "border-box",
                  whiteSpace: "normal",
                  overflowWrap: "break-word",
                  flexShrink: 0,
                  transform: "translate(-50%, -50%)",
                  border: `1.5px solid ${BUBBLE_INK}`,
                  backgroundColor: isSpeech ? BUBBLE_PAPER : CAPTION_PAPER,
                  borderRadius: isSpeech ? "50%" : "2px",
                }}
                className={cn(
                  "print-bubble absolute shrink-0 text-center",
                  isSpeech ? "px-3 py-3" : "px-2 py-1.5",
                )}
              >
                <span
                  dir="auto"
                  className={cn(
                    "bidi block w-full break-words font-semibold leading-[1.3]",
                    bubbleTextClass(bubble.fontSize),
                  )}
                  style={{ color: BUBBLE_INK }}
                >
                  {bubble.text}
                </span>
                {isSpeech ? <BubbleTailSvg tail={bubble.tail} /> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </figure>
  );
}

function ChapterPoll({
  token,
  chapterId,
  poll,
  counts,
  onCounts,
}: {
  token: string;
  chapterId: string;
  poll: PublishedPoll;
  counts: Record<number, number>;
  onCounts: (next: Record<number, number>) => void;
}) {
  const storedVote = useSyncExternalStore(
    subscribeBookVotes,
    () => loadBookVotes(token)[chapterId] ?? null,
    () => null,
  );
  const [optimisticSelected, setOptimisticSelected] = useState<number | null>(
    null,
  );
  const [pending, setPending] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selected = optimisticSelected ?? storedVote;

  // Sum only the options that exist now, so stale counts from removed options
  // never skew the percentage bar.
  const totalVotes = useMemo(
    () =>
      poll.options.reduce(
        (sum, _option, index) => sum + (counts[index] ?? 0),
        0,
      ),
    [counts, poll.options],
  );
  const showResults = selected !== null;

  async function handleVote(optionIndex: number) {
    if (pending !== null) return;
    setPending(optionIndex);
    setError(null);
    const result = await voteBookPoll(
      token,
      chapterId,
      optionIndex,
      getBookVoterKey(token),
    );
    if (result.error || !result.counts) {
      setError(result.error ?? "تعذّر حفظ التصويت. حاول مرة أخرى.");
      setPending(null);
      return;
    }
    const next: Record<number, number> = {};
    for (const item of result.counts) {
      if (item.chapterId === chapterId) {
        next[item.optionIndex] = item.votes;
      }
    }
    onCounts(next);
    setOptimisticSelected(optionIndex);
    saveBookVote(token, chapterId, optionIndex);
    setPending(null);
  }

  return (
    <section
      aria-label="تصويت القرّاء"
      className="mt-5 rounded-2xl border border-line bg-surface p-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 font-manga text-[15px] leading-tight text-ink">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
          تصويت القرّاء
        </h3>
        {showResults ? (
          <span className="shrink-0 text-[11px] font-bold tabular-nums text-muted">
            {totalVotes} صوتًا
          </span>
        ) : null}
      </div>

      <p
        dir="auto"
        className="bidi mt-2 break-words text-[13.5px] font-bold leading-relaxed text-ink"
      >
        {poll.question}
      </p>

      <div className="mt-3 space-y-1.5">
        {poll.options.map((option, index) => {
          const votes = counts[index] ?? 0;
          const percent =
            totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
          const isSelected = selected === index;
          return (
            <button
              key={`${index}-${option}`}
              type="button"
              disabled={pending !== null}
              onClick={() => void handleVote(index)}
              aria-pressed={isSelected}
              className={cn(
                "relative flex min-h-[42px] w-full items-center justify-between gap-2 overflow-hidden rounded-xl border px-3 py-2 text-start text-[12.5px] font-semibold transition-colors disabled:cursor-wait",
                isSelected
                  ? "border-accent/60 bg-accent/5 text-ink"
                  : "border-line bg-paper-2/40 text-ink-soft hover:border-ink/25 hover:bg-paper-2",
              )}
            >
              {showResults ? (
                <span
                  aria-hidden
                  className="absolute inset-y-0 start-0 bg-accent/15 transition-[width] duration-300"
                  style={{ width: `${percent}%` }}
                />
              ) : null}
              <span
                dir="auto"
                className="bidi relative z-10 flex min-w-0 items-center gap-1.5 break-words"
              >
                {isSelected ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-accent" />
                ) : null}
                {option}
              </span>
              <span className="relative z-10 flex shrink-0 items-center gap-1.5 text-[11px] font-bold tabular-nums text-muted">
                {pending === index ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                ) : null}
                {showResults ? (
                  <span>
                    {percent}% · {votes}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-[11.5px] font-semibold text-danger">
          {error}
        </p>
      ) : null}

      <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
        {showResults
          ? "اضغط خيارًا آخر لتغيير صوتك."
          : "صوت واحد لكل قارئ. اضغط خيارًا لعرض النتائج."}
      </p>
    </section>
  );
}

export function BookReader({
  token,
  book,
  initialCounts,
}: {
  token: string;
  book: PublishedBook;
  initialCounts: BookPollCount[];
}) {
  const [mode, setMode] = useState<PublicBookMode>(book.defaultMode);
  const [activeIndex, setActiveIndex] = useState(0);
  const [resume, setResume] = useState<ResumeTarget | null>(null);
  const [pollCounts, setPollCounts] = useState<
    Record<string, Record<number, number>>
  >(() => {
    const initial: Record<string, Record<number, number>> = {};
    for (const item of initialCounts) {
      const chapter = initial[item.chapterId] ?? {};
      chapter[item.optionIndex] = item.votes;
      initial[item.chapterId] = chapter;
    }
    return initial;
  });

  const progressFillRef = useRef<HTMLDivElement>(null);
  const activeIndexRef = useRef(0);
  const activeIdRef = useRef(book.chapters[0]?.id ?? "");

  const activeChapter = book.chapters[activeIndex] ?? book.chapters[0] ?? null;
  const safeIndex = activeChapter
    ? Math.min(activeIndex, Math.max(0, book.chapters.length - 1))
    : 0;
  const chapterCount = book.chapters.length;

  const updateProgressBar = useCallback(() => {
    const fill = progressFillRef.current;
    if (!fill) return;
    const total = Math.max(1, chapterCount);
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    const scrollRatio = Math.max(
      0,
      Math.min(1, window.scrollY / maxScroll),
    );
    const value = Math.min(1, (activeIndexRef.current + scrollRatio) / total);
    fill.style.transform = `scaleX(${value})`;
  }, [chapterCount]);

  // Restore the saved chapter and offer a subtle resume jump. The read is
  // deferred to a timer so hydration paints the first chapter without a
  // synchronous state cascade inside the effect.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = loadBookProgress(token);
      if (!saved) return;
      const index = book.chapters.findIndex(
        (chapter) => chapter.id === saved.chapterId,
      );
      if (index < 0) return;
      if (index > 0) {
        setActiveIndex(index);
        activeIndexRef.current = index;
        activeIdRef.current = saved.chapterId;
      }
      if (saved.scrollY > 48) {
        setResume({
          chapterId: saved.chapterId,
          scrollY: saved.scrollY,
          chapterTitle: book.chapters[index].title,
        });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [token, book.chapters]);

  // Keep progress refs and the bar in sync with the active chapter.
  useEffect(() => {
    activeIndexRef.current = activeIndex;
    activeIdRef.current = activeChapter?.id ?? "";
    updateProgressBar();
  }, [activeIndex, activeChapter, updateProgressBar]);

  // Save active chapter and scroll position while reading.
  useEffect(() => {
    let timer: number | null = null;

    const persistNow = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      const chapterId = activeIdRef.current;
      if (!chapterId) return;
      saveBookProgress(token, {
        chapterId,
        scrollY: Math.max(0, Math.round(window.scrollY)),
        updatedAt: Date.now(),
      });
    };

    const onScroll = () => {
      updateProgressBar();
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        persistNow();
      }, 180);
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") persistNow();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", updateProgressBar);
    window.addEventListener("pagehide", persistNow);
    window.addEventListener("beforeunload", persistNow);
    document.addEventListener("visibilitychange", onVisibility);
    updateProgressBar();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", updateProgressBar);
      window.removeEventListener("pagehide", persistNow);
      window.removeEventListener("beforeunload", persistNow);
      document.removeEventListener("visibilitychange", onVisibility);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [token, updateProgressBar]);

  const goToChapter = useCallback(
    (index: number) => {
      const bounded = Math.max(0, Math.min(book.chapters.length - 1, index));
      if (bounded === activeIndexRef.current) return;
      const chapter = book.chapters[bounded];
      if (!chapter) return;
      activeIndexRef.current = bounded;
      activeIdRef.current = chapter.id;
      setActiveIndex(bounded);
      setResume(null);
      window.scrollTo({ top: 0, behavior: "auto" });
      saveBookProgress(token, {
        chapterId: chapter.id,
        scrollY: 0,
        updatedAt: Date.now(),
      });
      updateProgressBar();
    },
    [book.chapters, token, updateProgressBar],
  );

  const handleResume = useCallback(() => {
    if (!resume) return;
    const index = book.chapters.findIndex(
      (chapter) => chapter.id === resume.chapterId,
    );
    if (index < 0) {
      setResume(null);
      return;
    }
    const targetScroll = resume.scrollY;
    activeIndexRef.current = index;
    activeIdRef.current = resume.chapterId;
    setActiveIndex(index);
    setResume(null);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetScroll, behavior: "auto" });
        updateProgressBar();
      });
    });
  }, [book.chapters, resume, updateProgressBar]);

  return (
    <div className="min-h-dvh bg-paper" dir="rtl">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto max-w-3xl px-3 py-2 sm:px-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h1
                dir="auto"
                className="bidi truncate font-manga text-[18px] leading-tight text-ink sm:text-[21px]"
              >
                {book.title}
              </h1>
              {book.authorName ? (
                <p
                  dir="auto"
                  className="bidi mt-0.5 truncate text-[11.5px] text-muted"
                >
                  بقلم {book.authorName}
                </p>
              ) : null}
            </div>

            <div
              role="group"
              aria-label="وضع القراءة"
              className="pill-group shrink-0 gap-0.5 bg-paper-2/70 p-1"
            >
              <button
                type="button"
                aria-pressed={mode === "novel"}
                onClick={() => setMode("novel")}
                className="pill-item inline-flex min-h-[30px] items-center justify-center gap-1 !px-2.5 !py-1 !text-[12px]"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span>رواية</span>
              </button>
              <button
                type="button"
                aria-pressed={mode === "manga"}
                onClick={() => setMode("manga")}
                className="pill-item inline-flex min-h-[30px] items-center justify-center gap-1 !px-2.5 !py-1 !text-[12px]"
              >
                <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                <span>مانجا</span>
              </button>
            </div>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <span className="shrink-0 text-[10.5px] font-bold tabular-nums text-muted">
              الفصل {safeIndex + 1} من {Math.max(1, chapterCount)}
            </span>
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-paper-2">
              <div
                ref={progressFillRef}
                className="h-full w-full origin-right rounded-full bg-accent transition-transform duration-150"
                style={{ transform: "scaleX(0)" }}
              />
            </div>
          </div>

          {chapterCount > 1 ? (
            <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {book.chapters.map((chapter, index) => (
                <button
                  key={chapter.id}
                  type="button"
                  aria-current={index === safeIndex ? "true" : undefined}
                  onClick={() => goToChapter(index)}
                  className={cn(
                    "shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors",
                    index === safeIndex
                      ? "border-accent/55 bg-accent/10 text-ink"
                      : "border-line bg-surface text-muted hover:border-ink/25 hover:text-ink",
                  )}
                >
                  الفصل {index + 1}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-3xl px-3 py-5 sm:px-5 sm:py-8">
        {activeChapter && activeChapter.blocks.length > 0 ? (
          <NarrationBar
            key={`narration-${activeChapter.id}`}
            blocks={activeChapter.blocks}
            className="mb-4"
          />
        ) : null}

        {resume ? (
          <div className="animate-fade-in mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/30 bg-surface px-3.5 py-2.5 shadow-sm">
            <p className="min-w-0 text-[12px] leading-relaxed text-ink-soft">
              <BookOpen className="me-1 inline h-3.5 w-3.5 text-accent" />
              متابعة القراءة من الفصل «{resume.chapterTitle}»؟
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleResume}
                className="inline-flex h-8 items-center rounded-full bg-accent px-3 text-[12px] font-bold text-accent-fg transition-opacity hover:opacity-90"
              >
                متابعة
              </button>
              <button
                type="button"
                onClick={() => setResume(null)}
                aria-label="إغلاق"
                className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:bg-paper-2 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {!activeChapter ? (
          <div className="manga-panel px-5 py-10 text-center text-[13px] text-muted">
            لا توجد فصول منشورة في هذه القصة بعد.
          </div>
        ) : (
          <>
            {mode === "novel" ? (
              <article
                key={`novel-${activeChapter.id}`}
                className="animate-fade-up rounded-2xl border border-ink/10 bg-surface px-4 py-7 shadow-sm sm:px-10 sm:py-10"
              >
                <header className="text-center">
                  <p className="text-[11.5px] font-bold tracking-widest text-accent">
                    ✦ الفصل {safeIndex + 1} ✦
                  </p>
                  <h2
                    dir="auto"
                    className="bidi mt-2 break-words font-literary text-[24px] font-bold leading-snug text-ink sm:text-[32px]"
                  >
                    {activeChapter.title}
                  </h2>
                  <p className="mt-1 text-[11px] font-bold text-muted">
                    {book.title}
                  </p>
                  <div
                    aria-hidden
                    className="mx-auto mt-4 flex items-center justify-center gap-2 text-accent/60"
                  >
                    <span className="h-px w-10 bg-ink/15" />
                    <span className="text-[10px]">❖</span>
                    <span className="h-px w-10 bg-ink/15" />
                  </div>
                </header>

                <div className="mt-6">
                  <NovelBlocks blocks={activeChapter.blocks} />
                </div>
              </article>
            ) : (
              <article
                key={`manga-${activeChapter.id}`}
                className="animate-fade-up space-y-3"
              >
                <header className="flex min-w-0 items-baseline justify-between gap-2 px-1">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold tracking-widest text-accent">
                      الفصل {safeIndex + 1}
                    </p>
                    <h2
                      dir="auto"
                      className="bidi mt-0.5 break-words font-manga text-[20px] leading-tight text-ink sm:text-[24px]"
                    >
                      {activeChapter.title}
                    </h2>
                  </div>
                  <span className="shrink-0 text-[10.5px] font-bold text-muted">
                    {book.title}
                  </span>
                </header>

                {activeChapter.imageUrl ? (
                  <PublishedPanel key={activeChapter.id} chapter={activeChapter} />
                ) : null}

                <MangaBlocks blocks={activeChapter.blocks} />
              </article>
            )}

            {activeChapter.poll ? (
              <ChapterPoll
                key={`poll-${activeChapter.id}`}
                token={token}
                chapterId={activeChapter.id}
                poll={activeChapter.poll}
                counts={pollCounts[activeChapter.id] ?? {}}
                onCounts={(next) =>
                  setPollCounts((prev) => ({
                    ...prev,
                    [activeChapter.id]: next,
                  }))
                }
              />
            ) : null}

            {chapterCount > 1 ? (
              <nav
                aria-label="التنقل بين الفصول"
                className="no-print mt-7 flex items-center justify-between gap-2 border-t border-line pt-4"
              >
                <button
                  type="button"
                  disabled={safeIndex <= 0}
                  onClick={() => goToChapter(safeIndex - 1)}
                  className="inline-flex h-10 items-center gap-1 rounded-full border border-ink/20 bg-surface px-3.5 text-[12px] font-bold text-ink transition-colors hover:bg-paper-2 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4 shrink-0" />
                  <span>الفصل السابق</span>
                </button>
                <span className="hidden text-[11px] font-bold tabular-nums text-muted sm:inline">
                  الفصل {safeIndex + 1} من {chapterCount}
                </span>
                <button
                  type="button"
                  disabled={safeIndex >= chapterCount - 1}
                  onClick={() => goToChapter(safeIndex + 1)}
                  className="inline-flex h-10 items-center gap-1 rounded-full bg-accent px-3.5 text-[12px] font-bold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  <span>الفصل التالي</span>
                  <ChevronLeft className="h-4 w-4 shrink-0" />
                </button>
              </nav>
            ) : null}

            <p className="brand-latin mt-8 border-t border-ink/10 pt-3 text-center text-[9.5px] font-black tracking-[0.18em] text-muted">
              ORIGIN
            </p>
          </>
        )}
      </main>
    </div>
  );
}
