/**
 * Story Map data: character node positions, labeled relationships, and world
 * pins. It is a small JSON document per project, saved to localStorage right
 * away and mirrored to `public.story_maps` when Supabase is active.
 */

export type RelationKind = "ally" | "enemy" | "family" | "secret" | "custom";

export interface StoryRelationship {
  id: string;
  from: string;
  to: string;
  label: string;
  kind: RelationKind;
}

export interface StoryMapNodePos {
  x: number;
  y: number;
}

export interface WorldPin {
  id: string;
  x: number;
  y: number;
  name: string;
  note: string;
  characterIds: string[];
  sceneIds: string[];
}

export interface StoryMapData {
  version: 1;
  nodes: Record<string, StoryMapNodePos>;
  relationships: StoryRelationship[];
  pins: WorldPin[];
  mapImageUrl: string | null;
}

export const RELATION_PRESETS: {
  kind: Exclude<RelationKind, "custom">;
  label: string;
}[] = [
  { kind: "ally", label: "حليف" },
  { kind: "enemy", label: "خصم" },
  { kind: "family", label: "عائلة" },
  { kind: "secret", label: "سر مشترك" },
];

const RELATION_KINDS: RelationKind[] = [
  "ally",
  "enemy",
  "family",
  "secret",
  "custom",
];

const STORY_MAP_KEY_PREFIX = "origin.story-map.v1.";

export function storyMapStorageKey(projectId: string): string {
  return `${STORY_MAP_KEY_PREFIX}${projectId}`;
}

export function createEmptyStoryMap(): StoryMapData {
  return {
    version: 1,
    nodes: {},
    relationships: [],
    pins: [],
    mapImageUrl: null,
  };
}

function clampCoord(value: unknown, fallback = 50): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(6, Math.min(94, n)) * 10) / 10;
}

function asText(value: unknown, max = 240): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function asIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter(
        (item): item is string => typeof item === "string" && item.length > 0,
      ),
    ),
  ];
}

export const MAX_MAP_IMAGE_BYTES = 1024 * 1024; // 1MB binary cap

export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return dataUrl.length;
  const header = dataUrl.slice(0, comma);
  const payload = dataUrl.slice(comma + 1);
  if (/;base64$/i.test(header)) {
    const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
  }
  return payload.length;
}

export function normalizeStoryMapImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (!url) return null;
  if (/^data:image\//i.test(url)) {
    if (!/^data:image\/(webp|jpeg|jpg|png|gif|avif);base64,/i.test(url)) {
      return null;
    }
    return estimateDataUrlBytes(url) <= MAX_MAP_IMAGE_BYTES ? url : null;
  }
  if (url.length > 1500) return null;
  return /^(https?:\/\/|\/\/|\/)/i.test(url) ? url : null;
}

function normalizeImageUrl(value: unknown): string | null {
  return normalizeStoryMapImageUrl(value);
}

export function normalizeStoryMap(raw: unknown): StoryMapData {
  if (!raw || typeof raw !== "object") return createEmptyStoryMap();
  const source = raw as Partial<StoryMapData> & Record<string, unknown>;

  const nodes: Record<string, StoryMapNodePos> = {};
  if (
    source.nodes &&
    typeof source.nodes === "object" &&
    !Array.isArray(source.nodes)
  ) {
    for (const [id, pos] of Object.entries(
      source.nodes as Record<string, unknown>,
    )) {
      if (!id || !pos || typeof pos !== "object") continue;
      const point = pos as Partial<StoryMapNodePos>;
      nodes[id] = { x: clampCoord(point.x), y: clampCoord(point.y) };
    }
  }

  const relationships: StoryRelationship[] = [];
  if (Array.isArray(source.relationships)) {
    source.relationships.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      const rel = item as Partial<StoryRelationship>;
      if (
        typeof rel.from !== "string" ||
        typeof rel.to !== "string" ||
        !rel.from ||
        !rel.to ||
        rel.from === rel.to
      ) {
        return;
      }
      const kind = RELATION_KINDS.includes(rel.kind as RelationKind)
        ? (rel.kind as RelationKind)
        : "custom";
      relationships.push({
        id: asText(rel.id, 80) || `rel-${index}`,
        from: rel.from,
        to: rel.to,
        label: asText(rel.label, 40).trim() || "علاقة",
        kind,
      });
    });
  }

  const pins: WorldPin[] = [];
  if (Array.isArray(source.pins)) {
    source.pins.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      const pin = item as Partial<WorldPin>;
      pins.push({
        id: asText(pin.id, 80) || `pin-${index}`,
        x: clampCoord(pin.x),
        y: clampCoord(pin.y),
        name: asText(pin.name, 80),
        note: asText(pin.note, 400),
        characterIds: asIdList(pin.characterIds),
        sceneIds: asIdList(pin.sceneIds),
      });
    });
  }

  return {
    version: 1,
    nodes,
    relationships,
    pins,
    mapImageUrl: normalizeImageUrl(source.mapImageUrl),
  };
}

