import type { SupabaseClient } from "@supabase/supabase-js";
import {
  toProject,
  toScene,
  type ProjectRow,
  type SceneRow,
} from "@/lib/data/supabase/rows";
import {
  isAgentReadTool,
  type AgentToolCall,
  type AgentToolResult,
  type JsonValue,
} from "./types";

/**
 * Read tools for the story agent. Every query uses the caller's own Supabase
 * session, so RLS decides what the agent may see. A missing or foreign project
 * returns the same "not found" answer.
 */

export interface ReadToolContext {
  supabase: SupabaseClient;
  projectId: string | null;
}

const MAX_BIBLE_RULES = 40;
const MAX_CHARACTERS = 40;
const MAX_SCENE_BLOCKS = 80;
const MAX_SCENE_BLOCK_CHARS = 2000;
const MAX_TIMELINE_SCENES = 200;
const MAX_SECRETS = 200;
const MAX_SECRET_CHARS = 4000;

function clip(value: string, max: number): string {
  const text = value.trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function positiveInt(value: JsonValue | undefined): number | null | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = Math.floor(value);
  return rounded >= 1 && rounded === value ? rounded : null;
}

function boolValue(value: JsonValue | undefined, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function stringValue(value: JsonValue | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

interface SceneRowLite {
  id: string;
  order_index: number | null;
  title: string | null;
  summary: string | null;
  status: string | null;
}

function sceneNumberRow(row: SceneRowLite, index: number) {
  return {
    scene_number: index + 1,
    id: row.id,
    order_index: row.order_index ?? 0,
    title: row.title ?? "",
    summary: row.summary ?? "",
    status: row.status ?? "beats",
  };
}

async function readBible(
  ctx: ReadToolContext,
  projectId: string,
  args: Record<string, JsonValue>,
): Promise<AgentToolResult> {
  const sceneNumber = positiveInt(args.scene_number);
  if (sceneNumber === null) {
    return { ok: false, error: "scene_number must be a positive integer." };
  }

  const [projectRes, sceneResult, charactersRes, scenesRes] = await Promise.all([
    ctx.supabase.from("projects").select("*").eq("id", projectId).maybeSingle(),
    sceneNumber !== undefined
      ? readScene(ctx, projectId, sceneNumber)
      : Promise.resolve(null),
    ctx.supabase
      .from("characters")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId),
    ctx.supabase
      .from("scenes")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId),
  ]);
  if (projectRes.error) {
    console.warn(`[origin] agent read_bible project read failed: ${projectRes.error.message}`);
    return { ok: false, error: "Could not read the story bible." };
  }
  if (charactersRes.error || scenesRes.error) {
    console.warn(
      `[origin] agent read_bible count failed: ${
        charactersRes.error?.message ?? scenesRes.error?.message ?? "unknown"
      }`,
    );
    return { ok: false, error: "Could not read the story bible." };
  }
  if (!projectRes.data) return { ok: false, error: "Project not found." };

  const project = toProject(projectRes.data as ProjectRow);
  const projectData = {
    id: project.id,
    title: project.title,
    logline: project.logline,
    genre: project.genre,
    tone: project.tone,
    language_mode: project.language_mode,
    summary: clip(project.summary, 4000),
    canon: project.canon.slice(0, MAX_BIBLE_RULES).map((rule) => ({
      key: clip(rule.key, 120),
      value: clip(rule.value, 500),
    })),
    style_lock: {
      palette: project.style_lock.palette.slice(0, 8),
      descriptor: clip(project.style_lock.descriptor, 600),
      negative: clip(project.style_lock.negative, 600),
    },
    rolling_summary: project.rolling_summary?.trim()
      ? clip(project.rolling_summary, 4000)
      : null,
  };

  // Empty linked worlds are valid: 0 characters, 0 rules and 0 scenes return
  // cleanly so the agent can seed them instead of failing or creating a
  // duplicate world.
  const counts = {
    characters: typeof charactersRes.count === "number" ? charactersRes.count : 0,
    rules: project.canon.length,
    scenes: typeof scenesRes.count === "number" ? scenesRes.count : 0,
  };
  const empty =
    counts.characters === 0 && counts.rules === 0 && counts.scenes === 0;

  const base: Record<string, JsonValue> = {
    project: projectData as unknown as JsonValue,
    counts,
    empty,
    ...(empty
      ? {
          note: "The linked world exists but is empty (0 characters, 0 rules, 0 scenes). Do not call create_world. Populate this world with upsert_character, upsert_world_rule, create_scene and upsert_secret.",
        }
      : {}),
  };

  if (sceneNumber !== undefined) {
    if (sceneResult && sceneResult.ok) {
      return {
        ok: true,
        data: { ...base, scene: sceneResult.data ?? null },
      };
    }
    // A requested scene that does not exist yet is not an error: the world may
    // be empty or shorter than the model assumed.
    const missing =
      !sceneResult ||
      (typeof sceneResult.error === "string" &&
        sceneResult.error.toLowerCase().includes("was not found"));
    if (missing) {
      return {
        ok: true,
        data: {
          ...base,
          scene: null,
          scene_missing: sceneNumber,
          scene_note: `Scene ${sceneNumber} does not exist yet.`,
        },
      };
    }
    return sceneResult;
  }

  return { ok: true, data: base };
}

