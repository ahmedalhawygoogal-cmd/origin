/**
 * Pure typographic clean-up for the "حسّن الخط" button. It never calls a
 * provider and never touches the quota: it only tidies spacing and punctuation
 * so that the chosen font reads as typeset script.
 */

const ARABIC_COMMA = "،";
const ARABIC_SEMICOLON = "؛";
const ARABIC_QUESTION = "؟";

/** Punctuation that must sit tight against the word before it. */
const TIGHT_BEFORE = /[ \t]+([،؛.,:!?؟…])/g;
/** Punctuation that needs one space after it. */
const SPACE_AFTER = /([،؛:])(?=\S)/g;
/** Sentence enders get one space after, unless the next char is a closer. */
const SPACE_AFTER_SENTENCE = /([.!?؟…])(?=[^\s.!?؟…،؛)\]}»"'’”—-])/g;

export function beautifyScriptText(input: string): string {
  if (!input) return "";

  let text = input
    // Normalise invisible/odd spacing first.
    .replace(/\u00a0/g, " ")
    .replace(/\t+/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ ]{2,}/g, " ");

  // Latin punctuation → Arabic punctuation where the script is Arabic.
  text = text
    .replace(/(\p{Script=Arabic})[ ]*,/gu, `$1${ARABIC_COMMA}`)
    .replace(/(\p{Script=Arabic})[ ]*;/gu, `$1${ARABIC_SEMICOLON}`)
    .replace(/(\p{Script=Arabic})[ ]*\?/gu, `$1${ARABIC_QUESTION}`)
    .replace(/\.{3,}/g, "…")
    .replace(/…{2,}/g, "…");

  text = text
    .replace(TIGHT_BEFORE, "$1")
    .replace(SPACE_AFTER, "$1 ")
    .replace(SPACE_AFTER_SENTENCE, "$1 ");

  // No space just inside brackets, quotes or dashes.
  text = text
    .replace(/([([{«"'“])[ ]+/g, "$1")
    .replace(/[ ]+([)\]}»"'”])/g, "$1")
    .replace(/[ ]+([—–])[ ]+/g, " $1 ");

  // Trim each line, then allow at most one blank line between paragraphs.
  const lines = text.split("\n").map((line) => line.trim());
  const out: string[] = [];
  for (const line of lines) {
    if (line === "" && (out.length === 0 || out[out.length - 1] === "")) continue;
    out.push(line);
  }
  while (out.length > 0 && out[out.length - 1] === "") out.pop();

  return out.join("\n");
}
