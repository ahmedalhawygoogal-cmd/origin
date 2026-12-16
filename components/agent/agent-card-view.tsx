"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BookMarked,
  Check,
  CheckCircle2,
  Clock,
  FilePlus2,
  FilePenLine,
  Globe2,
  KeyRound,
  Loader2,
  UserPlus,
  X,
  XCircle,
} from "lucide-react";
import type { AgentCard, AgentCardAction, AgentWriteToolName } from "@/lib/ai/agent/types";
import { CARD_STATUS_META, TOOL_ARABIC_LABEL } from "@/components/agent/agent-labels";
import { cn } from "@/lib/utils";

const TOOL_ICONS: Record<AgentWriteToolName, typeof FilePlus2> = {
  create_scene: FilePlus2,
  update_scene: FilePenLine,
  upsert_character: UserPlus,
  upsert_world_rule: BookMarked,
  create_world: Globe2,
  upsert_secret: KeyRound,
};

function StatusIcon({ status }: { status: AgentCard["status"] }) {
  if (status === "applied") return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />;
  if (status === "rejected") return <XCircle className="h-3.5 w-3.5 shrink-0" />;
  if (status === "failed") return <AlertTriangle className="h-3.5 w-3.5 shrink-0" />;
  return <Clock className="h-3.5 w-3.5 shrink-0" />;
}

function getCreatedWorldId(card: AgentCard): string | null {
  if (card.status !== "applied" || card.tool !== "create_world" || !card.result) {
    return null;
  }
  const raw = card.result.project_id ?? card.result.projectId;
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

export function AgentCardView({
  card,
  busyAction,
  errorText,
  onDecide,
}: {
  card: AgentCard;
  busyAction: AgentCardAction | null;
  errorText?: string | null;
  onDecide: (cardId: string, action: AgentCardAction) => void;
}) {
  const Icon = TOOL_ICONS[card.tool];
  const statusMeta = CARD_STATUS_META[card.status];
  const createdWorldId = getCreatedWorldId(card);
  const submitting = busyAction !== null;

  return (
    <article
      dir="rtl"
      className="animate-fade-up w-full min-w-0 max-w-full break-words rounded-2xl border-2 border-[#1C1B18] bg-[#FAF6EE] p-3.5 shadow-[3px_3px_0_#1C1B18] sm:p-4 [html[data-theme='dark']_&]:border-ink [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:shadow-[3px_3px_0_var(--ink)]"
    >
      {/* Card Header: Tool icon + Arabic type + status badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1C1B18]/15 pb-2.5 [html[data-theme='dark']_&]:border-ink/15">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-[#1C1B18]/25 bg-[#C58B2A]/18 text-[#8C5B12] [html[data-theme='dark']_&]:border-ink/25 [html[data-theme='dark']_&]:text-[#F2C374]">
            <Icon className="h-4 w-4" />
          </span>
          <span className="truncate text-[11.5px] font-bold text-[#5A5449] [html[data-theme='dark']_&]:text-muted">
            {TOOL_ARABIC_LABEL[card.tool]}
          </span>
        </div>

        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
            statusMeta.className,
          )}
        >
          <StatusIcon status={card.status} />
          <span>{statusMeta.label}</span>
        </span>
      </div>

      {/* Card Title & Summary */}
      <div className="mt-2.5 space-y-1">
        <h3
          dir="auto"
          className="bidi break-words text-[15px] font-bold leading-snug text-[#1C1B18] [html[data-theme='dark']_&]:text-ink"
        >
          {card.title || TOOL_ARABIC_LABEL[card.tool]}
        </h3>
        {card.summary ? (
          <p
            dir="auto"
            className="bidi break-words text-[13px] leading-relaxed text-[#4A463E] [html[data-theme='dark']_&]:text-ink-soft"
          >
            {card.summary}
          </p>
        ) : null}
      </div>

      {/* Before / After Diff View */}
      {card.diff ? (
        <div className="mt-3 space-y-1.5">
          {card.diff.label ? (
            <p className="text-[11px] font-bold text-[#6B6458] [html[data-theme='dark']_&]:text-muted">
              {card.diff.label}
            </p>
          ) : null}
          <div className="grid gap-2 md:grid-cols-2">
            <div className="rounded-xl border border-[#1C1B18]/18 bg-white/80 p-2.5 [html[data-theme='dark']_&]:border-ink/15 [html[data-theme='dark']_&]:bg-paper-2/70">
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#991B1B] [html[data-theme='dark']_&]:text-[#FCA5A5]">
                <span>قبل</span>
              </div>
              <pre
                dir="auto"
                className="bidi max-h-52 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[12px] leading-relaxed text-[#3F3B34] [html[data-theme='dark']_&]:text-ink-soft"
              >
                {card.diff.before.trim() || "— فارغ —"}
              </pre>
            </div>

            <div className="rounded-xl border border-[#1C1B18]/25 bg-[#FFFDF8] p-2.5 [html[data-theme='dark']_&]:border-accent/40 [html[data-theme='dark']_&]:bg-surface-2">
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#166534] [html[data-theme='dark']_&]:text-[#86EFAC]">
                <span>بعد</span>
              </div>
              <pre
                dir="auto"
                className="bidi max-h-52 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[12px] leading-relaxed text-[#1C1B18] [html[data-theme='dark']_&]:text-ink"
              >
                {card.diff.after.trim() || "— فارغ —"}
              </pre>
            </div>
          </div>
        </div>
      ) : null}

      {/* Card error or decision error */}
      {(card.status === "failed" && card.error) || errorText ? (
        <p
          dir="auto"
          className="bidi mt-2.5 break-words rounded-xl border border-[#B91C1C]/40 bg-[#FEE2E2] px-3 py-2 text-[11.5px] font-bold text-[#991B1B]"
          role="alert"
        >
          {errorText || card.error}
        </p>
      ) : null}

      {/* Actions for pending cards */}
      {card.status === "pending" ? (
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => onDecide(card.id, "approve")}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#1C1B18] bg-[#C58B2A] px-3.5 text-[12.5px] font-bold text-[#1C1B18] shadow-[2px_2px_0_#1C1B18] transition-all hover:bg-[#D59834] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-60"
          >
            {busyAction === "approve" ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Check className="h-4 w-4 shrink-0" />
            )}
            <span>✅ تنفيذ في القصة</span>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => onDecide(card.id, "reject")}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-2 border-[#1C1B18] bg-[#FAF6EE] px-3.5 text-[12.5px] font-bold text-[#1C1B18] transition-colors hover:bg-[#EFE7D6] disabled:opacity-60 [html[data-theme='dark']_&]:border-ink [html[data-theme='dark']_&]:bg-paper-2 [html[data-theme='dark']_&]:text-ink"
          >
            {busyAction === "reject" ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <X className="h-4 w-4 shrink-0" />
            )}
            <span>✖ تجاهل</span>
          </button>
        </div>
      ) : null}

      {/* Open newly created world CTA */}
      {createdWorldId ? (
        <div className="mt-3">
          <Link
            href={`/p/${createdWorldId}/script`}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#1C1B18] bg-[#C58B2A] px-4 text-[13px] font-bold text-[#1C1B18] shadow-[2px_2px_0_#1C1B18] transition-all hover:bg-[#D59834] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
          >
            <span>فتح العالم الجديد</span>
            <ArrowLeft className="h-4 w-4 shrink-0" />
          </Link>
        </div>
      ) : null}
    </article>
  );
}