export function loadLocalStoryMap(projectId: string): StoryMapData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storyMapStorageKey(projectId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return normalizeStoryMap(parsed);
  } catch {
    return null;
  }
}

export function saveLocalStoryMap(
  projectId: string,
  data: StoryMapData,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      storyMapStorageKey(projectId),
      JSON.stringify(data),
    );
  } catch {
    // A full or blocked storage must never break the map.
  }
}

function ringPosition(index: number, total: number): StoryMapNodePos {
  const angle = -Math.PI / 2 + (index / Math.max(1, total)) * Math.PI * 2;
  const rx = total <= 2 ? 20 : 32;
  const ry = total <= 2 ? 18 : 30;
  return {
    x: clampCoord(50 + Math.cos(angle) * rx),
    y: clampCoord(50 + Math.sin(angle) * ry),
  };
}

/**
 * Adds missing character nodes and drops nodes/links for deleted characters.
 * Returns the same object when nothing changed so effects do not loop.
 */
export function reconcileStoryMap(
  data: StoryMapData,
  characters: { id: string }[],
  scenes?: { id: string }[],
): StoryMapData {
  const ids = new Set(characters.map((character) => character.id));
  const sceneIds = scenes
    ? new Set(scenes.map((scene) => scene.id))
    : null;
  const nodes: Record<string, StoryMapNodePos> = {};
  characters.forEach((character, index) => {
    const existing = data.nodes[character.id];
    nodes[character.id] = existing
      ? { x: clampCoord(existing.x), y: clampCoord(existing.y) }
      : ringPosition(index, characters.length);
  });

  const relationships = data.relationships.filter(
    (rel) => ids.has(rel.from) && ids.has(rel.to),
  );

  let pinsChanged = false;
  const pins = data.pins.map((pin) => {
    const filteredChars = pin.characterIds.filter((id) => ids.has(id));
    const filteredScenes = sceneIds
      ? pin.sceneIds.filter((id) => sceneIds.has(id))
      : pin.sceneIds;
    if (
      filteredChars.length === pin.characterIds.length &&
      filteredScenes.length === pin.sceneIds.length
    ) {
      return pin;
    }
    pinsChanged = true;
    return { ...pin, characterIds: filteredChars, sceneIds: filteredScenes };
  });

  const nodesChanged = JSON.stringify(nodes) !== JSON.stringify(data.nodes);
  const relationshipsChanged =
    relationships.length !== data.relationships.length;
  if (!nodesChanged && !relationshipsChanged && !pinsChanged) return data;
  return { ...data, nodes, relationships, pins };
}

/**
 * First-open layout: ring of character nodes plus simple role-based
 * relationships around the protagonist. The writer can edit or delete them.
 */
export function createInitialStoryMap(
  characters: { id: string; role: string }[],
): StoryMapData {
  const base = reconcileStoryMap(createEmptyStoryMap(), characters);
  if (characters.length < 2) return base;

  const hub =
    characters.find((character) => character.role === "protagonist") ??
    characters[0];
  const seen = new Set<string>();
  const relationships: StoryRelationship[] = [];

  for (const character of characters) {
    if (character.id === hub.id) continue;
    let label = "معرفة";
    let kind: RelationKind = "custom";
    if (character.role === "antagonist") {
      label = "خصم";
      kind = "enemy";
    } else if (character.role === "ally") {
      label = "حليف";
      kind = "ally";
    } else if (character.role === "mentor") {
      label = "مرشد";
      kind = "custom";
    } else if (character.role === "protagonist") {
      label = "حليف";
      kind = "ally";
    }
    const pairKey = [hub.id, character.id].sort().join("|");
    if (seen.has(pairKey)) continue;
    seen.add(pairKey);
    relationships.push({
      id: `seed-${relationships.length + 1}`,
      from: hub.id,
      to: character.id,
      label,
      kind,
    });
  }

  return { ...base, relationships };
}
