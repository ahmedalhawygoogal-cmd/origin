"use client";

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import type { AgentMode } from "@/lib/ai/agent/types";
import { MarkdownRenderer } from "@/components/agent/markdown-renderer";
import {
  AgentLayoutBlocks,
  extractReadableText,
  hasOriginLayout,
  parseSegments,
} from "@/components/agent/agent-layout-blocks";
import {
  InkCaret,
  InkHandoffLine,
  inkStreamStyles,
  useInkSettling,
  useInkStreamTheme,
} from "@/components/agent/ink-stream";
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

const TEMPLATE_HEADER: Record<TemplateMode, { title: string }> = {
  gap_detector: { title: "تقرير كشف الثغرات" },
  opponent_move: { title: "تحليل خطوة الخصم" },
  what_if: { title: "مسارات ماذا لو؟" },
  reader_lens: { title: "عين القارئ" },
  manga_director: { title: "تقطيع بانلز المانجا" },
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
      className="relative inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted outline-none transition-all duration-150 hover:bg-paper-2 hover:text-ink focus:outline-none focus-visible:outline-none active:scale-95"
    >
      <Copy
        className={cn(
          "absolute h-3.5 w-3.5 shrink-0 transition-all duration-200",
          copied ? "scale-50 opacity-0" : "scale-100 opacity-100",
        )}
      />
      <Check
        className={cn(
          "absolute h-3.5 w-3.5 shrink-0 text-ok transition-all duration-200",
          copied ? "scale-100 opacity-100" : "scale-50 opacity-0",
        )}
      />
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
    <div className="mt-2 flex items-center gap-2">
      <CopyReplyButton text={text} />
      {modelLabel ? (
        <span
          dir="ltr"
          title={`أجاب بواسطة ${modelLabel}`}
          className="bidi-isolate min-w-0 flex-1 truncate text-[10.5px] font-medium leading-none text-muted/80"
        >
          {modelLabel}
        </span>
      ) : null}
    </div>
  );
}

function ReplyHeader({ title }: { title?: string }) {
  return (
    <header className={cn("px-2 sm:px-2.5", title ? "mb-4" : "mb-2.5")}>
      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold tracking-[0.01em] text-[var(--mode-text)]">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--mode-text)]" />
        <span>الوكيل الإبداعي</span>
      </div>
      {title ? (
        <h2
          dir="auto"
          className="mt-2 break-words text-[24px] font-bold leading-[1.3] tracking-[-0.015em] text-ink sm:text-[27px]"
        >
          {title}
        </h2>
      ) : null}
    </header>
  );
}

function SectionBody({
  body,
  trailing,
  inkReveal,
}: {
  body: string;
  trailing?: ReactNode;
  inkReveal?: boolean;
}) {
  if (!body && !trailing) return null;
  return (
    <div dir="auto" className="mt-1 min-w-0 break-words text-[14.5px] leading-8 text-ink-soft">
      {body ? (
        <MarkdownRenderer content={body} trailing={trailing} inkReveal={inkReveal} />
      ) : (
        trailing
      )}
    </div>
  );
}

