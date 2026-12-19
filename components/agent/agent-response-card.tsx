"use client";

import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import type { AgentMode } from "@/lib/ai/agent/types";
import { getAgentModeOption } from "@/components/agent/agent-labels";
import { MarkdownRenderer } from "@/components/agent/markdown-renderer";
import {
  AgentLayoutBlocks,
  extractReadableText,
  hasOriginLayout,
  parseSegments,
} from "@/components/agent/agent-layout-blocks";
import { cn } from "@/lib/utils";

type TemplateMode = Exclude<AgentMode, "free">;

interface ParsedSection {
  heading: string;
  body: string;
}

interface ParsedResponse {
  intro: string;
  sections: ParsedSection[];
}

const SECTION_PATTERNS: Partial<Record<AgentMode, RegExp>> = {
  gap_detector: /^(?:🔴|🟡|🟢)/u,
  opponent_move: /^(?:♟|🪤|⚡)/u,
  what_if: /^المسار\s+[أبج]/u,
  reader_lens: /^(?:⚡|⏱|💬|✂)/u,
  manga_director: /^(?:Panel|اللوحة|الپانل|بانل)\s*\d+/iu,
};

const TEMPLATE_HEADER: Record<
  TemplateMode,
  {
    title: string;
    headerClass: string;
    shellClass: string;
    iconTile: string;
    titleClass: string;
    copyTone: "onDark" | "light";
  }
> = {
  gap_detector: {
    title: "تقرير كشف الثغرات",
    headerClass:
      "border-b border-[#B91C1C]/15 bg-[#FEF2F2]/70 [html[data-theme='dark']_&]:border-[#F87171]/20 [html[data-theme='dark']_&]:bg-[#B91C1C]/10",
    shellClass: "border-[#B91C1C]/20",
    iconTile:
      "bg-[#B91C1C]/10 text-[#B91C1C] [html[data-theme='dark']_&]:bg-[#F87171]/15 [html[data-theme='dark']_&]:text-[#FCA5A5]",
    titleClass: "text-[#7F1D1D] [html[data-theme='dark']_&]:text-[#FECACA]",
    copyTone: "light",
  },
  opponent_move: {
    title: "تحليل خطوة الخصم",
    headerClass:
      "border-b border-[#4338CA]/15 bg-[#EEF2FF]/75 [html[data-theme='dark']_&]:border-[#818CF8]/20 [html[data-theme='dark']_&]:bg-[#4338CA]/15",
    shellClass: "border-[#4338CA]/20",
    iconTile:
      "bg-[#4338CA]/10 text-[#4338CA] [html[data-theme='dark']_&]:bg-[#818CF8]/15 [html[data-theme='dark']_&]:text-[#C7D2FE]",
    titleClass: "text-[#312E81] [html[data-theme='dark']_&]:text-[#C7D2FE]",
    copyTone: "light",
  },
  what_if: {
    title: "مسارات ماذا لو؟",
    headerClass:
      "border-b border-[#0D9488]/15 bg-[#F0FDFA]/80 [html[data-theme='dark']_&]:border-[#2DD4BF]/20 [html[data-theme='dark']_&]:bg-[#0D9488]/12",
    shellClass: "border-[#0D9488]/20",
    iconTile:
      "bg-[#0D9488]/10 text-[#0F766E] [html[data-theme='dark']_&]:bg-[#2DD4BF]/15 [html[data-theme='dark']_&]:text-[#5EEAD4]",
    titleClass: "text-[#115E59] [html[data-theme='dark']_&]:text-[#5EEAD4]",
    copyTone: "light",
  },
  reader_lens: {
    title: "تقييم القارئ",
    headerClass:
      "border-b border-[#2563EB]/15 bg-[#EFF6FF]/80 [html[data-theme='dark']_&]:border-[#60A5FA]/20 [html[data-theme='dark']_&]:bg-[#2563EB]/12",
    shellClass: "border-[#2563EB]/20",
    iconTile:
      "bg-[#2563EB]/10 text-[#1D4ED8] [html[data-theme='dark']_&]:bg-[#60A5FA]/15 [html[data-theme='dark']_&]:text-[#93C5FD]",
    titleClass: "text-[#1E3A8A] [html[data-theme='dark']_&]:text-[#93C5FD]",
    copyTone: "light",
  },
  manga_director: {
    title: "تقطيع بانلز المانجا",
    headerClass:
      "border-b border-[#1C1B18] bg-[#1C1B18] text-[#FAF6EE] [html[data-theme='dark']_&]:border-ink/55 [html[data-theme='dark']_&]:bg-ink [html[data-theme='dark']_&]:text-paper",
    shellClass: "border-[#1C1B18]/30 [html[data-theme='dark']_&]:border-ink/40",
    iconTile: "bg-white/10 text-[#F2C374]",
    titleClass: "text-[#FAF6EE] [html[data-theme='dark']_&]:text-paper",
    copyTone: "onDark",
  },
};

