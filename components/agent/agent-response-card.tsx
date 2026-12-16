"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import type { AgentMode } from "@/lib/ai/agent/types";
import { getAgentModeOption } from "@/components/agent/agent-labels";
import { MarkdownRenderer } from "@/components/agent/markdown-renderer";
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
  { title: string; headerClass: string; shellClass: string; darkCopy: boolean }
> = {
  gap_detector: {
    title: "تقرير كشف الثغرات",
    headerClass: "bg-gradient-to-l from-[#B91C1C] to-[#DC2626] text-white",
    shellClass: "border-[#B91C1C]/35",
    darkCopy: true,
  },
  opponent_move: {
    title: "تحليل خطوة الخصم",
    headerClass: "bg-gradient-to-l from-[#1E1B4B] to-[#4338CA] text-white",
    shellClass: "border-[#4338CA]/35",
    darkCopy: true,
  },
  what_if: {
    title: "مسارات ماذا لو؟",
    headerClass: "bg-gradient-to-l from-[#0F766E] to-[#059669] text-white",
    shellClass: "border-[#0D9488]/35",
    darkCopy: true,
  },
  reader_lens: {
    title: "تقييم القارئ",
    headerClass: "bg-gradient-to-l from-[#1D4ED8] to-[#2563EB] text-white",
    shellClass: "border-[#2563EB]/35",
    darkCopy: true,
  },
  manga_director: {
    title: "تقطيع بانلز المانجا",
    headerClass:
      "border-b-2 border-[#1C1B18] bg-[#FAF6EE] text-[#1C1B18] [html[data-theme='dark']_&]:border-ink/55 [html[data-theme='dark']_&]:bg-surface-2 [html[data-theme='dark']_&]:text-ink",
    shellClass:
      "rounded-xl border-2 border-[#1C1B18] shadow-[0_4px_0_0_rgba(28,27,24,0.85)] [html[data-theme='dark']_&]:border-ink/55 [html[data-theme='dark']_&]:shadow-[0_4px_0_0_rgba(255,255,255,0.12)]",
    darkCopy: false,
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
  onDark: "border-white/25 bg-white/15 text-white hover:bg-white/25",
  light:
    "border-[#1C1B18]/15 bg-white/85 text-[#4A463E] hover:bg-white [html[data-theme='dark']_&]:border-ink/25 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink-soft [html[data-theme='dark']_&]:hover:bg-paper-2",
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
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-[10.5px] font-bold transition-all active:scale-95",
        COPY_TONE_CLASS[tone],
      )}
    >
      {copied ? (
        <Check className="h-3 w-3 shrink-0" />
      ) : (
        <Copy className="h-3 w-3 shrink-0" />
      )}
      <span>{copied ? "تم النسخ" : "نسخ"}</span>
    </button>
  );
}

function SectionBody({ body }: { body: string }) {
  if (!body) return null;
  return (
    <div className="mt-1.5 break-words text-[12.8px] text-[#2B2822] [html[data-theme='dark']_&]:text-ink-soft">
      <MarkdownRenderer content={body} />
    </div>
  );
}

function gapToneClass(heading: string): string {
  if (heading.includes("🔴")) {
    return "border-[#DC2626] bg-[#FEF2F2] [html[data-theme='dark']_&]:border-[#F87171] [html[data-theme='dark']_&]:bg-[#B91C1C]/15";
  }
  if (heading.includes("🟡")) {
    return "border-[#D97706] bg-[#FFFBEB] [html[data-theme='dark']_&]:border-[#FBBF24] [html[data-theme='dark']_&]:bg-[#D97706]/15";
  }
  return "border-[#16A34A] bg-[#F0FDF4] [html[data-theme='dark']_&]:border-[#4ADE80] [html[data-theme='dark']_&]:bg-[#15803D]/15";
}

