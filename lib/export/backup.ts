import { newId } from "@/lib/data/ids";
import type {
  Block,
  CanonFact,
  CanonProposal,
  CanonProposalItem,
  Character,
  LanguageMode,
  Project,
  RoleplaySession,
  RoleplayTurn,
  Scene,
  SceneImage,
  SceneProposal,
  StyleLock,
} from "@/lib/data/types";
import {
  BLOCK_TYPES,
  CHARACTER_ROLES,
  SCENE_STATUSES,
} from "@/lib/data/types";
import { t } from "@/lib/i18n";

/** A human-readable backup: the whole universe in one Markdown file. */

const blockLabels: Record<string, string> = {
  action: "حركة",
  dialogue: "حوار",
  parenthetical: "توجيه أداء",
  transition: "انتقال",
};

function canonSection(project: Project): string {
  if (project.canon.length === 0) return "_لا توجد قواعد بعد._";
  return project.canon.map((fact) => `- **${fact.key}:** ${fact.value}`).join("\n");
}

function characterSection(characters: Character[]): string {
  if (characters.length === 0) return "_لا توجد شخصيات بعد._";
  return characters
    .map((character) =>
      [
        `### ${character.name || "بلا اسم"}`,
        `- **الدور:** ${t(`bible.role.${character.role}`)}`,
        character.bio ? `- **نبذة:** ${character.bio}` : "",
        character.voice_card.style ? `- **أسلوب الكلام:** ${character.voice_card.style}` : "",
        character.voice_card.vocabulary
          ? `- **المفردات:** ${character.voice_card.vocabulary}`
          : "",
        character.voice_card.tics ? `- **عبارات متكررة:** ${character.voice_card.tics}` : "",
        character.appearance_prompt ? `- **الوصف البصري:** ${character.appearance_prompt}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n\n");
}

function sceneSection(scene: Scene, index: number): string {
  const header = `## مشهد ${index + 1} — ${scene.title || t("script.untitled")}`;
  const meta = `_الحالة: ${t(`script.status.${scene.status}`)} · اللغة: ${
    scene.language_hint ?? "تلقائي"
  }_`;

  const body =
    scene.blocks.length === 0
      ? "_لا توجد مقاطع بعد._"
      : scene.blocks
          .map((block) => {
            const label = blockLabels[block.type] ?? block.type;
            if (block.type === "dialogue") {
              return `**${block.speaker_name || label}:** ${block.text}`;
            }
            if (block.type === "parenthetical") {
              return `_(${block.text})_`;
            }
            return `> **${label}:** ${block.text}`;
          })
          .join("\n\n");

  return [
    header,
    meta,
    scene.beat ? `**الفكرة:** ${scene.beat}` : "",
    scene.summary ? `**الملخص:** ${scene.summary}` : "",
    "",
    body,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildProjectMarkdown(input: {
  project: Project;
  characters: Character[];
  scenes: Scene[];
}): string {
  const { project, characters, scenes } = input;

  return [
    `# ${project.title || t("script.untitled")}`,
    "",
    `_نسخة احتياطية من Origin — ${new Date().toISOString().slice(0, 10)}_`,
    "",
    `- **النوع:** ${project.genre}`,
    `- **النبرة:** ${project.tone}`,
    `- **لغة السرد:** ${project.language_mode}`,
    project.logline ? `\n**اللوغلاين:** ${project.logline}` : "",
    project.summary ? `\n**ملخص القصة:** ${project.summary}` : "",
    "",
    "---",
    "",
    "## قواعد العالم",
    "",
    canonSection(project),
    "",
    "## الشخصيات",
    "",
    characterSection(characters),
    "",
    "## السيناريو",
    "",
    scenes.map(sceneSection).join("\n\n---\n\n") || "_لا توجد مشاهد بعد._",
    "",
  ]
    .filter((part) => part !== "")
    .join("\n");
}

/** ASCII-only name: every browser and file system keeps it as written. */
export function backupFilename(): string {
  return `origin-backup-${new Date().toISOString().slice(0, 10)}.md`;
}

export function downloadMarkdown(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ------------------------------------------------------------------ */
/* Versioned JSON backup                                               */
/* ------------------------------------------------------------------ */

export const BACKUP_FORMAT = "origin-backup" as const;
export const BACKUP_VERSION = 1 as const;
/** Version 2 holds every project in the app in one file. */
export const FULL_BACKUP_VERSION = 2 as const;

/** A full, machine-restorable project snapshot. */
export interface ProjectBackup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  project: Project;
  scenes: Scene[];
  characters: Character[];
  canonProposals: CanonProposal[];
  sceneProposals: SceneProposal[];
  roleplaySessions: RoleplaySession[];
  images: SceneImage[];
}

export interface ProjectBackupSource {
  project: Project;
  scenes: Scene[];
  characters: Character[];
  canonProposals: CanonProposal[];
  sceneProposals: SceneProposal[];
  roleplaySessions: RoleplaySession[];
  images: SceneImage[];
}

/** Every project in the app, each as a complete single-project snapshot. */
export interface FullAppBackup {
  format: typeof BACKUP_FORMAT;
  version: typeof FULL_BACKUP_VERSION;
  exportedAt: string;
  projects: ProjectBackupSource[];
}

export type OriginBackup = ProjectBackup | FullAppBackup;

/** Flattens either backup version into the same per-project list. */
export function backupProjects(backup: OriginBackup): ProjectBackupSource[] {
  if (backup.version === BACKUP_VERSION) {
    return [
      {
        project: backup.project,
        scenes: backup.scenes,
        characters: backup.characters,
        canonProposals: backup.canonProposals,
        sceneProposals: backup.sceneProposals,
        roleplaySessions: backup.roleplaySessions,
        images: backup.images,
      },
    ];
  }
  return backup.projects;
}

export function buildProjectBackup(input: ProjectBackupSource): string {
  const payload: ProjectBackup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    project: input.project,
    scenes: input.scenes,
    characters: input.characters,
    canonProposals: input.canonProposals,
    sceneProposals: input.sceneProposals,
    roleplaySessions: input.roleplaySessions,
    images: input.images,
  };
  return JSON.stringify(payload, null, 2);
}

export function buildFullBackup(sources: ProjectBackupSource[]): string {
  const payload: FullAppBackup = {
    format: BACKUP_FORMAT,
    version: FULL_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    projects: sources,
  };
  return JSON.stringify(payload, null, 2);
}

/** ASCII-only name: every browser and file system keeps it as written. */
export function backupJsonFilename(): string {
  return `origin-backup-${new Date().toISOString().slice(0, 10)}.json`;
}

/** ASCII-only name: every browser and file system keeps it as written. */
export function fullBackupFilename(): string {
  return `origin-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
}

export function downloadJson(filename: string, content: string): void {
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

class BackupReadError extends Error {}

function failBackup(message: string): never {
  throw new BackupReadError(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) failBackup(`النسخة الاحتياطية ناقصة: ${label}.`);
  return value;
}

function readArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) failBackup(`النسخة الاحتياطية ناقصة: ${label}.`);
  return value;
}

function readString(value: unknown, label: string): string {
  if (typeof value !== "string") failBackup(`النسخة الاحتياطية ناقصة: ${label}.`);
  return value;
}

function readNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    failBackup(`النسخة الاحتياطية ناقصة: ${label}.`);
  }
  return value;
}

function readBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    failBackup(`النسخة الاحتياطية ناقصة: ${label}.`);
  }
  return value;
}

function readEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  label: string,
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    failBackup(`النسخة الاحتياطية ناقصة: ${label}.`);
  }
  return value as T;
}

function readNullableString(value: unknown, label: string): string | null {
  if (value === null) return null;
  if (typeof value === "string") return value;
  failBackup(`النسخة الاحتياطية ناقصة: ${label}.`);
}

function readNullableNumber(value: unknown, label: string): number | null {
  if (value === null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  failBackup(`النسخة الاحتياطية ناقصة: ${label}.`);
}

const LANGUAGE_MODES = ["ar", "en", "mixed"] as const;
const PROPOSAL_STATUSES = ["pending", "accepted", "rejected"] as const;
const ROLEPLAY_ROLES = ["referee", "character", "user"] as const;
const CANON_OPS = ["add", "modify", "remove"] as const;

function readStyleLock(value: unknown, label: string): StyleLock {
  const raw = readRecord(value, label);
  const palette = readArray(raw.palette, `${label}: الألوان`);
  if (!palette.every((color) => typeof color === "string")) {
    failBackup(`النسخة الاحتياطية ناقصة: ${label}.`);
  }
  return {
    palette: palette as string[],
    descriptor: readString(raw.descriptor, `${label}: الوصف`),
    negative: readString(raw.negative, `${label}: النفي`),
  };
}

function readCanonFact(value: unknown, index: number): CanonFact {
  const raw = readRecord(value, `قاعدة العالم ${index + 1}`);
  return {
    id: readString(raw.id, "معرّف قاعدة العالم"),
    key: readString(raw.key, "مفتاح قاعدة العالم"),
    value: readString(raw.value, "قيمة قاعدة العالم"),
  };
}

function readProject(value: unknown): Project {
  const raw = readRecord(value, "المشروع");
  const project: Project = {
    id: readString(raw.id, "معرّف المشروع"),
    owner_id: readString(raw.owner_id, "مالك المشروع"),
    title: readString(raw.title, "عنوان المشروع"),
    logline: readString(raw.logline, "لوغلاين المشروع"),
    genre: readString(raw.genre, "نوع المشروع"),
    tone: readString(raw.tone, "نبرة المشروع"),
    language_mode: readEnum<LanguageMode>(raw.language_mode, LANGUAGE_MODES, "لغة السرد"),
    canon: readArray(raw.canon, "قواعد العالم").map(readCanonFact),
    summary: readString(raw.summary, "ملخص المشروع"),
    style_lock: readStyleLock(raw.style_lock, "قفل الأسلوب"),
    created_at: readString(raw.created_at, "تاريخ إنشاء المشروع"),
    updated_at: readString(raw.updated_at, "تاريخ تحديث المشروع"),
  };
  if ("world_style_tag" in raw) {
    project.world_style_tag = readNullableString(raw.world_style_tag, "وسم أسلوب العالم");
  }
  if ("rolling_summary" in raw) {
    project.rolling_summary = readNullableString(raw.rolling_summary, "الملخص الجاري");
  }
  if ("rolling_through" in raw) {
    project.rolling_through = readNullableNumber(raw.rolling_through, "رقم الملخص الجاري");
  }
  if ("rolling_fingerprint" in raw) {
    project.rolling_fingerprint = readNullableString(raw.rolling_fingerprint, "بصمة الملخص الجاري");
  }
  return project;
}

function readCharacter(value: unknown, index: number): Character {
  const raw = readRecord(value, `الشخصية ${index + 1}`);
  const voice = readRecord(raw.voice_card, `بطاقة صوت الشخصية ${index + 1}`);
  const character: Character = {
    id: readString(raw.id, "معرّف الشخصية"),
    project_id: readString(raw.project_id, "مشروع الشخصية"),
    name: readString(raw.name, "اسم الشخصية"),
    role: readEnum(raw.role, CHARACTER_ROLES, "دور الشخصية"),
    bio: readString(raw.bio, "نبذة الشخصية"),
    voice_card: {
      style: readString(voice.style, "أسلوب كلام الشخصية"),
      vocabulary: readString(voice.vocabulary, "مفردات الشخصية"),
      tics: readString(voice.tics, "عبارات الشخصية"),
    },
    appearance_prompt: readString(raw.appearance_prompt, "الوصف البصري للشخصية"),
    sort_order: readNumber(raw.sort_order, "ترتيب الشخصية"),
  };
  if ("visual_tag" in raw) {
    character.visual_tag = readNullableString(raw.visual_tag, "وسم الشخصية");
  }
  return character;
}

function readBlock(value: unknown, index: number): Block {
  const raw = readRecord(value, `مقطع السيناريو ${index + 1}`);
  const block: Block = {
    id: readString(raw.id, "معرّف مقطع السيناريو"),
    type: readEnum(raw.type, BLOCK_TYPES, "نوع مقطع السيناريو"),
    text: readString(raw.text, "نص مقطع السيناريو"),
  };
  if ("character_id" in raw && raw.character_id !== null) {
    block.character_id = readString(raw.character_id, "شخصية المقطع");
  }
  if ("speaker_name" in raw && raw.speaker_name !== null) {
    block.speaker_name = readString(raw.speaker_name, "اسم المتحدث في المقطع");
  }
  return block;
}

function readScene(value: unknown, index: number): Scene {
  const raw = readRecord(value, `المشهد ${index + 1}`);
  const scene: Scene = {
    id: readString(raw.id, "معرّف المشهد"),
    project_id: readString(raw.project_id, "مشروع المشهد"),
    order_index: readNumber(raw.order_index, "ترتيب المشهد"),
    title: readString(raw.title, "عنوان المشهد"),
    beat: readString(raw.beat, "فكرة المشهد"),
    blocks: readArray(raw.blocks, "مقاطع المشهد").map(readBlock),
    status: readEnum(raw.status, SCENE_STATUSES, "حالة المشهد"),
    summary: readString(raw.summary, "ملخص المشهد"),
    updated_at: readString(raw.updated_at, "تاريخ تحديث المشهد"),
  };
  if ("language_hint" in raw && raw.language_hint !== null) {
    scene.language_hint = readEnum<LanguageMode>(
      raw.language_hint,
      LANGUAGE_MODES,
      "لغة المشهد",
    );
  }
  if ("share_token" in raw) {
    scene.share_token = readNullableString(raw.share_token, "رمز مشاركة المشهد");
  }
  if ("visual_brief" in raw) {
    scene.visual_brief = readNullableString(raw.visual_brief, "الوصف البصري للمشهد");
  }
  return scene;
}

function readCanonItems(value: unknown, label: string): CanonProposalItem[] {
  return readArray(value, label).map((item, index) => {
    const raw = readRecord(item, `${label} ${index + 1}`);
    const next: CanonProposalItem = {
      op: readEnum(raw.op, CANON_OPS, "نوع اقتراح القاعدة"),
      key: readString(raw.key, "مفتاح اقتراح القاعدة"),
      reason: readString(raw.reason, "سبب اقتراح القاعدة"),
    };
    if ("value" in raw && raw.value !== null) {
      next.value = readString(raw.value, "قيمة اقتراح القاعدة");
    }
    return next;
  });
}

function readCanonProposal(value: unknown, index: number): CanonProposal {
  const raw = readRecord(value, `اقتراح القاعدة ${index + 1}`);
  return {
    id: readString(raw.id, "معرّف اقتراح القاعدة"),
    project_id: readString(raw.project_id, "مشروع اقتراح القاعدة"),
    scene_id: readString(raw.scene_id, "مشهد اقتراح القاعدة"),
    items: readCanonItems(raw.items, "عناصر اقتراح القاعدة"),
    status: readEnum(raw.status, PROPOSAL_STATUSES, "حالة اقتراح القاعدة"),
    created_at: readString(raw.created_at, "تاريخ اقتراح القاعدة"),
  };
}

function readSceneProposal(value: unknown, index: number): SceneProposal {
  const raw = readRecord(value, `اقتراح تعديل المشهد ${index + 1}`);
  return {
    id: readString(raw.id, "معرّف اقتراح التعديل"),
    project_id: readString(raw.project_id, "مشروع اقتراح التعديل"),
    scene_id: readString(raw.scene_id, "مشهد اقتراح التعديل"),
    block_id: readNullableString(raw.block_id, "مقطع اقتراح التعديل"),
    proposed_text: readString(raw.proposed_text, "نص اقتراح التعديل"),
    status: readEnum(raw.status, PROPOSAL_STATUSES, "حالة اقتراح التعديل"),
    created_at: readString(raw.created_at, "تاريخ اقتراح التعديل"),
  };
}

function readRoleplayTurn(value: unknown, index: number): RoleplayTurn {
  const raw = readRecord(value, `سطر اللعب ${index + 1}`);
  const turn: RoleplayTurn = {
    id: readString(raw.id, "معرّف سطر اللعب"),
    role: readEnum(raw.role, ROLEPLAY_ROLES, "دور سطر اللعب"),
    text: readString(raw.text, "نص سطر اللعب"),
    created_at: readString(raw.created_at, "تاريخ سطر اللعب"),
  };
  if ("character_id" in raw && raw.character_id !== null) {
    turn.character_id = readString(raw.character_id, "شخصية سطر اللعب");
  }
  if ("speaker_name" in raw && raw.speaker_name !== null) {
    turn.speaker_name = readString(raw.speaker_name, "اسم المتحدث في سطر اللعب");
  }
  return turn;
}

function readRoleplaySession(value: unknown, index: number): RoleplaySession {
  const raw = readRecord(value, `جلسة اللعب ${index + 1}`);
  return {
    id: readString(raw.id, "معرّف جلسة اللعب"),
    project_id: readString(raw.project_id, "مشروع جلسة اللعب"),
    scene_id: readString(raw.scene_id, "مشهد جلسة اللعب"),
    transcript: readArray(raw.transcript, "حوار جلسة اللعب").map(readRoleplayTurn),
    created_at: readString(raw.created_at, "تاريخ جلسة اللعب"),
  };
}

function readSceneImage(value: unknown, index: number): SceneImage {
  const raw = readRecord(value, `الصورة ${index + 1}`);
  const image: SceneImage = {
    id: readString(raw.id, "معرّف الصورة"),
    project_id: readString(raw.project_id, "مشروع الصورة"),
    scene_id: readString(raw.scene_id, "مشهد الصورة"),
    prompt: readString(raw.prompt, "وصف الصورة"),
    provider: readString(raw.provider, "مزوّد الصورة"),
    storage_path: readNullableString(raw.storage_path, "مسار الصورة"),
    url: readNullableString(raw.url, "رابط الصورة"),
    style_lock_snapshot: readStyleLock(raw.style_lock_snapshot, "قفل أسلوب الصورة"),
    is_active: readBoolean(raw.is_active, "تفعيل الصورة"),
    is_fallback: readBoolean(raw.is_fallback, "صورة احتياطية"),
    created_at: readString(raw.created_at, "تاريخ الصورة"),
  };
  if ("seed" in raw) {
    image.seed = readNullableNumber(raw.seed, "بذرة الصورة");
  }
  return image;
}

export type BackupParseResult =
  | { ok: true; backup: OriginBackup }
  | { ok: false; error: string };

function readProjectBundle(raw: Record<string, unknown>): ProjectBackupSource {
  return {
    project: readProject(raw.project),
    scenes: readArray(raw.scenes, "المشاهد").map(readScene),
    characters: readArray(raw.characters, "الشخصيات").map(readCharacter),
    canonProposals: readArray(raw.canonProposals, "اقتراحات القواعد").map(
      readCanonProposal,
    ),
    sceneProposals: readArray(raw.sceneProposals, "اقتراحات المشاهد").map(
      readSceneProposal,
    ),
    roleplaySessions: readArray(raw.roleplaySessions, "جلسات اللعب").map(
      readRoleplaySession,
    ),
    images: readArray(raw.images, "الصور").map(readSceneImage),
  };
}

/**
 * Parses and strictly validates a JSON backup, version 1 (one project) or
 * version 2 (all projects). Never throws.
 */
export function parseBackup(text: string): BackupParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "الملف ليس JSON صالحًا." };
  }
  try {
    if (!isRecord(raw)) failBackup("الملف لا يحتوي نسخة احتياطية صالحة.");
    if (raw.format !== BACKUP_FORMAT) {
      failBackup("هذا الملف ليس نسخة احتياطية من Origin.");
    }
    const exportedAt = readString(raw.exportedAt, "تاريخ التصدير");
    if (raw.version === BACKUP_VERSION) {
      const backup: ProjectBackup = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt,
        ...readProjectBundle(raw),
      };
      return { ok: true, backup };
    }
    if (raw.version === FULL_BACKUP_VERSION) {
      const projects = readArray(raw.projects, "العوالم").map((entry, index) =>
        readProjectBundle(readRecord(entry, `العالم ${index + 1}`)),
      );
      const backup: FullAppBackup = {
        format: BACKUP_FORMAT,
        version: FULL_BACKUP_VERSION,
        exportedAt,
        projects,
      };
      return { ok: true, backup };
    }
    failBackup("إصدار النسخة الاحتياطية غير مدعوم.");
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof BackupReadError
          ? error.message
          : "النسخة الاحتياطية ناقصة أو تالفة.",
    };
  }
}

export interface ExpandBackupOptions {
  /** Assigns the restored copy to the current user or active owner context. */
  ownerId: string;
  /** Titles already in the studio; an exact match gets the imported suffix. */
  existingTitles: readonly string[];
}

export interface ExpandedProjectBackup {
  project: Project;
  scenes: Scene[];
  characters: Character[];
  canonProposals: CanonProposal[];
  sceneProposals: SceneProposal[];
  roleplaySessions: RoleplaySession[];
  images: SceneImage[];
}

const copyStyleLock = (lock: StyleLock): StyleLock => ({
  palette: [...lock.palette],
  descriptor: lock.descriptor,
  negative: lock.negative,
});

/**
 * Turns a validated backup into new rows with fresh IDs. Every reference
 * (project, scene, character, block) is remapped consistently so a restore
 * never overwrites existing rows or breaks links between the new rows.
 */
export function expandProjectBackup(
  backup: ProjectBackupSource,
  options: ExpandBackupOptions,
): ExpandedProjectBackup {
  const now = new Date().toISOString();
  const projectId = newId("project");
  const titleTaken = options.existingTitles.includes(backup.project.title);

  const project: Project = {
    ...backup.project,
    id: projectId,
    owner_id: options.ownerId,
    title: titleTaken ? `${backup.project.title} (مستورد)` : backup.project.title,
    canon: backup.project.canon.map((fact) => ({
      id: newId("fact"),
      key: fact.key,
      value: fact.value,
    })),
    style_lock: copyStyleLock(backup.project.style_lock),
    created_at: now,
    updated_at: now,
  };

  const characterIds = new Map<string, string>();
  const characters: Character[] = backup.characters.map((character) => {
    const id = newId("char");
    characterIds.set(character.id, id);
    return {
      ...character,
      id,
      project_id: projectId,
      voice_card: { ...character.voice_card },
    };
  });

  const sceneIds = new Map<string, string>();
  for (const scene of backup.scenes) sceneIds.set(scene.id, newId("scene"));

  const blockIds = new Map<string, string>();
  const scenes: Scene[] = backup.scenes.map((scene) => {
    const id = sceneIds.get(scene.id) as string;
    const blocks: Block[] = scene.blocks.map((block) => {
      const blockId = newId("blk");
      blockIds.set(`${scene.id}:${block.id}`, blockId);
      const next: Block = { id: blockId, type: block.type, text: block.text };
      if (block.character_id) {
        const mapped = characterIds.get(block.character_id);
        if (mapped) next.character_id = mapped;
      }
      if (block.speaker_name !== undefined) next.speaker_name = block.speaker_name;
      return next;
    });
    return {
      ...scene,
      id,
      project_id: projectId,
      blocks,
      // A restored copy must not keep the old public share link.
      share_token: null,
    };
  });

  const canonProposals: CanonProposal[] = [];
  for (const proposal of backup.canonProposals) {
    const sceneId = sceneIds.get(proposal.scene_id);
    if (!sceneId) continue;
    canonProposals.push({
      ...proposal,
      id: newId("canon"),
      project_id: projectId,
      scene_id: sceneId,
      items: proposal.items.map((item) => ({ ...item })),
    });
  }

  const sceneProposals: SceneProposal[] = [];
  for (const proposal of backup.sceneProposals) {
    const sceneId = sceneIds.get(proposal.scene_id);
    if (!sceneId) continue;
    const blockId = proposal.block_id
      ? blockIds.get(`${proposal.scene_id}:${proposal.block_id}`) ?? null
      : null;
    sceneProposals.push({
      ...proposal,
      id: newId("edit"),
      project_id: projectId,
      scene_id: sceneId,
      block_id: blockId,
    });
  }

  const seenSessionScenes = new Set<string>();
  const roleplaySessions: RoleplaySession[] = [];
  for (const session of backup.roleplaySessions) {
    const sceneId = sceneIds.get(session.scene_id);
    if (!sceneId || seenSessionScenes.has(sceneId)) continue;
    seenSessionScenes.add(sceneId);
    const transcript: RoleplayTurn[] = session.transcript.map((turn) => {
      const next: RoleplayTurn = {
        id: newId("turn"),
        role: turn.role,
        text: turn.text,
        created_at: turn.created_at,
      };
      if (turn.character_id) {
        const mapped = characterIds.get(turn.character_id);
        if (mapped) next.character_id = mapped;
      }
      if (turn.speaker_name !== undefined) next.speaker_name = turn.speaker_name;
      return next;
    });
    roleplaySessions.push({
      ...session,
      id: newId("rp"),
      project_id: projectId,
      scene_id: sceneId,
      transcript,
    });
  }

  const activeImageScenes = new Set<string>();
  const images: SceneImage[] = [];
  for (const image of backup.images) {
    const sceneId = sceneIds.get(image.scene_id);
    if (!sceneId) continue;
    let isActive = image.is_active;
    if (isActive) {
      if (activeImageScenes.has(sceneId)) isActive = false;
      else activeImageScenes.add(sceneId);
    }
    images.push({
      ...image,
      id: newId("img"),
      project_id: projectId,
      scene_id: sceneId,
      // Stored image files are not part of a JSON backup and belong to the old
      // project; drop old paths and signed URLs instead of dangling links.
      storage_path: null,
      url: null,
      is_active: isActive,
      style_lock_snapshot: copyStyleLock(image.style_lock_snapshot),
    });
  }

  return {
    project,
    scenes,
    characters,
    canonProposals,
    sceneProposals,
    roleplaySessions,
    images,
  };
}
