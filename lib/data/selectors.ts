import type { MockDatabase } from "./seed";
import type {
  CanonProposal,
  Character,
  Project,
  Scene,
  SceneImage,
  SceneProposal,
  RoleplaySession,
} from "./types";
import { QUOTA_LIMITS, type QuotaSurface } from "./types";

export function getProject(db: MockDatabase, id: string): Project | undefined {
  return db.projects.find((p) => p.id === id);
}

export function projectScenes(db: MockDatabase, projectId: string): Scene[] {
  return db.scenes
    .filter((s) => s.project_id === projectId)
    .sort((a, b) => a.order_index - b.order_index);
}

export function projectCharacters(
  db: MockDatabase,
  projectId: string,
): Character[] {
  return db.characters
    .filter((c) => c.project_id === projectId)
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function getScene(db: MockDatabase, sceneId: string): Scene | undefined {
  return db.scenes.find((s) => s.id === sceneId);
}

export function sceneProposals(
  db: MockDatabase,
  sceneId: string,
): SceneProposal[] {
  return db.sceneProposals
    .filter((p) => p.scene_id === sceneId && p.status === "pending")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function projectCanonProposals(
  db: MockDatabase,
  projectId: string,
): CanonProposal[] {
  return db.canonProposals
    .filter((p) => p.project_id === projectId && p.status === "pending")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function sceneSession(
  db: MockDatabase,
  sceneId: string,
): RoleplaySession | undefined {
  return db.roleplaySessions.find((s) => s.scene_id === sceneId);
}

export function activeSceneImage(
  db: MockDatabase,
  sceneId: string,
): SceneImage | undefined {
  return db.images.find((i) => i.scene_id === sceneId && i.is_active);
}

export function sceneImages(db: MockDatabase, sceneId: string): SceneImage[] {
  return db.images
    .filter((i) => i.scene_id === sceneId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function quotaFor(db: MockDatabase, surface: QuotaSurface) {
  return {
    used: db.quota[surface],
    limit: QUOTA_LIMITS[surface],
    remaining: Math.max(0, QUOTA_LIMITS[surface] - db.quota[surface]),
  };
}

export function sceneWordCount(scene: Scene): number {
  return scene.blocks.reduce(
    (total, block) =>
      total + block.text.trim().split(/\s+/).filter(Boolean).length,
    0,
  );
}

export function projectStats(db: MockDatabase, projectId: string) {
  return {
    scenes: db.scenes.filter((s) => s.project_id === projectId).length,
    characters: db.characters.filter((c) => c.project_id === projectId).length,
  };
}