async function listCharacters(
  ctx: ReadToolContext,
  projectId: string,
  args: Record<string, JsonValue>,
): Promise<AgentToolResult> {
  const { data, error } = await ctx.supabase
    .from("characters")
    .select("id, name, role, bio, appearance_prompt, sort_order")
    .eq("project_id", projectId)
    .order("sort_order", { ascending: true })
    .limit(MAX_CHARACTERS);

  if (error) {
    console.warn(`[origin] agent list_characters failed: ${error.message}`);
    return { ok: false, error: "Could not list characters." };
  }

  const roleFilter = stringValue(args.role).toLowerCase();
  const rows = (data ?? []) as {
    id: string;
    name: string | null;
    role: string | null;
    bio: string | null;
    appearance_prompt: string | null;
  }[];

  const characters = rows
    .filter((row) => !roleFilter || (row.role ?? "other") === roleFilter)
    .map((row) => ({
      id: row.id,
      name: row.name ?? "",
      role: row.role ?? "other",
      bio: clip(row.bio ?? "", 400),
      appearance_prompt: clip(row.appearance_prompt ?? "", 400),
    }));

  return {
    ok: true,
    data: { count: characters.length, characters },
  };
}

async function readScene(
  ctx: ReadToolContext,
  projectId: string,
  sceneNumber: number,
): Promise<AgentToolResult> {
  const { data, error } = await ctx.supabase
    .from("scenes")
    .select("*")
    .eq("project_id", projectId)
    .order("order_index", { ascending: true })
    .order("created_at", { ascending: true })
    .range(sceneNumber - 1, sceneNumber - 1);

  if (error) {
    console.warn(`[origin] agent read_scene ${sceneNumber} failed: ${error.message}`);
    return { ok: false, error: `Could not read scene ${sceneNumber}.` };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return { ok: false, error: `Scene ${sceneNumber} was not found.` };
  }

  const scene = toScene(row as SceneRow);
  const blocks = scene.blocks.slice(0, MAX_SCENE_BLOCKS).map((block) => ({
    id: block.id,
    type: block.type,
    text: clip(block.text, MAX_SCENE_BLOCK_CHARS),
    speaker_name: block.speaker_name ?? null,
    character_id: block.character_id ?? null,
  }));

  return {
    ok: true,
    data: {
      scene_number: sceneNumber,
      id: scene.id,
      order_index: scene.order_index,
      title: scene.title,
      beat: clip(scene.beat, 2000),
      summary: clip(scene.summary, 2000),
      status: scene.status,
      language_hint: scene.language_hint ?? null,
      blocks,
      blocks_truncated: scene.blocks.length > MAX_SCENE_BLOCKS,
      updated_at: scene.updated_at,
    },
  };
}

