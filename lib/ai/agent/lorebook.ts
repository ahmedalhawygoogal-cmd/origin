/**
 * Smart Story Lorebook: a pure, fast, zero-migration retrieval helper for the
 * Creative Story Agent. It turns the active project's existing records
 * (characters, Bible rules, story secrets and optional story-map pins) into a
 * compact Arabic context block matched only against the latest user turns.
 *
 * No database calls happen here. The route loads raw rows (already protected by
 * RLS) and hands them in. Every parser is defensive, so a malformed or missing
 * optional source simply contributes no entries.
 */

export interface LorebookSources {
  characters?: unknown;
  rules?: unknown;
  secrets?: unknown;
  /** Raw `story_maps.data` jsonb; pins are read safely. */
  storyMapData?: unknown;
}

export interface LorebookBuildInput {
  sources?: LorebookSources | null;
  /** Index 0 is the latest user message; older messages follow. */
  recentUserMessages: readonly string[];
  /** Base world/scene context already shown to the model, for deduping. */
  baseContext?: string | null;
}

export interface LorebookResult {
  block: string;
  matchedLabels: string[];
}

export const LOREBOOK_MAX_ENTRIES = 6;
export const LOREBOOK_MAX_CHARS = 1600;

type LoreKind = "character" | "rule" | "secret" | "pin";

interface LoreEntry {
  kind: LoreKind;
  /** Stable dedupe key from source id or normalized title. */
  key: string;
  tag: string;
  title: string;
  label: string;
  body: string;
  terms: Array<{ term: string; weight: number }>;
}

interface ParsedCharacter {
  id: string;
  name: string;
  normalizedName: string;
  firstName: string;
  roleLabel: string;
  bio: string;
  voiceSummary: string;
  visual: string;
}

interface NormalizedQuery {
  normalized: string;
  tokens: Set<string>;
  weight: number;
}

const RECENCY_WEIGHTS = [1, 0.5, 0.25] as const;

const DIACRITICS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const WORD_RE = /[a-z0-9\u0600-\u06FF]+/g;

/** Arabic stop words, already in normalized form (ة→ه, ى→ي, أإآ→ا). */
const STOPWORDS = new Set([
  "من",
  "في",
  "علي",
  "الي",
  "عن",
  "هذا",
  "هذه",
  "ذلك",
  "تلك",
  "التي",
  "الذي",
  "الذين",
  "ما",
  "ماذا",
  "لا",
  "لم",
  "لن",
  "هل",
  "كيف",
  "لماذا",
  "اين",
  "متي",
  "كان",
  "كانت",
  "يكون",
  "تكون",
  "ان",
  "انه",
  "انها",
  "ثم",
  "او",
  "مع",
  "كل",
  "بعض",
  "بعد",
  "قبل",
  "بين",
  "حول",
  "عند",
  "هو",
  "هي",
  "هم",
  "هن",
  "انت",
  "انا",
  "نحن",
  "لكن",
  "قد",
  "حتي",
  "اذا",
  "كما",
  "اي",
  "يا",
  "و",
  "ف",
  "ب",
  "ل",
  "عليه",
  "عليها",
  "فيه",
  "فيها",
  "منه",
  "منها",
  "له",
  "لها",
  "به",
  "بها",
  "اللي",
  "شي",
  "شيء",
  "الان",
  "هنا",
  "هناك",
  "نعم",
  "ربما",
  "ايضا",
  "جدا",
  "اكثر",
  "اقل",
  "حيث",
  "لان",
  "لكي",
  "كي",
  "دون",
  "ضمن",
  "نحو",
  "خلال",
  "ضد",
  "نفس",
  "مثل",
  "غير",
  "سوي",
  "عبر",
  "حين",
  "عندما",
  "بينما",
  "story",
  "please",
  "about",
  "what",
  "how",
  "why",
  "where",
  "when",
  "with",
  "from",
  "this",
  "that",
  "have",
  "into",
  "over",
  "under",
]);

/** Extra generic words that make weak Bible-rule keywords. */
const KEYWORD_STOPWORDS = new Set([
  ...STOPWORDS,
  "قاعده",
  "قانون",
  "عالم",
  "قصه",
  "مشهد",
  "شخصيه",
  "معلومه",
  "معلوم",
  "تفصيل",
  "حقيقه",
  "اشياء",
  "يجب",
  "يمكن",
  "لازم",
  "ضروري",
  "دائم",
  "دائما",
  "احيانا",
  "بدون",
  "كذلك",
]);

const ROLE_LABELS: Record<string, string> = {
  protagonist: "البطل",
  antagonist: "الخصم",
  ally: "حليف",
  mentor: "مرشد",
  other: "شخصية",
};

