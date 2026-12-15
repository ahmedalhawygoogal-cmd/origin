import type {
  Block,
  CanonFact,
  CanonProposal,
  CanonProposalItem,
  Character,
  CharacterRole,
  LanguageMode,
  Project,
  ProposalStatus,
  RoleplayRole,
  RoleplaySession,
  RoleplayTurn,
  Scene,
  SceneImage,
  SceneProposal,
  SceneStatus,
  StyleLock,
} from "../types";

/**
 * Postgres row shapes (snake_case, jsonb as unknown) and the mappers that turn
 * them into the domain types in `lib/data/types.ts`. Keeping the mapping here
 * means the rest of the app never sees a database shape.
 */

export interface ProfileRow {
  id: string;
  display_name: string | null;
  bio?: string | null;
  email: string | null;
  locale: string | null;
}

export interface ProjectRow {
  id: string;
  owner_id: string;
  title: string | null;
  logline: string | null;
  genre: string | null;
  tone: string | null;
  language_mode: string | null;
  canon: unknown;
  summary: string | null;
  style_lock: unknown;
  world_style_tag?: string | null;
  rolling_summary?: string | null;
  rolling_through?: number | null;
  rolling_fingerprint?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CharacterRow {
  id: string;
  project_id: string;
  name: string | null;
  role: string | null;
  bio: string | null;
  voice_card: unknown;
  appearance_prompt: string | null;
  visual_tag?: string | null;
  sort_order: number | null;
}

export interface SceneRow {
  id: string;
  project_id: string;
  order_index: number | null;
  title: string | null;
  beat: string | null;
  blocks: unknown;
  status: string | null;
  summary: string | null;
  language_hint: string | null;
  share_token?: string | null;
  visual_brief?: string | null;
  updated_at: string;
}

export interface CanonProposalRow {
  id: string;
  project_id: string;
  scene_id: string;
  items: unknown;
  status: string | null;
  created_at: string;
}

export interface SceneProposalRow {
  id: string;
  project_id: string;
  scene_id: string;
  block_id: string | null;
  proposed_text: string | null;
  status: string | null;
  created_at: string;
}

export interface RoleplaySessionRow {
  id: string;
  project_id: string;
  scene_id: string;
  transcript: unknown;
  created_at: string;
}

export interface SceneImageRow {
  id: string;
  project_id: string;
  scene_id: string;
  prompt: string | null;
  provider: string | null;
  storage_path: string | null;
  style_lock_snapshot: unknown;
  is_active: boolean | null;
  is_fallback: boolean | null;
  seed?: number | string | null;
  created_at: string;
}

const DEFAULT_STYLE_LOCK: StyleLock = {
  palette: [],
  descriptor: "",
  negative: "",
};

const asString = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

function asStyleLock(value: unknown): StyleLock {
  if (!value || typeof value !== "object") return DEFAULT_STYLE_LOCK;
  const raw = value as Partial<StyleLock>;
  return {
    palette: Array.isArray(raw.palette)
      ? raw.palette.filter((color): color is string => typeof color === "string")
      : [],
    descriptor: asString(raw.descriptor),
    negative: asString(raw.negative),
  };
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function toCanon(value: unknown): CanonFact[] {
  return asArray(value).flatMap((item): CanonFact[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Partial<CanonFact>;
    if (typeof raw.key !== "string") return [];
    return [
      {
        id: asString(raw.id, raw.key),
        key: raw.key,
        value: asString(raw.value),
      },
    ];
  });
}

export function toBlocks(value: unknown): Block[] {
  return asArray(value).flatMap((item): Block[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Partial<Block>;
    if (typeof raw.id !== "string" || typeof raw.type !== "string") return [];
    return [
      {
        id: raw.id,
        type: raw.type,
        text: asString(raw.text),
        ...(raw.character_id ? { character_id: raw.character_id } : {}),
        ...(raw.speaker_name ? { speaker_name: raw.speaker_name } : {}),
      },
    ];
  });
}

function toCanonItems(value: unknown): CanonProposalItem[] {
  return asArray(value).flatMap((item): CanonProposalItem[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Partial<CanonProposalItem>;
    if (typeof raw.key !== "string") return [];
    const op: CanonProposalItem["op"] =
      raw.op === "add" || raw.op === "remove" ? raw.op : "modify";
    return [
      {
        op,
        key: raw.key,
        reason: asString(raw.reason),
        ...(typeof raw.value === "string" ? { value: raw.value } : {}),
      },
    ];
  });
}

function toTranscript(value: unknown): RoleplayTurn[] {
  return asArray(value).flatMap((item): RoleplayTurn[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Partial<RoleplayTurn>;
    if (typeof raw.id !== "string" || typeof raw.text !== "string") return [];
    const role: RoleplayRole =
      raw.role === "user" || raw.role === "character" ? raw.role : "referee";
    return [
      {
        id: raw.id,
        role,
        text: raw.text,
        created_at: asString(raw.created_at, new Date(0).toISOString()),
        ...(raw.character_id ? { character_id: raw.character_id } : {}),
        ...(raw.speaker_name ? { speaker_name: raw.speaker_name } : {}),
      },
    ];
  });
}

export function toProfile(row: ProfileRow) {
  return {
    id: row.id,
    display_name: asString(row.display_name),
    bio: asString(row.bio),
    email: asString(row.email),
    locale: "ar" as const,
  };
}

export function toProject(row: ProjectRow): Project {
  const mode: LanguageMode =
    row.language_mode === "ar" || row.language_mode === "en"
      ? row.language_mode
      : "mixed";
  return {
    id: row.id,
    owner_id: row.owner_id,
    title: asString(row.title),
    logline: asString(row.logline),
    genre: asString(row.genre, "scifi"),
    tone: asString(row.tone, "dark"),
    language_mode: mode,
    canon: toCanon(row.canon),
    summary: asString(row.summary),
    style_lock: asStyleLock(row.style_lock),
    // Omitted while the column is missing, so an un-migrated database still loads.
    ...(row.world_style_tag !== undefined ? { world_style_tag: row.world_style_tag } : {}),
    ...(row.rolling_summary !== undefined ? { rolling_summary: row.rolling_summary } : {}),
    ...(row.rolling_through !== undefined ? { rolling_through: row.rolling_through } : {}),
    ...(row.rolling_fingerprint !== undefined
      ? { rolling_fingerprint: row.rolling_fingerprint }
      : {}),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function toCharacter(row: CharacterRow): Character {
  const role: CharacterRole =
    row.role === "protagonist" ||
    row.role === "antagonist" ||
    row.role === "ally" ||
    row.role === "mentor"
      ? row.role
      : "other";
  const voice = (row.voice_card ?? {}) as Partial<Character["voice_card"]>;
  return {
    id: row.id,
    project_id: row.project_id,
    name: asString(row.name),
    role,
    bio: asString(row.bio),
    voice_card: {
      style: asString(voice.style),
      vocabulary: asString(voice.vocabulary),
      tics: asString(voice.tics),
    },
    appearance_prompt: asString(row.appearance_prompt),
    ...(row.visual_tag !== undefined ? { visual_tag: row.visual_tag } : {}),
    sort_order: row.sort_order ?? 0,
  };
}

export function toScene(row: SceneRow): Scene {
  const status: SceneStatus =
    row.status === "draft" || row.status === "script" || row.status === "locked"
      ? row.status
      : "beats";
  const hint: LanguageMode | undefined =
    row.language_hint === "ar" ||
    row.language_hint === "en" ||
    row.language_hint === "mixed"
      ? row.language_hint
      : undefined;
  return {
    id: row.id,
    project_id: row.project_id,
    order_index: row.order_index ?? 0,
    title: asString(row.title),
    beat: asString(row.beat),
    blocks: toBlocks(row.blocks),
    status,
    summary: asString(row.summary),
    ...(hint ? { language_hint: hint } : {}),
    // Omitted while the column is missing, so an un-migrated database can still
    // save scenes; a revoke writes an explicit null.
    ...(row.share_token !== undefined ? { share_token: row.share_token } : {}),
    ...(row.visual_brief !== undefined ? { visual_brief: row.visual_brief } : {}),
    updated_at: row.updated_at,
  };
}

function toStatus(value: string | null): ProposalStatus {
  return value === "accepted" || value === "rejected" ? value : "pending";
}

export function toCanonProposal(row: CanonProposalRow): CanonProposal {
  return {
    id: row.id,
    project_id: row.project_id,
    scene_id: row.scene_id,
    items: toCanonItems(row.items),
    status: toStatus(row.status),
    created_at: row.created_at,
  };
}

export function toSceneProposal(row: SceneProposalRow): SceneProposal {
  return {
    id: row.id,
    project_id: row.project_id,
    scene_id: row.scene_id,
    block_id: row.block_id,
    proposed_text: asString(row.proposed_text),
    status: toStatus(row.status),
    created_at: row.created_at,
  };
}

export function toRoleplaySession(row: RoleplaySessionRow): RoleplaySession {
  return {
    id: row.id,
    project_id: row.project_id,
    scene_id: row.scene_id,
    transcript: toTranscript(row.transcript),
    created_at: row.created_at,
  };
}

export function toSceneImage(
  row: SceneImageRow,
  url: string | null,
): SceneImage {
  return {
    id: row.id,
    project_id: row.project_id,
    scene_id: row.scene_id,
    prompt: asString(row.prompt),
    provider: asString(row.provider),
    storage_path: row.storage_path,
    url,
    style_lock_snapshot: asStyleLock(row.style_lock_snapshot),
    is_active: Boolean(row.is_active),
    is_fallback: Boolean(row.is_fallback),
    ...(row.seed !== undefined
      ? { seed: row.seed === null ? null : Number(row.seed) }
      : {}),
    created_at: row.created_at,
  };
}

/* ------------------------------------------------------------------ */
/* Domain -> row. Only what the database stores is sent.               */
/* ------------------------------------------------------------------ */

export function profileToRow(profile: {
  id: string;
  display_name: string;
  bio: string;
  locale: string;
}) {
  return {
    id: profile.id,
    display_name: profile.display_name,
    bio: profile.bio,
    locale: profile.locale,
  };
}

export function projectToRow(project: Project) {
  return {
    id: project.id,
    owner_id: project.owner_id,
    title: project.title,
    logline: project.logline,
    genre: project.genre,
    tone: project.tone,
    language_mode: project.language_mode,
    canon: project.canon,
    summary: project.summary,
    style_lock: project.style_lock,
    ...(project.world_style_tag !== undefined
      ? { world_style_tag: project.world_style_tag }
      : {}),
    ...(project.rolling_summary !== undefined
      ? { rolling_summary: project.rolling_summary }
      : {}),
    ...(project.rolling_through !== undefined
      ? { rolling_through: project.rolling_through }
      : {}),
    ...(project.rolling_fingerprint !== undefined
      ? { rolling_fingerprint: project.rolling_fingerprint }
      : {}),
    created_at: project.created_at,
    updated_at: project.updated_at,
  };
}

export function characterToRow(character: Character) {
  return {
    id: character.id,
    project_id: character.project_id,
    name: character.name,
    role: character.role,
    bio: character.bio,
    voice_card: character.voice_card,
    appearance_prompt: character.appearance_prompt,
    ...(character.visual_tag !== undefined ? { visual_tag: character.visual_tag } : {}),
    sort_order: character.sort_order,
  };
}

export function sceneToRow(scene: Scene) {
  return {
    id: scene.id,
    project_id: scene.project_id,
    order_index: scene.order_index,
    title: scene.title,
    beat: scene.beat,
    blocks: scene.blocks,
    status: scene.status,
    summary: scene.summary,
    language_hint: scene.language_hint ?? null,
    ...(scene.share_token !== undefined ? { share_token: scene.share_token } : {}),
    ...(scene.visual_brief !== undefined ? { visual_brief: scene.visual_brief } : {}),
    updated_at: scene.updated_at,
  };
}

export function canonProposalToRow(proposal: CanonProposal) {
  return {
    id: proposal.id,
    project_id: proposal.project_id,
    scene_id: proposal.scene_id,
    items: proposal.items,
    status: proposal.status,
    created_at: proposal.created_at,
  };
}

export function sceneProposalToRow(proposal: SceneProposal) {
  return {
    id: proposal.id,
    project_id: proposal.project_id,
    scene_id: proposal.scene_id,
    block_id: proposal.block_id,
    proposed_text: proposal.proposed_text,
    status: proposal.status,
    created_at: proposal.created_at,
  };
}

export function roleplaySessionToRow(session: RoleplaySession) {
  return {
    id: session.id,
    project_id: session.project_id,
    scene_id: session.scene_id,
    transcript: session.transcript,
    created_at: session.created_at,
  };
}

export function sceneImageToRow(image: SceneImage) {
  return {
    id: image.id,
    project_id: image.project_id,
    scene_id: image.scene_id,
    prompt: image.prompt,
    provider: image.provider,
    storage_path: image.storage_path,
    style_lock_snapshot: image.style_lock_snapshot,
    is_active: image.is_active,
    is_fallback: image.is_fallback,
    ...(image.seed !== undefined ? { seed: image.seed } : {}),
    created_at: image.created_at,
  };
}
