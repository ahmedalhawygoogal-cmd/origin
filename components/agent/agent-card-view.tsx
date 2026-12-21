"use client";

import { memo } from "react";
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
  RefreshCw,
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

type VisualStatus = "pending" | "executing" | "applied" | "rejected" | "failed";

function StatusIcon({ status }: { status: VisualStatus }) {
  if (status === "executing") {
    return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />;
  }
  if (status === "applied") {
    return <CheckCircle2 className="agent-check-in h-3.5 w-3.5 shrink-0" />;
  }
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

export const AgentCardView = memo(function AgentCardView({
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
  const createdWorldId = getCreatedWorldId(card);
  const isApplying = busyAction !== null;
  const visualStatus: VisualStatus = isApplying
    ? "executing"
    : card.status === "pending" && errorText
      ? "failed"
      : card.status;
  const statusMeta =
    visualStatus === "executing"
      ? {
          label: "جارٍ التنفيذ",
          className: CARD_STATUS_META.pending.className,
        }
      : CARD_STATUS_META[visualStatus];
  const showError = visualStatus === "failed";
  const showPendingActions = card.status === "pending" && !errorText;
  const canRetry = card.status === "pending" || card.status === "failed";

  return (
    <article
      dir="rtl"
      className="agent-card-enter w-full min-w-0 max-w-full break-words rounded-2xl border border-line bg-surface p-4 shadow-xs"
    >
      {/* Header: tool type + real execution status */}
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-paper-2 text-accent">
            <Icon className="h-4 w-4" />
          </span>
          <span className="truncate text-[12px] font-semibold text-muted">
            {TOOL_ARABIC_LABEL[card.tool]}
          </span>
        </div>

        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors duration-200",
            statusMeta.className,
          )}
        >
          <StatusIcon status={visualStatus} />
          <span>{statusMeta.label}</span>
        </span>
      </div>

      {/* Title & description */}
      <div className="mt-3 space-y-1.5">
        <h3
          dir="auto"
          className="bidi break-words text-[15px] font-bold leading-snug text-ink"
        >
          {card.title || TOOL_ARABIC_LABEL[card.tool]}
        </h3>
        {card.summary ? (
          <p
            dir="auto"
            className="bidi break-words text-[13.5px] leading-[1.75] text-ink-soft"
          >
            {card.summary}
          </p>
        ) : null}
      </div>

      {/* Before / after diff */}
      {card.diff ? (
        <div className="mt-3 space-y-1.5">
          {card.diff.label ? (
            <p className="text-[11px] font-semibold text-muted">
              {card.diff.label}
            </p>
          ) : null}
          <div className="grid gap-2 md:grid-cols-2">
            <div className="rounded-xl border border-line bg-paper-2/60 p-2.5">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-danger">
                <span>قبل</span>
              </div>
              <pre
                dir="auto"
                className="bidi max-h-52 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[12px] leading-relaxed text-ink-soft"
              >
                {card.diff.before.trim() || "— فارغ —"}
              </pre>
            </div>

            <div className="rounded-xl border border-line bg-paper p-2.5">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-ok">
                <span>بعد</span>
              </div>
              <pre
                dir="auto"
                className="bidi max-h-52 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[12px] leading-relaxed text-ink"
              >
                {card.diff.after.trim() || "— فارغ —"}
              </pre>
            </div>
          </div>
        </div>
      ) : null}

      {/* Failed state: clear error + retry */}
      {showError ? (
        <div
          className="mt-3 rounded-xl border border-danger/25 bg-danger/10 px-3 py-2.5"
          role="alert"
        >
          <div className="flex items-start gap-2 text-[12px] font-semibold leading-relaxed text-danger">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="bidi min-w-0 break-words">
              {errorText ||
                (card.status === "failed" ? card.error : null) ||
                "تعذّر تنفيذ هذه البطاقة. حاول مرة أخرى."}
            </span>
          </div>
          {canRetry ? (
            <button
              type="button"
              disabled={isApplying}
              onClick={() => onDecide(card.id, "approve")}
              className="mt-2.5 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-danger/30 bg-surface px-3 text-[12px] font-semibold text-danger transition-colors hover:bg-paper-2 active:scale-[0.98] disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" />
              <span>إعادة المحاولة</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Retrying a card that already failed: keep execution visible */}
      {isApplying && card.status !== "pending" ? (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-accent/25 bg-accent/10 px-3 py-2 text-[12px] font-semibold text-accent">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          <span>جارٍ التنفيذ…</span>
        </div>
      ) : null}

      {/* Pending actions: calm primary accent + subtle secondary */}
      {showPendingActions ? (
        <div className="mt-3.5 flex items-center gap-2 border-t border-line pt-3">
          <button
            type="button"
            disabled={isApplying}
            onClick={() => onDecide(card.id, "approve")}
            className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-3.5 text-[12.5px] font-semibold text-accent-fg transition-opacity hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
          >
            {busyAction === "approve" ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Check className="h-4 w-4 shrink-0" />
            )}
            <span>تنفيذ في القصة</span>
          </button>

          <button
            type="button"
            disabled={isApplying}
            onClick={() => onDecide(card.id, "reject")}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-line bg-transparent px-3.5 text-[12.5px] font-semibold text-ink-soft transition-colors hover:bg-paper-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
          >
            {busyAction === "reject" ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <X className="h-4 w-4 shrink-0" />
            )}
            <span>تجاهل</span>
          </button>
        </div>
      ) : null}

      {/* Applied confirmation: shown only after the server confirms success */}
      {card.status === "applied" ? (
        <div className="agent-msg-enter mt-3 flex items-center gap-2 rounded-xl border border-ok/20 bg-ok/10 px-3 py-2 text-[12px] font-semibold text-ok">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ok/15">
            <Check className="agent-check-in h-3 w-3" />
          </span>
          <span>تم التنفيذ وحُفظ التغيير في القصة.</span>
        </div>
      ) : null}

      {/* Open newly created world CTA */}
      {createdWorldId ? (
        <div className="mt-3">
          <Link
            href={`/p/${createdWorldId}/script`}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[13px] font-semibold text-accent-fg transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <span>فتح العالم الجديد</span>
            <ArrowLeft className="h-4 w-4 shrink-0" />
          </Link>
        </div>
      ) : null}
    </article>
  );
});
