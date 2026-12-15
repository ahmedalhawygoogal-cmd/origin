export type LanguageMode = "ar" | "en" | "mixed";
export type SceneStatus = "draft" | "beats" | "script" | "locked";
export type BlockType = "action" | "dialogue" | "parenthetical" | "transition";
export type ProposalStatus = "pending" | "accepted" | "rejected";
export type RoleplayRole = "referee" | "character" | "user";
export type QuotaSurface = "text" | "image";
export type CharacterRole =
  | "protagonist"
  | "antagonist"
  | "ally"
  | "mentor"
  | "other";

export interface Profile {
  id: string;
  display_name: string;
  /** Short writer bio shown on /profile. */
  bio: string;
  email: string;
  locale: "ar";
}

export interface CanonFact {
  id: string;
  key: string;
  value: string;
}

export interface StyleLock {
  palette: string[];
  descriptor: string;
  negative: string;
}

export interface Project {
  id: string;
  owner_id: string;
  title: string;
  logline: string;
  genre: string;
  tone: string;
  language_mode: LanguageMode;
  canon: CanonFact[];
  summary: string;
  style_lock: StyleLock;
  /** Concise English visual tag for image prompts, derived from style_lock. */
  world_style_tag?: string | null;
  /** Rolling story memory, filled by later pipeline phases. */
  rolling_summary?: string | null;
  rolling_through?: number | null;
  rolling_fingerprint?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VoiceCard {
  style: string;
  vocabulary: string;
  tics: string;
}

export interface Character {
  id: string;
  project_id: string;
  name: string;
  role: CharacterRole;
  bio: string;
  voice_card: VoiceCard;
  appearance_prompt: string;
  /** Concise English appearance tag (<= 20 words) for image prompts. */
  visual_tag?: string | null;
  sort_order: number;
}

export interface Block {
  id: string;
  type: BlockType;
  character_id?: string;
  speaker_name?: string;
  text: string;
}

export interface Scene {
  id: string;
  project_id: string;
  order_index: number;
  title: string;
  beat: string;
  blocks: Block[];
  status: SceneStatus;
  summary: string;
  language_hint?: LanguageMode;
  /** Set only while the writer shares this scene for read-only reading. */
  share_token?: string | null;
  /** Last focused English visual brief written by the image director. */
  visual_brief?: string | null;
  updated_at: string;
}

export interface CanonProposalItem {
  op: "add" | "modify" | "remove";
  key: string;
  value?: string;
  reason: string;
}

export interface CanonProposal {
  id: string;
  project_id: string;
  scene_id: string;
  items: CanonProposalItem[];
  status: ProposalStatus;
  created_at: string;
}

/** A proposed text edit to one block; nothing changes until the user accepts. */
export interface SceneProposal {
  id: string;
  project_id: string;
  scene_id: string;
  block_id: string | null;
  proposed_text: string;
  status: ProposalStatus;
  created_at: string;
}

export interface RoleplayTurn {
  id: string;
  role: RoleplayRole;
  character_id?: string;
  speaker_name?: string;
  text: string;
  created_at: string;
}

export interface RoleplaySession {
  id: string;
  project_id: string;
  scene_id: string;
  transcript: RoleplayTurn[];
  created_at: string;
}

export interface SceneImage {
  id: string;
  project_id: string;
  scene_id: string;
  prompt: string;
  provider: string;
  storage_path: string | null;
  /** Phase 1 renders a local typographic poster; Phase 2 stores a signed URL. */
  url: string | null;
  style_lock_snapshot: StyleLock;
  is_active: boolean;
  is_fallback: boolean;
  /** Seed used for this render, reused by a redraw. */
  seed?: number | null;
  created_at: string;
}

export interface QuotaStatus {
  surface: QuotaSurface;
  used: number;
  limit: number;
  resets_at: string;
}

export interface QuotaLimits {
  text: number;
  image: number;
}

export const QUOTA_LIMITS: QuotaLimits = {
  text: 50,
  image: 15,
};

export const SCENE_STATUSES: SceneStatus[] = [
  "beats",
  "draft",
  "script",
  "locked",
];

export const BLOCK_TYPES: BlockType[] = [
  "action",
  "dialogue",
  "parenthetical",
  "transition",
];

export const CHARACTER_ROLES: CharacterRole[] = [
  "protagonist",
  "antagonist",
  "ally",
  "mentor",
  "other",
];
