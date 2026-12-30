import React, { memo } from "react";
import { inkStreamStyles, wrapInkTokens } from "@/components/agent/ink-stream";
import { cn } from "@/lib/utils";

const ARABIC_LEAD_LABEL_RE =
  /^(الشخصيات|الأسرار|العناصر|العالم|القصة|الزمان|المكان|الحدث|الخطة|التناقض|التبرير|التعديل|التفاصيل|الرابط|الفخ|الخطورة|التسلسل|الثغرة|الإصلاح|الحل|السبب|الأثر|النتيجة|البديل|الخطوة|الاقتراح|المشكلة|الوصف|ملاحظة|تحذير|المشهد|اللقطة|الكادر|الإضاءة|الحوار|الصوت|التأثير|الفكرة|النقطة|القوة|الضعف|الخطر|الفرصة|الهدف|التكلفة|المدة|الإيقاع|الجذب|النصيحة|التركيز|الحركة|المفاجأة)\s*:\s*(.+)$/u;

const BOLD_LEAD_LABEL_RE = /^\*\*([^*:\n]{1,32})\s*:\*\*\s*(.+)$/u;
const BOLD_COLON_INSIDE_RE = /^\*\*([^*\n]{1,32}):\s*\*\*\s*(.+)$/u;

interface ListItemNode {
  marker: string;
  text: string;
  subItems: string[];
}

function renderSubPointLine(text: string, inkReveal: boolean): React.ReactNode {
  const boldMatch = text.match(BOLD_LEAD_LABEL_RE) ?? text.match(BOLD_COLON_INSIDE_RE);
  if (boldMatch) {
    return (
      <>
        <strong className="me-1.5 font-bold tracking-[-0.005em] text-[var(--mode-text,var(--ink))]">
          {renderTextWithBidi(boldMatch[1].trim(), inkReveal, "lbl")}:
        </strong>
        <InlineMarkdown text={boldMatch[2].trim()} inkReveal={inkReveal} />
      </>
    );
  }
  const arabicMatch = text.match(ARABIC_LEAD_LABEL_RE);
  if (arabicMatch) {
    return (
      <>
        <strong className="me-1.5 font-bold tracking-[-0.005em] text-[var(--mode-text,var(--ink))]">
          {inkReveal ? wrapInkTokens(arabicMatch[1], "albl") : arabicMatch[1]}:
        </strong>
        <InlineMarkdown text={arabicMatch[2].trim()} inkReveal={inkReveal} />
      </>
    );
  }
  return <InlineMarkdown text={text} inkReveal={inkReveal} />;
}

/**
 * Renders assistant Markdown into calm, editorial HTML:
 * - clean headings (`#` / `##` / `###`) without stray dots
 * - top-level bullets and numbered lists with editorial circular badges on the
 *   inline-start (right) side beside the text
 * - indented sub-points (`الثغرة:`, `الإصلاح:`) cleanly separated with vertical spacing & accent labels
 * - callouts (`> quote`) with a glowing mode-tinted vertical bar
 * - inline bold, `code`, and ==highlight== with isolated LTR runs
 */
