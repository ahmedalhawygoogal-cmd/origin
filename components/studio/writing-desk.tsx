"use client";

import dynamic from "next/dynamic";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Baseline, Keyboard, PenLine, Sparkles, Wand2 } from "lucide-react";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { beautifyScriptText } from "@/lib/text/beautify";
import { t } from "@/lib/i18n";
import {
  BLOCK_TYPES,
  useStudio,
  type BlockType,
  type Scene,
} from "@/lib/data";
import { cn } from "@/lib/utils";

/* The ink canvas, its pointer handling and the smoothing math only load when
   the writer opens pen mode. */
const InkPad = dynamic(
  () => import("@/components/studio/ink-pad").then((mod) => mod.InkPad),
  {
    ssr: false,
    loading: () => (
      <div className="screentone-soft h-[240px] w-full animate-pulse-soft border-2 border-ink bg-paper sm:h-[300px]" />
    ),
  },
);

type Mode = "keyboard" | "pen";
type FontKey = "modern" | "literary" | "ruqaa" | "manga" | "plex";

/* The five script styles. Each one is a real loaded Arabic family, so the
   preview and the editor always match. */
const FONTS: {
  key: FontKey;
  label: Parameters<typeof t>[0];
  family: string;
  className: string;
  size: string;
}[] = [
  {
    key: "modern",
    label: "desk.font.modern",
    family: "var(--font-cairo)",
    className: "font-[family-name:var(--font-cairo)]",
    size: "text-[15px]",
  },
  {
    key: "literary",
    label: "desk.font.literary",
    family: "var(--font-amiri)",
    className: "font-[family-name:var(--font-amiri)]",
    size: "text-[18px]",
  },
  {
    key: "ruqaa",
    label: "desk.font.ruqaa",
    family: "var(--font-aref)",
    className: "font-[family-name:var(--font-aref)]",
    size: "text-[18px]",
  },
  {
    key: "manga",
    label: "desk.font.manga",
    family: "var(--font-lalezar)",
    className: "font-[family-name:var(--font-lalezar)]",
    size: "text-[18px]",
  },
  {
    key: "plex",
    label: "desk.font.plex",
    family: "var(--font-plex)",
    className: "font-[family-name:var(--font-plex)]",
    size: "text-[14.5px]",
  },
];

const FONT_STORAGE_KEY = "origin:script-font";
const FONT_EVENT = "origin:font-change";

