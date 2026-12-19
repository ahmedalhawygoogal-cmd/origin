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
    iconTile: string;
    titleClass: string;
  }
> = {
  gap_detector: {
    title: "تقرير كشف الثغرات",
    iconTile:
      "text-[#B91C1C] [html[data-theme='dark']_&]:text-[#FCA5A5]",
    titleClass: "text-[#7F1D1D] [html[data-theme='dark']_&]:text-[#FECACA]",
  },
  opponent_move: {
    title: "تحليل خطوة الخصم",
    iconTile: "text-[#4338CA] [html[data-theme='dark']_&]:text-[#C7D2FE]",
    titleClass: "text-[#312E81] [html[data-theme='dark']_&]:text-[#C7D2FE]",
  },
  what_if: {
    title: "مسارات ماذا لو؟",
    iconTile: "text-[#0F766E] [html[data-theme='dark']_&]:text-[#5EEAD4]",
    titleClass: "text-[#115E59] [html[data-theme='dark']_&]:text-[#5EEAD4]",
  },
  reader_lens: {
    title: "تقييم القارئ",
    iconTile: "text-[#1D4ED8] [html[data-theme='dark']_&]:text-[#93C5FD]",
    titleClass: "text-[#1E3A8A] [html[data-theme='dark']_&]:text-[#93C5FD]",
  },
  manga_director: {
    title: "تقطيع بانلز المانجا",
    iconTile: "text-[#B57F24] [html[data-theme='dark']_&]:text-[#F2C374]",
    titleClass: "text-[#1C1B18] [html[data-theme='dark']_&]:text-ink",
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

function CopyReplyButton({ text }: { text: string }) {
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
      title={copied ? "تم النسخ" : "نسخ الرد"}
      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#8A8378] transition-colors hover:bg-[#1C1B18]/5 hover:text-[#3A3730] active:scale-[0.96] [html[data-theme='dark']_&]:text-muted [html[data-theme='dark']_&]:hover:bg-white/5 [html[data-theme='dark']_&]:hover:text-ink"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D] [html[data-theme='dark']_&]:text-[#86EFAC]" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0" />
      )}
    </button>
  );
}

function ReplyFooter({
  text,
  show,
  provider,
  model,
}: {
  text: string;
  show: boolean;
  provider?: string | null;
  model?: string | null;
}) {
  if (!show) return null;
  const modelLabel = model
    ? provider && provider !== "none"
      ? `${provider} · ${model}`
      : model
    : null;
  return (
    <div className="mt-1.5 flex items-center gap-1.5">
      <CopyReplyButton text={text} />
      {modelLabel ? (
        <span
          dir="ltr"
          title={`أجاب بواسطة ${modelLabel}`}
          className="bidi-isolate truncate text-[10px] font-medium leading-none text-[#9A9286] [html[data-theme='dark']_&]:text-muted"
        >
          {modelLabel}
        </span>
      ) : null}
    </div>
  );
}

function ReplyHeader() {
  return (
    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.01em] text-[#7A6B54] [html[data-theme='dark']_&]:text-muted">
      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#B57F24] [html[data-theme='dark']_&]:text-[#F2C374]" />
      <span>الوكيل الإبداعي</span>
    </div>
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
    <div dir="auto" className="mt-1 min-w-0 break-words text-[14px] leading-8 text-[#2B2822] [html[data-theme='dark']_&]:text-ink-soft">
      {body ? <MarkdownRenderer content={body} trailing={trailing} /> : trailing}
    </div>
  );
}

function gapToneClass(heading: string): string {
  if (heading.includes("🔴")) {
    return "bg-[#FEF2F2]/60 [html[data-theme='dark']_&]:bg-[#B91C1C]/12";
  }
  if (heading.includes("🟡")) {
    return "bg-[#FFFBEB]/70 [html[data-theme='dark']_&]:bg-[#D97706]/12";
  }
  return "bg-[#F0FDF4]/70 [html[data-theme='dark']_&]:bg-[#15803D]/12";
}

