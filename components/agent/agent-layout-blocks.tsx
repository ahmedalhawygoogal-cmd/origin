"use client";


import { CheckCircle2, Info, Lightbulb, AlertTriangle, Check } from "lucide-react";
import { MarkdownRenderer } from "@/components/agent/markdown-renderer";
import { cn } from "@/lib/utils";

export type LayoutTone = "tip" | "warning" | "info" | "success";

export interface LayoutCard {
  title?: string;
  tag?: string;
  body?: string;
}

export interface LayoutStep {
  title?: string;
  body?: string;
}

export interface LayoutPanel {
  number?: number | string;
  shot?: string;
  visual?: string;
  dialogue?: string;
}

export type LayoutBlock =
  | { type: "summary"; title?: string; body?: string; text?: string }
  | { type: "section"; title?: string; body?: string; text?: string }
  | { type: "cards"; title?: string; items?: LayoutCard[]; cards?: LayoutCard[] }
  | { type: "steps"; title?: string; items?: LayoutStep[]; steps?: LayoutStep[] }
  | { type: "callout"; tone?: LayoutTone; title?: string; body?: string; text?: string }
  | { type: "quote"; speaker?: string; text?: string; body?: string }
  | { type: "panels"; title?: string; items?: LayoutPanel[]; panels?: LayoutPanel[] }
  | { type: "checklist"; title?: string; items?: Array<string | { text?: string; label?: string; done?: boolean }> };

const BLOCK_TYPES = new Set([
  "summary",
  "section",
  "cards",
  "steps",
  "callout",
  "quote",
  "panels",
  "checklist",
]);

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function normalizeBlock(raw: unknown): LayoutBlock | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === "string" ? obj.type.trim().toLowerCase() : "";
  if (!BLOCK_TYPES.has(type)) return null;

  switch (type) {
    case "summary":
      return { type: "summary", title: asString(obj.title), body: asString(obj.body) ?? asString(obj.text), text: asString(obj.text) };
    case "section":
      return { type: "section", title: asString(obj.title), body: asString(obj.body) ?? asString(obj.text), text: asString(obj.text) };
    case "cards": {
      const rawItems = asArray(obj.items ?? obj.cards);
      const items = rawItems
        .map((item) => {
          if (!item || typeof item !== "object") return null;
          const o = item as Record<string, unknown>;
          return {
            title: asString(o.title) ?? "",
            tag: asString(o.tag),
            body: asString(o.body) ?? asString(o.text) ?? "",
          } as LayoutCard;
        })
        .filter(Boolean) as LayoutCard[];
      return { type: "cards", title: asString(obj.title), items };
    }
    case "steps": {
      const rawItems = asArray(obj.items ?? obj.steps);
      const items = rawItems
        .map((item) => {
          if (typeof item === "string") return { title: item, body: "" } as LayoutStep;
          if (!item || typeof item !== "object") return null;
          const o = item as Record<string, unknown>;
          return {
            title: asString(o.title) ?? asString(o.label) ?? "",
            body: asString(o.body) ?? asString(o.text) ?? "",
          } as LayoutStep;
        })
        .filter(Boolean) as LayoutStep[];
      return { type: "steps", title: asString(obj.title), items };
    }
    case "callout":
      return {
        type: "callout",
        tone: (["tip", "warning", "info", "success"].includes(String(obj.tone))
          ? (obj.tone as LayoutTone)
          : "info"),
        title: asString(obj.title),
        body: asString(obj.body) ?? asString(obj.text),
        text: asString(obj.text),
      };
    case "quote":
      return {
        type: "quote",
        speaker: asString(obj.speaker) ?? asString(obj.author),
        text: asString(obj.text) ?? asString(obj.body) ?? asString(obj.quote),
        body: asString(obj.body),
      };
    case "panels": {
      const rawItems = asArray(obj.items ?? obj.panels);
      const items = rawItems
        .map((item) => {
          if (!item || typeof item !== "object") return null;
          const o = item as Record<string, unknown>;
          return {
            number: o.number ?? o.index,
            shot: asString(o.shot) ?? asString(o.angle) ?? asString(o.camera),
            visual: asString(o.visual) ?? asString(o.composition) ?? asString(o.lighting),
            dialogue: asString(o.dialogue) ?? asString(o.text) ?? asString(o.sfx),
          } as LayoutPanel;
        })
        .filter(Boolean) as LayoutPanel[];
      return { type: "panels", title: asString(obj.title), items };
    }
    case "checklist": {
      const rawItems = asArray(obj.items);
      const items = rawItems.map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const o = item as Record<string, unknown>;
          return {
            text: asString(o.text) ?? asString(o.label) ?? asString(o.title) ?? "",
            done: Boolean(o.done ?? o.checked),
          };
        }
        return String(item);
      });
      return { type: "checklist", title: asString(obj.title), items } as LayoutBlock;
    }
    default:
      return null;
  }
}

