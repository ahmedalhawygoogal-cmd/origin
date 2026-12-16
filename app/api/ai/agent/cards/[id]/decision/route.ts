import { NextRequest } from "next/server";
import { authenticate, jsonError, readJson } from "@/lib/ai/server";
import {
  mapAgentCardRow,
  type AgentCardRow,
} from "@/lib/ai/agent/writeTools";
import type {
  AgentCardDecisionRequest,
  AgentCardDecisionResponse,
} from "@/lib/ai/agent/types";
import { AGENT_CARD_APPLY_ERROR_MESSAGE } from "@/lib/ai/agent/messages";

/**
 * POST /api/ai/agent/cards/[id]/decision — approve or reject one pending card.
 *
 * The decision is applied by the `apply_agent_card` RPC. It runs with the
 * caller's RLS, locks the card row, and only applies a card that is still
 * `pending`. A double-click or retry returns the already-decided card and
 * never creates a duplicate row.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const headers = { "Cache-Control": "no-store" };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await readJson<Partial<AgentCardDecisionRequest>>(request);
  const action = body?.action;
  if (action !== "approve" && action !== "reject") {
    return jsonError("bad_request", 400, {
      message: "القرار يجب أن يكون موافقة أو رفضاً.",
    });
  }

  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  if (!id || !UUID_RE.test(id)) {
    return jsonError("not_found", 404, { message: "البطاقة غير موجودة." });
  }

  const { data, error } = await auth.supabase.rpc("apply_agent_card", {
    p_card_id: id,
    p_action: action,
  });
  if (error) {
    console.error(`[origin] apply_agent_card failed: ${error.message}`);
    return jsonError("server", 503, {
      message: "تعذّر تنفيذ قرار البطاقة. حاول مرة أخرى.",
    });
  }

  const raw = Array.isArray(data) ? data[0] : data;
  const payload = asRecord(raw);
  if (!payload) {
    return jsonError("server", 503, {
      message: "تعذّر قراءة نتيجة القرار. حاول مرة أخرى.",
    });
  }

  if (payload.ok === false) {
    if (payload.code === "not_found") {
      return jsonError("not_found", 404, { message: "البطاقة غير موجودة." });
    }
    if (payload.code === "unauthenticated") return jsonError("unauthenticated", 401);
    if (payload.code === "bad_request") return jsonError("bad_request", 400);
  }

  const rawCard = asRecord(payload.card);
  const card = rawCard ? mapAgentCardRow(rawCard as unknown as AgentCardRow) : null;
  if (!card) {
    return jsonError("server", 503, {
      message: "تعذّر قراءة البطاقة المحدّثة. حاول مرة أخرى.",
    });
  }

  const response: AgentCardDecisionResponse = {
    ok: payload.ok !== false,
    ...(payload.unchanged === true ? { unchanged: true } : {}),
    card,
    ...(payload.ok === false ? { error: AGENT_CARD_APPLY_ERROR_MESSAGE } : {}),
  };
  return Response.json(response, { headers });
}