function cleanHeadingLine(line: string): string {
  return line
    .trim()
    .replace(/^#{1,6}\s*/u, "")
    .replace(/^[-•]\s+/u, "")
    .replace(/^[*_]+/u, "")
    .replace(/[*_]+$/u, "")
    .trim();
}

function parseSections(mode: AgentMode, content: string): ParsedResponse {
  const pattern = SECTION_PATTERNS[mode];
  if (!pattern) return { intro: content.trim(), sections: [] };

  const introLines: string[] = [];
  const sections: ParsedSection[] = [];
  let current: { heading: string; lines: string[] } | null = null;

  for (const line of content.split("\n")) {
    const candidate = cleanHeadingLine(line);
    if (candidate && pattern.test(candidate)) {
      if (current) {
        sections.push({ heading: current.heading, body: current.lines.join("\n").trim() });
      }
      current = { heading: candidate, lines: [] };
    } else if (current) {
      current.lines.push(line);
    } else {
      introLines.push(line);
    }
  }

  if (current) {
    sections.push({ heading: current.heading, body: current.lines.join("\n").trim() });
  }

  return { intro: introLines.join("\n").trim(), sections };
}

export function inferAgentModeFromContent(content: string): AgentMode {
  if (/^\s*(?:#{1,6}\s*)?(?:\*\*)?\s*🔴\s*ثغرات/um.test(content)) return "gap_detector";
  if (/^\s*(?:#{1,6}\s*)?(?:\*\*)?\s*♟/um.test(content)) return "opponent_move";
  if (/^\s*(?:#{1,6}\s*)?(?:\*\*)?\s*المسار\s+أ/mu.test(content)) return "what_if";
  if (/^\s*(?:#{1,6}\s*)?(?:\*\*)?\s*⚡\s*قوة الجذب/mu.test(content)) return "reader_lens";
  if (/^\s*(?:#{1,6}\s*)?(?:\*\*)?\s*Panel\s*1\b/im.test(content)) return "manga_director";
  return "free";
}

const COPY_TONE_CLASS: Record<"onDark" | "light", string> = {
  onDark: "border-white/20 bg-white/10 text-[#FAF6EE] hover:bg-white/20",
  light:
    "border-[#1C1B18]/12 bg-white/80 text-[#5A5449] hover:bg-white [html[data-theme='dark']_&]:border-ink/25 [html[data-theme='dark']_&]:bg-surface-2 [html[data-theme='dark']_&]:text-ink-soft [html[data-theme='dark']_&]:hover:bg-paper-2",
};

function CopyReplyButton({
  text,
  tone,
}: {
  text: string;
  tone: "onDark" | "light";
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      if (!mountedRef.current) return;
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (mountedRef.current) setCopied(false);
      }, 1800);
    } catch {
      if (mountedRef.current) setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={copied ? "تم النسخ" : "نسخ الرد"}
      className={cn(
        "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold transition-all active:scale-[0.97]",
        COPY_TONE_CLASS[tone],
      )}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D] [html[data-theme='dark']_&]:text-[#86EFAC]" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0" />
      )}
      <span>{copied ? "تم النسخ" : "نسخ"}</span>
    </button>
  );
}

function SectionBody({
  body,
  trailing,
}: {
  body: string;
  trailing?: ReactNode;
}) {
  if (!body && !trailing) return null;
  return (
    <div dir="auto" className="mt-1.5 break-words text-[13.2px] leading-[1.85] text-[#2B2822] [html[data-theme='dark']_&]:text-ink-soft">
      {body ? <MarkdownRenderer content={body} trailing={trailing} /> : trailing}
    </div>
  );
}

function gapToneClass(heading: string): string {
  if (heading.includes("🔴")) {
    return "border-[#DC2626]/18 border-s-[#DC2626] bg-[#FEF2F2]/55 [html[data-theme='dark']_&]:border-[#F87171]/20 [html[data-theme='dark']_&]:border-s-[#F87171] [html[data-theme='dark']_&]:bg-[#B91C1C]/12";
  }
  if (heading.includes("🟡")) {
    return "border-[#D97706]/20 border-s-[#D97706] bg-[#FFFBEB]/70 [html[data-theme='dark']_&]:border-[#FBBF24]/20 [html[data-theme='dark']_&]:border-s-[#FBBF24] [html[data-theme='dark']_&]:bg-[#D97706]/12";
  }
  return "border-[#16A34A]/20 border-s-[#16A34A] bg-[#F0FDF4]/70 [html[data-theme='dark']_&]:border-[#4ADE80]/20 [html[data-theme='dark']_&]:border-s-[#4ADE80] [html[data-theme='dark']_&]:bg-[#15803D]/12";
}

function renderSection(
  mode: TemplateMode,
  section: ParsedSection,
  index: number,
  total: number,
  trailing?: ReactNode,
) {
  const key = `${mode}-${index}`;

  switch (mode) {
    case "gap_detector":
      return (
        <div
          key={key}
          className={cn(
            "rounded-xl border border-s-[3px] px-3.5 py-3",
            gapToneClass(section.heading),
          )}
        >
          <p
            dir="auto"
            className="bidi text-[13px] font-bold leading-snug text-[#1C1B18] [html[data-theme='dark']_&]:text-ink"
          >
            {section.heading}
          </p>
          <SectionBody body={section.body} trailing={trailing} />
        </div>
      );

    case "opponent_move":
      return (
        <div
          key={key}
          className={cn(
            "rounded-xl border px-3.5 py-3",
            index === 1
              ? "border-[#4338CA]/30 bg-[#EEF2FF]/80 [html[data-theme='dark']_&]:border-[#818CF8]/30 [html[data-theme='dark']_&]:bg-[#4338CA]/18"
              : "border-[#4338CA]/15 bg-[#F7F8FF]/70 [html[data-theme='dark']_&]:border-[#818CF8]/20 [html[data-theme='dark']_&]:bg-[#4338CA]/10",
          )}
        >
          <div className="flex items-start gap-2">
            <span className="mt-[0.5em] h-1.5 w-1.5 shrink-0 rounded-full bg-[#4338CA] [html[data-theme='dark']_&]:bg-[#A5B4FC]" />
            <p
              dir="auto"
              className="bidi min-w-0 text-[13px] font-bold leading-snug text-[#312E81] [html[data-theme='dark']_&]:text-[#C7D2FE]"
            >
              {section.heading}
            </p>
          </div>
          <SectionBody body={section.body} trailing={trailing} />
        </div>
      );

    case "what_if": {
      const letter = section.heading.match(/[أبج]/u)?.[0] ?? `${index + 1}`;
      return (
        <div
          key={key}
          className="relative rounded-xl border border-[#0D9488]/20 bg-[#F0FDFA]/70 px-3.5 py-3 ps-11 [html[data-theme='dark']_&]:border-[#2DD4BF]/20 [html[data-theme='dark']_&]:bg-[#0D9488]/12"
        >
          <span className="absolute start-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-gradient-to-b from-[#2DD4BF] to-[#0D9488] text-[11px] font-bold text-white shadow-[0_1px_4px_rgba(13,148,136,0.28)]">
            {letter}
          </span>
          <p
            dir="auto"
            className="bidi text-[13px] font-bold leading-snug text-[#115E59] [html[data-theme='dark']_&]:text-[#5EEAD4]"
          >
            {section.heading}
          </p>
          <SectionBody body={section.body} trailing={trailing} />
        </div>
      );
    }

    case "reader_lens":
      return (
        <div
          key={key}
          className={cn(
            "rounded-xl border border-[#2563EB]/15 bg-[#F5F9FF]/75 px-3.5 py-3 [html[data-theme='dark']_&]:border-[#60A5FA]/20 [html[data-theme='dark']_&]:bg-[#2563EB]/12",

          )}
        >
          <p
            dir="auto"
            className="bidi text-[13px] font-bold leading-snug text-[#1E3A8A] [html[data-theme='dark']_&]:text-[#93C5FD]"
          >
            {section.heading}
          </p>
          <SectionBody body={section.body} trailing={trailing} />
        </div>
      );

    case "manga_director":
      return (
        <div
          key={key}
          className="overflow-hidden rounded-lg border border-[#1C1B18]/80 bg-white shadow-[2px_2px_0_0_rgba(28,27,24,0.78)] [html[data-theme='dark']_&]:border-ink/55 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:shadow-[2px_2px_0_0_rgba(242,195,116,0.22)]"
        >
          <div className="border-b border-[#1C1B18] bg-[#1C1B18] px-3 py-1.5 [html[data-theme='dark']_&]:border-ink/55 [html[data-theme='dark']_&]:bg-ink">
            <span
              dir="auto"
              className="bidi break-words font-manga text-[12px] font-bold tracking-wide text-white [html[data-theme='dark']_&]:text-paper"
            >
              {section.heading}
            </span>
          </div>
          <div className="px-3.5 py-2.5">
            <SectionBody body={section.body} trailing={trailing} />
          </div>
        </div>
      );
  }
}

export const AgentResponseCard = memo(function AgentResponseCard({
  content,
  mode,
  streaming,
}: {
  content: string;
  mode: AgentMode;
  streaming?: boolean;
}) {
  const cursor = streaming ? (
    <span aria-hidden="true" className="agent-stream-cursor" />
  ) : null;

  if (hasOriginLayout(content)) {
    const copyText = extractReadableText(content) || content;
    const segments = parseSegments(content, Boolean(streaming));
    return (
      <div className="agent-msg-enter min-w-0 max-w-[95%] self-end rounded-2xl rounded-se-md border border-[#1C1B18]/10 bg-white px-4 py-3 text-[#1C1B18] shadow-[0_3px_14px_rgba(28,27,24,0.06)] sm:max-w-[86%] [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-[#7A6B54] [html[data-theme='dark']_&]:text-muted">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#F5E6C4] text-[#B57F24] [html[data-theme='dark']_&]:bg-[#C58B2A]/20 [html[data-theme='dark']_&]:text-[#F2C374]">
              <Sparkles className="h-3 w-3" />
            </span>
            الوكيل الإبداعي
          </span>
          <CopyReplyButton text={copyText} tone="light" />
        </div>
        <div dir="auto" className="bidi break-words space-y-3 text-[14px] leading-relaxed text-[#25231F] [html[data-theme='dark']_&]:text-ink">
          {segments.map((seg, idx) =>
            seg.type === "text" ? (
              seg.value?.trim() ? (
                <MarkdownRenderer
                  key={idx}
                  content={seg.value}
                  trailing={streaming && idx === segments.length - 1 ? cursor : null}
                />
              ) : null
            ) : (
              <AgentLayoutBlocks key={idx} blocks={seg.blocks ?? []} />
            ),
          )}
          {streaming && (segments.length === 0 || segments[segments.length - 1]?.type === "layout") ? cursor : null}
        </div>
      </div>
    );
  }

  if (mode === "free") {
    return (
      <div className="agent-msg-enter min-w-0 max-w-[95%] self-end rounded-2xl rounded-se-md border border-[#1C1B18]/10 bg-white px-4 py-3 text-[#1C1B18] shadow-[0_3px_14px_rgba(28,27,24,0.06)] sm:max-w-[86%] [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-[#7A6B54] [html[data-theme='dark']_&]:text-muted">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#F5E6C4] text-[#B57F24] [html[data-theme='dark']_&]:bg-[#C58B2A]/20 [html[data-theme='dark']_&]:text-[#F2C374]">
              <Sparkles className="h-3 w-3" />
            </span>
            الوكيل الإبداعي
          </span>
          <CopyReplyButton text={content} tone="light" />
        </div>
        <div
          dir="auto"
          className="bidi break-words text-[14px] leading-relaxed text-[#25231F] [html[data-theme='dark']_&]:text-ink"
        >
          <MarkdownRenderer content={content} trailing={cursor} className="space-y-3" />
        </div>
      </div>
    );
  }

  const meta = TEMPLATE_HEADER[mode];
  const ModeIcon = getAgentModeOption(mode).icon;
  const parsed = parseSections(mode, content);
  const isReader = mode === "reader_lens";

  return (
    <div
      className={cn(
        "agent-msg-enter w-full min-w-0 self-end overflow-hidden rounded-2xl border bg-white text-[#1C1B18] shadow-[0_4px_18px_rgba(28,27,24,0.06)] [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink",
        meta.shellClass,
      )}
    >
      <header
        className={cn(
          "flex items-center justify-between gap-2 px-3.5 py-2.5",
          meta.headerClass,
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "grid h-6 w-6 shrink-0 place-items-center rounded-lg",
              meta.iconTile,
            )}
          >
            <ModeIcon className="h-3.5 w-3.5 shrink-0" />
          </span>
          <span
            className={cn(
              "truncate text-[12.5px] font-bold tracking-[0.01em]",
              meta.titleClass,
            )}
          >
            {meta.title}
          </span>
        </div>
        <CopyReplyButton text={content} tone={meta.copyTone} />
      </header>

      <div
        dir="auto"
        className={cn(
          "bidi min-w-0 break-words p-3 sm:p-3.5",
          isReader ? "grid gap-2.5 md:grid-cols-2" : "space-y-2.5",
          mode === "manga_director" &&
            "space-y-2.5 bg-[#FAF6EE]/70 [html[data-theme='dark']_&]:bg-paper",
        )}
      >
        {parsed.sections.length === 0 ? (
          <div
            className={cn(
              "text-[13.5px] leading-[1.85] text-[#25231F] [html[data-theme='dark']_&]:text-ink",
              isReader && "sm:col-span-2",
            )}
          >
            <MarkdownRenderer content={content} trailing={cursor} />
          </div>
        ) : (
          <>
            {parsed.intro ? (
              <div
                className={cn(
                  "text-[13px] leading-[1.85] text-[#4A463E] [html[data-theme='dark']_&]:text-ink-soft",
                  isReader && "sm:col-span-2",
                )}
              >
                <MarkdownRenderer content={parsed.intro} />
              </div>
            ) : null}
            {parsed.sections.map((section, index) =>
              renderSection(
                mode,
                section,
                index,
                parsed.sections.length,
                index === parsed.sections.length - 1 ? cursor : undefined,
              ),
            )}
          </>
        )}
      </div>
    </div>
  );
});
