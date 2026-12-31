/**
 * Removes model-thinking text before it can reach a writer.
 *
 * Reasoning models leak their process in three ways: a `reasoning_content`
 * stream, ` thinking...</think>` tags inside `content`, or a plain preamble
 * like «Here's a thinking process:». A writer must never see any of it, so
 * every adapter runs its text through this filter.
 *
 * The filter is stateful and incremental: it holds a possible partial tag at
 * the end of a chunk and emits it only when it is known to be safe, so a tag
 * split across two SSE frames never slips through.
 */

/** Any of: `thinking`, `think` tags, opening or closing. */
const OPEN_TAG = /<think(?:ing)?>/i;
const CLOSE_TAG = /<\/think(?:ing)?>/i;

/** Plain-text preambles some models use instead of tags. */
const THINK_LABEL = /^(?:here'?s a thinking process|thinking process)\s*[:：]?\s*/i;
const LABEL_STEMS = [
  "here's a thinking process",
  "here’s a thinking process",
  "heres a thinking process",
  "thinking process",
];

const TAGS = ["<thinking>", "", "", "</thinking>"];

/** Accidental CJK or Cyrillic characters that can leak into Arabic replies. */
const FOREIGN_SCRIPT_RE = new RegExp(
  "[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\p{Script=Cyrillic}]",
  "gu",
);

/** Removes CJK and Cyrillic characters, keeping Arabic, Latin, digits and punctuation. */
export function stripForeignScripts(text: string): string {
  if (!text) return "";
  return text.replace(FOREIGN_SCRIPT_RE, "");
}

/** Length of a tag prefix that may still grow in the next chunk. */
function pendingTagLength(buffer: string): number {
  const lower = buffer.toLowerCase();
  for (const tag of TAGS) {
    const max = Math.min(tag.length - 1, lower.length);
    for (let length = max; length > 0; length -= 1) {
      if (tag.startsWith(lower.slice(-length))) return length;
    }
  }
  return 0;
}

/** True while the start of the text could still become a thinking label. */
function isPartialLabel(buffer: string): boolean {
  const lead = buffer.trimStart().toLowerCase();
  if (lead.length === 0) return true;
  if (lead.length > 32) return false;
  return LABEL_STEMS.some(
    (stem) => stem.startsWith(lead) || (lead.startsWith(stem) && !/[:：]/.test(lead)),
  );
}

export class ThinkingStreamFilter {
  private buffer = "";
  private inThinking = false;
  private skipUntilBlank = false;
  private started = false;

  push(chunk: string): string {
    if (!chunk) return "";
    this.buffer += chunk;
    let out = "";

    for (;;) {
      if (this.skipUntilBlank) {
        const end = this.buffer.search(/\n[ \t]*\n/);
        if (end < 0) {
          // A label without a blank line is not a thinking block: drop the cap
          // so a broken model cannot swallow the whole answer.
          if (this.buffer.length > 800) {
            this.buffer = "";
            this.skipUntilBlank = false;
          }
          return out;
        }
        this.buffer = this.buffer.slice(end).replace(/^\n[ \t]*\n/, "");
        this.skipUntilBlank = false;
        continue;
      }

      if (this.inThinking) {
        const close = CLOSE_TAG.exec(this.buffer);
        if (!close) {
          // Nothing inside a thinking block may ever be emitted.
          this.buffer = "";
          return out;
        }
        this.buffer = this.buffer.slice((close.index ?? 0) + close[0].length);
        this.inThinking = false;
        continue;
      }

      if (!this.started) {
        const label = THINK_LABEL.exec(this.buffer);
        if (label) {
          this.buffer = this.buffer.slice(label[0].length);
          this.skipUntilBlank = true;
          continue;
        }
        if (isPartialLabel(this.buffer)) return out;
        if (this.buffer.trim().length > 0) this.started = true;
      }

      const open = OPEN_TAG.exec(this.buffer);
      const close = CLOSE_TAG.exec(this.buffer);
      if (close && (!open || (close.index ?? 0) < (open.index ?? 0))) {
        // A stray closing tag with no matching opening tag is dropped too.
        out += this.buffer.slice(0, close.index);
        this.buffer = this.buffer.slice((close.index ?? 0) + close[0].length);
        if (out.trim().length > 0) this.started = true;
        continue;
      }
      if (open) {
        out += this.buffer.slice(0, open.index);
        this.buffer = this.buffer.slice((open.index ?? 0) + open[0].length);
        this.inThinking = true;
        this.started = true;
        if (out.trim().length > 0) this.started = true;
        continue;
      }

      const hold = pendingTagLength(this.buffer);
      if (hold > 0) {
        out += this.buffer.slice(0, this.buffer.length - hold);
        this.buffer = this.buffer.slice(this.buffer.length - hold);
        if (out.trim().length > 0) this.started = true;
        return out;
      }

      out += this.buffer;
      this.buffer = "";
      if (out.trim().length > 0) this.started = true;
      return out;
    }
  }

  /** Emits whatever is safe at the end of the stream, and nothing from a
   * thinking block that never closed. */
  flush(): string {
    const rest = (this.inThinking || this.skipUntilBlank ? "" : this.buffer).replace(
      /<\/think(?:ing)?>/gi,
      "",
    );
    this.buffer = "";
    this.inThinking = false;
    this.skipUntilBlank = false;
    return rest;
  }
}

/** Whole-text version, for a final answer that was already buffered. */
export function stripThinking(text: string): string {
  if (!text) return "";
  const filter = new ThinkingStreamFilter();
  return (filter.push(text) + filter.flush()).trim();
}