export const MarkdownRenderer = memo(function MarkdownRenderer({
  content,
  trailing,
  className,
  inkReveal = false,
}: {
  content: string;
  trailing?: React.ReactNode;
  className?: string;
  inkReveal?: boolean;
}) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];

  let bulletItems: ListItemNode[] = [];
  let orderedItems: ListItemNode[] = [];
  let quoteLines: string[] = [];
  let elementIndex = 0;
  let runningListCount = 0;

  function nextKey(prefix: string): string {
    elementIndex += 1;
    return `${prefix}-${elementIndex}`;
  }

  function renderEditorialList(items: ListItemNode[], orderedKey: string) {
    return (
      <ol
        key={orderedKey}
        dir="auto"
        className="my-4 list-none space-y-4 px-0.5 first:mt-0 sm:px-1"
      >
        {items.map((item, idx) => (
          <li key={idx} className="agent-block-enter flex items-start gap-2.5">
            {/* Inline-start (right in RTL): circular badge beside the item start */}
            <span
              className={cn(
                "agent-editorial-num mt-1 grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full text-[12px] font-bold leading-none tabular-nums",
                inkReveal && inkStreamStyles.dotBloomEnter,
              )}
            >
              {item.marker}
            </span>
            <div className="min-w-0 flex-1 space-y-3 break-words leading-8">
              <div className="text-ink">{renderSubPointLine(item.text, inkReveal)}</div>
              {item.subItems.length > 0 ? (
                <div className="space-y-4 text-[14px] leading-8 text-ink-soft">
                  {item.subItems.map((sub, subIdx) => (
                    <div key={subIdx} className="break-words">
                      {renderSubPointLine(sub, inkReveal)}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    );
  }

  function flushBullets() {
    if (bulletItems.length === 0) return;
    elements.push(renderEditorialList(bulletItems, nextKey("ul")));
    bulletItems = [];
  }

  function flushOrdered() {
    if (orderedItems.length === 0) return;
    elements.push(renderEditorialList(orderedItems, nextKey("ol")));
    orderedItems = [];
  }

  function flushQuote() {
    if (quoteLines.length === 0) return;
    elements.push(
      <blockquote
        key={nextKey("quote")}
        dir="auto"
        className="agent-block-enter my-4 flex items-stretch gap-2.5 px-0.5 text-ink-soft sm:px-1"
      >
        <span aria-hidden="true" className="agent-editorial-bar my-1 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1.5">
          {quoteLines.map((line, idx) => (
            <p key={idx} className="break-words leading-8">
              {renderSubPointLine(line, inkReveal)}
            </p>
          ))}
        </div>
      </blockquote>,
    );
    quoteLines = [];
  }

  function flushAll() {
    flushBullets();
    flushOrdered();
    flushQuote();
  }

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushAll();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushAll();
      runningListCount = 0;
      const level = headingMatch[1].length;
      const text = stripUnpairedBold(headingMatch[2]).trim();
      elements.push(
        <h3
          key={nextKey("h")}
          dir="auto"
          className={
            level <= 2
              ? "agent-block-enter mt-6 mb-2.5 px-1 text-[22px] font-bold leading-snug tracking-[-0.015em] text-ink first:mt-0 sm:px-1.5 sm:text-[25px]"
              : "agent-block-enter mt-4 mb-1.5 px-1 text-[17px] font-bold leading-snug text-ink first:mt-0 sm:px-1.5"
          }
        >
          <span className="min-w-0 break-words">
            <InlineMarkdown text={text} inkReveal={inkReveal} />
          </span>
        </h3>,
      );
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushAll();
      runningListCount = 0;
      elements.push(
        <hr
          key={nextKey("hr")}
          className="mx-1 my-4 border-line sm:mx-1.5"
        />,
      );
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      flushBullets();
      flushOrdered();
      quoteLines.push(trimmed.replace(/^>\s?/, "").trim());
      continue;
    }

    // Indented nested sub-bullets attach cleanly under the active parent insight item.
    const nestedBulletMatch = rawLine.match(/^(?:\t|\s{2,})[-*•]\s+(.+)$/);
    if (nestedBulletMatch) {
      const subText = nestedBulletMatch[1].trim();
      if (bulletItems.length > 0) {
        bulletItems[bulletItems.length - 1].subItems.push(subText);
        continue;
      }
      if (orderedItems.length > 0) {
        orderedItems[orderedItems.length - 1].subItems.push(subText);
        continue;
      }
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      flushOrdered();
      flushQuote();
      const itemText = bulletMatch[1].trim();
      // If a plain bullet starts with a paired Arabic follow-up label (like "الإصلاح:"),
      // nest it cleanly under the previous insight item for scannable pairing.
      const startsWithFollowUp =
        bulletItems.length > 0 &&
        /^(?:\*\*)?(الإصلاح|الحل|السبب|الأثر|النتيجة|البديل|ملاحظة|التأثير|اللقطة|الكادر|الإضاءة|الحوار|الصوت)(?:\*\*)?\s*:/.test(
          itemText,
        );
      if (startsWithFollowUp) {
        bulletItems[bulletItems.length - 1].subItems.push(itemText);
      } else {
        runningListCount += 1;
        bulletItems.push({ marker: String(runningListCount), text: itemText, subItems: [] });
      }
      continue;
    }

    const orderedMatch = trimmed.match(/^(\d+|[٠-٩]+)[.)]\s+(.+)$/);
    if (orderedMatch) {
      flushBullets();
      flushQuote();
      const marker = orderedMatch[1];
      const numeric = /^\d+$/.test(marker) ? Number(marker) : NaN;
      if (!Number.isNaN(numeric)) runningListCount = numeric;
      orderedItems.push({ marker, text: orderedMatch[2].trim(), subItems: [] });
      continue;
    }

    // If a follow-up labeled line (e.g. `الإصلاح: ...`) immediately follows a list item,
    // nest it cleanly beneath that item instead of breaking the numbered flow.
    const isSubLabelLine =
      ARABIC_LEAD_LABEL_RE.test(trimmed) ||
      BOLD_LEAD_LABEL_RE.test(trimmed) ||
      BOLD_COLON_INSIDE_RE.test(trimmed);
    if (isSubLabelLine && (bulletItems.length > 0 || orderedItems.length > 0)) {
      if (bulletItems.length > 0) {
        bulletItems[bulletItems.length - 1].subItems.push(trimmed);
      } else {
        orderedItems[orderedItems.length - 1].subItems.push(trimmed);
      }
      continue;
    }

    flushAll();
    elements.push(
      <p
        key={nextKey("p")}
        dir="auto"
        className="agent-block-enter break-words px-1 leading-8 first:mt-0 last:mb-0 sm:px-1.5"
      >
        {renderSubPointLine(trimmed, inkReveal)}
      </p>,
    );
  }

  flushAll();

  if (trailing) {
    const lastIndex = elements.length - 1;
    const last = elements[lastIndex];
    if (
      last &&
      React.isValidElement<{ children?: React.ReactNode }>(last) &&
      (last.type === "p" || last.type === "li")
    ) {
      elements[lastIndex] = React.cloneElement(last, {}, <>{last.props.children}{trailing}</>);
    } else {
      elements.push(<span key={nextKey("trailing")}>{trailing}</span>);
    }
  }

  return (
    <div dir="auto" className={cn("bidi break-words", className ?? "space-y-4")}>
      {elements}
    </div>
  );
});

function renderTextWithBidi(
  text: string,
  inkReveal = false,
  keyPrefix = "b",
): React.ReactNode {
  if (!text) return null;
  // Isolate Arabic/English runs so inline Latin words never collide with
  // Arabic text or flip punctuation.
  const latinRun = /([A-Za-z][A-Za-z0-9'’._/@:+-]*(?:[ \t]+[A-Za-z0-9][A-Za-z0-9'’._/@:+-]*)*)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = latinRun.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const seg = text.slice(lastIndex, match.index);
      const key = `${keyPrefix}-t-${idx++}`;
      parts.push(
        <React.Fragment key={key}>
          {inkReveal ? wrapInkTokens(seg, key) : seg}
        </React.Fragment>,
      );
    }
    const lKey = `${keyPrefix}-l-${idx++}`;
    parts.push(
      <span
        key={lKey}
        dir="ltr"
        lang="en"
        className="bidi-isolate mx-[0.06em]"
      >
        {inkReveal ? wrapInkTokens(match[0], lKey) : match[0]}
      </span>,
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    const key = `${keyPrefix}-t-${idx++}`;
    parts.push(
      <React.Fragment key={key}>
        {inkReveal ? wrapInkTokens(tail, key) : tail}
      </React.Fragment>,
    );
  }

  return parts;
}

/** Drop `**` markers that have no matching closing marker on the same line. */
function stripUnpairedBold(text: string): string {
  if (!text.includes("**")) return text;
  let result = "";
  let index = 0;
  while (index < text.length) {
    const open = text.indexOf("**", index);
    if (open === -1) {
      result += text.slice(index);
      break;
    }
    const close = text.indexOf("**", open + 2);
    if (close === -1) {
      result += text.slice(index, open) + text.slice(open + 2);
      break;
    }
    result += text.slice(index, close + 2);
    index = close + 2;
  }
  return result;
}

function InlineMarkdown({
  text,
  inkReveal = false,
}: {
  text: string;
  inkReveal?: boolean;
}) {
  // Never leak raw orphaned `**` bold markers into the UI.
  const safeText = stripUnpairedBold(text);
  // Split by bold, inline code, and ==highlight==.
  const parts = safeText.split(/(\*\*[^*]+\*\*|==[^=]+==|`[^`]+`)/g);

  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
          const inner = part.slice(2, -2);
          return (
            <strong
              key={index}
              className="break-words font-bold text-ink"
            >
              {renderTextWithBidi(inner, inkReveal, `b${index}`)}
            </strong>
          );
        }
        if (part.startsWith("==") && part.endsWith("==") && part.length >= 4) {
          const inner = part.slice(2, -2);
          return (
            <mark
              key={index}
              className="break-words rounded-[4px] bg-[var(--mode-soft,color-mix(in_srgb,var(--accent)_15%,transparent))] px-1 py-0.5 text-ink"
            >
              {renderTextWithBidi(inner, inkReveal, `m${index}`)}
            </mark>
          );
        }
        if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
          const inner = part.slice(1, -1);
          return (
            <code
              key={index}
              dir="ltr"
              className={cn(
                "bidi-isolate mx-[0.08em] rounded-md bg-paper-2 px-1.5 py-0.5 font-mono text-[0.88em] font-medium text-ink",
                inkReveal && inkStreamStyles.inkW,
              )}
            >
              {inner}
            </code>
          );
        }
        return (
          <React.Fragment key={index}>
            {renderTextWithBidi(part, inkReveal, `p${index}`)}
          </React.Fragment>
        );
      })}
    </>
  );
}
