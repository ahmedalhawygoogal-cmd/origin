"use client";

import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { cairoDayKey } from "@/lib/format";
import { uid } from "@/lib/utils";
import {
  emptyDatabase,
  loadDatabase,
  STORAGE_KEY,
  type MockDatabase,
} from "./seed";
import { buildStarterUniverse, type OnboardingInput } from "./starter";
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
 * The mock database lives outside React so that (a) reads are consistent during
 * hydration and (b) mutations never cascade renders through effects. Phase 2
 * replaces this module with Supabase queries behind the same actions.
 */
let state: MockDatabase | null = null;
const listeners = new Set<() => void>();
const SERVER_SNAPSHOT = emptyDatabase();

function freshQuota(db: MockDatabase): MockDatabase {
  const today = cairoDayKey();
  if (db.quota.day === today) return db;
  return { ...db, quota: { day: today, text: 0, image: 0 } };
}

function persist(next: MockDatabase) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // A full or blocked storage must never break editing.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): MockDatabase {
  if (state === null) {
    state = freshQuota(loadDatabase());
  }
  return state;
}

function getServerSnapshot(): MockDatabase {
  return SERVER_SNAPSHOT;
}

function commit(fn: (current: MockDatabase) => MockDatabase) {
  state = fn(getSnapshot());
  persist(state);
  for (const listener of listeners) listener();
}

export interface StudioActions {
  setProfileName: (name: string) => void;
  createStarterProject: (input: OnboardingInput) => string;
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

  addBlock: (sceneId: string, type: BlockType) => void;
  updateBlock: (sceneId: string, blockId: string, text: string) => void;
  setBlockSpeaker: (
    sceneId: string,
    blockId: string,
    characterId: string | null,
  ) => void;
  removeBlock: (sceneId: string, blockId: string) => void;
  moveBlock: (sceneId: string, blockId: string, direction: "up" | "down") => void;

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

  consumeQuota: (surface: QuotaSurface) => boolean;
  setSimulateFailure: (value: boolean) => void;
  resetAll: () => void;
}

interface StudioContextValue {
  db: MockDatabase;
  hydrated: boolean;
  actions: StudioActions;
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
                    { id: uid("fact"), key: fact.key, value: fact.value },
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
    const id = uid("char");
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
    const id = uid("scene");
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
    commit((db) => ({
      ...db,
      scenes: db.scenes.filter((s) => s.id !== id),
      canonProposals: db.canonProposals.filter((p) => p.scene_id !== id),
      sceneProposals: db.sceneProposals.filter((p) => p.scene_id !== id),
      roleplaySessions: db.roleplaySessions.filter((s) => s.scene_id !== id),
      images: db.images.filter((i) => i.scene_id !== id),
    })),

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

  addBlock: (sceneId, type) =>
    commit((db) =>
      patchScene(db, sceneId, (scene) => ({
        ...scene,
        blocks: [...scene.blocks, { id: uid("blk"), type, text: "" }],
      })),
    ),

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

  proposeSceneEdit: (sceneId, blockId, proposedText) =>
    commit((db) => {
      const scene = db.scenes.find((s) => s.id === sceneId);
      if (!scene) return db;
      return {
        ...db,
        sceneProposals: [
          {
            id: uid("edit"),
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
          id: uid("canon"),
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
                  id: uid("fact"),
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
            id: uid("rp"),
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
        id: uid("turn"),
        created_at: new Date().toISOString(),
      };
      if (!existing) {
        return {
          ...db,
          roleplaySessions: [
            ...db.roleplaySessions,
            {
              id: uid("rp"),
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
                id: uid("blk"),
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
                return [{ id: uid("blk"), type: "action", text: turn.text }];
              }
              if (turn.role === "referee") {
                if (mode !== "full") return [];
                return [{ id: uid("blk"), type: "action", text: turn.text }];
              }
              const character = characters.find((c) => c.id === turn.character_id);
              return [
                {
                  id: uid("blk"),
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
        id: uid("img"),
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

  consumeQuota: (surface) => {
    const current = getSnapshot();
    if (current.quota[surface] >= QUOTA_LIMITS[surface]) return false;
    commit((db) => ({
      ...db,
      quota: { ...db.quota, [surface]: db.quota[surface] + 1 },
    }));
    return true;
  },

  setSimulateFailure: (value) =>
    commit((db) => ({ ...db, simulateFailure: value })),

  resetAll: () =>
    commit(() => {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(STORAGE_KEY);
      }
      return loadDatabase();
    }),
};

export function DataProvider({ children }: { children: React.ReactNode }) {
  const db = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  // Server snapshot for the flag is `false`, so every data screen renders its
  // skeleton during prerender and its real content after hydration.
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  const value = useMemo(() => ({ db, hydrated, actions }), [db, hydrated]);

  return (
    <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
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
