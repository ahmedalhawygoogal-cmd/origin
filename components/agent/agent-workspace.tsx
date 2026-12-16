"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  Globe2,
  History,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Square,
  Swords,
  UserRound,
  X,
} from "lucide-react";
import {
  AgentClientError,
  decideAgentCard,
  deleteAgentConversation,
  getAgentConversation,
  listAgentConversations,
  streamAgentChat,
} from "@/lib/ai/agent/client";
import type {
  AgentCard,
  AgentCardAction,
  AgentConversation,
  AgentMode,
  AgentStep,
  AgentStoredMessage,
} from "@/lib/ai/agent/types";
import { projectScenes, useStudio } from "@/lib/data";
import { AgentCardView } from "@/components/agent/agent-card-view";
import { AgentHistoryDrawer } from "@/components/agent/agent-history-drawer";
import { MarkdownRenderer } from "@/components/agent/markdown-renderer";
import {
  QUICK_MODE_OPTIONS,
  formatAgentError,
  formatStepLabel,
} from "@/components/agent/agent-labels";
import { cn } from "@/lib/utils";

type TimelineEntry =
  | { id: string; kind: "user"; content: string; mode: AgentMode | null }
  | { id: string; kind: "steps"; steps: AgentStep[] }
  | { id: string; kind: "assistant"; content: string; streaming?: boolean }
  | { id: string; kind: "card"; card: AgentCard };

type StarterIconKind = "book" | "swords" | "character";

type StarterItem = {
  label: string;
  prompt: string;
  mode: AgentMode | null;
  icon: StarterIconKind;
};

const PROJECT_STARTERS: StarterItem[] = [
  {
    label: "فحص الثغرات والتسلسل الزمني",
    prompt: "افحص الكتاب المقدس والأسرار والمشاهد للبحث عن أي ثغرات أو تناقضات زمنية.",
    mode: "plot_audit",
    icon: "book",
  },
  {
    label: "حركة الخصم القادمة",
    prompt: "بصفتك الخصم الرئيسي، ما الخطوة الذكية التالية بناءً على حقائق العالم الحالية؟",
    mode: "antagonist_move",
    icon: "swords",
  },
  {
    label: "صمّم شخصية جديدة للعالم",
    prompt: "اقترح شخصية جديدة تنسجم مع نبرة القصة وقوانين العالم، وجهّز بطاقة إضافتها.",
    mode: null,
    icon: "character",
  },
];

const GLOBAL_STARTERS: StarterItem[] = [
  {
    label: "ابتكار عالم مانجا متكامل",
    prompt: "ساعدني في بناء عالم مانجا جديد مع القوانين الأساسية والشخصيات والمشهد الافتتاحي.",
    mode: null,
    icon: "book",
  },
  {
    label: "عصف ذهني لصراع مركزي",
    prompt: "اقترح 3 أفكار صراع رئيسي تصلح لمانجا غموض وإثارة مع سر كبير ينكشف تدريجياً.",
    mode: "what_if",
    icon: "swords",
  },
  {
    label: "تطوير بطل بعيوب درامية",
    prompt: "صمّم بطلاً ذا دافع متناقض ونقطة ضعف حقيقية تقود تطور القصة.",
    mode: null,
    icon: "character",
  },
];

function StarterIcon({ kind }: { kind: StarterIconKind }) {
  if (kind === "swords") return <Swords className="h-5 w-5" />;
  if (kind === "character") return <UserRound className="h-5 w-5" />;
  return <BookOpen className="h-5 w-5" />;
}

function safeInternalPath(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw === "/agent") return null;
  return raw;
}

function cleanStoredUserContent(raw: string): string {
  return raw.replace(/^\[سياق المشهد الحالي:[^\]]+\]\s*/u, "").trim();
}

