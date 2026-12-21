import { NextRequest } from "next/server";
import { beginAuthenticate, jsonError } from "@/lib/ai/server";
import {
  mapAgentCardRow,
  type AgentCardRow,
} from "@/lib/ai/agent/writeTools";
import {
  isAgentReadTool,
  isAgentWriteTool,
  type AgentCard,
  type AgentConversation,
  type AgentMessageRole,
  type AgentStoredMessage,
  type AgentToolCall,
  type AgentToolName,
  type JsonObject,
} from "@/lib/ai/agent/types";

/**
 * GET /api/ai/agent/conversations/[id] — one conversation with messages and
 * approval cards. The caller's own session applies RLS to every table.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const headers = { "Cache-Control": "no-store" };

interface ConversationRow {
  id: string;
  project_id: string | null;
  title: string | null;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  role: string | null;
  content: string | null;
  tool_calls: unknown;
  tool_call_id: string | null;
  tool_name: string | null;
  provider?: string | null;
  model?: string | null;
  created_at: string;
}

const MESSAGE_COLUMNS =
  "id, conversation_id, role, content, tool_calls, tool_call_id, tool_name, provider, model, created_at";
const LEGACY_MESSAGE_COLUMNS =
  "id, conversation_id, role, content, tool_calls, tool_call_id, tool_name, created_at";
const CARD_COLUMNS =
  "id, conversation_id, project_id, tool_name, title, summary, payload, diff, status, result, error, created_at, decided_at";

/** True when provider/model columns are not in the database schema yet. */
function isLegacyMessageMetaError(message: string | null | undefined): boolean {
  const text = (message ?? "").toLowerCase();
  if (!text) return false;
  const mentionsMeta = text.includes("provider") || text.includes("model");
  return mentionsMeta && (text.includes("column") || text.includes("schema cache"));
}

function cleanMeta(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, 160) : null;
}

function toConversation(row: ConversationRow): AgentConversation {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeRole(value: string | null): AgentMessageRole {
  if (value === "assistant" || value === "tool" || value === "system") {
    return value;
  }
  return "user";
}

function parseToolCalls(value: unknown): AgentToolCall[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): AgentToolCall[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!name || !(isAgentReadTool(name) || isAgentWriteTool(name))) return [];
    const args: JsonObject =
      raw.arguments &&
      typeof raw.arguments === "object" &&
      !Array.isArray(raw.arguments)
        ? (raw.arguments as JsonObject)
        : {};
    const id =
      typeof raw.id === "string" && raw.id.trim()
        ? raw.id.trim().slice(0, 120)
        : crypto.randomUUID();
    return [{ id, name: name as AgentToolName, arguments: args }];
  });
}

function toMessage(row: MessageRow): AgentStoredMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: normalizeRole(row.role),
    content: row.content ?? "",
    toolCalls: parseToolCalls(row.tool_calls),
    toolCallId: row.tool_call_id,
    toolName: row.tool_name,
    provider: cleanMeta(row.provider),
    model: cleanMeta(row.model),
    createdAt: row.created_at,
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!id || !UUID_RE.test(id)) {
    return jsonError("not_found", 404, { message: "المحادثة غير موجودة." });
  }

  const auth = await beginAuthenticate();
  if (!auth) return jsonError("unauthenticated", 401);
  const { supabase } = auth;

  const loadMessages = async () => {
    const primary = await supabase
      .from("agent_messages")
      .select(MESSAGE_COLUMNS)
      .eq("conversation_id", id)
      .order("created_at", { ascending: true })
      .limit(500);
    if (primary.error && isLegacyMessageMetaError(primary.error.message)) {
      // Legacy schema before the provider/model columns exist.
      return supabase
        .from("agent_messages")
        .select(LEGACY_MESSAGE_COLUMNS)
        .eq("conversation_id", id)
        .order("created_at", { ascending: true })
        .limit(500);
    }
    return primary;
  };

  // Session check, conversation, messages and cards all run together. The
  // "read own" RLS policies scope every row to the caller's `auth.uid()` and
  // the `(conversation_id, created_at)` indexes serve both child queries.
  const [user, conversationRes, messagesRes, cardsRes] = await Promise.all([
    auth.user,
    supabase
      .from("agent_conversations")
      .select("id, project_id, title, created_at, updated_at")
      .eq("id", id)
      .maybeSingle(),
    loadMessages(),
    supabase
      .from("agent_cards")
      .select(CARD_COLUMNS)
      .eq("conversation_id", id)
      .order("created_at", { ascending: true })
      .limit(200),
  ]);

  if (!user) return jsonError("unauthenticated", 401);
  if (conversationRes.error) {
    console.error(`[origin] agent conversation read failed: ${conversationRes.error.message}`);
    return jsonError("server", 503);
  }
  if (!conversationRes.data) {
    return jsonError("not_found", 404, { message: "المحادثة غير موجودة." });
  }

  if (messagesRes.error || cardsRes.error) {
    console.error(
      `[origin] agent conversation detail failed: ${
        messagesRes.error?.message ?? cardsRes.error?.message ?? "unknown"
      }`,
    );
    return jsonError("server", 503);
  }

  const conversation = toConversation(conversationRes.data as ConversationRow);
  const messages = ((messagesRes.data ?? []) as MessageRow[]).map(toMessage);
  const cards = ((cardsRes.data ?? []) as AgentCardRow[])
    .map(mapAgentCardRow)
    .filter((card): card is AgentCard => card !== null);

  return Response.json({ conversation, messages, cards }, { headers });
}
