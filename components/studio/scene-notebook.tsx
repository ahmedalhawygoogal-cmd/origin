"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Check,
  Loader2,
  Lock,
  LockOpen,
  PenLine,
  Settings2,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import type { InkApi } from "@/components/studio/ink-overlay";
import { t } from "@/lib/i18n";
import { readSettings, useAppSettings } from "@/lib/settings";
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
  type SceneStatus,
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

type FontKey = "modern" | "literary" | "ruqaa" | "manga" | "plex";

const FONTS: {
  key: FontKey;
  label: Parameters<typeof t>[0];
  family: string;
  size: string;
}[] = [
  { key: "modern", label: "desk.font.modern", family: "var(--font-cairo)", size: "text-[17px]" },
  { key: "literary", label: "desk.font.literary", family: "var(--font-amiri)", size: "text-[20px]" },
  { key: "ruqaa", label: "desk.font.ruqaa", family: "var(--font-aref)", size: "text-[20px]" },
  { key: "manga", label: "desk.font.manga", family: "var(--font-lalezar)", size: "text-[19px]" },
  { key: "plex", label: "desk.font.plex", family: "var(--font-plex)", size: "text-[16px]" },
];

const FONT_STORAGE_KEY = "origin:script-font";
const FONT_EVENT = "origin:font-change";
const STATUSES: SceneStatus[] = ["beats", "draft", "script", "locked"];

function readFont(): FontKey {
  try {
    const saved = window.localStorage.getItem(FONT_STORAGE_KEY);
    if (FONTS.some((item) => item.key === saved)) return saved as FontKey;
    const fallback = readSettings().notebookFont;
    return FONTS.some((item) => item.key === fallback) ? (fallback as FontKey) : "modern";
  } catch {
    return "modern";
  }
}