/**
 * Arabic-aware normalization: strips tashkeel/tatweel, folds alef variants to
 * ا, replaces ة with ه and ى with ي, lowercases Latin and collapses whitespace.
 */
export function normalizeArabicText(input: unknown): string {
  if (typeof input !== "string" || !input) return "";
  return input
    .replace(DIACRITICS_RE, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeNormalized(normalized: string): string[] {
  if (!normalized) return [];
  return normalized.match(WORD_RE) ?? [];
}

function compactText(value: unknown, max: number): string {
  if (typeof value !== "string" || max <= 0) return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return "";
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
}

function asString(value: unknown, max = 120): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function addTerm(map: Map<string, number>, raw: string, weight: number): void {
  const term = normalizeArabicText(raw);
  if (term.length < 2) return;
  const existing = map.get(term);
  if (existing === undefined || weight > existing) map.set(term, weight);
}

function termsToArray(map: Map<string, number>): Array<{ term: string; weight: number }> {
  return [...map].map(([term, weight]) => ({ term, weight }));
}

function parseVoiceCard(value: unknown): { style: string; tics: string } {
  if (!value || typeof value !== "object") return { style: "", tics: "" };
  const raw = value as Record<string, unknown>;
  return {
    style: compactText(raw.style, 80),
    tics: compactText(raw.tics, 80),
  };
}

function parseCharacters(raw: unknown): ParsedCharacter[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): ParsedCharacter[] => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const name = compactText(row.name, 80);
    const normalizedName = normalizeArabicText(name);
    if (!name || !normalizedName) return [];
    const roleKey = typeof row.role === "string" ? row.role.trim().toLowerCase() : "";
    const voice = parseVoiceCard(row.voice_card);
    const voiceSummary = compactText(
      [voice.style, voice.tics].filter(Boolean).join(" — "),
      80,
    );
    const visualSource =
      typeof row.visual_tag === "string" && row.visual_tag.trim()
        ? row.visual_tag
        : row.appearance_prompt;
    return [
      {
        id: asString(row.id, 80),
        name,
        normalizedName,
        firstName: normalizedName.split(" ")[0] ?? "",
        roleLabel: ROLE_LABELS[roleKey] ?? "شخصية",
        bio: compactText(row.bio, 150),
        voiceSummary,
        visual: compactText(visualSource, 70),
      },
    ];
  });
}

function buildCharacterEntries(characters: ParsedCharacter[]): LoreEntry[] {
  return characters.map((character) => {
    const terms = new Map<string, number>();
    addTerm(terms, character.normalizedName, 3);
    if (
      character.normalizedName.includes(" ") &&
      character.firstName.length >= 3 &&
      character.firstName !== character.normalizedName
    ) {
      addTerm(terms, character.firstName, 1.6);
    }
    const parts = [`الدور: ${character.roleLabel}`];
    if (character.bio) parts.push(`نبذة: ${character.bio}`);
    if (character.voiceSummary) parts.push(`الصوت: ${character.voiceSummary}`);
    if (character.visual) parts.push(`المظهر: ${character.visual}`);
    return {
      kind: "character",
      key: `character:${character.id || character.normalizedName}`,
      tag: "شخصية",
      title: character.name,
      label: `شخصية: ${character.name}`,
      body: parts.join(" | "),
      terms: termsToArray(terms),
    };
  });
}

function buildRuleEntries(raw: unknown): LoreEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item, index): LoreEntry[] => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const key = compactText(row.key, 120);
    const value = compactText(row.value, 220);
    if (!key && !value) return [];
    const title = key || "قاعدة عالم";
    const normalizedTitle = normalizeArabicText(key);
    const normalizedValue = normalizeArabicText(value);
    const terms = new Map<string, number>();
    if (normalizedTitle.length >= 2) addTerm(terms, normalizedTitle, 2.6);
    const seen = new Set<string>();
    for (const token of tokenizeNormalized(`${normalizedTitle} ${normalizedValue}`)) {
      if (token.length < 4 || KEYWORD_STOPWORDS.has(token) || seen.has(token)) continue;
      seen.add(token);
      addTerm(terms, token, 1);
      if (seen.size >= 12) break;
    }
    const id = asString(row.id, 80);
    return [
      {
        kind: "rule",
        key: `rule:${id || `${normalizedTitle || "rule"}-${index}`}`,
        tag: "قاعدة عالم",
        title,
        label: `قاعدة: ${title}`,
        body: value || "—",
        terms: termsToArray(terms),
      },
    ];
  });
}