function renderSection(
  mode: TemplateMode,
  section: ParsedSection,
  index: number,
  trailing?: ReactNode,
) {
  const key = `${mode}-${index}`;

  switch (mode) {
    case "gap_detector":
      return (
        <div key={key} className={cn("rounded-xl px-3.5 py-3", gapToneClass(section.heading))}>
          <p
            dir="auto"
            className="bidi text-[13.5px] font-bold leading-snug text-[#1C1B18] [html[data-theme='dark']_&]:text-ink"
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
            "rounded-xl px-3.5 py-3",
            index === 1
              ? "bg-[#EEF2FF]/80 [html[data-theme='dark']_&]:bg-[#4338CA]/18"
              : "bg-[#F7F8FF]/70 [html[data-theme='dark']_&]:bg-[#4338CA]/10",
          )}
        >
          <div className="flex items-start gap-2">
            <span className="mt-[0.5em] h-1.5 w-1.5 shrink-0 rounded-full bg-[#4338CA] [html[data-theme='dark']_&]:bg-[#A5B4FC]" />
            <p
              dir="auto"
              className="bidi min-w-0 text-[13.5px] font-bold leading-snug text-[#312E81] [html[data-theme='dark']_&]:text-[#C7D2FE]"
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
          className="relative rounded-xl bg-[#F0FDFA]/70 px-3.5 py-3 ps-11 [html[data-theme='dark']_&]:bg-[#0D9488]/12"
        >
          <span className="absolute start-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-[#0D9488]/15 text-[11px] font-bold text-[#0F766E] [html[data-theme='dark']_&]:bg-[#2DD4BF]/20 [html[data-theme='dark']_&]:text-[#5EEAD4]">
            {letter}
          </span>
          <p
            dir="auto"
            className="bidi text-[13.5px] font-bold leading-snug text-[#115E59] [html[data-theme='dark']_&]:text-[#5EEAD4]"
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
          className="rounded-xl bg-[#F5F9FF]/75 px-3.5 py-3 [html[data-theme='dark']_&]:bg-[#2563EB]/12"
        >
          <p
            dir="auto"
            className="bidi text-[13.5px] font-bold leading-snug text-[#1E3A8A] [html[data-theme='dark']_&]:text-[#93C5FD]"
          >
            {section.heading}
          </p>
          <SectionBody body={section.body} trailing={trailing} />
        </div>
      );

    case "manga_director":
      return (
        <div key={key} className="border-b border-line/50 pb-3 last:border-b-0 last:pb-0">
          <p
            dir="auto"
            className="bidi mb-1 break-words font-manga text-[13px] font-bold tracking-wide text-[#1C1B18] [html[data-theme='dark']_&]:text-paper"
          >
            {section.heading}
          </p>
          <SectionBody body={section.body} trailing={trailing} />
        </div>
      );
  }
}

export const AgentResponseCard = memo(function AgentResponseCard({
  content,
  mode,
  streaming,
  provider,
  model,
}: {
  content: string;
  mode: AgentMode;
  streaming?: boolean;
  provider?: string | null;
  model?: string | null;
}) {
  const cursor = streaming ? (
    <span aria-hidden="true" className="agent-stream-cursor" />
  ) : null;

  if (hasOriginLayout(content)) {
    const copyText = extractReadableText(content) || content;
    const segments = parseSegments(content, Boolean(streaming));
    return (
      <div className="agent-msg-enter min-w-0 w-full">
        <ReplyHeader />
        <div
          dir="auto"
          className="bidi break-words space-y-3 text-[14.5px] leading-8 text-[#25231F] [html[data-theme='dark']_&]:text-ink"
        >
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
        <ReplyFooter
          text={copyText}
          show={!streaming}
          provider={provider}
          model={model}
        />
      </div>
    );
  }

  if (mode === "free") {
    return (
      <div className="agent-msg-enter min-w-0 w-full">
        <ReplyHeader />
        <div
          dir="auto"
          className="bidi break-words text-[14.5px] leading-8 text-[#25231F] [html[data-theme='dark']_&]:text-ink"
        >
          <MarkdownRenderer content={content} trailing={cursor} className="space-y-3" />
        </div>
        <ReplyFooter
          text={content}
          show={!streaming}
          provider={provider}
          model={model}
        />
      </div>
    );
  }

  const meta = TEMPLATE_HEADER[mode];
  const ModeIcon = getAgentModeOption(mode).icon;
  const parsed = parseSections(mode, content);
  const isReader = mode === "reader_lens";

  return (
    <div className="agent-msg-enter w-full min-w-0">
      <header className="mb-2.5 flex items-center gap-2">
        <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-md", meta.iconTile)}>
          <ModeIcon className="h-3.5 w-3.5 shrink-0" />
        </span>
        <span className={cn("truncate text-[12px] font-bold tracking-[0.01em]", meta.titleClass)}>
          {meta.title}
        </span>
      </header>

      <div
        dir="auto"
        className={cn(
          "bidi min-w-0 break-words",
          isReader ? "grid gap-2.5 md:grid-cols-2" : "space-y-3",
        )}
      >
        {parsed.sections.length === 0 ? (
          <div
            className={cn(
              "text-[14.5px] leading-8 text-[#25231F] [html[data-theme='dark']_&]:text-ink",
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
                  "text-[14px] leading-8 text-[#4A463E] [html[data-theme='dark']_&]:text-ink-soft",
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
                index === parsed.sections.length - 1 ? cursor : undefined,
              ),
            )}
          </>
        )}
      </div>
      <ReplyFooter text={content} show={!streaming} />
    </div>
  );
});