export function normalizeBlocks(raw: unknown): LayoutBlock[] {
  if (Array.isArray(raw)) {
    return raw.map(normalizeBlock).filter(Boolean) as LayoutBlock[];
  }
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.blocks)) {
      return obj.blocks.map(normalizeBlock).filter(Boolean) as LayoutBlock[];
    }
    const one = normalizeBlock(obj);
    return one ? [one] : [];
  }
  return [];
}

export interface ParsedSegment {
  type: "text" | "layout";
  value?: string;
  blocks?: LayoutBlock[];
  raw?: string;
  /** True for a fallback text segment from an unclosed layout fence. */
  unclosed?: boolean;
}

const FENCE_RE = /```origin-layout\b[^\n]*\n?([\s\S]*?)```/g;

/** Strip layout fence markers so broken output still renders as readable text. */
function cleanBrokenLayoutFence(value: string): string {
  const stripped = value
    .replace(/^```origin-layout\b[^\n]*\n?/u, "")
    .replace(/\n?```\s*$/u, "")
    .trim();
  return stripped || value.trim();
}

export function parseSegments(content: string, streaming: boolean): ParsedSegment[] {
  const segments: ParsedSegment[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  const re = new RegExp(FENCE_RE.source, "g");
  while ((m = re.exec(content)) !== null) {
    if (m.index > lastIndex) {
      const text = content.slice(lastIndex, m.index);
      if (text.trim()) segments.push({ type: "text", value: text });
    }
    const raw = m[1] ?? "";
    let parsed: unknown = null;
    let ok = false;
    try {
      parsed = JSON.parse(raw.trim());
      ok = true;
    } catch {
      ok = false;
    }
    if (ok) {
      const blocks = normalizeBlocks(parsed);
      if (blocks.length > 0) {
        segments.push({ type: "layout", blocks, raw });
      } else {
        // valid JSON but no recognizable blocks: keep cleaned raw text
        const text = cleanBrokenLayoutFence(content.slice(m.index, m.index + m[0].length));
        if (text) segments.push({ type: "text", value: text });
      }
    } else {
      // malformed: keep cleaned raw fence text so Markdown renders it
      const text = cleanBrokenLayoutFence(content.slice(m.index, m.index + m[0].length));
      if (text) segments.push({ type: "text", value: text });
    }
    lastIndex = m.index + m[0].length;
  }

  const tail = content.slice(lastIndex);
  const openIdx = tail.indexOf("```origin-layout");
  if (openIdx !== -1) {
    if (openIdx > 0) {
      const text = tail.slice(0, openIdx);
      if (text.trim()) segments.push({ type: "text", value: text });
    }
    // Unclosed fence: hide raw JSON noise while streaming, but after the
    // stream ends always fall back to cleaned text so a reply is never blank.
    if (!streaming) {
      const text = cleanBrokenLayoutFence(tail.slice(openIdx));
      if (text) segments.push({ type: "text", value: text, unclosed: true });
    }
  } else {
    if (tail.trim()) segments.push({ type: "text", value: tail });
  }

  // While streaming an unclosed fence-only answer has no visible segment.
  // After streaming, the fallback above already produced one.
  if (segments.length === 0 && !streaming && content.trim()) {
    segments.push({ type: "text", value: content });
  }
  return segments;
}

export function hasOriginLayout(content: string): boolean {
  return /```origin-layout/.test(content);
}

/**
 * True when a finished reply has something a writer can actually read.
 * Whitespace-only replies, unclosed-fence-only replies and empty layouts are
 * treated as empty so the workspace can offer a retry instead of silence.
 */
export function hasVisibleAssistantContent(content: string): boolean {
  if (!content.trim()) return false;
  const segments = parseSegments(content, false);
  for (const segment of segments) {
    if (segment.type === "layout") {
      if ((segment.blocks ?? []).some((block) => blockToText(block).trim().length > 0)) {
        return true;
      }
    } else if (!segment.unclosed && segment.value?.trim()) {
      return true;
    }
  }
  return false;
}

function blockToText(block: LayoutBlock): string {
  const lines: string[] = [];
  switch (block.type) {
    case "summary": {
      if (block.title) lines.push(block.title);
      if (block.body) lines.push(block.body);
      break;
    }
    case "section": {
      if (block.title) lines.push(block.title);
      if (block.body) lines.push(block.body);
      break;
    }
    case "cards": {
      if (block.title) lines.push(block.title);
      for (const c of block.items ?? []) {
        if (c.title) lines.push(`- ${c.title}${c.tag ? ` (${c.tag})` : ""}`);
        if (c.body) lines.push(`  ${c.body}`);
      }
      break;
    }
    case "steps": {
      if (block.title) lines.push(block.title);
      (block.items ?? []).forEach((s, i) => {
        lines.push(`${i + 1}. ${s.title ?? ""}`);
        if (s.body) lines.push(`   ${s.body}`);
      });
      break;
    }
    case "callout": {
      if (block.title) lines.push(block.title);
      if (block.body) lines.push(block.body);
      break;
    }
    case "quote": {
      if (block.speaker) lines.push(block.speaker);
      if (block.text) lines.push(`"${block.text}"`);
      break;
    }
    case "panels": {
      if (block.title) lines.push(block.title);
      for (const p of block.items ?? []) {
        lines.push(`Panel ${p.number ?? ""}`.trim());
        if (p.shot) lines.push(`Shot: ${p.shot}`);
        if (p.visual) lines.push(`Visual: ${p.visual}`);
        if (p.dialogue) lines.push(`Dialogue: ${p.dialogue}`);
      }
      break;
    }
    case "checklist": {
      if (block.title) lines.push(block.title);
      for (const item of block.items ?? []) {
        if (typeof item === "string") lines.push(`- [ ] ${item}`);
        else {
          const t = (item as { text?: string }).text ?? "";
          const done = (item as { done?: boolean }).done;
          lines.push(`- [${done ? "x" : " "}] ${t}`);
        }
      }
      break;
    }
  }
  return lines.join("\n");
}

export function extractReadableText(content: string): string {
  const segments = parseSegments(content, false);
  const out: string[] = [];
  for (const seg of segments) {
    if (seg.type === "text") {
      if (seg.value?.trim()) out.push(seg.value.trim());
    } else if (seg.blocks) {
      for (const b of seg.blocks) {
        const t = blockToText(b);
        if (t.trim()) out.push(t);
      }
    }
  }
  return out.join("\n\n").trim();
}

const TONE_CLASSES: Record<LayoutTone, string> = {
  tip: "border-s-2 border-s-ok/50 text-ink-soft",
  warning: "border-s-2 border-s-accent/60 text-ink-soft",
  info: "border-s-2 border-s-line text-ink-soft",
  success: "border-s-2 border-s-ok/50 text-ink-soft",
};

const TONE_ICON: Record<LayoutTone, typeof Info> = {
  tip: Lightbulb,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle2,
};

function BlockShell({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("py-1", className)}>{children}</div>;
}

function BlockTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="agent-block-enter mb-2.5 px-2 text-[19px] font-bold leading-snug tracking-[-0.01em] text-ink sm:px-2.5 sm:text-[21px]">
      {children}
    </h3>
  );
}

export function AgentLayoutBlocks({ blocks }: { blocks: LayoutBlock[] }) {
  return (
    <div className="space-y-5">
      {blocks.map((block, idx) => {
        const key = `${block.type}-${idx}`;
        switch (block.type) {
          case "summary":
            return (
              <div key={key} className="agent-block-enter flex items-stretch gap-3 px-2 py-0.5 sm:px-2.5">
                <span aria-hidden="true" className="agent-editorial-bar my-1 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  {block.title ? (
                    <h3 className="text-[19px] font-bold leading-snug tracking-[-0.01em] text-ink sm:text-[21px]">
                      {block.title}
                    </h3>
                  ) : null}
                  {block.body ? (
                    <div className="text-[14.5px] leading-8 text-ink">
                      <MarkdownRenderer content={block.body} />
                    </div>
                  ) : null}
                </div>
              </div>
            );
          case "section":
            return (
              <BlockShell key={key} className="px-2 py-0 sm:px-2.5">
                {block.title ? <BlockTitle>{block.title}</BlockTitle> : null}
                {block.body ? (
                  <div className="text-[14.5px] leading-8 text-ink-soft">
                    <MarkdownRenderer content={block.body} />
                  </div>
                ) : null}
              </BlockShell>
            );
          case "cards":
            return (
              <div key={key} className="space-y-3.5">
                {block.title ? <BlockTitle>{block.title}</BlockTitle> : null}
                <div className="grid grid-cols-1 gap-5 px-2.5 sm:px-3 md:grid-cols-2">
                  {(block.items ?? []).map((card, i) => (
                    <div key={i} className="agent-block-enter flex items-start gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14.5px] font-bold text-ink">{card.title}</span>
                          {card.tag ? (
                            <span className="shrink-0 text-[11px] font-semibold text-[var(--mode-text,var(--muted))]">
                              {card.tag}
                            </span>
                          ) : null}
                        </div>
                        {card.body ? (
                          <div className="text-[14px] leading-8 text-ink-soft">
                            <MarkdownRenderer content={card.body} />
                          </div>
                        ) : null}
                      </div>
                      <span className="agent-editorial-num mt-1 grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full text-[12px] font-bold leading-none tabular-nums">
                        {i + 1}
                      </span>
                      <span aria-hidden="true" className="agent-editorial-bar my-0.5 shrink-0 self-stretch" />
                    </div>
                  ))}
                </div>
              </div>
            );
          case "steps":
            return (
              <div key={key} className="space-y-3.5">
                {block.title ? <BlockTitle>{block.title}</BlockTitle> : null}
                <ol className="space-y-4 px-2.5 sm:px-3">
                  {(block.items ?? []).map((step, i) => (
                    <li key={i} className="agent-block-enter flex items-start gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        {step.title ? (
                          <p className="text-[14.5px] font-bold leading-7 text-ink">{step.title}</p>
                        ) : null}
                        {step.body ? (
                          <div className="text-[14px] leading-8 text-ink-soft">
                            <MarkdownRenderer content={step.body} />
                          </div>
                        ) : null}
                      </div>
                      <span className="agent-editorial-num mt-1 grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full text-[12px] font-bold leading-none tabular-nums">
                        {i + 1}
                      </span>
                      <span aria-hidden="true" className="agent-editorial-bar my-0.5 shrink-0 self-stretch" />
                    </li>
                  ))}
                </ol>
              </div>
            );
          case "callout": {
            const tone = block.tone ?? "info";
            const Icon = TONE_ICON[tone];
            return (
              <div
                key={key}
                className={cn("agent-block-enter flex gap-2.5 ps-4 pe-2 py-0.5 sm:ps-4", TONE_CLASSES[tone])}
              >
                <Icon className="mt-1.5 h-3.5 w-3.5 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  {block.title ? <p className="mb-0.5 text-[13.5px] font-bold text-ink">{block.title}</p> : null}
                  {block.body ? (
                    <div className="text-[13.5px] leading-8">
                      <MarkdownRenderer content={block.body} />
                    </div>
                  ) : null}
                </div>
              </div>
            );
          }
          case "quote":
            return (
              <blockquote
                key={key}
                className="agent-block-enter flex items-stretch gap-3 px-2.5 text-ink sm:px-3"
              >
                <span aria-hidden="true" className="agent-editorial-bar my-1 shrink-0" />
                <div className="min-w-0 flex-1">
                  {block.text ? (
                    <p className="text-[14.5px] italic leading-8 text-ink">“{block.text}”</p>
                  ) : null}
                  {block.speaker ? (
                    <footer className="mt-1 text-[11.5px] font-medium text-muted">— {block.speaker}</footer>
                  ) : null}
                </div>
              </blockquote>
            );
          case "panels":
            return (
              <div key={key} className="space-y-3.5">
                {block.title ? <BlockTitle>{block.title}</BlockTitle> : null}
                <div className="grid grid-cols-1 gap-4 px-2.5 sm:px-3 sm:grid-cols-2">
                  {(block.items ?? []).map((panel, i) => (
                    <div key={i} className="border-b border-line/50 pb-3 last:border-b-0 sm:border-b-0 sm:border-s sm:border-line sm:ps-3 sm:pb-0">
                      <p className="text-[11.5px] font-bold text-muted">
                        Panel {panel.number ?? i + 1}
                        {panel.shot ? <span className="ms-2 font-normal">· {panel.shot}</span> : null}
                      </p>
                      <div className="mt-1 space-y-1 text-[13.5px] leading-7 text-ink-soft">
                        {panel.visual ? (
                          <p>
                            <span className="font-semibold text-ink">Visual:</span> {panel.visual}
                          </p>
                        ) : null}
                        {panel.dialogue ? (
                          <p>
                            <span className="font-semibold text-ink">Dialogue:</span> {panel.dialogue}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          case "checklist":
            return (
              <div key={key} className="space-y-2.5">
                {block.title ? <BlockTitle>{block.title}</BlockTitle> : null}
                <ul className="space-y-3 px-2.5 sm:px-3">
                  {(block.items ?? []).map((item, i) => {
                    const text = typeof item === "string" ? item : (item as { text?: string }).text ?? "";
                    const done = typeof item === "string" ? false : Boolean((item as { done?: boolean }).done);
                    return (
                      <li key={i} className="agent-block-enter flex items-start gap-3">
                        <span
                          className={cn(
                            "mt-1.5 grid h-4.5 w-4.5 shrink-0 place-items-center rounded border",
                            done
                              ? "border-[var(--mode-accent,var(--accent))] bg-[var(--mode-accent,var(--accent))] text-white"
                              : "border-[var(--mode-border,var(--line))] bg-transparent text-transparent",
                          )}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                        <span className="min-w-0 flex-1 text-[14px] leading-8 text-ink">{text}</span>
                        <span aria-hidden="true" className="agent-editorial-bar my-0.5 shrink-0 self-stretch" />
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