function renderSection(
  mode: TemplateMode,
  section: ParsedSection,
  index: number,
  trailing?: ReactNode,
  inkReveal?: boolean,
) {
  const key = `${mode}-${index}`;

  switch (mode) {
    case "gap_detector":
      return (
        <div key={key} className="agent-block-enter px-1 sm:px-1.5">
          <p dir="auto" className="bidi text-[15px] font-semibold leading-7 text-ink">
            {section.heading}
          </p>
          <SectionBody body={section.body} trailing={trailing} inkReveal={inkReveal} />
        </div>
      );

    case "opponent_move":
      return (
        <div key={key} className="agent-block-enter px-1 sm:px-1.5">
          <p dir="auto" className="bidi min-w-0 text-[15px] font-semibold leading-7 text-ink">
            {section.heading}
          </p>
          <SectionBody body={section.body} trailing={trailing} inkReveal={inkReveal} />
        </div>
      );

    case "what_if": {
      const letter = section.heading.match(/[أبج]/u)?.[0] ?? `${index + 1}`;
      return (
        <div
          key={key}
          className="agent-block-enter flex items-start gap-2.5 px-1 sm:px-1.5"
        >
          {/* Inline-start (right in RTL): circular badge beside the heading start */}
          <span className="agent-editorial-num mt-1 grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full text-[12px] font-bold leading-none">
            {letter}
          </span>
          <div className="min-w-0 flex-1">
            <p dir="auto" className="bidi text-[15px] font-semibold leading-7 text-ink">
              {section.heading}
            </p>
            <SectionBody body={section.body} trailing={trailing} inkReveal={inkReveal} />
          </div>
        </div>
      );
    }

    case "reader_lens":
      return (
        <div key={key} className="agent-block-enter px-1 sm:px-1.5">
          <p dir="auto" className="bidi text-[15px] font-semibold leading-7 text-ink">
            {section.heading}
          </p>
          <SectionBody body={section.body} trailing={trailing} inkReveal={inkReveal} />
        </div>
      );

    case "manga_director":
      return (
        <div key={key} className="agent-block-enter px-1 sm:px-1.5">
          <p
            dir="auto"
            className="bidi mb-1 break-words font-manga text-[15px] font-bold tracking-wide text-ink"
          >
            {section.heading}
          </p>
          <SectionBody body={section.body} trailing={trailing} inkReveal={inkReveal} />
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
  hasThinkingRow = false,
}: {
  content: string;
  mode: AgentMode;
  streaming?: boolean;
  provider?: string | null;
  model?: string | null;
  hasThinkingRow?: boolean;
}) {
  const streamingActive = Boolean(streaming);
  const inkTheme = useInkStreamTheme();
  const inkActive = useInkSettling(streamingActive);
  const [animateHandoff] = useState(() => streamingActive);

  // Parse once per content change instead of once per parent or cursor render.
  const hasLayout = useMemo(() => hasOriginLayout(content), [content]);
  const copyText = useMemo(
    () => (hasLayout ? extractReadableText(content) || content : content),
    [hasLayout, content],
  );
  const segments = useMemo(
    () => (hasLayout ? parseSegments(content, streamingActive) : []),
    [hasLayout, content, streamingActive],
  );
  const templateMode: TemplateMode | null =
    !hasLayout && mode !== "free" ? mode : null;
  const parsed = useMemo(
    () => (templateMode ? parseSections(templateMode, content) : null),
    [templateMode, content],
  );

  const cursor = inkActive ? <InkCaret streaming={streamingActive} /> : null;
  const handoff = hasThinkingRow ? (
    <InkHandoffLine animate={animateHandoff} />
  ) : null;

  if (hasLayout) {
    return (
      <div
        data-agent-mode={mode}
        data-ink-mode={mode}
        data-ink-theme={inkTheme}
        className={cn(inkStreamStyles.scope, "agent-msg-enter min-w-0 w-full")}
      >
        {handoff}
        <ReplyHeader />
        <div
          dir="auto"
          className="bidi break-words space-y-4 text-[14.5px] leading-8 text-ink"
        >
          {segments.map((seg, idx) =>
            seg.type === "text" ? (
              seg.value?.trim() ? (
                <MarkdownRenderer
                  key={idx}
                  content={seg.value}
                  inkReveal={inkActive}
                  trailing={inkActive && idx === segments.length - 1 ? cursor : null}
                />
              ) : null
            ) : (
              <AgentLayoutBlocks key={idx} blocks={seg.blocks ?? []} />
            ),
          )}
          {inkActive && (segments.length === 0 || segments[segments.length - 1]?.type === "layout") ? cursor : null}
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

  if (mode === "free" || !templateMode || !parsed) {
    return (
      <div
        data-agent-mode="free"
        data-ink-mode="free"
        data-ink-theme={inkTheme}
        className={cn(inkStreamStyles.scope, "agent-msg-enter min-w-0 w-full")}
      >
        {handoff}
        <ReplyHeader />
        <div
          dir="auto"
          className="bidi break-words text-[14.5px] leading-8 text-ink"
        >
          <MarkdownRenderer
            content={content}
            trailing={cursor}
            inkReveal={inkActive}
            className="space-y-4"
          />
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

  const meta = TEMPLATE_HEADER[templateMode];
  const isReader = templateMode === "reader_lens";

  return (
    <div
      data-agent-mode={templateMode}
      data-ink-mode={templateMode}
      data-ink-theme={inkTheme}
      className={cn(inkStreamStyles.scope, "agent-msg-enter w-full min-w-0")}
    >
      {handoff}
      <ReplyHeader title={meta.title} />

      <div
        dir="auto"
        className={cn(
          "bidi min-w-0 break-words",
          isReader ? "grid gap-5 md:grid-cols-2" : "space-y-4",
        )}
      >
        {parsed.sections.length === 0 ? (
          <div
            className={cn(
              "text-[14.5px] leading-8 text-ink",
              isReader && "md:col-span-2",
            )}
          >
            <MarkdownRenderer
              content={content}
              trailing={cursor}
              inkReveal={inkActive}
            />
          </div>
        ) : (
          <>
            {parsed.intro ? (
              <div
                className={cn(
                  "agent-block-enter px-1 text-[14.5px] leading-8 text-ink-soft sm:px-1.5",
                  isReader && "md:col-span-2",
                )}
              >
                <MarkdownRenderer content={parsed.intro} inkReveal={inkActive} />
              </div>
            ) : null}
            {parsed.sections.map((section, index) =>
              renderSection(
                templateMode,
                section,
                index,
                index === parsed.sections.length - 1 ? cursor : undefined,
                inkActive,
              ),
            )}
          </>
        )}
      </div>
      <ReplyFooter
        text={content}
        show={!streaming}
        provider={provider}
        model={model}
      />
    </div>
  );
});
