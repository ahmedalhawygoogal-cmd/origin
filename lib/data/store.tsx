"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  backupProjects,
  expandProjectBackup,
  type OriginBackup,
} from "@/lib/export/backup";
import { cairoDayKey } from "@/lib/format";
import { t } from "@/lib/i18n";
import { getRemoteAdapter, isAuthPendingError } from "./remote";
import { newId } from "./ids";
import {
  emptyDatabase,
  loadDatabase,
  STORAGE_KEY,
  type MockDatabase,
} from "./seed";
import {
  buildManualUniverse,
  buildStarterUniverse,
  buildUniverseFromProposal,
  type OnboardingInput,
  type OnboardingProposal,
} from "./starter";
import {
  QUOTA_LIMITS,
  type Block,
  type BlockType,
  type CanonProposalItem,
  type Character,
  type LanguageMode,
  type Project,
  type QuotaSurface,
  type RoleplayTurn,
  type Scene,
  type SceneImage,
  type SceneStatus,
  type StyleLock,
} from "./types";

/**
 * The studio snapshot lives outside React so that (a) reads are consistent during
 * hydration and (b) mutations never cascade renders through effects.
 *
 * Mock mode keeps it in localStorage. Supabase mode loads the same shape once
 * from Postgres and then writes optimistically, mirroring the changed rows
 * through `remote.apply`. No screen knows which one is running.
 */
/**
 * One snapshot per tab, held at module level. The provider sits in the root
 * layout, and `requestRemoteLoad` is single-flight, so moving between the
 * studio tabs re-reads this snapshot and never calls Supabase again.
 */
let state: MockDatabase | null = null;
let remoteReady = false;
let remoteError: string | null = null;
/** True once a load succeeded for the current session; token refreshes keep it. */
let remoteSignedIn = false;
/** Auth presence for public chrome; updated from the same session listener. */
let authSignedIn = false;
let remoteLoading: Promise<void> | null = null;
let authEpoch = 0;
const listeners = new Set<() => void>();
const SERVER_SNAPSHOT = emptyDatabase();
const remote = getRemoteAdapter();

function freshQuota(db: MockDatabase): MockDatabase {
  const today = cairoDayKey();
  if (db.quota.day === today) return db;
  return { ...db, quota: { day: today, text: 0, image: 0 } };
}

function persist(next: MockDatabase) {
  if (remote) return; // Postgres is the store; nothing goes to localStorage.
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // A full or blocked storage must never break editing.
  }
}

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): MockDatabase {
  if (state === null) {
    state = remote ? emptyDatabase() : freshQuota(loadDatabase());
  }
  return state;
}

function getServerSnapshot(): MockDatabase {
  return SERVER_SNAPSHOT;
}

function getHydrated(): boolean {
  return remote ? remoteReady : true;
}

function getAuthEpoch(): number {
  return authEpoch;
}

function getSignedIn(): boolean {
  return authSignedIn;
}

function getServerHydrated(): boolean {
  return false;
}

function commit(fn: (current: MockDatabase) => MockDatabase) {
  const previous = getSnapshot();
  const next = fn(previous);
  if (next === previous) return;
  state = next;
  persist(next);
  remote?.apply(previous, next);
  notify();
}

/** One load per tab. RLS decides which rows come back. */
async function loadRemote() {
  if (!remote) return;
  remoteError = null;
  try {
    const loaded = await remote.load();
    remoteSignedIn = true;
    authSignedIn = true;
    state = freshQuota({
      ...loaded,
      simulateFailure: getSnapshot().simulateFailure,
    });
  } catch (error) {
    if (isAuthPendingError(error)) {
      // No session yet (first mount, or the cookie is still being written after
      // signup). That is a pending state, not a failure: show no banner.
      remoteSignedIn = false;
      authSignedIn = false;
      remoteError = null;
    } else {
      authSignedIn = true;
      remoteError = error instanceof Error ? error.message : String(error);
    }
  } finally {
    remoteReady = true;
    notify();
  }
}

