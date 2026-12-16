import React from "react";

/**
 * Parses assistant Markdown text into clean HTML elements:
 * - `**bold text**` -> `<strong>`
 * - `- bullet item` -> `<li>`
 */
export function MarkdownRenderer({ content }: { content: string }) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];

  function flushList() {
    if (listItems.length === 0) return;
    elements.push(
      <ul key={`ul-${elements.length}`} className="my-2 space-y-1 pe-4 list-disc">
        {listItems.map((item, idx) => (
          <li key={idx} className="break-words leading-relaxed">
            <InlineMarkdown text={item} />
          </li>
        ))}
      </ul>,
    );
    listItems = [];
  }

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      listItems.push(trimmed.slice(2).trim());
      continue;
    }

    flushList();

    if (!trimmed) {
      if (i > 0 && i < lines.length - 1) {
        elements.push(<div key={`br-${i}`} className="h-2" />);
      }
      continue;
    }

    elements.push(
      <p key={`p-${i}`} className="my-1 break-words leading-[1.8]">
        <InlineMarkdown text={rawLine} />
      </p>,
    );
  }

  flushList();

  return <div className="space-y-0.5">{elements}</div>;
}

function InlineMarkdown({ text }: { text: string }) {
  // Split by **...**
  const parts = text.split(/(\*\*.*?\*\*)/g);

  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
          const inner = part.slice(2, -2);
          return (
            <strong key={index} className="break-words font-bold text-[#1C1B18] [html[data-theme='dark']_&]:text-ink">
              {inner}
            </strong>
          );
        }
        return <React.Fragment key={index}>{part}</React.Fragment>;
      })}
    </>
  );
}
