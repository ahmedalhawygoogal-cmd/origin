import React from "react";
import { cn } from "@/lib/utils";

/**
 * Renders assistant Markdown into calm, editorial HTML:
 * - headings (`#` / `##` / `###`) in a subtle gold accent
 * - bullets and numbered lists with warm markers
 * - callouts (`> quote`) with a quiet hairline rule
 * - inline bold, `code`, and ==highlight== with isolated LTR runs
 */
export function MarkdownRenderer({
  content,
  trailing,
  className,
}: {
  content: string;
  trailing?: React.ReactNode;
  className?: string;
}) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];

  let bulletItems: string[] = [];
  let orderedItems: { marker: string; text: string }[] = [];
  let quoteLines: string[] = [];
  let elementIndex = 0;

  function nextKey(prefix: string): string {
    elementIndex += 1;
    return `${prefix}-${elementIndex}`;
  }

  function flushBullets() {
    if (bulletItems.length === 0) return;
    elements.push(
      <ul
        key={nextKey("ul")}
        dir="auto"
        className="my-2 space-y-2 pe-5 list-disc marker:text-[#C58B2A] [html[data-theme='dark']_&]:marker:text-[#F2C374]"
      >
        {bulletItems.map((item, idx) => (
          <li key={idx} className="break-words ps-0.5 leading-8">
            <InlineMarkdown text={item} />
          </li>
        ))}
      </ul>,
    );
    bulletItems = [];
  }

  function flushOrdered() {
    if (orderedItems.length === 0) return;
    const firstMarker = orderedItems[0].marker;
    const start = /^\d+$/.test(firstMarker) ? Number(firstMarker) : undefined;
    elements.push(
      <ol
        key={nextKey("ol")}
        dir="auto"
        start={start}
        className="my-2 space-y-2 pe-5 list-decimal marker:font-bold marker:text-[#B57F24] [html[data-theme='dark']_&]:marker:text-[#F2C374]"
      >
        {orderedItems.map((item, idx) => (
          <li key={idx} className="break-words ps-0.5 leading-8">
            <InlineMarkdown text={item.text} />
          </li>
        ))}
      </ol>,
    );
    orderedItems = [];
  }

  function flushQuote() {
    if (quoteLines.length === 0) return;
    elements.push(
      <blockquote
        key={nextKey("quote")}
        dir="auto"
        className="my-3 border-s-2 border-s-[#C58B2A]/50 ps-3.5 text-[#4A463E] [html[data-theme='dark']_&]:border-s-accent/50 [html[data-theme='dark']_&]:text-ink-soft"
      >
        {quoteLines.map((line, idx) => (
          <p key={idx} className="break-words leading-8">
            <InlineMarkdown text={line} />
          </p>
        ))}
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
      // Blank lines separate blocks. Bullets, quotes and numbers stay grouped
      // only when their lines are adjacent; a blank line closes the block.
      flushAll();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushAll();
      const level = headingMatch[1].length;
      const text = stripUnpairedBold(headingMatch[2]).trim();
      elements.push(
        <h3
          key={nextKey("h")}
          dir="auto"
          className={
            level <= 1
              ? "mt-5 mb-2 flex items-start gap-2 text-[15.5px] font-bold leading-snug text-[#7A510D] first:mt-0 [html[data-theme='dark']_&]:text-[#F2C374]"
              : "mt-4 mb-1.5 flex items-start gap-2 text-[14.5px] font-bold leading-snug text-[#7A510D] first:mt-0 [html[data-theme='dark']_&]:text-[#F2C374]"
          }
        >
          <span
            aria-hidden="true"
            className="mt-[0.52em] h-1.5 w-1.5 shrink-0 rounded-full bg-[#C58B2A] [html[data-theme='dark']_&]:bg-[#F2C374]"
          />
          <span className="min-w-0 break-words">
            <InlineMarkdown text={text} />
          </span>
        </h3>,
      );
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushAll();
      elements.push(
        <hr
          key={nextKey("hr")}
          className="my-4 border-[#1C1B18]/10 [html[data-theme='dark']_&]:border-ink/15"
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

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      flushOrdered();
      flushQuote();
      bulletItems.push(bulletMatch[1].trim());
      continue;
    }

    const orderedMatch = trimmed.match(/^(\d+|[٠-٩]+)[.)]\s+(.+)$/);
    if (orderedMatch) {
      flushBullets();
      flushQuote();
      const marker = orderedMatch[1];
      orderedItems.push({ marker, text: orderedMatch[2].trim() });
      continue;
    }

    flushAll();
    elements.push(
      <p
        key={nextKey("p")}
        dir="auto"
        className="break-words leading-8 first:mt-0 last:mb-0"
      >
        <InlineMarkdown text={rawLine.trim()} />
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
    <div dir="auto" className={cn("bidi break-words", className ?? "space-y-3")}>
      {elements}
    </div>
  );
}

function renderTextWithBidi(text: string): React.ReactNode {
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
      parts.push(<React.Fragment key={`t-${idx++}`}>{text.slice(lastIndex, match.index)}</React.Fragment>);
    }
    parts.push(
      <span
        key={`l-${idx++}`}
        dir="ltr"
        lang="en"
        className="bidi-isolate mx-[0.06em]"
      >
        {match[0]}
      </span>,
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(<React.Fragment key={`t-${idx++}`}>{text.slice(lastIndex)}</React.Fragment>);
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

function InlineMarkdown({ text }: { text: string }) {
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
              className="break-words font-bold text-[#6B4A12] [html[data-theme='dark']_&]:text-[#F2C374]"
            >
              {renderTextWithBidi(inner)}
            </strong>
          );
        }
        if (part.startsWith("==") && part.endsWith("==") && part.length >= 4) {
          const inner = part.slice(2, -2);
          return (
            <mark
              key={index}
              className="break-words rounded-[4px] bg-[#F5E6C4]/80 px-1 py-0.5 text-[#3B2F1A] [html[data-theme='dark']_&]:bg-[#C58B2A]/25 [html[data-theme='dark']_&]:text-ink"
            >
              {renderTextWithBidi(inner)}
            </mark>
          );
        }
        if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
          const inner = part.slice(1, -1);
          return (
            <code
              key={index}
              dir="ltr"
              className="bidi-isolate mx-[0.08em] rounded-md bg-[#1C1B18]/6 px-1.5 py-0.5 font-mono text-[0.88em] font-semibold text-[#5F4514] [html[data-theme='dark']_&]:bg-surface-2 [html[data-theme='dark']_&]:text-[#F2C374]"
            >
              {inner}
            </code>
          );
        }
        return <React.Fragment key={index}>{renderTextWithBidi(part)}</React.Fragment>;
      })}
    </>
  );
}
