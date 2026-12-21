import { NextRequest } from "next/server";
import { authenticate, beginAuthenticate, jsonError } from "@/lib/ai/server";
import type { AgentConversation } from "@/lib/ai/agent/types";

/**
 * GET /api/ai/agent/conversations — list the caller's conversations.
 * DELETE /api/ai/agent/conversations?id=<uuid> — delete one conversation.
 *
 * Every query uses the user's own session, so the existing RLS policies hide
 * other users' rows. Deleting a conversation cascades to its messages and
 * cards.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const headers = { "Cache-Control": "no-store" };

/** Ordered by the `(user_id, updated_at desc)` index; only UI fields are read. */
const CONVERSATION_COLUMNS = "id, project_id, title, created_at, updated_at";

interface ConversationRow {
  id: string;
  project_id: string | null;
  title: string | null;
  created_at: string;
  updated_at: string;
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

export async function GET() {
  const auth = await beginAuthenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  // The session check and the RLS-scoped query run together: one round trip
  // instead of two. RLS still hides every row when the session is missing.
  const [user, { data, error }] = await Promise.all([
    auth.user,
    auth.supabase
      .from("agent_conversations")
      .select(CONVERSATION_COLUMNS)
      .order("updated_at", { ascending: false })
      .limit(100),
  ]);
  if (!user) return jsonError("unauthenticated", 401);
  if (error) {
    console.error(`[origin] agent conversations list failed: ${error.message}`);
    return jsonError("server", 503);
  }

  const conversations = ((data ?? []) as ConversationRow[]).map(toConversation);
  return Response.json({ conversations }, { headers });
}

export async function DELETE(request: NextRequest) {
  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const url = request.nextUrl;
  const id = (url.searchParams.get("id") ?? url.searchParams.get("conversationId") ?? "").trim();
  if (!id) {
    return jsonError("bad_request", 400, { message: "معرّف المحادثة مطلوب." });
  }
  if (!UUID_RE.test(id)) {
    return jsonError("not_found", 404, { message: "المحادثة غير موجودة." });
  }

  const { data, error } = await auth.supabase
    .from("agent_conversations")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error(`[origin] agent conversation delete failed: ${error.message}`);
    return jsonError("server", 503);
  }
  if (!data) return jsonError("not_found", 404, { message: "المحادثة غير موجودة." });

  return Response.json({ ok: true, id }, { headers });
}