/** The chosen font is external state (localStorage), read without an effect. */
function subscribeFont(onChange: () => void) {
  window.addEventListener(FONT_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(FONT_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * One ruled page. Typing saves straight into the scene's blocks: a line that
 * starts with `Name:` becomes dialogue, `(beat)` a parenthetical, everything
 * else narration. Pen mode draws transparent ink on the same lines and can
 * send that page to Gemini vision, which returns text into the same page.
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
  const { settings } = useAppSettings();
  const characters = useMemo(
    () => projectCharacters(db, project.id),
    [db, project.id],
  );
  const proposals = sceneProposals(db, scene.id);

  const [text, setText] = useState(() => serializeNotebook(scene.blocks, characters));
  const [title, setTitle] = useState(scene.title);
  const fontKey = useSyncExternalStore(
    subscribeFont,
    readFont,
    () => "modern" as FontKey,
  );
  const [penOn, setPenOn] = useState(false);
  const [inkHasInk, setInkHasInk] = useState(false);
  const [inkBusy, setInkBusy] = useState(false);
  const [continueBusy, setContinueBusy] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [fontOpen, setFontOpen] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [notice, setNotice] = useState<string | null>(null);

  const inkApi = useRef<InkApi | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const savedText = useRef(text);

  const font = FONTS.find((item) => item.key === fontKey) ?? FONTS[0];
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  // The page is keyed by scene id, so a new scene starts with fresh state.

  useEffect(() => {
    if (!settings.notebookAutosave) return;
    if (locked || text === savedText.current) return;
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      const blocks = buildBlocks(parseNotebook(text, characters), scene.blocks);
      if (!sameBlocks(blocks, scene.blocks)) {
        actions.replaceBlocks(scene.id, blocks);
      }
      savedText.current = text;
      setSaveState("saved");
    }, 650);
    return () => window.clearTimeout(timer);
  }, [actions, characters, locked, scene.blocks, scene.id, text, settings.notebookAutosave]);

  function chooseFont(next: FontKey) {
    setFontOpen(false);
    try {
      window.localStorage.setItem(FONT_STORAGE_KEY, next);
      window.dispatchEvent(new Event(FONT_EVENT));
    } catch {
      // Private mode: the page still previews the font now.
    }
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
      setContinueBusy(false);
      abortRef.current = null;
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
      setPenOn(false);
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

  const lineHeightPx =
    settings.notebookLineSpacing === "compact" ? "28px" : "34px";
  const fontSizePx =
    settings.notebookFontSize === "small"
      ? "15px"
      : settings.notebookFontSize === "large"
        ? "20px"
        : "17px";

  return (
    <div className="space-y-3" dir="rtl">
      {/* Open ruled paper: full-bleed on mobile, gentle rounded sheet on sm+. */}
      <div
        className={cn(
          "-mx-3 overflow-hidden border-y border-ink/12 sm:mx-0 sm:rounded-2xl sm:border",
          settings.notebookRuledLines ? "notebook-page" : "bg-surface",
        )}
        style={{
          ["--notebook-line-height" as string]: lineHeightPx,
        }}
      >
        {/* Top paper bar: right-aligned bold editable title, options & word count on the left. */}
        <div className="flex items-center gap-2 border-b border-ink/10 bg-surface/75 px-3 py-2.5 backdrop-blur-[1px] sm:px-6">
          <input
            dir="auto"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => {
              if (title !== scene.title) actions.updateScene(scene.id, { title });
            }}
            placeholder={t("scene.title")}
            disabled={locked}
            aria-label={t("scene.title")}
            className="bidi min-w-0 flex-1 border-0 bg-transparent text-start font-manga text-[20px] font-bold leading-snug text-ink placeholder:text-muted/50 focus:outline-none disabled:opacity-60 sm:text-[22px]"
          />

          <div className="flex shrink-0 items-center gap-2">
            <span className="whitespace-nowrap text-[10.5px] font-bold text-muted tabular-nums">
              {t("notebook.ticks", { count: words })}
            </span>
            <button
              type="button"
              onClick={() => setOptionsOpen((open) => !open)}
              aria-expanded={optionsOpen}
              className={cn(
                "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors",
                optionsOpen
                  ? "border-ink bg-ink text-paper"
                  : "border-ink/15 bg-surface text-ink-soft hover:border-ink/40 hover:text-ink",
              )}
            >
              <Settings2 className="h-3 w-3 shrink-0" />
              <span>{t("notebook.options")}</span>
            </button>
          </div>
        </div>

        {optionsOpen ? (
          <div className="animate-fade-up border-b border-ink/10 bg-paper-2/60 p-3.5 sm:px-6">
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">
              {t("notebook.status")}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => actions.updateScene(scene.id, { status })}
                  aria-pressed={scene.status === status}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[11.5px] font-bold transition-colors",
                    scene.status === status
                      ? "border-ink bg-ink text-paper"
                      : "border-ink/15 bg-surface text-muted hover:border-ink/40 hover:text-ink",
                  )}
                >
                  {t(`script.status.${status}`)}
                </button>
              ))}
            </div>

            <label className="mt-3 block">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-muted">
                {t("notebook.summary")}
              </span>
              <AutoTextarea
                dir="auto"
                defaultValue={scene.summary}
                rows={2}
                onBlur={(event) =>
                  actions.updateScene(scene.id, { summary: event.target.value })
                }
                placeholder={t("notebook.summaryPlaceholder")}
                disabled={locked}
                className="bidi mt-1 w-full resize-none rounded-xl border border-ink/12 bg-surface px-3 py-2 text-[12.5px] leading-relaxed focus:border-ink/40 focus:outline-none disabled:opacity-60"
              />
            </label>

            <button
              type="button"
              onClick={() =>
                actions.updateScene(scene.id, {
                  status: locked ? "draft" : "locked",
                })
              }
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-surface px-3 py-1 text-[11.5px] font-bold text-ink-soft hover:border-ink/40"
            >
              {locked ? (
                <LockOpen className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              {locked ? t("notebook.unlock") : t("notebook.lock")}
            </button>
          </div>
        ) : null}

        {/* Writing surface + optional pen ink layer */}
        <div className="relative">
          <AutoTextarea
            dir="auto"
            value={text}
            onChange={(event) => setText(event.target.value)}
            readOnly={locked || penOn}
            placeholder={t("notebook.placeholder")}
            aria-label={t("scene.title")}
            style={{
              fontFamily: font.family,
              fontSize: fontSizePx,
              lineHeight: lineHeightPx,
            }}
            className={cn(
              "notebook-text bidi block min-h-[50dvh] w-full resize-none px-4 pb-12 pt-3.5 text-ink placeholder:text-muted/45 focus:outline-none sm:px-7",
              (locked || penOn) && "opacity-95",
            )}
          />
          {penOn && !locked ? (
            <NotebookInkBoundary>
              <InkOverlay active apiRef={inkApi} onInkChange={setInkHasInk} />
            </NotebookInkBoundary>
          ) : null}
          {penOn ? (
            <p className="pointer-events-none absolute inset-x-0 top-2 text-center text-[10.5px] font-bold text-muted/75">
              {t("notebook.inkHint")}
            </p>
          ) : null}
        </div>
      </div>

      {notice ? (
        <p
          dir="auto"
          role="status"
          className="bidi flex items-start gap-2 rounded-xl border border-ink/12 bg-[#fdf3d7] px-3 py-2 text-[11.5px] font-bold leading-relaxed text-ink"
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

      {/* Slim single-row bottom toolbar */}
      <div className="relative">
        {fontOpen ? (
          <div className="animate-fade-up absolute inset-x-0 bottom-full z-20 mb-2 rounded-2xl border border-ink/12 bg-surface p-2 shadow-[0_12px_40px_-20px_rgba(20,20,24,0.55)]">
            <p className="px-1.5 pb-1 text-[10.5px] font-bold text-muted">
              {t("notebook.font")}
            </p>
            <div className="grid grid-cols-2 gap-1 sm:grid-cols-5">
              {FONTS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => chooseFont(item.key)}
                  aria-pressed={fontKey === item.key}
                  className={cn(
                    "min-w-0 rounded-lg border px-2 py-1.5 text-center transition-colors",
                    fontKey === item.key
                      ? "border-ink bg-paper-2"
                      : "border-transparent hover:border-ink/20",
                  )}
                >
                  <span
                    className="block truncate text-[16px] leading-tight text-ink"
                    style={{ fontFamily: item.family }}
                  >
                    أبجد هوّز
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-muted">
                    {t(item.label)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {penOn ? (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-ink/15 px-2.5 py-1 text-[11px] font-bold text-ink-soft">
              <PenLine className="h-3 w-3" />
              {t("notebook.penOn")}
            </span>
            <button
              type="button"
              onClick={() => {
                inkApi.current?.undo();
                setInkHasInk(inkApi.current?.hasInk() ?? false);
              }}
              className="rounded-full border border-ink/15 px-2.5 py-1 text-[11px] font-bold text-muted hover:text-ink"
            >
              {t("notebook.inkUndo")}
            </button>
            <button
              type="button"
              onClick={() => {
                inkApi.current?.clear();
                setInkHasInk(false);
              }}
              className="rounded-full border border-ink/15 px-2.5 py-1 text-[11px] font-bold text-muted hover:text-ink"
            >
              {t("notebook.inkClear")}
            </button>
            <button
              type="button"
              onClick={convertInk}
              disabled={inkBusy || !inkHasInk}
              className="ms-auto inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-[11px] font-bold text-paper disabled:opacity-40"
            >
              {inkBusy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Wand2 className="h-3 w-3" />
              )}
              {inkBusy ? t("notebook.converting") : t("notebook.convertInk")}
            </button>
          </div>
        ) : null}

        <div className="flex items-center gap-1.5 rounded-full border border-ink/12 bg-surface p-1 shadow-[0_2px_10px_-6px_rgba(20,20,24,0.28)]">
          <button
            type="button"
            onClick={continueScene}
            disabled={locked || continueBusy}
            className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-3 py-2 text-[11.5px] font-bold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {continueBusy ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">
              {continueBusy ? t("notebook.continuing") : t("notebook.continue")}
            </span>
          </button>

          <button
            type="button"
            onClick={beautify}
            disabled={locked || !text.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-ink/12 px-2.5 py-2 text-[11px] font-bold text-ink transition-colors hover:bg-paper-2 disabled:opacity-50"
          >
            <Wand2 className="h-3 w-3 shrink-0" />
            <span>{t("notebook.format")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFontOpen((open) => !open);
              setPenOn(false);
            }}
            aria-expanded={fontOpen}
            className={cn(
              "inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-2 text-[11px] font-bold transition-colors",
              fontOpen
                ? "border-ink bg-paper-2 text-ink"
                : "border-ink/12 text-ink hover:bg-paper-2",
            )}
          >
            <span
              className="text-[12.5px] font-bold leading-none"
              style={{ fontFamily: font.family }}
            >
              Aa
            </span>
            <span>{t("notebook.font")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPenOn((on) => !on);
              setFontOpen(false);
            }}
            aria-pressed={penOn}
            disabled={locked}
            className={cn(
              "inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-2 text-[11px] font-bold transition-colors disabled:opacity-50",
              penOn
                ? "border-ink bg-ink text-paper"
                : "border-ink/12 text-ink hover:bg-paper-2",
            )}
          >
            <PenLine className="h-3 w-3 shrink-0" />
            <span>{t("notebook.pen")}</span>
          </button>
        </div>

        <p className="mt-1.5 h-4 px-1 text-[10.5px] text-muted">
          {locked
            ? t("notebook.locked")
            : saveState === "saving"
              ? t("notebook.saving")
              : saveState === "saved"
                ? t("notebook.saved")
                : ""}
        </p>
      </div>

      {proposals.length > 0 ? (
        <section className="rounded-2xl border border-ink/12 bg-[#fdf8e7] p-3.5">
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
    </div>
  );
}