function buildSecretEntries(
  raw: unknown,
  characters: ParsedCharacter[],
): LoreEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item, index): LoreEntry[] => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const title = compactText(row.title, 120);
    const content = compactText(row.content, 200);
    if (!title && !content) return [];
    const normalizedTitle = normalizeArabicText(title);
    const normalizedContent = normalizeArabicText(content);
    const combined = `${normalizedTitle} ${normalizedContent}`;
    const terms = new Map<string, number>();
    if (normalizedTitle.length >= 2) addTerm(terms, normalizedTitle, 2.6);
    const seen = new Set<string>();
    for (const token of tokenizeNormalized(normalizedTitle)) {
      if (token.length < 4 || KEYWORD_STOPWORDS.has(token) || seen.has(token)) continue;
      seen.add(token);
      addTerm(terms, token, 1);
      if (seen.size >= 8) break;
    }
    for (const character of characters) {
      const fullMatch =
        character.normalizedName.length >= 3 &&
        combined.includes(character.normalizedName);
      const firstMatch =
        character.normalizedName.includes(" ") &&
        character.firstName.length >= 3 &&
        combined.includes(character.firstName);
      if (fullMatch) addTerm(terms, character.normalizedName, 2.2);
      if (firstMatch && character.firstName !== character.normalizedName) {
        addTerm(terms, character.firstName, 1.2);
      }
    }
    const status =
      row.status === "revealed" ? "مكشوف" : row.status === "hidden" ? "مخفي" : "";
    const suffix = status ? ` | الحالة: ${status}` : "";
    const id = asString(row.id, 80);
    const titleDisplay = title || "سر بلا عنوان";
    return [
      {
        kind: "secret",
        key: `secret:${id || normalizedTitle || `secret-${index}`}`,
        tag: "سر — للمؤلف فقط",
        title: titleDisplay,
        label: `سر (للكاتب): ${titleDisplay}`,
        body: `${content || "—"}${suffix}`,
        terms: termsToArray(terms),
      },
    ];
  });
}

function extractPinRows(storyMapData: unknown): Record<string, unknown>[] {
  let data = storyMapData;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data) as unknown;
    } catch {
      return [];
    }
  }
  if (!data || typeof data !== "object") return [];
  const pins = (data as Record<string, unknown>).pins;
  if (!Array.isArray(pins)) return [];
  return pins.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === "object",
  );
}

function buildPinEntries(
  rawMap: unknown,
  characters: ParsedCharacter[],
): LoreEntry[] {
  const nameById = new Map(
    characters.filter((character) => character.id).map((c) => [c.id, c.name]),
  );
  return extractPinRows(rawMap).flatMap((row, index): LoreEntry[] => {
    const name = compactText(row.name, 80);
    const normalizedName = normalizeArabicText(name);
    if (!name || !normalizedName) return [];
    const terms = new Map<string, number>();
    addTerm(terms, normalizedName, 3);
    if (normalizedName.includes(" ")) {
      for (const token of tokenizeNormalized(normalizedName)) {
        if (token.length >= 3 && token !== normalizedName) addTerm(terms, token, 1.2);
      }
    }
    const note = compactText(row.note, 150);
    const linkedIds = Array.isArray(row.characterIds)
      ? row.characterIds.filter((id): id is string => typeof id === "string")
      : [];
    const linkedNames = linkedIds
      .map((id) => nameById.get(id))
      .filter((value): value is string => Boolean(value));
    const parts: string[] = [];
    if (note) parts.push(note);
    if (linkedNames.length > 0) {
      parts.push(`مرتبط بـ: ${linkedNames.slice(0, 3).join("، ")}`);
    }
    const id = asString(row.id, 80);
    return [
      {
        kind: "pin",
        key: `pin:${id || normalizedName || `pin-${index}`}`,
        tag: "موقع",
        title: name,
        label: `موقع: ${name}`,
        body: parts.join(" | ") || "موقع في خريطة العالم",
        terms: termsToArray(terms),
      },
    ];
  });
}

function collectEntries(sources: LorebookSources | null | undefined): LoreEntry[] {
  if (!sources) return [];
  const characters = parseCharacters(sources.characters);
  const all = [
    ...buildCharacterEntries(characters),
    ...buildRuleEntries(sources.rules),
    ...buildSecretEntries(sources.secrets, characters),
    ...buildPinEntries(sources.storyMapData, characters),
  ];
  const seenKeys = new Set<string>();
  const seenContent = new Set<string>();
  const unique: LoreEntry[] = [];
  for (const entry of all) {
    const contentKey = `${normalizeArabicText(entry.title)}|${normalizeArabicText(entry.body)}`;
    if (seenKeys.has(entry.key) || seenContent.has(contentKey)) continue;
    seenKeys.add(entry.key);
    seenContent.add(contentKey);
    unique.push(entry);
  }
  return unique;
}