function renderSection(
  mode: TemplateMode,
  section: ParsedSection,
  index: number,
  total: number,
) {
  const key = `${mode}-${index}`;

  switch (mode) {
    case "gap_detector":
      return (
        <div
          key={key}
          className={cn("rounded-xl border-s-4 px-3 py-2.5", gapToneClass(section.heading))}
        >
          <p className="text-[12.5px] font-bold leading-snug text-[#1C1B18] [html[data-theme='dark']_&]:text-ink">
            {section.heading}
          </p>
          <SectionBody body={section.body} />
        </div>
      );

    case "opponent_move":
      return (
        <div
          key={key}
          className={cn(
            "rounded-xl border p-3",
            index === 1
              ? "border-[#4338CA]/50 bg-[#4338CA]/10 [html[data-theme='dark']_&]:border-[#818CF8]/45 [html[data-theme='dark']_&]:bg-[#4338CA]/20"
              : "border-[#4338CA]/25 bg-[#EEF2FF]/80 [html[data-theme='dark']_&]:border-[#818CF8]/25 [html[data-theme='dark']_&]:bg-[#4338CA]/12",
          )}
        >
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#4338CA] [html[data-theme='dark']_&]:bg-[#A5B4FC]" />
            <p className="text-[12.5px] font-bold leading-snug text-[#312E81] [html[data-theme='dark']_&]:text-[#C7D2FE]">
              {section.heading}
            </p>
          </div>
          <SectionBody body={section.body} />
        </div>
      );

    case "what_if": {
      const letter = section.heading.match(/[أبج]/u)?.[0] ?? `${index + 1}`;
      return (
        <div
          key={key}
          className="relative rounded-xl border border-[#0D9488]/30 bg-[#F0FDFA]/85 p-3 ps-11 [html[data-theme='dark']_&]:border-[#2DD4BF]/25 [html[data-theme='dark']_&]:bg-[#0D9488]/12"
        >
          <span className="absolute start-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-gradient-to-b from-[#2DD4BF] to-[#0D9488] text-[11px] font-bold text-white shadow-[0_1px_4px_rgba(13,148,136,0.35)]">
            {letter}
          </span>
          <p className="text-[12.5px] font-bold leading-snug text-[#115E59] [html[data-theme='dark']_&]:text-[#5EEAD4]">
            {section.heading}
          </p>
          <SectionBody body={section.body} />
        </div>
      );
    }

    case "reader_lens":
      return (
        <div
          key={key}
          className={cn(
            "rounded-xl border border-[#2563EB]/20 bg-[#EFF6FF]/85 p-3 [html[data-theme='dark']_&]:border-[#60A5FA]/25 [html[data-theme='dark']_&]:bg-[#2563EB]/12",
            total >= 4 && index === total - 1 && "sm:col-span-2",
          )}
        >
          <p className="text-[12.5px] font-bold leading-snug text-[#1E3A8A] [html[data-theme='dark']_&]:text-[#93C5FD]">
            {section.heading}
          </p>
          <SectionBody body={section.body} />
        </div>
      );

    case "manga_director":
      return (
        <div
          key={key}
          className="overflow-hidden rounded-[3px] border-2 border-[#1C1B18] bg-white shadow-[3px_3px_0_0_#1C1B18] [html[data-theme='dark']_&]:border-ink/55 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:shadow-[3px_3px_0_0_rgba(242,195,116,0.25)]"
        >
          <div className="border-b-2 border-[#1C1B18] bg-[#1C1B18] px-2.5 py-1 [html[data-theme='dark']_&]:border-ink/55 [html[data-theme='dark']_&]:bg-ink">
            <span className="break-words font-manga text-[11.5px] font-bold tracking-wide text-white [html[data-theme='dark']_&]:text-paper">
              {section.heading}
            </span>
          </div>
          <div className="px-3 py-2">
            <SectionBody body={section.body} />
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
    <span
      aria-hidden="true"
      className="ms-1 inline-block h-3.5 w-1.5 animate-pulse bg-[#C58B2A] align-middle"
    />
  ) : null;

  if (mode === "free") {
    return (
      <div className="animate-fade-up min-w-0 max-w-[92%] self-end rounded-2xl rounded-se-sm border border-[#1C1B18]/10 bg-white px-3.5 py-2.5 text-[#1C1B18] shadow-[0_2px_10px_rgba(28,27,24,0.05)] sm:max-w-[82%] [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#7A6B54] [html[data-theme='dark']_&]:text-muted">
            <Sparkles className="h-3 w-3 shrink-0 text-[#B57F24] [html[data-theme='dark']_&]:text-[#F2C374]" />
            الوكيل الإبداعي
          </span>
          <CopyReplyButton text={content} tone="light" />
        </div>
        <div dir="auto" className="bidi break-words text-[13.5px] leading-[1.8]">
          <MarkdownRenderer content={content} />
          {cursor}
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
        "animate-fade-up w-full min-w-0 overflow-hidden rounded-2xl border bg-white text-[#1C1B18] shadow-[0_3px_14px_rgba(28,27,24,0.07)] [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink",
        meta.shellClass,
      )}
    >
      <header
        className={cn(
          "flex items-center justify-between gap-2 px-3.5 py-2",
          meta.headerClass,
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <ModeIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate text-[12px] font-bold">{meta.title}</span>
        </div>
        <CopyReplyButton text={content} tone={meta.darkCopy ? "onDark" : "light"} />
      </header>

      <div
        dir="auto"
        className={cn(
          "min-w-0 break-words p-2.5 sm:p-3",
          isReader ? "grid gap-2 sm:grid-cols-2" : "space-y-2",
          mode === "manga_director" &&
            "space-y-2.5 bg-[#FAF6EE]/70 [html[data-theme='dark']_&]:bg-paper",
        )}
      >
        {parsed.sections.length === 0 ? (
          <div
            className={cn(
              "text-[13px] leading-[1.8]",
              isReader && "sm:col-span-2",
            )}
          >
            <MarkdownRenderer content={content} />
            {cursor}
          </div>
        ) : (
          <>
            {parsed.intro ? (
              <div
                className={cn(
                  "text-[12.5px] leading-[1.7] text-[#4A463E] [html[data-theme='dark']_&]:text-ink-soft",
                  isReader && "sm:col-span-2",
                )}
              >
                <MarkdownRenderer content={parsed.intro} />
              </div>
            ) : null}
            {parsed.sections.map((section, index) =>
              renderSection(mode, section, index, parsed.sections.length),
            )}
            {cursor ? <div className={cn(isReader && "sm:col-span-2")}>{cursor}</div> : null}
          </>
        )}
      </div>
    </div>
  );
});