/**
 * Single-flight loader. The mount effect and every auth event call this, so a
 * second call during a load or after a good load must not fetch the same rows
 * again; a sign-out is handled synchronously by `handleAuthChange`.
 */
function requestRemoteLoad() {
  if (!remote) return;
  if (remoteLoading || remoteSignedIn) return;
  remoteError = null;
  notify();
  remoteLoading = loadRemote().finally(() => {
    remoteLoading = null;
  });
}

/** Signed in: load the studio. Signed out: clear it and stay quiet. */
function handleAuthChange(signedIn: boolean) {
  if (!remote) return;
  if (!signedIn) {
    const hadSession = remoteSignedIn;
    remoteSignedIn = false;
    authSignedIn = false;
    remoteError = null;
    remoteReady = true;
    state = emptyDatabase();
    if (hadSession) authEpoch += 1;
    notify();
    return;
  }
  authSignedIn = true;
  if (remoteSignedIn || remoteLoading) return; // Token refresh or a load already running.
  // A new user session must not inherit any in-memory UI state from the last one.
  authEpoch += 1;
  state = emptyDatabase();
  requestRemoteLoad();
}

export interface StudioActions {
  setProfileName: (name: string) => void;
  updateProfile: (patch: { display_name?: string; bio?: string }) => void;
  createStarterProject: (input: OnboardingInput) => string;
  /** Creates the world exactly as the approved AI proposal described it. */
  createProjectFromProposal: (proposal: OnboardingProposal) => string;
  /** Creates the settings only: no rules, no characters, no scene text. */
  createManualProject: (input: OnboardingInput) => string;
  /** Restores every project in a validated v1/v2 backup as new copies. */
  importAllBackup: (backup: OriginBackup) => string[];
  updateProject: (
    id: string,
    patch: Partial<
      Pick<
        Project,
        | "title"
        | "logline"
        | "genre"
        | "tone"
        | "language_mode"
        | "summary"
      >
    >,
  ) => void;
  updateProjectStyle: (id: string, style: Partial<StyleLock>) => void;
  deleteProject: (id: string) => void;

  addCanonFact: (projectId: string, fact: { key: string; value: string }) => void;
  updateCanonFact: (
    projectId: string,
    factId: string,
    patch: { key?: string; value?: string },
  ) => void;
  removeCanonFact: (projectId: string, factId: string) => void;

  addCharacter: (projectId: string) => string;
  updateCharacter: (id: string, patch: Partial<Character>) => void;
  removeCharacter: (id: string) => void;

  addScene: (projectId: string) => string;
  updateScene: (
    id: string,
    patch: Partial<
      Pick<Scene, "title" | "beat" | "status" | "summary" | "language_hint">
    >,
  ) => void;
  deleteScene: (id: string) => void;
  moveScene: (id: string, direction: "up" | "down") => void;
  setSceneShareToken: (sceneId: string, token: string | null) => void;

  addBlock: (sceneId: string, type: BlockType) => string;
  updateBlock: (sceneId: string, blockId: string, text: string) => void;
  setBlockSpeaker: (
    sceneId: string,
    blockId: string,
    characterId: string | null,
  ) => void;
  removeBlock: (sceneId: string, blockId: string) => void;
  moveBlock: (sceneId: string, blockId: string, direction: "up" | "down") => void;
  /** Writes the whole notebook page in one commit, preserving block order. */
  replaceBlocks: (sceneId: string, blocks: Block[]) => void;

  proposeSceneEdit: (sceneId: string, blockId: string, proposedText: string) => void;
  resolveSceneProposal: (id: string, status: "accepted" | "rejected") => void;

  appendCanonProposal: (
    projectId: string,
    sceneId: string,
    items: CanonProposalItem[],
  ) => void;
  resolveCanonProposal: (id: string, status: "accepted" | "rejected") => void;

  ensureSession: (sceneId: string) => void;
  appendTurn: (
    sceneId: string,
    turn: Omit<RoleplayTurn, "id" | "created_at">,
  ) => void;
  saveRoleplayToScript: (
    sceneId: string,
    mode: "dialogue" | "full" | "summary",
  ) => void;