function prepareQueries(messages: readonly string[]): NormalizedQuery[] {
  return messages
    .slice(0, RECENCY_WEIGHTS.length)
    .map((message, index) => {
      const normalized = normalizeArabicText(message);
      return {
        normalized,
        tokens: new Set(tokenizeNormalized(normalized)),
        weight: RECENCY_WEIGHTS[index],
      };
    })
    .filter((query) => Boolean(query.normalized) && query.weight > 0);
}

function termMatches(query: NormalizedQuery, term: string): boolean {
  if (!term) return false;
  if (term.includes(" ")) return query.normalized.includes(term);
  if (term.length >= 3) return query.normalized.includes(term);
  return query.tokens.has(term);
}

function scoreEntry(entry: LoreEntry, queries: NormalizedQuery[]): number {
  let score = 0;
  for (const query of queries) {
    for (const { term, weight } of entry.terms) {
      if (termMatches(query, term)) score += query.weight * weight;
    }
  }
  return score;
}

function alreadyInBase(entry: LoreEntry, baseNorm: string): boolean {
  if (!baseNorm) return false;
  const titleNorm = normalizeArabicText(entry.title);
  const bodyNorm = normalizeArabicText(entry.body);
  if (bodyNorm.length >= 20 && baseNorm.includes(bodyNorm)) return true;
  if (
    titleNorm.length >= 3 &&
    bodyNorm.length >= 12 &&
    baseNorm.includes(`${titleNorm} ${bodyNorm}`)
  ) {
    return true;
  }
  const lineNorm = normalizeArabicText(
    `[${entry.tag}] ${entry.title}: ${entry.body}`,
  );
  return lineNorm.length >= 24 && baseNorm.includes(lineNorm);
}

/**
 * Picks the top matching entries from the active world and formats them into a
 * compact Arabic context block. Returns an empty block when nothing matches.
 * Hard limits: 6 entries and 1600 characters including the header/footer.
 */
export function buildLorebookContext(input: LorebookBuildInput): LorebookResult {
  const empty: LorebookResult = { block: "", matchedLabels: [] };
  try {
    const queries = prepareQueries(input.recentUserMessages ?? []);
    if (queries.length === 0) return empty;

    const entries = collectEntries(input.sources);
    if (entries.length === 0) return empty;

    const baseNorm = normalizeArabicText(input.baseContext ?? "");
    const scored = entries
      .map((entry, index) => ({
        entry,
        index,
        score: scoreEntry(entry, queries),
      }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index);
    if (scored.length === 0) return empty;

    const selected: LoreEntry[] = [];
    const seenKeys = new Set<string>();
    const seenContent = new Set<string>();
    for (const item of scored) {
      if (selected.length >= LOREBOOK_MAX_ENTRIES) break;
      const { entry } = item;
      if (seenKeys.has(entry.key)) continue;
      const contentKey = `${normalizeArabicText(entry.title)}|${normalizeArabicText(entry.body)}`;
      if (seenContent.has(contentKey)) continue;
      if (alreadyInBase(entry, baseNorm)) continue;
      seenKeys.add(entry.key);
      seenContent.add(contentKey);
      selected.push(entry);
    }
    if (selected.length === 0) return empty;

    const header =
      "==================== LOREBOOK (مرجع سريع من بيانات العالم) ====================\n" +
      "مدخلات مختصرة ذات صلة بالسؤال الحالي. التزم بها للاتساق؛ الأسرار للمؤلف فقط ولا تُكشف للقارئ إلا إذا كان السؤال عنها.";
    const footer = "==================== END LOREBOOK ====================";
    if (header.length + footer.length + 1 > LOREBOOK_MAX_CHARS) return empty;

    const lines: string[] = [];
    const labels: string[] = [];
    // header + footer + the newline that joins header to the first line.
    let used = header.length + footer.length + 1;
    for (const entry of selected) {
      if (lines.length >= LOREBOOK_MAX_ENTRIES) break;
      const remaining = LOREBOOK_MAX_CHARS - used - 1;
      if (remaining < 24) break;
      const prefix = `- [${entry.tag}] ${entry.title}: `;
      let line: string;
      if (entry.body && remaining > prefix.length + 12) {
        line = `${prefix}${compactText(entry.body, remaining - prefix.length)}`;
      } else {
        const titleOnly = `- [${entry.tag}] ${entry.title}`;
        if (titleOnly.length > remaining) break;
        line = titleOnly;
      }
      if (line.length > remaining) line = line.slice(0, remaining);
      lines.push(line);
      labels.push(compactText(entry.label, 80));
      used += line.length + 1;
    }
    if (lines.length === 0) return empty;

    const block = [header, ...lines, footer].join("\n");
    return {
      block: block.length <= LOREBOOK_MAX_CHARS ? block : block.slice(0, LOREBOOK_MAX_CHARS),
      matchedLabels: labels,
    };
  } catch {
    return empty;
  }
}
