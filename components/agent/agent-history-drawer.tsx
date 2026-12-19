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
        className="animate-fade-in fixed inset-0 bg-ink/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="animate-fade-up relative z-10 flex h-full w-full max-w-sm flex-col border-s border-line bg-paper shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-accent" />
            <h2 className="font-manga text-[17px] leading-tight text-ink">
              سجل المحادثات
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition-colors hover:bg-paper-2 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-[13px] font-medium text-muted">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>جارٍ تحميل السجل…</span>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger/10 p-3.5 text-center text-[12.5px] font-semibold text-danger"
            >
              <p className="break-words">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-2.5 inline-flex h-8 items-center rounded-lg border border-danger/30 bg-surface px-3 text-[11.5px] font-semibold"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : conversations.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center">
              <MessageSquare className="mx-auto mb-2 h-6 w-6 text-accent/70" />
              <p className="text-[13px] font-semibold text-ink">
                لا توجد محادثات محفوظة بعد
              </p>
              <p className="mt-1 text-[11.5px] text-muted">
                ستظهر محادثاتك مع الوكيل الإبداعي هنا للرجوع إليها في أي وقت.
              </p>
            </div>
          ) : (
            <ul className="space-y-1.5">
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
                      "flex items-center gap-2 rounded-xl border p-2.5 transition-colors",
                      active
                        ? "border-accent/40 bg-accent/10"
                        : "border-transparent bg-transparent hover:border-line hover:bg-surface",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(conv.id)}
                      className="min-w-0 flex-1 text-right"
                    >
                      <p
                        dir="auto"
                        className="bidi truncate text-[13px] font-semibold text-ink"
                      >
                        {conv.title || "محادثة مع الوكيل"}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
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
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-50"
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