function buildTimelineFromHistory(
  messages: AgentStoredMessage[],
  cards: AgentCard[],
): TimelineEntry[] {
  const entries: { time: number; seq: number; entry: TimelineEntry }[] = [];
  let seq = 0;

  for (const msg of messages) {
    const time = Date.parse(msg.createdAt) || seq;
    if (msg.role === "user") {
      entries.push({
        time,
        seq: seq++,
        entry: {
          id: `msg-${msg.id}`,
          kind: "user",
          content: cleanStoredUserContent(msg.content),
          mode: null,
        },
      });
    } else if (msg.role === "assistant") {
      if (msg.toolCalls && msg.toolCalls.length > 0) {
        entries.push({
          time,
          seq: seq++,
          entry: {
            id: `steps-${msg.id}`,
            kind: "steps",
            steps: msg.toolCalls.map((call, idx) => ({
              id: call.id || `${msg.id}-step-${idx}`,
              kind: "tool",
              tool: call.name,
              label: formatStepLabel({
                kind: "tool",
                label: call.name,
                tool: call.name,
              }),
              status: "done",
            })),
          },
        });
      }
      if (msg.content.trim()) {
        entries.push({
          time,
          seq: seq++,
          entry: {
            id: `msg-${msg.id}`,
            kind: "assistant",
            content: msg.content,
          },
        });
      }
    }
  }

  for (const card of cards) {
    const time = Date.parse(card.createdAt) || seq;
    entries.push({
      time,
      seq: seq++,
      entry: {
        id: `card-${card.id}`,
        kind: "card",
        card,
      },
    });
  }

  entries.sort((a, b) => (a.time !== b.time ? a.time - b.time : a.seq - b.seq));
  return entries.map((item) => item.entry);
}

