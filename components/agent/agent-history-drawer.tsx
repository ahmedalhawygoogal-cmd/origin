"use client";

import { History, Loader2, MessageSquare, Trash2, X } from "lucide-react";
import type { AgentConversation } from "@/lib/ai/agent/types";
import type { Project } from "@/lib/data";
import { cn } from "@/lib/utils";

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function AgentHistoryDrawer({
  open,
  conversations,
  projects,
  activeConversationId,
  loading,
  error,
  deletingId,
  onClose,
  onSelect,
  onDelete,
  onRetry,
}: {
  open: boolean;
  conversations: AgentConversation[];
  projects: Project[];
  activeConversationId: string | null;
  loading: boolean;
  error: string | null;
  deletingId: string | null;
  onClose: () => void;
  onSelect: (conversationId: string) => void;
  onDelete: (conversationId: string) => void;
  onRetry: () => void;
}) {
  if (!open) return null;

  const projectNames = new Map(projects.map((p) => [p.id, p.title]));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="سجل محادثات الوكيل"
      dir="rtl"
    >
      <div
        className="animate-fade-in fixed inset-0 bg-[#1C1B18]/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="animate-fade-up relative z-10 flex h-full w-full max-w-sm flex-col border-s-2 border-[#1C1B18] bg-[#FAF6EE] shadow-2xl [html[data-theme='dark']_&]:border-ink [html[data-theme='dark']_&]:bg-paper">
        <div className="flex items-center justify-between border-b-2 border-[#1C1B18]/15 px-4 py-3 [html[data-theme='dark']_&]:border-ink/15">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#C58B2A]" />
            <h2 className="font-manga text-[18px] leading-tight text-[#1C1B18] [html[data-theme='dark']_&]:text-ink">
              سجل المحادثات
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="grid h-9 w-9 place-items-center rounded-full border-2 border-[#1C1B18]/25 bg-white text-[#1C1B18] hover:border-[#1C1B18] [html[data-theme='dark']_&]:border-ink/25 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-[13px] font-bold text-[#6B6458]">
              <Loader2 className="h-4 w-4 animate-spin text-[#C58B2A]" />
              <span>جارٍ تحميل السجل…</span>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-xl border-2 border-[#B91C1C]/40 bg-[#FEE2E2] p-3.5 text-center text-[12.5px] font-bold text-[#991B1B]"
            >
              <p className="break-words">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-2.5 inline-flex h-8 items-center rounded-lg border border-[#991B1B]/30 bg-white px-3 text-[11.5px] font-bold"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : conversations.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#1C1B18]/25 bg-white/60 px-4 py-10 text-center [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface/60">
              <MessageSquare className="mx-auto mb-2 h-6 w-6 text-[#C58B2A]" />
              <p className="text-[13px] font-bold text-[#1C1B18] [html[data-theme='dark']_&]:text-ink">
                لا توجد محادثات محفوظة بعد
              </p>
              <p className="mt-1 text-[11.5px] text-[#6B6458] [html[data-theme='dark']_&]:text-muted">
                ستظهر محادثاتك مع الوكيل الإبداعي هنا للرجوع إليها في أي وقت.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {conversations.map((conv) => {
                const active = conv.id === activeConversationId;
                const worldName = conv.projectId
                  ? projectNames.get(conv.projectId) ?? "عالم محذوف"
                  : "عصف ذهني عام";
                const deleting = deletingId === conv.id;

                return (
                  <li
                    key={conv.id}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border-2 p-2.5 transition-colors",
                      active
                        ? "border-[#1C1B18] bg-[#C58B2A]/18 [html[data-theme='dark']_&]:border-accent"
                        : "border-[#1C1B18]/15 bg-white hover:border-[#1C1B18]/45 [html[data-theme='dark']_&]:border-ink/15 [html[data-theme='dark']_&]:bg-surface",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(conv.id)}
                      className="min-w-0 flex-1 text-right"
                    >
                      <p
                        dir="auto"
                        className="bidi truncate text-[13px] font-bold text-[#1C1B18] [html[data-theme='dark']_&]:text-ink"
                      >
                        {conv.title || "محادثة مع الوكيل"}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#6B6458] [html[data-theme='dark']_&]:text-muted">
                        <span className="truncate font-medium">{worldName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0 tabular-nums">
                          {formatShortDate(conv.updatedAt)}
                        </span>
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => onDelete(conv.id)}
                      aria-label="حذف المحادثة"
                      title="حذف المحادثة"
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#1C1B18]/15 text-[#6B6458] transition-colors hover:border-[#B91C1C] hover:bg-[#FEE2E2] hover:text-[#991B1B] disabled:opacity-50"
                    >
                      {deleting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
