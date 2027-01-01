"use client";

import dynamic from "next/dynamic";
import {
  Component,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Check,
  Eraser,
  Loader2,
  MoveVertical,
  PenLine,
  Sparkles,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import type { InkApi, InkTool } from "@/components/studio/ink-overlay";
import { t } from "@/lib/i18n";
import {
  useAppSettings,
  type NotebookFont,
  type NotebookFontSize,
  type NotebookLineSpacing,
} from "@/lib/settings";
import {
  isAbortError,
  newRequestId,
  noticeForError,
  streamAiText,
  transcribeHandwriting,
} from "@/lib/ai/client";
import { usesSupabase } from "@/lib/supabase/config";
import {
  projectCharacters,
  sceneProposals,
  useStudio,
  type Project,
  type Scene,
} from "@/lib/data";
import { beautifyScriptText } from "@/lib/text/beautify";
import {
  buildBlocks,
  parseNotebook,
  sameBlocks,
  serializeNotebook,
} from "@/lib/text/notebook";
import { cn } from "@/lib/utils";

/* The pen layer and `perfect-freehand` load on the first tap of قلم, never with
   the writing page's first JS payload. */
const InkOverlay = dynamic(
  () => import("@/components/studio/ink-overlay").then((mod) => mod.InkOverlay),
  { ssr: false, loading: () => null },
);

class NotebookInkBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

const FONTS: {
  key: NotebookFont;
  label: string;
  family: string;
}[] = [
  { key: "modern", label: "مودرن", family: "var(--font-cairo)" },
  { key: "literary", label: "أدبي", family: "var(--font-amiri)" },
  { key: "ruqaa", label: "رقعة", family: "var(--font-aref)" },
  { key: "manga", label: "مانجا", family: "var(--font-lalezar)" },
  { key: "plex", label: "Plex", family: "var(--font-plex)" },
];

const FONT_SIZES: { key: NotebookFontSize; label: string }[] = [
  { key: "small", label: "صغير" },
  { key: "normal", label: "عادي" },
  { key: "large", label: "كبير" },
];

const LINE_SPACINGS: { key: NotebookLineSpacing; label: string }[] = [
  { key: "compact", label: "مضغوط" },
  { key: "comfortable", label: "مريح" },
];

/**
 * One spacious ruled notebook page. Typing saves straight into the scene's
 * blocks, `Aa الخط` opens a slide-up Notebook & Writing bottom sheet, and
 * Pen mode preserves exact vertical scroll position with a dedicated Pan tool.
 */
export function SceneNotebook({
  project,
  scene,
  locked,
}: {
  project: Project;
  scene: Scene;
  locked: boolean;
}) {
  const { db, actions } = useStudio();
  const { settings, update } = useAppSettings();
  const characters = useMemo(
    () => projectCharacters(db, project.id),
    [db, project.id],
  );
  const proposals = useMemo(() => sceneProposals(db, scene.id), [db, scene.id]);
  const charactersRef = useRef(characters);
  const sceneBlocksRef = useRef(scene.blocks);
  useEffect(() => {
    charactersRef.current = characters;
  }, [characters]);
  useEffect(() => {
    sceneBlocksRef.current = scene.blocks;
  }, [scene.blocks]);

  const [text, setText] = useState(() => serializeNotebook(scene.blocks, characters));
  const [title, setTitle] = useState(scene.title);
  const lastSceneBlocksRef = useRef(scene.blocks);
  const lastSceneTitleRef = useRef(scene.title);
  const textDirtyRef = useRef(false);
  const titleDirtyRef = useRef(false);
  const [penOn, setPenOn] = useState(false);
  const [inkMounted, setInkMounted] = useState(false);
  const [penTool, setPenTool] = useState<InkTool>("pen");
  const [inkHasInk, setInkHasInk] = useState(false);
  const [inkBusy, setInkBusy] = useState(false);
  const [continueBusy, setContinueBusy] = useState(false);
  const [fontOpen, setFontOpen] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [notice, setNotice] = useState<string | null>(null);

  const inkApi = useRef<InkApi | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const savedText = useRef(text);
  const latestTextRef = useRef(text);
  const latestTitleRef = useRef(title);
  const sceneIdRef = useRef(scene.id);
  const lockedRef = useRef(locked);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const savedScrollTopRef = useRef<number | null>(null);
  const savedWindowScrollRef = useRef<number | null>(null);

  useEffect(() => {
    latestTextRef.current = text;
  }, [text]);

  useEffect(() => {
    latestTitleRef.current = title;
  }, [title]);

  useEffect(() => {
    sceneIdRef.current = scene.id;
    lockedRef.current = locked;
  }, [locked, scene.id]);

  // An approved Agent edit can change the scene while this page is open. When
  // the local field is not dirty, mirror the stored value right away so stale
  // local text never overwrites the Agent's blocks on the next autosave.
  useEffect(() => {
    const blocksChanged = scene.blocks !== lastSceneBlocksRef.current;
    const titleChanged = scene.title !== lastSceneTitleRef.current;
    if (!blocksChanged && !titleChanged) return;
    const nextBlocks = scene.blocks;
    const nextTitle = scene.title;
    const timer = window.setTimeout(() => {
      lastSceneBlocksRef.current = nextBlocks;
      lastSceneTitleRef.current = nextTitle;
      if (titleChanged && !titleDirtyRef.current) {
        setTitle(nextTitle);
      }
      if (blocksChanged && !textDirtyRef.current) {
        const nextText = serializeNotebook(nextBlocks, charactersRef.current);
        savedText.current = nextText;
        setText(nextText);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [scene.blocks, scene.title]);

  const font =
    FONTS.find((item) => item.key === settings.notebookFont) ?? FONTS[0];

  // Preserve exact scroll position whenever Pen mode toggles ON or OFF so the
  // page never jumps back to top.
  useLayoutEffect(() => {
    const targetTop = savedScrollTopRef.current;
    const windowTop = savedWindowScrollRef.current;
    if (targetTop !== null && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = targetTop;
    }
    if (windowTop !== null) {
      window.scrollTo({ top: windowTop, behavior: "auto" });
    }
    savedScrollTopRef.current = null;
    savedWindowScrollRef.current = null;
  }, [penOn]);

  // The sheet is a modal: lock the page behind it, then put the page scroll
  // back exactly as it was when the sheet closes.
  useEffect(() => {
    if (!fontOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [fontOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const commitText = useCallback(
    (value: string) => {
      if (locked || value === savedText.current) return;
      const latestCharacters = charactersRef.current;
      const latestBlocks = sceneBlocksRef.current;
      const blocks = buildBlocks(parseNotebook(value, latestCharacters), latestBlocks);
      if (!sameBlocks(blocks, latestBlocks)) {
        actions.replaceBlocks(scene.id, blocks);
      }
      savedText.current = value;
      textDirtyRef.current = false;
      setSaveState("saved");
    },
    [actions, locked, scene.id],
  );

  useEffect(() => {
    if (!settings.notebookAutosave) return;
    if (locked || text === savedText.current) return;
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      commitText(text);
    }, 650);
    return () => window.clearTimeout(timer);
    // `characters` and `scene.blocks` are read through refs: a remote block
    // update must not retrigger the keystroke debounce effect.
  }, [commitText, locked, scene.id, text, settings.notebookAutosave]);

  // Flush unsaved text and title on unmount so navigating away right after
  // typing never drops the edit, even when autosave is off.
  useEffect(() => {
    return () => {
      if (lockedRef.current) return;
      const targetSceneId = sceneIdRef.current;
      const currentText = latestTextRef.current;
      if (currentText !== savedText.current) {
        const latestBlocks = sceneBlocksRef.current;
        const blocks = buildBlocks(
          parseNotebook(currentText, charactersRef.current),
          latestBlocks,
        );
        if (!sameBlocks(blocks, latestBlocks)) {
          actions.replaceBlocks(targetSceneId, blocks);
        }
        savedText.current = currentText;
      }
      if (titleDirtyRef.current) {
        titleDirtyRef.current = false;
        actions.updateScene(targetSceneId, { title: latestTitleRef.current });
      }
    };
  }, [actions]);

  function enterPenMode() {
    savedScrollTopRef.current = scrollContainerRef.current?.scrollTop ?? 0;
    savedWindowScrollRef.current = typeof window !== "undefined" ? window.scrollY : 0;
    setInkMounted(true);
    setPenOn(true);
    setPenTool("pen");
    setFontOpen(false);
  }

  function exitPenMode() {
    savedScrollTopRef.current = scrollContainerRef.current?.scrollTop ?? 0;
    savedWindowScrollRef.current = typeof window !== "undefined" ? window.scrollY : 0;
    setPenOn(false);
    setPenTool("pen");
  }

  function beautify() {
    if (!text.trim()) return;
    setText(beautifyScriptText(text));
    setNotice(t("notebook.formatDone"));
  }

  async function continueScene() {
    if (locked || continueBusy) return;
    setNotice(null);
    if (!usesSupabase && !(await actions.consumeQuota("text"))) {
      setNotice(t("roleplay.quotaExhausted"));
      return;
    }

    setContinueBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const tail = text.trim().split("\n").slice(-8).join("\n");

    try {
      const result = await streamAiText({
        projectId: project.id,
        sceneId: scene.id,
        task: "scene",
        requestId: newRequestId(),
        signal: controller.signal,
        aiLength: settings.aiLength,
        aiLanguage: settings.aiLanguage,
        instruction: [
          "أكمل هذا المشهد من حيث انتهى بالضبط.",
          "أضف السطور التالية فقط، بلا إعادة كتابة ما سبق، وبلا عنوان وبلا ملخص.",
          "حافظ على صوت الشخصيات وقواعد العالم.",
          "آخر السطور:",
          tail,
        ].join("\n"),
        mock: { project, scene, characters },
      });
      if (result.quota?.used != null) actions.applyQuota("text", result.quota.used);
      const addition = result.text.trim();
      if (addition) {
        setText((current) => `${current.trimEnd()}\n\n${addition}`);
        setNotice(t("notebook.continueDone"));
      }
    } catch (error) {
      if (!isAbortError(error)) {
        setNotice(
          noticeForError(error) === "quota"
            ? t("roleplay.quotaExhausted")
            : t("notebook.continueFailed"),
        );
      }
    } finally {
      if (abortRef.current === controller) {
        setContinueBusy(false);
        abortRef.current = null;
      }
    }
  }

  async function convertInk() {
    if (inkBusy) return;
    const image = inkApi.current?.toPng();
    if (!image) {
      setNotice(t("notebook.inkEmpty"));
      return;
    }
    if (!usesSupabase) {
      setNotice(t("notebook.inkServerOnly"));
      return;
    }

    setNotice(null);
    setInkBusy(true);
    try {
      const result = await transcribeHandwriting({
        projectId: project.id,
        sceneId: scene.id,
        image,
      });
      if (result.quota?.used != null) actions.applyQuota("text", result.quota.used);
      const addition = result.text.trim();
      if (addition) {
        setText((current) => `${current.trimEnd()}\n\n${addition}`);
        setNotice(t("notebook.inkDone"));
      } else {
        setNotice(t("notebook.inkFailed"));
      }
      inkApi.current?.clear();
      setInkHasInk(false);
      exitPenMode();
    } catch (error) {
      setNotice(
        noticeForError(error) === "quota"
          ? t("roleplay.quotaExhausted")
          : t("notebook.inkFailed"),
      );
    } finally {
      setInkBusy(false);
    }
  }

  const fontSizeNum =
    settings.notebookFontSize === "small"
      ? 14
      : settings.notebookFontSize === "large"
        ? 18
        : 15.5;
  const lineHeightNum =
    settings.notebookLineSpacing === "compact"
      ? Math.round(fontSizeNum * 1.55)
      : Math.round(fontSizeNum * 1.75);
  const fontSizePx = `${fontSizeNum}px`;
  const lineHeightPx = `${lineHeightNum}px`;

  return (
    <div
      className="flex min-w-0 w-full max-w-full flex-1 flex-col overflow-x-clip pb-1"
      dir="rtl"
    >
      {/* Spacious open notebook paper */}
      <div
        className="notebook-paper relative flex min-h-[62vh] w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-stone-300/75 shadow-sm [html[data-theme='dark']_&]:border-ink/20"
        style={{
          ["--notebook-line-height" as string]: lineHeightPx,
        }}
      >
        {/* Delicate vertical antique gold margin rule on the right of the sheet */}
        {settings.notebookRuledLines ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-1.5 z-10 w-px bg-[rgba(184,134,59,0.2)] sm:right-3"
          />
        ) : null}

        {/* Top of paper: refined scene title + subtle divider */}
        <div className="px-3 pt-3 sm:px-6 sm:pt-4">
          <input
            dir="auto"
            value={title}
            onChange={(event) => {
              titleDirtyRef.current = true;
              setTitle(event.target.value);
            }}
            onBlur={() => {
              titleDirtyRef.current = false;
              if (title !== scene.title) actions.updateScene(scene.id, { title });
            }}
            placeholder={t("scene.title")}
            disabled={locked}
            aria-label={t("scene.title")}
            style={{ fontFamily: font.family }}
            className="bidi mb-3 w-full border-0 bg-transparent text-right text-lg font-bold leading-snug text-neutral-900 placeholder:text-neutral-500 focus:outline-none disabled:opacity-60 sm:text-xl [html[data-theme='dark']_&]:text-ink [html[data-theme='dark']_&]:placeholder:text-muted"
          />
          <div className="h-px w-full bg-ink/10" aria-hidden="true" />
        </div>

        {/* Non-shifting subtle pen hint overlay */}
        {penOn && !inkHasInk ? (
          <div className="animate-fade-in pointer-events-none absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-accent/25 bg-surface/95 px-3 py-1 text-[10.5px] font-bold text-ink-soft shadow-sm">
            <PenLine className="h-3 w-3 shrink-0 text-accent" />
            <span className="truncate">
              {penTool === "pan"
                ? "اسحب بإصبع واحد للتمرير"
                : `${t("notebook.inkHint")} · مرّر بإصبعين`}
            </span>
          </div>
        ) : null}

        {/* Scrollable writing surface (single-finger pan-y when typing or panning) */}
        <div
          ref={scrollContainerRef}
          onClick={(event) => {
            if (locked || penOn) return;
            const textarea = event.currentTarget.querySelector("textarea");
            if (textarea && event.target !== textarea) {
              textarea.focus();
            }
          }}
          style={{
            touchAction:
              penOn && !locked && (penTool === "pen" || penTool === "eraser")
                ? "none"
                : "pan-y",
          }}
          className={cn(
            "relative flex min-h-0 min-w-0 w-full max-w-full flex-1 flex-col overflow-x-hidden overflow-y-auto",
            !(penOn && !locked && (penTool === "pen" || penTool === "eraser")) &&
              "touch-pan-y",
            settings.notebookRuledLines && "notebook-page",
          )}
        >
          <div
            style={{
              touchAction:
                penOn && !locked && (penTool === "pen" || penTool === "eraser")
                  ? "none"
                  : "pan-y",
            }}
            className="relative flex min-h-full min-w-0 w-full max-w-full flex-1 flex-col"
          >
            <AutoTextarea
              dir="auto"
              value={text}
              onChange={(event) => {
                textDirtyRef.current = true;
                setText(event.target.value);
              }}
              onBlur={(event) => {
                commitText(event.target.value);
              }}
              readOnly={locked || penOn}
              tabIndex={penOn ? -1 : undefined}
              placeholder={t("notebook.placeholder")}
              aria-label={t("scene.title")}
              style={{
                fontFamily: font.family,
                fontSize: fontSizePx,
                lineHeight: lineHeightPx,
                touchAction:
                  penOn && !locked && (penTool === "pen" || penTool === "eraser")
                    ? "none"
                    : "pan-y",
              }}
              className={cn(
                "notebook-text bidi block min-h-[54vh] w-full resize-none overflow-y-hidden touch-pan-y bg-transparent px-3 pb-24 pt-2.5 leading-[1.75] text-neutral-900 placeholder:text-neutral-500 focus:outline-none sm:px-6 [html[data-theme='dark']_&]:text-ink [html[data-theme='dark']_&]:placeholder:text-muted",
                (locked || penOn) && "opacity-95",
              )}
            />
            {inkMounted && !locked ? (
              <NotebookInkBoundary>
                <InkOverlay
                  active={penOn}
                  tool={penTool}
                  apiRef={inkApi}
                  scrollContainerRef={scrollContainerRef}
                  onInkChange={setInkHasInk}
                  className={!penOn ? "opacity-0" : undefined}
                />
              </NotebookInkBoundary>
            ) : null}
          </div>
        </div>
      </div>

      {notice ? (
        <p
          dir="auto"
          role="status"
          className="bidi mt-2 flex items-start gap-2 rounded-xl border border-ink/12 bg-[#fdf3d7] px-3 py-2 text-[11.5px] font-bold leading-relaxed text-ink"
        >
          <span className="min-w-0 flex-1">{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={t("common.close")}
            className="text-muted hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </p>
      ) : null}

      {proposals.length > 0 ? (
        <section className="mt-2 rounded-2xl border border-ink/12 bg-[#fdf8e7] p-3.5">
          <h2 className="text-[12px] font-bold text-ink">
            {t("notebook.suggestions")}
          </h2>
          <div className="mt-2 space-y-2">
            {proposals.map((proposal) => (
              <div
                key={proposal.id}
                className="rounded-xl border border-ink/12 bg-surface p-2.5"
              >
                <p dir="auto" className="bidi text-[12.5px] leading-relaxed">
                  {proposal.proposed_text}
                </p>
                <div className="mt-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => actions.resolveSceneProposal(proposal.id, "accepted")}
                    className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold text-paper"
                  >
                    <Check className="h-3 w-3" />
                    {t("common.accept")}
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.resolveSceneProposal(proposal.id, "rejected")}
                    className="rounded-full border border-ink/15 px-2.5 py-1 text-[11px] font-bold text-muted hover:text-ink"
                  >
                    {t("common.reject")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Docked floating bottom toolbar (Normal vs Pen mode) */}
      <div className="sticky bottom-0 z-20 mt-3 w-full max-w-full bg-gradient-to-t from-paper via-paper/95 to-transparent pt-3 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        {locked || saveState === "saving" ? (
          <p className="mb-1.5 px-1 text-[10.5px] font-medium text-muted">
            {locked ? t("notebook.locked") : t("notebook.saving")}
          </p>
        ) : null}

        <div className="w-full max-w-full rounded-2xl border border-line bg-surface/95 p-2 shadow-lg backdrop-blur-sm">
          {penOn ? (
            /* Pen mode: 2 clean, evenly spaced rows */
            <div key="pen-toolbar" className="animate-fade-up space-y-2">
              {/* Row 1: Active Tools (قلم | ممحاة | تحريك ↕️) */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPenTool("pen")}
                  aria-pressed={penTool === "pen"}
                  className={cn(
                    "inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-xs font-bold transition-colors [html[data-style='comic']_&]:rounded-[6px]",
                    penTool === "pen"
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-ink/20 bg-paper text-ink hover:bg-paper-2",
                  )}
                >
                  <PenLine className="h-3.5 w-3.5 shrink-0" />
                  <span>قلم</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPenTool("eraser")}
                  aria-pressed={penTool === "eraser"}
                  className={cn(
                    "inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-xs font-bold transition-colors [html[data-style='comic']_&]:rounded-[6px]",
                    penTool === "eraser"
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-ink/20 bg-paper text-ink hover:bg-paper-2",
                  )}
                >
                  <Eraser className="h-3.5 w-3.5 shrink-0" />
                  <span>ممحاة</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPenTool("pan")}
                  aria-pressed={penTool === "pan"}
                  className={cn(
                    "inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-xs font-bold transition-colors [html[data-style='comic']_&]:rounded-[6px]",
                    penTool === "pan"
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-ink/20 bg-paper text-ink hover:bg-paper-2",
                  )}
                >
                  <MoveVertical className="h-3.5 w-3.5 shrink-0" />
                  <span>تحريك ↕️</span>
                </button>
              </div>

              {/* Row 2: Actions (تراجع | مسح الكل | تحويل لنص | إغلاق) */}
              <div className="flex w-full items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    inkApi.current?.undo();
                    setInkHasInk(inkApi.current?.hasInk() ?? false);
                  }}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-ink/20 bg-paper px-2.5 text-[11.5px] font-bold text-ink transition-colors hover:bg-paper-2 [html[data-style='comic']_&]:rounded-[6px]"
                >
                  <Undo2 className="h-3.5 w-3.5 shrink-0" />
                  <span>تراجع</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    inkApi.current?.clear();
                    setInkHasInk(false);
                  }}
                  className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-ink/20 bg-paper px-2.5 text-[11.5px] font-bold text-muted transition-colors hover:text-ink [html[data-style='comic']_&]:rounded-[6px]"
                >
                  مسح الكل
                </button>

                <button
                  type="button"
                  onClick={convertInk}
                  disabled={inkBusy || !inkHasInk}
                  className="inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-3 text-[11.5px] font-bold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-45 [html[data-style='comic']_&]:rounded-[6px]"
                >
                  {inkBusy ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    {inkBusy ? "نحول…" : "تحويل لنص"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={exitPenMode}
                  className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-ink/25 bg-paper-2 px-2.5 text-[11.5px] font-bold text-ink transition-colors hover:bg-surface [html[data-style='comic']_&]:rounded-[6px]"
                >
                  إغلاق
                </button>
              </div>
            </div>
          ) : (
            /* Standard typing mode: clean single-row bar (Aa الخط | قلم | أكمل المشهد) */
            <div
              key="write-toolbar"
              className="animate-fade-up flex w-full max-w-full items-center gap-2"
            >
              <button
                type="button"
                onClick={() => {
                  setFontOpen((open) => !open);
                  setPenOn(false);
                }}
                aria-expanded={fontOpen}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12px] font-bold transition-colors [html[data-style='comic']_&]:rounded-[6px]",
                  fontOpen
                    ? "border-accent bg-accent text-accent-fg"
                    : "border-ink/20 bg-paper text-ink hover:bg-paper-2",
                )}
              >
                <span
                  className="text-[13px] font-bold leading-none"
                  style={{ fontFamily: font.family }}
                >
                  Aa
                </span>
                <span>{t("notebook.font")}</span>
              </button>

              <button
                type="button"
                onClick={enterPenMode}
                disabled={locked}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-ink/20 bg-paper px-3 text-[12px] font-bold text-ink transition-colors hover:bg-paper-2 disabled:opacity-50 [html[data-style='comic']_&]:rounded-[6px]"
              >
                <PenLine className="h-3.5 w-3.5 shrink-0" />
                <span>{t("notebook.pen")}</span>
              </button>

              <button
                type="button"
                onClick={continueScene}
                disabled={locked || continueBusy}
                className="inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-3.5 text-[12px] font-bold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-60 [html[data-style='comic']_&]:rounded-[6px]"
              >
                {continueBusy ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-gold-bright [html[data-theme='dark']_&]:text-accent-fg" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-gold-bright [html[data-theme='dark']_&]:text-accent-fg" />
                )}
                <span className="truncate">
                  {continueBusy ? t("notebook.continuing") : t("notebook.continue")}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Slide-up Bottom Sheet / Drawer for الدفتر والكتابة (0px when closed) */}
      {fontOpen ? (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="الدفتر والكتابة"
        >
          {/* Backdrop */}
          <div
            className="animate-fade-in fixed inset-0 bg-ink/45"
            onClick={() => setFontOpen(false)}
            aria-hidden="true"
          />

          {/* Sheet */}
          <div className="animate-drawer-up relative z-10 mx-auto max-h-[75vh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-3xl border-t border-ink/15 bg-surface px-4 pb-6 pt-3 shadow-[0_-12px_36px_-14px_rgba(20,20,24,0.35)]">
            <div
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink/20"
              aria-hidden="true"
            />

            <div className="mb-4 flex items-center justify-between border-b border-ink/10 pb-2.5">
              <h2 className="font-manga text-[19px] leading-tight text-ink">
                الدفتر والكتابة
              </h2>
              <button
                type="button"
                onClick={() => setFontOpen(false)}
                aria-label={t("common.close")}
                className="grid h-8 w-8 place-items-center rounded-full border border-ink/15 bg-paper text-ink hover:border-ink/35"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* 1. خط الدفتر */}
              <div>
                <p className="mb-2 text-[11.5px] font-bold text-muted">
                  خط الدفتر
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {FONTS.map((item) => {
                    const active = settings.notebookFont === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => update({ notebookFont: item.key })}
                        aria-pressed={active}
                        className={cn(
                          "min-w-0 rounded-xl border px-1.5 py-2 text-center",
                          active
                            ? "border-accent bg-accent text-accent-fg"
                            : "border-ink/15 bg-paper text-ink hover:border-ink/35",
                        )}
                      >
                        <span
                          className="block truncate text-[15px] font-bold leading-tight"
                          style={{ fontFamily: item.family }}
                        >
                          أبجد
                        </span>
                        <span
                          className={cn(
                            "mt-0.5 block truncate text-[10.5px] font-bold",
                            active ? "opacity-95" : "text-muted",
                          )}
                        >
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. حجم الخط */}
              <div>
                <p className="mb-2 text-[11.5px] font-bold text-muted">
                  حجم الخط
                </p>
                <div className="pill-group">
                  {FONT_SIZES.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => update({ notebookFontSize: item.key })}
                      aria-pressed={settings.notebookFontSize === item.key}
                      className="pill-item"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. تباعد الأسطر */}
              <div>
                <p className="mb-2 text-[11.5px] font-bold text-muted">
                  تباعد الأسطر
                </p>
                <div className="pill-group">
                  {LINE_SPACINGS.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => update({ notebookLineSpacing: item.key })}
                      aria-pressed={settings.notebookLineSpacing === item.key}
                      className="pill-item"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. خطوط مسطرة & 5. حفظ تلقائي */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between rounded-xl border border-ink/10 bg-paper px-3.5 py-2.5">
                  <span className="text-[13px] font-bold text-ink">
                    خطوط مسطرة
                  </span>
                  <button
                    type="button"
                    role="switch"
                    dir="ltr"
                    aria-checked={settings.notebookRuledLines}
                    aria-label="خطوط مسطرة"
                    onClick={() =>
                      update({
                        notebookRuledLines: !settings.notebookRuledLines,
                      })
                    }
                    className={cn(
                      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-ink/20",
                      settings.notebookRuledLines
                        ? "bg-accent"
                        : "bg-surface-3",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform",
                        settings.notebookRuledLines
                          ? "translate-x-6"
                          : "translate-x-1",
                      )}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-ink/10 bg-paper px-3.5 py-2.5">
                  <span className="text-[13px] font-bold text-ink">
                    حفظ تلقائي
                  </span>
                  <button
                    type="button"
                    role="switch"
                    dir="ltr"
                    aria-checked={settings.notebookAutosave}
                    aria-label="حفظ تلقائي"
                    onClick={() =>
                      update({ notebookAutosave: !settings.notebookAutosave })
                    }
                    className={cn(
                      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-ink/20",
                      settings.notebookAutosave ? "bg-accent" : "bg-surface-3",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform",
                        settings.notebookAutosave
                          ? "translate-x-6"
                          : "translate-x-1",
                      )}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    beautify();
                    setFontOpen(false);
                  }}
                  disabled={locked || !text.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-ink/15 bg-paper px-3.5 py-2.5 text-[12.5px] font-bold text-ink transition-colors hover:bg-paper-2 disabled:opacity-45"
                >
                  <Wand2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>تنسيق النص وعلامات الترقيم</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