/** The chosen font is external state (localStorage), read without an effect. */
function subscribeFont(onChange: () => void) {
  window.addEventListener(FONT_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(FONT_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readFont(): FontKey {
  try {
    const saved = window.localStorage.getItem(FONT_STORAGE_KEY);
    return FONTS.some((item) => item.key === saved) ? (saved as FontKey) : "modern";
  } catch {
    return "modern";
  }
}

const blockLabel: Record<BlockType, Parameters<typeof t>[0]> = {
  action: "scene.block.action",
  dialogue: "scene.block.dialogue",
  parenthetical: "scene.block.parenthetical",
  transition: "scene.block.transition",
};

export function WritingDesk({ scene, locked }: { scene: Scene; locked: boolean }) {
  const { actions } = useStudio();
  const [mode, setMode] = useState<Mode>("keyboard");
  const fontKey = useSyncExternalStore(
    subscribeFont,
    readFont,
    () => "modern" as FontKey,
  );
  const [draft, setDraft] = useState("");
  const [target, setTarget] = useState<string>("new");
  const [newType, setNewType] = useState<BlockType>("action");
  const [notice, setNotice] = useState<string | null>(null);

  const font = useMemo(
    () => FONTS.find((item) => item.key === fontKey) ?? FONTS[0],
    [fontKey],
  );

  // The chosen font follows the writer across scenes and reloads.
  function chooseFont(next: FontKey) {
    try {
      window.localStorage.setItem(FONT_STORAGE_KEY, next);
      window.dispatchEvent(new Event(FONT_EVENT));
    } catch {
      // Private mode: the picker still previews in this session.
    }
  }

  const targetBlock = scene.blocks.find((block) => block.id === target);
  const wordCount = draft.trim() ? draft.trim().split(/\s+/).length : 0;

  function beautify() {
    if (!draft.trim()) return;
    setDraft(beautifyScriptText(draft));
    setNotice(t("desk.beautified"));
  }

  function commit() {
    if (locked) {
      setNotice(t("desk.locked"));
      return;
    }
    const text = draft.trim();
    if (!text) return;

    if (targetBlock) {
      actions.updateBlock(scene.id, targetBlock.id, text);
      setNotice(t("desk.updated"));
    } else {
      const id = actions.addBlock(scene.id, newType);
      actions.updateBlock(scene.id, id, text);
      setNotice(t("desk.inserted"));
    }
    setDraft("");
    setTarget("new");
  }

  return (
    <section className="manga-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-paper-2 px-3.5 py-2.5 sm:px-4">
        <div className="min-w-0">
          <h2 className="font-manga text-[16px] leading-tight">
            {t("desk.title")}
          </h2>
          <p className="mt-0.5 text-[11px] leading-snug text-muted">
            {t("desk.subtitle")}
          </p>
        </div>
        <div
          className="flex shrink-0 border-2 border-ink bg-surface"
          role="group"
          aria-label={t("desk.mode")}
        >
          {(
            [
              ["keyboard", Keyboard, "desk.mode.keyboard"],
              ["pen", PenLine, "desk.mode.pen"],
            ] as const
          ).map(([value, Icon, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              aria-pressed={mode === value}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-bold transition-colors",
                mode === value
                  ? "bg-accent text-accent-fg"
                  : "text-ink-soft hover:bg-paper-2",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t(label)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 p-3.5 sm:p-4">
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-bold text-ink-soft">
            <Baseline className="h-3.5 w-3.5 text-accent-2" />
            {t("desk.font")}
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {FONTS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => chooseFont(item.key)}
                aria-pressed={fontKey === item.key}
                className={cn(
                  "min-w-0 border-2 px-2 py-1.5 text-center transition-all",
                  fontKey === item.key
                    ? "border-ink bg-surface shadow-[2px_2px_0_var(--ink)]"
                    : "border-ink/30 bg-surface/60 text-muted hover:border-ink",
                )}
              >
                <span
                  className={cn("block truncate leading-tight text-ink", item.className)}
                  style={{ fontFamily: item.family }}
                >
                  أبجد هوّز
                </span>
                <span className="mt-0.5 block truncate text-[10px] font-bold text-muted">
                  {t(item.label)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {mode === "keyboard" ? (
          <>
            <div className="border-2 border-ink bg-surface">
              <AutoTextarea
                dir="auto"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    commit();
                  }
                }}
                rows={6}
                placeholder={t("desk.placeholder")}
                disabled={locked}
                style={{ fontFamily: font.family }}
                className={cn(
                  "bidi block max-h-[45dvh] min-h-[132px] w-full bg-transparent px-3.5 py-3 leading-[1.95] text-ink placeholder:text-muted/50 focus:outline-none disabled:opacity-60",
                  font.size,
                )}
                aria-label={t("desk.placeholder")}
              />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink/20 px-3 py-1.5 text-[10.5px] text-muted">
                <span>{t("desk.charCount", { count: draft.length })}</span>
                <span>· {t("scene.wordTarget", { count: wordCount })}</span>
                <span className="ms-auto hidden sm:inline">
                  Ctrl/⌘ + Enter
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={beautify}
                disabled={!draft.trim()}
              >
                <Wand2 className="h-3.5 w-3.5" />
                {t("desk.beautify")}
              </Button>
              <span className="hidden min-w-0 flex-1 text-[10.5px] leading-snug text-muted sm:block">
                {t("desk.beautifyHint")}
              </span>

              <select
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                disabled={locked}
                aria-label={t("desk.target")}
                className="h-8 max-w-[190px] rounded-[2px] border-2 border-ink bg-surface px-2 text-[11.5px] font-bold text-ink"
              >
                <option value="new">{t("desk.target.new")}</option>
                {scene.blocks.map((block, index) => (
                  <option key={block.id} value={block.id}>
                    #{String(index + 1).padStart(2, "0")} ·{" "}
                    {block.text.trim().slice(0, 24) || t(blockLabel[block.type])}
                  </option>
                ))}
              </select>

              {!targetBlock ? (
                <select
                  value={newType}
                  onChange={(event) => setNewType(event.target.value as BlockType)}
                  disabled={locked}
                  aria-label={t("scene.addBlock")}
                  className="h-8 rounded-[2px] border-2 border-ink bg-surface px-2 text-[11.5px] font-bold text-ink"
                >
                  {BLOCK_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t(blockLabel[type])}
                    </option>
                  ))}
                </select>
              ) : null}

              <Button
                size="sm"
                variant="secondary"
                onClick={commit}
                disabled={locked || !draft.trim()}
              >
                {targetBlock ? t("desk.update") : t("desk.insert")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-[11px] leading-snug text-muted">
              {t("desk.penHint")}
            </p>
            <InkPad
              storageKey={`origin:ink:${scene.id}`}
              onSmooth={() => setNotice(t("desk.penSmoothed"))}
            />
            <div className="flex flex-wrap items-center gap-2 border-t-2 border-ink/15 pt-2">
              <Badge tone="info">
                <Sparkles className="h-3 w-3" />
                {t("desk.penSmooth")}
              </Badge>
              <span className="min-w-0 text-[10.5px] leading-snug text-muted">
                {t("desk.penSmoothed")}
              </span>
            </div>
          </>
        )}

        {notice ? (
          <div
            role="status"
            className="flex items-start gap-2 border-2 border-ink bg-[#fdf3d7] px-3 py-2 text-[11.5px] font-bold leading-relaxed text-ink shadow-[2px_2px_0_var(--ink)]"
          >
            <p dir="auto" className="bidi min-w-0 flex-1">
              {notice}
            </p>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={t("common.close")}
              className="grid h-5 w-5 shrink-0 place-items-center border border-ink text-ink hover:bg-surface"
            >
              ✕
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