  addSceneImage: (input: {
    sceneId: string;
    prompt: string;
    provider: string;
    isFallback: boolean;
    styleLock: StyleLock;
  }) => void;

  consumeQuota: (surface: QuotaSurface) => Promise<boolean>;
  /** The AI route already charged, so only mirror its counter. */
  applyQuota: (surface: QuotaSurface, used: number) => void;
  /** A scene image row the server created and uploaded. */
  applyServerImage: (image: SceneImage) => void;
  /** Removes an uncommitted server preview image and restores the previous active image. */
  discardPendingServerImage: (
    imageId: string,
    storagePath: string | null,
    restoreActiveId: string | null,
  ) => void;
  /** A canon proposal the server stored after a continuity check. */
  applyServerCanonProposal: (input: {
    id: string;
    projectId: string;
    sceneId: string;
    items: CanonProposalItem[];
  }) => void;
  setSimulateFailure: (value: boolean) => void;
  refreshRemote: () => Promise<void>;
  signOut: () => Promise<void>;
  resetAll: () => void;
}

interface StudioContextValue {
  db: MockDatabase;
  hydrated: boolean;
  actions: StudioActions;
  /** Set when the Supabase load failed (wrong keys, migrations not applied…). */
  syncError: string | null;
  /** Changes on sign-out and on a new sign-in so screens can drop user-scoped state. */
  authEpoch: number;
  /** Session presence shared with public pages, so they skip their own auth hook. */
  signedIn: boolean;
}

const StudioContext = createContext<StudioContextValue | null>(null);

const touchProject = (db: MockDatabase, projectId: string): MockDatabase => ({
  ...db,
  projects: db.projects.map((p) =>
    p.id === projectId ? { ...p, updated_at: new Date().toISOString() } : p,
  ),
});

const patchScene = (
  db: MockDatabase,
  sceneId: string,
  fn: (scene: Scene) => Scene,
): MockDatabase => {
  const scene = db.scenes.find((s) => s.id === sceneId);
  if (!scene) return db;
  const next = { ...fn(scene), updated_at: new Date().toISOString() };
  return touchProject(
    { ...db, scenes: db.scenes.map((s) => (s.id === sceneId ? next : s)) },
    scene.project_id,
  );
};