export function AgentWorkspace() {
  const searchParams = useSearchParams();
  const { db, hydrated, actions } = useStudio();

  const urlProjectId = searchParams.get("projectId")?.trim() || null;
  const urlSceneId = searchParams.get("sceneId")?.trim() || null;
  const urlFrom = safeInternalPath(searchParams.get("from"));

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(urlProjectId);
  const [sceneContextActive, setSceneContextActive] = useState<boolean>(Boolean(urlSceneId));
  const [scopeOpen, setScopeOpen] = useState(false);

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [quickMode, setQuickMode] = useState<AgentMode | null>(null);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    code: string;
    message: string;
  } | null>(null);

  const [cardBusy, setCardBusy] = useState<Record<string, AgentCardAction | null>>({});
  const [cardErrors, setCardErrors] = useState<Record<string, string | null>>({});

  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversations, setConversations] = useState<AgentConversation[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [deletingConvId, setDeletingConvId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const turnSeqRef = useRef(0);
  const sentSceneContextRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeProject = useMemo(
    () =>
      selectedProjectId
        ? db.projects.find((p) => p.id === selectedProjectId) ?? null
        : null,
    [db.projects, selectedProjectId],
  );

  const activeSceneInfo = useMemo(() => {
    if (!activeProject || !urlSceneId || !sceneContextActive) return null;
    const ordered = projectScenes(db, activeProject.id);
    const index = ordered.findIndex((s) => s.id === urlSceneId);
    if (index === -1) return null;
    return { scene: ordered[index], number: index + 1 };
  }, [activeProject, db, sceneContextActive, urlSceneId]);

  const backHref = useMemo(() => {
    if (urlFrom) return urlFrom;
    if (selectedProjectId) return `/p/${selectedProjectId}/script`;
    return "/dashboard";
  }, [selectedProjectId, urlFrom]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [timeline, streaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const list = await listAgentConversations();
      setConversations(list);
    } catch (error) {
      if (error instanceof AgentClientError) {
        setHistoryError(formatAgentError(error.code, error.message));
      } else {
        setHistoryError("تعذّر تحميل سجل المحادثات.");
      }
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  function openHistory() {
    setHistoryOpen(true);
    void loadHistory();
  }

  function startNewConversation(nextProjectId?: string | null) {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setConversationId(null);
    setTimeline([]);
    setErrorBanner(null);
    sentSceneContextRef.current = false;
    if (nextProjectId !== undefined) {
      setSelectedProjectId(nextProjectId);
      setSceneContextActive(Boolean(nextProjectId && nextProjectId === urlProjectId && urlSceneId));
    }
    setScopeOpen(false);
  }

  async function selectConversation(id: string) {
    abortRef.current?.abort();
    setStreaming(false);
    setLoadingConversation(true);
    setErrorBanner(null);
    try {
      const detail = await getAgentConversation(id);
      setConversationId(detail.conversation.id);
      setSelectedProjectId(detail.conversation.projectId);
      setSceneContextActive(false);
      sentSceneContextRef.current = true;
      setTimeline(buildTimelineFromHistory(detail.messages, detail.cards));
      setHistoryOpen(false);
    } catch (error) {
      const msg =
        error instanceof AgentClientError
          ? formatAgentError(error.code, error.message)
          : "تعذّر فتح المحادثة.";
      setErrorBanner({ code: "history", message: msg });
    } finally {
      setLoadingConversation(false);
    }
  }

  async function handleDeleteConversation(id: string) {
    if (deletingConvId) return;
    setDeletingConvId(id);
    try {
      await deleteAgentConversation(id);
      setConversations((prev) => prev.filter((item) => item.id !== id));
      if (conversationId === id) {
        startNewConversation();
      }
    } catch (error) {
      setHistoryError(
        error instanceof AgentClientError
          ? formatAgentError(error.code, error.message)
          : "تعذّر حذف المحادثة.",
      );
    } finally {
      setDeletingConvId(null);
    }
  }

  async function sendMessage(rawText: string, overrideMode?: AgentMode | null) {
    const trimmed = rawText.trim();
    if (!trimmed || streaming) return;

    const effectiveMode = overrideMode !== undefined ? overrideMode : quickMode;
    if (overrideMode !== undefined) {
      setQuickMode(overrideMode);
    }

    setDraft("");
    setErrorBanner(null);
    setScopeOpen(false);

    const turnId = `turn-${++turnSeqRef.current}`;
    const userEntryId = `user-${turnId}`;
    const stepsEntryId = `steps-${turnId}`;
    const assistantEntryId = `assistant-${turnId}`;

    let outgoingMessage = trimmed;
    if (activeSceneInfo && !sentSceneContextRef.current && !conversationId) {
      outgoingMessage = `[سياق المشهد الحالي: مشهد رقم ${activeSceneInfo.number} - ${activeSceneInfo.scene.title || "بدون عنوان"}]\n${trimmed}`;
      sentSceneContextRef.current = true;
    }

    setTimeline((prev) => [
      ...prev,
      { id: userEntryId, kind: "user", content: trimmed, mode: effectiveMode },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    try {
      await streamAgentChat(
        {
          message: outgoingMessage,
          conversationId: conversationId ?? undefined,
          projectId: selectedProjectId,
          mode: effectiveMode ?? undefined,
        },
        {
          signal: controller.signal,
          onStep: (step) => {
            setTimeline((prev) => {
              const existingIdx = prev.findIndex((item) => item.id === stepsEntryId);
              if (existingIdx === -1) {
                return [...prev, { id: stepsEntryId, kind: "steps", steps: [step] }];
              }
              return prev.map((item, idx) => {
                if (idx !== existingIdx || item.kind !== "steps") return item;
                const found = item.steps.some((s) => s.id === step.id);
                const nextSteps = found
                  ? item.steps.map((s) => (s.id === step.id ? step : s))
                  : [...item.steps, step];
                return { ...item, steps: nextSteps };
              });
            });
          },
          onDelta: (text) => {
            if (!text) return;
            setTimeline((prev) => {
              const existingIdx = prev.findIndex((item) => item.id === assistantEntryId);
              if (existingIdx === -1) {
                return [
                  ...prev,
                  {
                    id: assistantEntryId,
                    kind: "assistant",
                    content: text,
                    streaming: true,
                  },
                ];
              }
              return prev.map((item, idx) => {
                if (idx !== existingIdx || item.kind !== "assistant") return item;
                return { ...item, content: item.content + text, streaming: true };
              });
            });
          },
          onCard: (card) => {
            setTimeline((prev) => {
              const cardEntryId = `card-${card.id}`;
              const idx = prev.findIndex((item) => item.id === cardEntryId);
              if (idx !== -1) {
                return prev.map((item, i) =>
                  i === idx ? { id: cardEntryId, kind: "card", card } : item,
                );
              }
              return [...prev, { id: cardEntryId, kind: "card", card }];
            });
          },
          onDone: (frame) => {
            setConversationId(frame.conversationId);
            setTimeline((prev) =>
              prev.map((item) => {
                if (item.id === assistantEntryId && item.kind === "assistant") {
                  return { ...item, streaming: false };
                }
                if (item.id === stepsEntryId && item.kind === "steps") {
                  return {
                    ...item,
                    steps: item.steps.map((s) =>
                      s.status === "active" ? { ...s, status: "done" } : s,
                    ),
                  };
                }
                return item;
              }),
            );
          },
          onError: (frame) => {
            if (frame.conversationId) {
              setConversationId(frame.conversationId);
            }
            setErrorBanner({
              code: frame.code,
              message: formatAgentError(frame.code, frame.message),
            });
            setTimeline((prev) =>
              prev.map((item) => {
                if (item.id === assistantEntryId && item.kind === "assistant") {
                  return { ...item, streaming: false };
                }
                if (item.id === stepsEntryId && item.kind === "steps") {
                  return {
                    ...item,
                    steps: item.steps.map((s) =>
                      s.status === "active" ? { ...s, status: "error" } : s,
                    ),
                  };
                }
                return item;
              }),
            );
          },
        },
      );
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        setTimeline((prev) =>
          prev.map((item) =>
            item.id === assistantEntryId && item.kind === "assistant"
              ? { ...item, streaming: false }
              : item,
          ),
        );
      } else if (error instanceof AgentClientError) {
        setErrorBanner({
          code: error.code,
          message: formatAgentError(error.code, error.message),
        });
      } else {
        setErrorBanner({
          code: "network",
          message: "تعذّر الاتصال بالوكيل، تحقق من الشبكة ثم حاول مجدداً.",
        });
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      setTimeline((prev) =>
        prev.map((item) => {
          if (item.id === assistantEntryId && item.kind === "assistant" && item.streaming) {
            return { ...item, streaming: false };
          }
          if (item.id === stepsEntryId && item.kind === "steps") {
            return {
              ...item,
              steps: item.steps.map((s) =>
                s.status === "active" ? { ...s, status: "done" } : s,
              ),
            };
          }
          return item;
        }),
      );
    }
  }

  async function handleCardDecision(cardId: string, action: AgentCardAction) {
    if (cardBusy[cardId]) return;
    setCardBusy((prev) => ({ ...prev, [cardId]: action }));
    setCardErrors((prev) => ({ ...prev, [cardId]: null }));

    try {
      const response = await decideAgentCard(cardId, action);
      setTimeline((prev) =>
        prev.map((item) =>
          item.kind === "card" && item.card.id === cardId
            ? { ...item, card: response.card }
            : item,
        ),
      );
      if (!response.ok && response.error) {
        setCardErrors((prev) => ({ ...prev, [cardId]: response.error ?? null }));
      }
      if (response.ok && response.card.status === "applied") {
        void actions.refreshRemote();
      }
    } catch (error) {
      const message =
        error instanceof AgentClientError
          ? formatAgentError(error.code, error.message)
          : "تعذّر حفظ القرار على البطاقة، حاول مرة أخرى.";
      setCardErrors((prev) => ({ ...prev, [cardId]: message }));
    } finally {
      setCardBusy((prev) => ({ ...prev, [cardId]: null }));
    }
  }

  const starters = activeProject ? PROJECT_STARTERS : GLOBAL_STARTERS;

  return (
    <div
      dir="rtl"
      className="flex h-dvh flex-col overflow-hidden bg-gradient-to-b from-[#FAF6EE] via-[#FBF7EF] to-[#F5EFE2] text-[#1C1B18] [html[data-theme='dark']_&]:bg-paper [html[data-theme='dark']_&]:bg-none [html[data-theme='dark']_&]:text-ink"
    >
      {/* Top Bar */}
      <header className="relative z-30 shrink-0 border-b border-[#1C1B18]/8 bg-[#FAF6EE]/90 backdrop-blur-md [html[data-theme='dark']_&]:border-ink/15 [html[data-theme='dark']_&]:bg-paper/95">
        <div className="workspace-container mx-auto max-w-4xl px-3.5 py-2.5 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                href={backHref}
                className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 text-[13px] font-bold text-[#3A3730] transition-colors hover:bg-[#1C1B18]/5 [html[data-theme='dark']_&]:text-ink-soft [html[data-theme='dark']_&]:hover:bg-white/5"
              >
                <span>رجوع</span>
                <ArrowLeft className="h-4 w-4 shrink-0" />
              </Link>

              <h1 className="truncate font-manga text-[18px] font-bold leading-tight text-[#1C1B18] sm:text-[20px] [html[data-theme='dark']_&]:text-ink">
                الوكيل الإبداعي
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => startNewConversation()}
                className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#C58B2A]/40 bg-gradient-to-b from-[#F1D58B] to-[#DFB659] px-3 text-[12px] font-bold text-[#1C1B18] shadow-[0_1px_4px_rgba(197,139,42,0.2)] transition-all hover:brightness-95 active:scale-[0.98]"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">محادثة جديدة</span>
                <span className="sm:hidden">جديدة</span>
              </button>

              <button
                type="button"
                onClick={openHistory}
                className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[12.5px] font-bold text-[#4A463E] transition-colors hover:bg-[#1C1B18]/5 [html[data-theme='dark']_&]:text-ink-soft [html[data-theme='dark']_&]:hover:bg-white/5"
              >
                <span>السجل</span>
                <History className="h-4 w-4 shrink-0 text-[#7A6B54] [html[data-theme='dark']_&]:text-[#F2C374]" />
              </button>
            </div>
          </div>

          {/* Scope Bar */}
          <div className="relative mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScopeOpen((open) => !open)}
              aria-expanded={scopeOpen}
              className="inline-flex h-8 max-w-full items-center gap-2 rounded-full border border-[#1C1B18]/10 bg-white/85 px-2.5 text-[12px] font-bold text-[#1C1B18] shadow-[0_2px_8px_rgba(28,27,24,0.05)] transition-colors hover:border-[#C58B2A]/45 [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink"
            >
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#F5E6C4] text-[#B57F24] [html[data-theme='dark']_&]:bg-[#C58B2A]/25 [html[data-theme='dark']_&]:text-[#F2C374]">
                {activeProject ? (
                  <BookOpen className="h-3 w-3" />
                ) : (
                  <Globe2 className="h-3 w-3" />
                )}
              </span>
              <span className="truncate">
                {activeProject ? activeProject.title : "عصف ذهني عام"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#78716C]" />
            </button>

            {activeSceneInfo ? (
              <span className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-[#C58B2A]/30 bg-[#C58B2A]/12 px-2.5 text-[11px] font-bold text-[#7A510D] [html[data-theme='dark']_&]:text-[#F2C374]">
                <span className="truncate">
                  المشهد {activeSceneInfo.number}:{" "}
                  {activeSceneInfo.scene.title || "بدون عنوان"}
                </span>
                <button
                  type="button"
                  onClick={() => setSceneContextActive(false)}
                  aria-label="إزالة سياق المشهد"
                  className="rounded-full p-0.5 hover:bg-black/10"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ) : null}

            {scopeOpen ? (
              <div className="animate-fade-in absolute start-0 top-9 z-40 w-[min(300px,88vw)] rounded-2xl border border-[#1C1B18]/15 bg-[#FAF6EE] p-2 shadow-[0_12px_28px_rgba(28,27,24,0.14)] [html[data-theme='dark']_&]:border-ink/25 [html[data-theme='dark']_&]:bg-surface">
                <p className="px-2 py-1 text-[11px] font-bold text-[#6B6458] [html[data-theme='dark']_&]:text-muted">
                  اختر نطاق عمل الوكيل (يبدأ محادثة جديدة)
                </p>
                <div className="mt-1 max-h-56 space-y-1 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => startNewConversation(null)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-right text-[12.5px] font-bold transition-colors",
                      !selectedProjectId
                        ? "bg-[#C58B2A] text-[#1C1B18]"
                        : "hover:bg-white [html[data-theme='dark']_&]:hover:bg-paper-2",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Globe2 className="h-3.5 w-3.5 shrink-0" />
                      <span>عصف ذهني عام</span>
                    </span>
                    {!selectedProjectId ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                  </button>

                  {hydrated &&
                    db.projects.map((project) => {
                      const active = selectedProjectId === project.id;
                      return (
                        <button
                          key={project.id}
                          type="button"
                          onClick={() => startNewConversation(project.id)}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-right text-[12.5px] font-bold transition-colors",
                            active
                              ? "bg-[#C58B2A] text-[#1C1B18]"
                              : "hover:bg-white [html[data-theme='dark']_&]:hover:bg-paper-2",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <BookOpen className="h-3.5 w-3.5 shrink-0" />
                            <span dir="auto" className="truncate">
                              {project.title}
                            </span>
                          </span>
                          {active ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                        </button>
                      );
                    })}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* Stream & Timeline Area */}
      <main
        className="flex-1 overflow-y-auto px-3.5 py-5 sm:px-5"
        onClick={() => {
          if (scopeOpen) setScopeOpen(false);
        }}
      >
        <div className="workspace-container mx-auto flex max-w-3xl flex-col gap-3 pb-4">
          {loadingConversation ? (
            <div className="flex items-center justify-center gap-2 py-16 text-[13px] font-bold text-[#6B6458]">
              <Loader2 className="h-4 w-4 animate-spin text-[#C58B2A]" />
              <span>جارٍ استعادة المحادثة…</span>
            </div>
          ) : timeline.length === 0 ? (
            <section className="animate-fade-up mx-auto mt-2 w-full max-w-xl sm:mt-4">
              {/* Centered Badge & Subtitle */}
              <div className="flex flex-col items-center text-center">
                <span className="grid h-14 w-14 place-items-center rounded-2xl border border-[#C58B2A]/35 bg-gradient-to-b from-[#F4DC9A] to-[#DFB253] text-[#1C1B18] shadow-[0_6px_18px_rgba(197,139,42,0.22)]">
                  <Sparkles className="h-6 w-6" />
                </span>

                <h2 className="mt-4 font-manga text-[22px] font-bold leading-tight text-[#1C1B18] sm:text-[24px] [html[data-theme='dark']_&]:text-ink">
                  مرحباً بك في الوكيل الإبداعي
                </h2>
                <p className="mt-1 text-[13px] font-medium text-[#6B6458] [html[data-theme='dark']_&]:text-muted">
                  {activeProject
                    ? `متصل الآن بعالم «${activeProject.title}»`
                    : "وضع العصف الذهني العام — لبناء أفكار وعوالم جديدة"}
                </p>
              </div>

              {/* Starter Prompt Cards */}
              <div className="mt-6 space-y-2.5">
                <p className="px-0.5 text-[12px] font-semibold text-[#6B6458] [html[data-theme='dark']_&]:text-muted">
                  جرّب البداية بأحد هذه المقترحات:
                </p>
                <div className="flex flex-col gap-2.5">
                  {starters.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void sendMessage(item.prompt, item.mode)}
                      className="group flex w-full items-center gap-3 rounded-2xl border border-[#1C1B18]/8 bg-white/95 px-3.5 py-3.5 text-right shadow-[0_2px_10px_rgba(28,27,24,0.05)] transition-all hover:border-[#C58B2A]/45 hover:shadow-[0_4px_14px_rgba(197,139,42,0.12)] active:scale-[0.99] [html[data-theme='dark']_&]:border-ink/15 [html[data-theme='dark']_&]:bg-surface"
                    >
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#F5E6C4] text-[#B57F24] transition-colors group-hover:bg-[#EFE0B8] [html[data-theme='dark']_&]:bg-[#C58B2A]/20 [html[data-theme='dark']_&]:text-[#F2C374]">
                        <StarterIcon kind={item.icon} />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block text-[14.5px] font-bold text-[#1C1B18] [html[data-theme='dark']_&]:text-ink">
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-[12px] leading-relaxed text-[#6B6458] [html[data-theme='dark']_&]:text-muted">
                          {item.prompt}
                        </span>
                      </span>

                      <ChevronLeft className="h-4 w-4 shrink-0 text-[#9B9386] transition-transform group-hover:-translate-x-0.5 group-hover:text-[#B57F24]" />
                    </button>
                  ))}
                </div>
              </div>
            </section>
          ) : (
            timeline.map((entry) => {
              if (entry.kind === "user") {
                const modeLabel = entry.mode
                  ? QUICK_MODE_OPTIONS.find((m) => m.value === entry.mode)?.label
                  : null;
                return (
                  <div
                    key={entry.id}
                    className="animate-fade-up max-w-[88%] self-start rounded-2xl rounded-ss-sm border border-[#C58B2A]/30 bg-[#F3E5C8] px-4 py-3 text-[#1C1B18] shadow-[0_2px_8px_rgba(28,27,24,0.05)] sm:max-w-[78%] [html[data-theme='dark']_&]:border-ink/25 [html[data-theme='dark']_&]:bg-accent/20 [html[data-theme='dark']_&]:text-ink"
                  >
                    {modeLabel ? (
                      <span className="mb-1 inline-block rounded-full border border-[#C58B2A]/30 bg-[#FAF6EE] px-2 py-0.5 text-[10px] font-bold text-[#7A510D]">
                        {modeLabel}
                      </span>
                    ) : null}
                    <p
                      dir="auto"
                      className="bidi whitespace-pre-wrap break-words text-[13.5px] font-medium leading-[1.7]"
                    >
                      {entry.content}
                    </p>
                  </div>
                );
              }

              if (entry.kind === "steps") {
                return (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center gap-1.5 self-end"
                  >
                    {entry.steps.map((step) => (
                      <span
                        key={step.id}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold",
                          step.status === "error"
                            ? "border-[#B91C1C]/35 bg-[#FEE2E2] text-[#991B1B]"
                            : step.status === "active"
                              ? "border-[#C58B2A]/50 bg-[#C58B2A]/15 text-[#7A510D] [html[data-theme='dark']_&]:text-[#F2C374]"
                              : "border-[#1C1B18]/12 bg-white text-[#4A463E] [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink-soft",
                        )}
                      >
                        {step.status === "active" ? (
                          <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                        ) : step.status === "error" ? (
                          <AlertCircle className="h-3 w-3 shrink-0" />
                        ) : (
                          <Check className="h-3 w-3 shrink-0 text-[#15803D]" />
                        )}
                        <span>{formatStepLabel(step)}</span>
                      </span>
                    ))}
                  </div>
                );
              }

              if (entry.kind === "assistant") {
                return (
                  <div
                    key={entry.id}
                    className="animate-fade-up max-w-[92%] self-end rounded-2xl rounded-se-sm border border-[#1C1B18]/10 bg-white px-4 py-3 text-[#1C1B18] shadow-[0_2px_10px_rgba(28,27,24,0.05)] sm:max-w-[82%] [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink"
                  >
                    <div
                      dir="auto"
                      className="bidi break-words text-[13.5px] leading-[1.8]"
                    >
                      <MarkdownRenderer content={entry.content} />
                      {entry.streaming ? (
                        <span
                          aria-hidden="true"
                          className="ms-1 inline-block h-3.5 w-1.5 animate-pulse bg-[#C58B2A] align-middle"
                        />
                      ) : null}
                    </div>
                  </div>
                );
              }

              return (
                <div key={entry.id} className="w-full max-w-[96%] self-end sm:max-w-[88%]">
                  <AgentCardView
                    card={entry.card}
                    busyAction={cardBusy[entry.card.id] ?? null}
                    errorText={cardErrors[entry.card.id] ?? null}
                    onDecide={handleCardDecision}
                  />
                </div>
              );
            })
          )}

          {streaming &&
          timeline[timeline.length - 1]?.kind === "user" ? (
            <div className="inline-flex items-center gap-2 self-end rounded-2xl border border-[#1C1B18]/12 bg-white px-3.5 py-2 text-[12px] font-bold text-[#6B6458] shadow-xs [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C58B2A]" />
              <span>يتصل الوكيل بعالمك…</span>
            </div>
          ) : null}

          <div ref={bottomRef} />
        </div>
      </main>

      {/* Bottom Composer Area */}
      <footer className="shrink-0 border-t border-[#1C1B18]/8 bg-[#FAF6EE]/95 px-3.5 pt-2.5 pb-[max(0.7rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:px-5 [html[data-theme='dark']_&]:border-ink/15 [html[data-theme='dark']_&]:bg-paper">
        <div className="workspace-container mx-auto max-w-3xl space-y-2.5">
          {errorBanner ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#B91C1C]/35 bg-[#FEE2E2] px-3 py-2 text-[12px] font-bold text-[#991B1B]"
            >
              <div className="flex min-w-0 items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{errorBanner.message}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {errorBanner.code === "unauthenticated" ? (
                  <Link
                    href="/auth"
                    className="rounded-lg border border-[#991B1B]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#991B1B]"
                  >
                    تسجيل الدخول
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  aria-label="إغلاق التنبيه"
                  className="rounded-lg p-1 hover:bg-black/5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}

          {/* Quick Mode Chips — wrapped cleanly so no chip clips on narrow screens */}
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="أوضاع الوكيل السريعة"
          >
            {QUICK_MODE_OPTIONS.map((opt) => {
              const active = quickMode === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  title={opt.hint}
                  aria-pressed={active}
                  onClick={() => setQuickMode(opt.value)}
                  className={cn(
                    "inline-flex h-7 items-center whitespace-nowrap rounded-full border px-3 text-[11.5px] font-bold transition-all",
                    active
                      ? "border-[#C58B2A]/50 bg-gradient-to-b from-[#F1D58B] to-[#DFB659] text-[#1C1B18] shadow-[0_1px_4px_rgba(197,139,42,0.22)]"
                      : "border-[#1C1B18]/12 bg-white/95 text-[#3A3730] shadow-[0_1px_3px_rgba(28,27,24,0.04)] hover:border-[#C58B2A]/45 hover:text-[#1C1B18] [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink-soft",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Input & Send Row */}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void sendMessage(draft);
            }}
            className="flex items-end gap-2"
          >
            <textarea
              ref={textareaRef}
              dir="auto"
              rows={1}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void sendMessage(draft);
                }
              }}
              placeholder={
                activeProject
                  ? `اسأل الوكيل عن «${activeProject.title}» أو اطلب تعديلاً…`
                  : "تحدث مع الوكيل لبناء عالم أو تطوير فكرة قصة…"
              }
              aria-label="رسالتك للوكيل الإبداعي"
              className="bidi max-h-36 min-h-[42px] flex-1 resize-none rounded-[24px] border border-[#1C1B18]/12 bg-white px-4 py-2.5 text-[13.5px] leading-relaxed text-[#1C1B18] shadow-[0_2px_8px_rgba(28,27,24,0.04)] placeholder:text-[#8A8378] focus:border-[#C58B2A]/60 focus:outline-none [html[data-theme='dark']_&]:border-ink/25 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink"
            />

            {streaming ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                aria-label="إيقاف التوليد"
                title="إيقاف التوليد"
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-[#B91C1C]/25 bg-[#FEE2E2] text-[#991B1B] shadow-xs transition-all hover:bg-[#FECACA] sm:w-auto sm:gap-1.5 sm:px-3.5"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span className="hidden text-[12.5px] font-bold sm:inline">إيقاف</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="إرسال"
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#C58B2A] text-white shadow-[0_3px_10px_rgba(197,139,42,0.3)] transition-all hover:bg-[#B87E22] active:scale-95 disabled:opacity-45 disabled:shadow-none sm:w-auto sm:gap-1.5 sm:px-4"
              >
                <Send className="h-4 w-4 shrink-0" />
                <span className="hidden text-[12.5px] font-bold sm:inline">إرسال</span>
              </button>
            )}
          </form>
        </div>
      </footer>

      <AgentHistoryDrawer
        open={historyOpen}
        conversations={conversations}
        projects={db.projects}
        activeConversationId={conversationId}
        loading={historyLoading}
        error={historyError}
        deletingId={deletingConvId}
        onClose={() => setHistoryOpen(false)}
        onSelect={(id) => void selectConversation(id)}
        onDelete={(id) => void handleDeleteConversation(id)}
        onRetry={() => void loadHistory()}
      />
    </div>
  );
}