async function timelineSecrets(
  ctx: ReadToolContext,
  projectId: string,
  args: Record<string, JsonValue>,
): Promise<AgentToolResult> {
  const includeRevealed = boolValue(args.include_revealed, true);

  const [scenesRes, secretsRes] = await Promise.all([
    ctx.supabase
      .from("scenes")
      .select("id, order_index, title, summary, status")
      .eq("project_id", projectId)
      .order("order_index", { ascending: true })
      .limit(MAX_TIMELINE_SCENES),
    ctx.supabase
      .from("story_secrets")
      .select("id, title, content, status, reveal_scene_id, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true })
      .limit(MAX_SECRETS),
  ]);

  if (scenesRes.error) {
    console.warn(`[origin] agent timeline read failed: ${scenesRes.error.message}`);
    return { ok: false, error: "Could not read the scene timeline." };
  }

  const sceneRows = (scenesRes.data ?? []) as SceneRowLite[];
  const timeline = sceneRows.map(sceneNumberRow);
  const sceneById = new Map(
    timeline.map((row) => [row.id, { scene_number: row.scene_number, title: row.title }]),
  );

  let warning: string | null = null;
  const secretRows = secretsRes.error
    ? []
    : ((secretsRes.data ?? []) as {
        id: string;
        title: string | null;
        content: string | null;
        status: string | null;
        reveal_scene_id: string | null;
        created_at: string;
      }[]);
  if (secretsRes.error) {
    console.warn(`[origin] agent secrets read failed: ${secretsRes.error.message}`);
    warning = "story_secrets could not be read";
  }

  const allSecrets = secretRows.map((row) => {
    const revealScene = row.reveal_scene_id
      ? sceneById.get(row.reveal_scene_id) ?? null
      : null;
    return {
      id: row.id,
      title: row.title ?? "",
      content: clip(row.content ?? "", MAX_SECRET_CHARS),
      status: row.status ?? "hidden",
      reveal_scene: revealScene,
      created_at: row.created_at,
    };
  });

  const hiddenCount = allSecrets.filter((secret) => secret.status === "hidden").length;
  const revealedCount = allSecrets.filter((secret) => secret.status === "revealed").length;
  const secrets = includeRevealed
    ? allSecrets
    : allSecrets.filter((secret) => secret.status === "hidden");

  return {
    ok: true,
    data: {
      timeline,
      secrets,
      counts: {
        scenes: timeline.length,
        hidden_secrets: hiddenCount,
        revealed_secrets: revealedCount,
      },
      ...(warning ? { warning } : {}),
    },
  };
}

export async function executeAgentReadTool(
  ctx: ReadToolContext,
  call: AgentToolCall,
): Promise<AgentToolResult> {
  if (!isAgentReadTool(call.name)) {
    return { ok: false, error: `Unknown read tool: ${call.name}` };
  }

  if (!ctx.projectId) {
    return {
      ok: false,
      error:
        "No active project. Read tools need a project conversation; this is a global brainstorm.",
    };
  }

  const args = call.arguments ?? {};
  switch (call.name) {
    case "read_bible":
      return readBible(ctx, ctx.projectId, args);
    case "list_characters":
      return listCharacters(ctx, ctx.projectId, args);
    case "read_scene": {
      const sceneNumber = positiveInt(args.scene_number);
      if (sceneNumber === undefined || sceneNumber === null) {
        return { ok: false, error: "scene_number must be a positive integer." };
      }
      return readScene(ctx, ctx.projectId, sceneNumber);
    }
    case "timeline_secrets":
      return timelineSecrets(ctx, ctx.projectId, args);
  }
}
