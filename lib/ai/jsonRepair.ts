/**
 * Tolerant JSON extraction for model output.
 *
 * Arabic prose often arrives with unescaped quotes, raw newlines, lone
 * backslashes or a truncated ending. A strict JSON.parse throws on any of
 * those, which used to send onboarding and the image brief to their offline
 * fallbacks. This repair pass walks the text once, escapes invalid characters
 * inside strings, escapes stray inner quotes and closes open strings/brackets.
 */

function repairJson(input: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  const stack: string[] = [];

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];

    if (inString) {
      if (escaped) {
        out += char;
        escaped = false;
        continue;
      }
      if (char === "\\") {
        const next = input[index + 1] ?? "";
        if (/["\\/bfnrt]/.test(next)) {
          out += char;
          escaped = true;
          continue;
        }
        if (next === "u" && /^[0-9a-fA-F]{4}$/.test(input.slice(index + 2, index + 6))) {
          out += char;
          escaped = true;
          continue;
        }
        // Lone backslash is not a valid escape in JSON.
        out += "\\\\";
        continue;
      }
      if (char === '"') {
        // A closing quote is followed by whitespace and then a structural
        // delimiter or the end of the text. Any other quote is inner text.
        let look = index + 1;
        while (look < input.length && /\s/.test(input[look])) look += 1;
        const next = input[look] ?? "";
        const closes =
          next === "" || next === "," || next === ":" || next === "}" || next === "]";
        if (closes) {
          inString = false;
          out += char;
        } else {
          out += '\\"';
        }
        continue;
      }
      if (char === "\n") {
        out += "\\n";
        continue;
      }
      if (char === "\r") {
        out += "\\r";
        continue;
      }
      if (char === "\t") {
        out += "\\t";
        continue;
      }
      if (char < " ") {
        out += " ";
        continue;
      }
      out += char;
      continue;
    }

    if (char === '"') {
      inString = true;
      out += char;
      continue;
    }
    if (char === "{" || char === "[") {
      stack.push(char);
      out += char;
      continue;
    }
    if (char === "}" || char === "]") {
      if (stack.length > 0) stack.pop();
      out += char;
      continue;
    }
    out += char;
  }

  if (inString) out += '"';
  out = out.replace(/[\s,]+$/, "");
  if (out.endsWith(":")) out = out.replace(/:\s*$/, "");
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    out += stack[index] === "{" ? "}" : "]";
  }
  return out;
}

/**
 * Parses a JSON object from raw model text. Accepts code fences, a short
 * preface, repaired Arabic strings and a response that was cut off mid-value.
 */
export function parseLooseJson(raw: string): unknown {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/^\uFEFF/, "").replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  if (start < 0) return null;

  const closedEnd = cleaned.lastIndexOf("}");
  const candidates = [
    closedEnd > start ? cleaned.slice(start, closedEnd + 1) : "",
    cleaned.slice(start),
  ].filter(Boolean);

  for (const candidate of candidates) {
    const repaired = repairJson(candidate);
    for (const attempt of [
      candidate,
      repaired,
      repaired.replace(/,\s*([}\]])/g, "$1"),
    ]) {
      try {
        return JSON.parse(attempt) as unknown;
      } catch {
        // Try the next repair.
      }
    }
  }
  return null;
}

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const parsed = parseLooseJson(raw);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
}