const actions: StudioActions = {
  setProfileName: (name) =>
    commit((db) => ({ ...db, profile: { ...db.profile, display_name: name } })),

  updateProfile: (patch) =>
    commit((db) => ({ ...db, profile: { ...db.profile, ...patch } })),

  createStarterProject: (input) => {
    const universe = buildStarterUniverse(input, getSnapshot().profile.id);
    commit((db) => ({
      ...db,
      projects: [universe.project, ...db.projects],
      characters: [...db.characters, ...universe.characters],
      scenes: [...db.scenes, universe.scene],
    }));
    return universe.project.id;
  },

  createProjectFromProposal: (proposal) => {
    const universe = buildUniverseFromProposal(proposal, getSnapshot().profile.id);
    commit((db) => ({
      ...db,
      projects: [universe.project, ...db.projects],
      characters: [...db.characters, ...universe.characters],
      scenes: [...db.scenes, universe.scene],
    }));
    return universe.project.id;
  },

  createManualProject: (input) => {
    const universe = buildManualUniverse(input, getSnapshot().profile.id);
    commit((db) => ({
      ...db,
      projects: [universe.project, ...db.projects],
      characters: [...db.characters, ...universe.characters],
      scenes: [...db.scenes, universe.scene],
    }));
    return universe.project.id;
  },

  importAllBackup: (backup) => {
    const snapshot = getSnapshot();
    const existingTitles = snapshot.projects.map((project) => project.title);
    const expanded = backupProjects(backup).map((source) => {
      const next = expandProjectBackup(source, {
        ownerId: snapshot.profile.id,
        existingTitles,
      });
      existingTitles.push(next.project.title);
      return next;
    });
    if (expanded.length === 0) return [];
    commit((db) => ({
      ...db,
      projects: [...expanded.map((item) => item.project), ...db.projects],
      characters: [
        ...db.characters,
        ...expanded.flatMap((item) => item.characters),
      ],
      scenes: [...db.scenes, ...expanded.flatMap((item) => item.scenes)],
      canonProposals: [
        ...db.canonProposals,
        ...expanded.flatMap((item) => item.canonProposals),
      ],
      sceneProposals: [
        ...db.sceneProposals,
        ...expanded.flatMap((item) => item.sceneProposals),
      ],
      roleplaySessions: [
        ...db.roleplaySessions,
        ...expanded.flatMap((item) => item.roleplaySessions),
      ],
      images: [...db.images, ...expanded.flatMap((item) => item.images)],
    }));
    return expanded.map((item) => item.project.id);
  },

  updateProject: (id, patch) =>
    commit((db) =>
      touchProject(
        { ...db, projects: db.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) },
        id,
      ),
    ),

  updateProjectStyle: (id, style) =>
    commit((db) =>
      touchProject(
        {
          ...db,
          projects: db.projects.map((p) =>
            p.id === id ? { ...p, style_lock: { ...p.style_lock, ...style } } : p,
          ),
        },
        id,
      ),
    ),

  deleteProject: (id) =>
    commit((db) => {
      const sceneIds = new Set(
        db.scenes.filter((s) => s.project_id === id).map((s) => s.id),
      );
      return {
        ...db,
        projects: db.projects.filter((p) => p.id !== id),
        characters: db.characters.filter((c) => c.project_id !== id),
        scenes: db.scenes.filter((s) => s.project_id !== id),
        canonProposals: db.canonProposals.filter((p) => p.project_id !== id),
        sceneProposals: db.sceneProposals.filter((p) => p.project_id !== id),
        roleplaySessions: db.roleplaySessions.filter((s) => s.project_id !== id),
        images: db.images.filter((i) => !sceneIds.has(i.scene_id)),
      };
    }),

  addCanonFact: (projectId, fact) =>
    commit((db) =>
      touchProject(
        {
          ...db,
          projects: db.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  canon: [
                    ...p.canon,
                    { id: newId("fact"), key: fact.key, value: fact.value },
                  ],
                }
              : p,
          ),
        },
        projectId,
      ),
    ),

  updateCanonFact: (projectId, factId, patch) =>
    commit((db) =>
      touchProject(
        {
          ...db,
          projects: db.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  canon: p.canon.map((f) => (f.id === factId ? { ...f, ...patch } : f)),
                }
              : p,
          ),
        },
        projectId,
      ),
    ),

  removeCanonFact: (projectId, factId) =>
    commit((db) =>
      touchProject(
        {
          ...db,
          projects: db.projects.map((p) =>
            p.id === projectId
              ? { ...p, canon: p.canon.filter((f) => f.id !== factId) }
              : p,
          ),
        },
        projectId,
      ),
    ),

  addCharacter: (projectId) => {
    const id = newId("char");
    commit((db) => ({
      ...db,
      characters: [
        ...db.characters,
        {
          id,
          project_id: projectId,
          name: "شخصية جديدة",
          role: "other",
          bio: "",
          voice_card: { style: "", vocabulary: "", tics: "" },
          appearance_prompt: "",
          sort_order: db.characters.filter((c) => c.project_id === projectId)
            .length,
        },
      ],
    }));
    return id;
  },

  updateCharacter: (id, patch) =>
    commit((db) => ({
      ...db,
      characters: db.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    })),

  removeCharacter: (id) =>
    commit((db) => ({
      ...db,
      characters: db.characters.filter((c) => c.id !== id),
    })),

  addScene: (projectId) => {
    const id = newId("scene");
    commit((db) => {
      const siblings = db.scenes.filter((s) => s.project_id === projectId);
      const maxOrder = siblings.reduce((max, s) => Math.max(max, s.order_index), -1);
      const scene: Scene = {
        id,
        project_id: projectId,
        order_index: maxOrder + 1,
        title: "",
        beat: "",
        blocks: [],
        status: "beats",
        summary: "",
        language_hint: undefined,
        updated_at: new Date().toISOString(),
      };
      return touchProject({ ...db, scenes: [...db.scenes, scene] }, projectId);
    });
    return id;
  },

  updateScene: (id, patch) =>
    commit((db) => patchScene(db, id, (scene) => ({ ...scene, ...patch }))),

  deleteScene: (id) =>
    commit((db) => {
      const target = db.scenes.find((s) => s.id === id);
      const remaining = db.scenes.filter((s) => s.id !== id);
      // Keep order_index contiguous so scene numbers match the script list.
      let scenes = remaining;
      if (target) {
        const siblings = remaining
          .filter((s) => s.project_id === target.project_id)
          .sort((a, b) => a.order_index - b.order_index);
        const orderById = new Map(
          siblings.map((scene, order) => [scene.id, order]),
        );
        scenes = remaining.map((scene) => {
          if (scene.project_id !== target.project_id) return scene;
          const order = orderById.get(scene.id) ?? scene.order_index;
          return scene.order_index === order ? scene : { ...scene, order_index: order };
        });
      }
      return {
        ...db,
        scenes,
        canonProposals: db.canonProposals.filter((p) => p.scene_id !== id),
        sceneProposals: db.sceneProposals.filter((p) => p.scene_id !== id),
        roleplaySessions: db.roleplaySessions.filter((s) => s.scene_id !== id),
        images: db.images.filter((i) => i.scene_id !== id),
      };
    }),

  moveScene: (id, direction) =>
    commit((db) => {
      const scene = db.scenes.find((s) => s.id === id);
      if (!scene) return db;
      const siblings = db.scenes
        .filter((s) => s.project_id === scene.project_id)
        .sort((a, b) => a.order_index - b.order_index);
      const index = siblings.findIndex((s) => s.id === id);
      const target = direction === "up" ? index - 1 : index + 1;
      if (target < 0 || target >= siblings.length) return db;
      const reordered = [...siblings];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      const byId = new Map(
        reordered.map((s, order) => [s.id, { ...s, order_index: order }]),
      );
      return touchProject(
        { ...db, scenes: db.scenes.map((s) => byId.get(s.id) ?? s) },
        scene.project_id,
      );
    }),

  setSceneShareToken: (sceneId, token) =>
    commit((db) =>
      patchScene(db, sceneId, (scene) => ({ ...scene, share_token: token })),
    ),

  addBlock: (sceneId, type) => {
    const id = newId("blk");
    commit((db) =>
      patchScene(db, sceneId, (scene) => ({
        ...scene,
        blocks: [...scene.blocks, { id, type, text: "" }],
      })),
    );
    return id;
  },

  updateBlock: (sceneId, blockId, text) =>
    commit((db) =>
      patchScene(db, sceneId, (scene) => ({
        ...scene,
        blocks: scene.blocks.map((b) => (b.id === blockId ? { ...b, text } : b)),
      })),
    ),

  setBlockSpeaker: (sceneId, blockId, characterId) =>
    commit((db) =>
      patchScene(db, sceneId, (scene) => ({
        ...scene,
        blocks: scene.blocks.map((b) =>
          b.id === blockId
            ? {
                ...b,
                character_id: characterId ?? undefined,
                speaker_name:
                  db.characters.find((c) => c.id === characterId)?.name ??
                  b.speaker_name,
              }
            : b,
        ),
      })),
    ),

  removeBlock: (sceneId, blockId) =>
    commit((db) =>
      patchScene(db, sceneId, (scene) => ({
        ...scene,
        blocks: scene.blocks.filter((b) => b.id !== blockId),
      })),
    ),

  moveBlock: (sceneId, blockId, direction) =>
    commit((db) =>
      patchScene(db, sceneId, (scene) => {
        const index = scene.blocks.findIndex((b) => b.id === blockId);
        const target = direction === "up" ? index - 1 : index + 1;
        if (index < 0 || target < 0 || target >= scene.blocks.length) return scene;
        const blocks = [...scene.blocks];
        [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
        return { ...scene, blocks };
      }),
    ),

  replaceBlocks: (sceneId, blocks) =>
    commit((db) =>
      patchScene(db, sceneId, (scene) => ({ ...scene, blocks })),
    ),

  proposeSceneEdit: (sceneId, blockId, proposedText) =>
    commit((db) => {
      const scene = db.scenes.find((s) => s.id === sceneId);
      if (!scene) return db;
      return {
        ...db,
        sceneProposals: [
          {
            id: newId("edit"),
            project_id: scene.project_id,
            scene_id: sceneId,
            block_id: blockId,
            proposed_text: proposedText,
            status: "pending",
            created_at: new Date().toISOString(),
          },
          ...db.sceneProposals.filter(
            (p) => !(p.scene_id === sceneId && p.block_id === blockId),
          ),
        ],
      };
    }),

  resolveSceneProposal: (id, status) =>
    commit((db) => {
      const proposal = db.sceneProposals.find((p) => p.id === id);
      if (!proposal) return db;
      const next: MockDatabase = {
        ...db,
        sceneProposals: db.sceneProposals.map((p) =>
          p.id === id ? { ...p, status } : p,
        ),
      };
      if (status === "accepted" && proposal.block_id) {
        return patchScene(next, proposal.scene_id, (scene) => ({
          ...scene,
          blocks: scene.blocks.map((b) =>
            b.id === proposal.block_id
              ? { ...b, text: proposal.proposed_text }
              : b,
          ),
        }));
      }
      return next;
    }),

  appendCanonProposal: (projectId, sceneId, items) =>
    commit((db) => ({
      ...db,
      canonProposals: [
        {
          id: newId("canon"),
          project_id: projectId,
          scene_id: sceneId,
          items,
          status: "pending",
          created_at: new Date().toISOString(),
        },
        ...db.canonProposals,
      ],
    })),

  resolveCanonProposal: (id, status) =>
    commit((db) => {
      const proposal = db.canonProposals.find((p) => p.id === id);
      if (!proposal) return db;
      const next: MockDatabase = {
        ...db,
        canonProposals: db.canonProposals.map((p) =>
          p.id === id ? { ...p, status } : p,
        ),
      };
      if (status !== "accepted") return next;
      return touchProject(
        {
          ...next,
          projects: next.projects.map((project) => {
            if (project.id !== proposal.project_id) return project;
            let canon = [...project.canon];
            for (const item of proposal.items) {
              const existing = canon.find((f) => f.key === item.key);
              if (item.op === "remove") {
                canon = canon.filter((f) => f.key !== item.key);
              } else if (existing) {
                canon = canon.map((f) =>
                  f.key === item.key ? { ...f, value: item.value ?? "" } : f,
                );
              } else {
                canon.push({
                  id: newId("fact"),
                  key: item.key,
                  value: item.value ?? "",
                });
              }
            }
            return { ...project, canon };
          }),
        },
        proposal.project_id,
      );
    }),

  ensureSession: (sceneId) =>
    commit((db) => {
      if (db.roleplaySessions.some((s) => s.scene_id === sceneId)) return db;
      const scene = db.scenes.find((s) => s.id === sceneId);
      if (!scene) return db;
      return {
        ...db,
        roleplaySessions: [
          ...db.roleplaySessions,
          {
            id: newId("rp"),
            project_id: scene.project_id,
            scene_id: sceneId,
            transcript: [],
            created_at: new Date().toISOString(),
          },
        ],
      };
    }),

  appendTurn: (sceneId, turn) =>
    commit((db) => {
      const scene = db.scenes.find((s) => s.id === sceneId);
      if (!scene) return db;
      const existing = db.roleplaySessions.find((s) => s.scene_id === sceneId);
      const entry: RoleplayTurn = {
        ...turn,
        id: newId("turn"),
        created_at: new Date().toISOString(),
      };
      if (!existing) {
        return {
          ...db,
          roleplaySessions: [
            ...db.roleplaySessions,
            {
              id: newId("rp"),
              project_id: scene.project_id,
              scene_id: sceneId,
              transcript: [entry],
              created_at: new Date().toISOString(),
            },
          ],
        };
      }
      return {
        ...db,
        roleplaySessions: db.roleplaySessions.map((s) =>
          s.id === existing.id ? { ...s, transcript: [...s.transcript, entry] } : s,
        ),
      };
    }),

  saveRoleplayToScript: (sceneId, mode) =>
    commit((db) => {
      const session = db.roleplaySessions.find((s) => s.scene_id === sceneId);
      if (!session || session.transcript.length === 0) return db;

      const characters = db.characters;
      const newBlocks: Block[] =
        mode === "summary"
          ? [
              {
                id: newId("blk"),
                type: "action",
                text: `ملخص ما جرى: ${session.transcript
                  .filter((turn) => turn.role !== "user")
                  .slice(-2)
                  .map((turn) => turn.text)
                  .join(" ")}`,
              },
            ]
          : session.transcript.flatMap((turn): Block[] => {
              if (turn.role === "user") {
                if (mode !== "full") return [];
                return [{ id: newId("blk"), type: "action", text: turn.text }];
              }
              if (turn.role === "referee") {
                if (mode !== "full") return [];
                return [{ id: newId("blk"), type: "action", text: turn.text }];
              }
              const character = characters.find((c) => c.id === turn.character_id);
              return [
                {
                  id: newId("blk"),
                  type: "dialogue",
                  character_id: turn.character_id,
                  speaker_name: turn.speaker_name ?? character?.name ?? "شخصية",
                  text: turn.text,
                },
              ];
            });

      if (newBlocks.length === 0) return db;

      return patchScene(db, sceneId, (scene) => ({
        ...scene,
        blocks: [...scene.blocks, ...newBlocks],
        status: scene.status === "beats" ? "draft" : scene.status,
        summary: scene.summary || session.transcript[0]?.text || "",
      }));
    }),

  addSceneImage: ({ sceneId, prompt, provider, isFallback, styleLock }) =>
    commit((db) => {
      const scene = db.scenes.find((s) => s.id === sceneId);
      if (!scene) return db;
      const image: SceneImage = {
        id: newId("img"),
        project_id: scene.project_id,
        scene_id: sceneId,
        prompt,
        provider,
        storage_path: null,
        url: null,
        style_lock_snapshot: styleLock,
        is_active: true,
        is_fallback: isFallback,
        created_at: new Date().toISOString(),
      };
      return {
        ...db,
        images: [
          image,
          ...db.images.map((i) =>
            i.scene_id === sceneId ? { ...i, is_active: false } : i,
          ),
        ],
      };
    }),

  consumeQuota: async (surface) => {
    if (remote) {
      // The server owns the counter: the RPC decides and reports the new value.
      try {
        const result = await remote.consumeQuota(surface);
        if (!result) return false;
        commit((db) => {
          const quota = { ...db.quota, day: cairoDayKey() };
          if (surface === "text") quota.text = result.used;
          else quota.image = result.used;
          return { ...db, quota };
        });
        return result.allowed;
      } catch (error) {
        console.error("[origin] consume_quota failed", error);
        return false;
      }
    }

    const current = getSnapshot();
    if (current.quota[surface] >= QUOTA_LIMITS[surface]) return false;
    commit((db) => ({
      ...db,
      quota: { ...db.quota, [surface]: db.quota[surface] + 1 },
    }));
    return true;
  },

  applyQuota: (surface, used) =>
    commit((db) =>
      db.quota[surface] === used
        ? db
        : {
            ...db,
            quota: {
              ...db.quota,
              day: cairoDayKey(),
              text: surface === "text" ? used : db.quota.text,
              image: surface === "image" ? used : db.quota.image,
            },
          },
    ),

  applyServerImage: (image) =>
    commit((db) => ({
      ...db,
      images: [
        image,
        ...db.images
          .filter((item) => item.id !== image.id)
          .map((item) =>
            item.scene_id === image.scene_id ? { ...item, is_active: false } : item,
          ),
      ],
    })),

  discardPendingServerImage: (imageId, storagePath, restoreActiveId) => {
    if (remote?.discardSceneImage) {
      void remote.discardSceneImage({ imageId, storagePath, restoreActiveId });
    }
  },

  applyServerCanonProposal: ({ id, projectId, sceneId, items }) =>
    commit((db) => {
      if (db.canonProposals.some((proposal) => proposal.id === id)) return db;
      return {
        ...db,
        canonProposals: [
          {
            id,
            project_id: projectId,
            scene_id: sceneId,
            items,
            status: "pending",
            created_at: new Date().toISOString(),
          },
          ...db.canonProposals,
        ],
      };
    }),

  setSimulateFailure: (value) =>
    commit((db) => ({ ...db, simulateFailure: value })),

  refreshRemote: async () => {
    if (!remote) return;
    // If another load is already in flight it may have read the database before
    // the just-approved agent card was applied. Wait for it, then load again so
    // the refreshed world always includes the change.
    if (remoteLoading) {
      try {
        await remoteLoading;
      } catch {
        // loadRemote records its own error; still try a fresh load below.
      }
    }
    remoteSignedIn = false;
    requestRemoteLoad();
    if (remoteLoading) await remoteLoading;
  },

  signOut: async () => {
    if (!remote) return;
    try {
      await remote.signOut();
    } catch (error) {
      console.error("[origin] sign out failed", error);
    }
    remoteSignedIn = false;
    authSignedIn = false;
    remoteError = null;
    state = emptyDatabase();
    authEpoch += 1;
    notify();
  },

  resetAll: () =>
    commit(() => {
      if (remote) return getSnapshot();
      if (typeof window !== "undefined") {
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch {
          // A blocked or full storage must not break the reset.
        }
      }
      return loadDatabase();
    }),
};

function isPublicShareRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname === "/share" ||
    pathname.startsWith("/share/") ||
    pathname === "/book" ||
    pathname.startsWith("/book/")
  );
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const skipHydration = isPublicShareRoute(pathname);
  const db = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  // Server snapshot for the flag is `false`, so every data screen renders its
  // skeleton during prerender and its real content after hydration.
  const hydrated = useSyncExternalStore(
    subscribe,
    getHydrated,
    getServerHydrated,
  );
  const authEpoch = getAuthEpoch();
  const signedIn = getSignedIn();

  useEffect(() => {
    if (!remote || skipHydration) return;
    // Public share/book readers must not load the signed-in studio snapshot.
    // Every other route subscribes once here; `INITIAL_SESSION` also tells us
    // when a session exists, so a late cookie still loads without a banner.
    const unsubscribe = remote.onAuthChange(handleAuthChange);
    if (!remoteReady && remoteSignedIn === false) requestRemoteLoad();
    return unsubscribe;
  }, [skipHydration]);

  // `actions` is a module-level constant, so it never changes identity; keeping
  // it out of the deps avoids rebuilding the object on every render.
  const value = useMemo(
    () => ({ db, hydrated, actions, syncError: remoteError, authEpoch, signedIn }),
    [db, hydrated, authEpoch, signedIn],
  );

  return (
    <StudioContext.Provider value={value}>
      {children}
      {remoteError ? (
        <div
          role="alert"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-xl border border-danger/30 bg-surface px-3.5 py-2.5 text-[12px] font-semibold leading-relaxed text-danger shadow-lg"
        >
          {t("sync.error")}{" "}
          <span dir="ltr" className="brand-latin opacity-80">
            {remoteError}
          </span>
        </div>
      ) : null}
    </StudioContext.Provider>
  );
}

export function useStudio(): StudioContextValue {
  const context = useContext(StudioContext);
  if (!context) {
    throw new Error("useStudio must be used inside <DataProvider>");
  }
  return context;
}

export type { LanguageMode, SceneStatus };
