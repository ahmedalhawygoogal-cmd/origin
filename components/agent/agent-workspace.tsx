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
  GitBranch,
  Globe2,
  History,
  Loader2,
  Plus,
  ScanSearch,
  Send,
  Square,
  Swords,
  UserRound,
  X,
  Zap,
  type LucideIcon,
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
import { readSettings } from "@/lib/settings";
import { AgentCardView } from "@/components/agent/agent-card-view";
import { AgentHistoryDrawer } from "@/components/agent/agent-history-drawer";
import {
  AgentResponseCard,
  inferAgentModeFromContent,
} from "@/components/agent/agent-response-card";
import {
  QUICK_MODE_OPTIONS,
  formatAgentError,
  formatStepLabel,
  getAgentModeOption,
} from "@/components/agent/agent-labels";
import { cn } from "@/lib/utils";

type TimelineEntry =
  | { id: string; kind: "user"; content: string; mode: AgentMode | null }
  | { id: string; kind: "steps"; steps: AgentStep[] }
  | {
      id: string;
      kind: "assistant";
      content: string;
      mode: AgentMode | null;
      streaming?: boolean;
    }
  | { id: string; kind: "card"; card: AgentCard };

type StarterItem = {
  label: string;
  prompt: string;
  mode: AgentMode;
  icon: LucideIcon;
};

/** Matches the `max-h-40` class on the composer textarea (160px). */
const TEXTAREA_MAX_HEIGHT = 160;

const PROJECT_STARTERS: StarterItem[] = [
  {
    label: "فحص الثغرات والتسلسل الزمني",
    prompt: "افحص الكتاب المقدس والأسرار والمشاهد للبحث عن أي ثغرات أو تناقضات زمنية.",
    mode: "gap_detector",
    icon: ScanSearch,
  },
  {
    label: "حركة الخصم القادمة",
    prompt: "بصفتك الخصم الرئيسي، ما الخطوة الذكية التالية بناءً على حقائق العالم الحالية؟",
    mode: "opponent_move",
    icon: Swords,
  },
  {
    label: "صمّم شخصية جديدة للعالم",
    prompt: "اقترح شخصية جديدة تنسجم مع نبرة القصة وقوانين العالم، وجهّز بطاقة إضافتها.",
    mode: "free",
    icon: UserRound,
  },
];

const GLOBAL_STARTERS: StarterItem[] = [
  {
    label: "ابتكار عالم مانجا متكامل",
    prompt: "ساعدني في بناء عالم مانجا جديد مع القوانين الأساسية والشخصيات والمشهد الافتتاحي.",
    mode: "free",
    icon: BookOpen,
  },
  {
    label: "عصف ذهني لصراع مركزي",
    prompt: "اقترح 3 أفكار صراع رئيسي تصلح لمانجا غموض وإثارة مع سر كبير ينكشف تدريجياً.",
    mode: "what_if",
    icon: GitBranch,
  },
  {
    label: "تطوير بطل بعيوب درامية",
    prompt: "صمّم بطلاً ذا دافع متناقض ونقطة ضعف حقيقية تقود تطور القصة.",
    mode: "free",
    icon: UserRound,
  },
];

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
            mode: null,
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
  const [quickMode, setQuickMode] = useState<AgentMode>("free");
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
  const streamingRef = useRef(false);
  const activeTurnRef = useRef<string | null>(null);
  const loadAbortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);
  const conversationIdRef = useRef<string | null>(null);
  const cardBusyRef = useRef<Set<string>>(new Set());
  const deletingConvIdRef = useRef<string | null>(null);
  const turnSeqRef = useRef(0);
  const sentSceneContextRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mountedRef = useRef(true);
  const historyAbortRef = useRef<AbortController | null>(null);
  const historySeqRef = useRef(0);
  const lifecycleAbortRef = useRef<AbortController | null>(null);

  const activeProject = useMemo(
    () =>
      selectedProjectId
        ? db.projects.find((p) => p.id === selectedProjectId) ?? null
        : null,
    [db.projects, selectedProjectId],
  );

  const activeModeOption = useMemo(
    () => getAgentModeOption(quickMode),
    [quickMode],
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
    if (activeProject) return `/p/${activeProject.id}/script`;
    return "/dashboard";
  }, [activeProject, urlFrom]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [timeline, streaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const contentHeight = el.scrollHeight;
    el.style.height = `${Math.min(contentHeight, TEXTAREA_MAX_HEIGHT)}px`;
    // Grow with the text, then scroll inside the box once the cap is reached.
    el.style.overflowY = contentHeight > TEXTAREA_MAX_HEIGHT ? "auto" : "hidden";
  }, [draft]);

  useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeTurnRef.current = null;
      streamingRef.current = false;
      loadSeqRef.current += 1;
      historySeqRef.current += 1;
      abortRef.current?.abort();
      loadAbortRef.current?.abort();
      historyAbortRef.current?.abort();
      lifecycleAbortRef.current?.abort();
    };
  }, []);

  function lifecycleSignal() {
    if (!lifecycleAbortRef.current || lifecycleAbortRef.current.signal.aborted) {
      lifecycleAbortRef.current = new AbortController();
    }
    return lifecycleAbortRef.current.signal;
  }

  const loadHistory = useCallback(async () => {
    historyAbortRef.current?.abort();
    const controller = new AbortController();
    historyAbortRef.current = controller;
    const seq = ++historySeqRef.current;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const list = await listAgentConversations({ signal: controller.signal });
      if (historySeqRef.current !== seq || !mountedRef.current) return;
      setConversations(list);
    } catch (error) {
      if (historySeqRef.current !== seq || !mountedRef.current) return;
      if (error instanceof Error && error.name === "AbortError") return;
      if (error instanceof AgentClientError) {
        setHistoryError(formatAgentError(error.code));
      } else {
        setHistoryError("تعذّر تحميل سجل المحادثات.");
      }
    } finally {
      if (historyAbortRef.current === controller) historyAbortRef.current = null;
      if (historySeqRef.current === seq && mountedRef.current) setHistoryLoading(false);
    }
  }, []);

  function openHistory() {
    setHistoryOpen(true);
    void loadHistory();
  }

  function cancelActiveTurn() {
    activeTurnRef.current = null;
    streamingRef.current = false;
    const controller = abortRef.current;
    abortRef.current = null;
    if (controller) controller.abort();
    setStreaming(false);
  }

  function startNewConversation(nextProjectId?: string | null) {
    loadSeqRef.current += 1;
    loadAbortRef.current?.abort();
    loadAbortRef.current = null;
    setLoadingConversation(false);
    cancelActiveTurn();
    conversationIdRef.current = null;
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
    cancelActiveTurn();
    loadAbortRef.current?.abort();
    const loadController = new AbortController();
    loadAbortRef.current = loadController;
    const loadSeq = ++loadSeqRef.current;
    setLoadingConversation(true);
    setErrorBanner(null);
    try {
      const detail = await getAgentConversation(id, { signal: loadController.signal });
      if (loadSeqRef.current !== loadSeq) return;
      conversationIdRef.current = detail.conversation.id;
      setConversationId(detail.conversation.id);
      setSelectedProjectId(detail.conversation.projectId);
      setSceneContextActive(false);
      sentSceneContextRef.current = true;
      setTimeline(buildTimelineFromHistory(detail.messages, detail.cards));
      setHistoryOpen(false);
    } catch (error) {
      if (loadSeqRef.current !== loadSeq) return;
      if (error instanceof Error && error.name === "AbortError") return;
      const msg =
        error instanceof AgentClientError
          ? formatAgentError(error.code)
          : "تعذّر فتح المحادثة.";
      setErrorBanner({ code: "history", message: msg });
    } finally {
      if (loadAbortRef.current === loadController) loadAbortRef.current = null;
      if (loadSeqRef.current === loadSeq) setLoadingConversation(false);
    }
  }

  async function handleDeleteConversation(id: string) {
    if (deletingConvIdRef.current) return;
    deletingConvIdRef.current = id;
    setDeletingConvId(id);
    const signal = lifecycleSignal();
    try {
      await deleteAgentConversation(id, { signal });
      if (!mountedRef.current || signal.aborted) return;
      setConversations((prev) => prev.filter((item) => item.id !== id));
      if (conversationIdRef.current === id) {
        startNewConversation();
      }
    } catch (error) {
      if (!mountedRef.current || signal.aborted) return;
      if (error instanceof Error && error.name === "AbortError") return;
      setHistoryError(
        error instanceof AgentClientError
          ? formatAgentError(error.code)
          : "تعذّر حذف المحادثة.",
      );
    } finally {
      if (deletingConvIdRef.current === id) deletingConvIdRef.current = null;
      if (mountedRef.current) setDeletingConvId(null);
    }
  }

  async function sendMessage(rawText: string, overrideMode?: AgentMode) {
    const trimmed = rawText.trim();
    if (!trimmed || streamingRef.current || loadAbortRef.current) return;

    const effectiveMode = overrideMode ?? quickMode;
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
    const usedSceneContext = Boolean(
      activeSceneInfo && !sentSceneContextRef.current && !conversationId,
    );
    if (activeSceneInfo && usedSceneContext) {
      outgoingMessage = `[سياق المشهد الحالي: مشهد رقم ${activeSceneInfo.number} - ${activeSceneInfo.scene.title || "بدون عنوان"}]\n${trimmed}`;
      sentSceneContextRef.current = true;
    }
    let conversationKnown = Boolean(conversationId);

    setTimeline((prev) => [
      ...prev,
      { id: userEntryId, kind: "user", content: trimmed, mode: effectiveMode },
    ]);

    const controller = new AbortController();
    streamingRef.current = true;
    activeTurnRef.current = turnId;
    abortRef.current = controller;
    setStreaming(true);
    const isActiveTurn = () =>
      activeTurnRef.current === turnId && abortRef.current === controller;

    try {
      await streamAgentChat(
        {
          message: outgoingMessage,
          conversationId: conversationId ?? undefined,
          // Use the selected id directly so a send before db hydration still
          // links the new conversation to the project from the URL.
          projectId: selectedProjectId ?? null,
          mode: effectiveMode,
          aiLanguage: readSettings().aiLanguage,
        },
        {
          signal: controller.signal,
          onStep: (step) => {
            if (!isActiveTurn()) return;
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
            if (!isActiveTurn() || !text) return;
            setTimeline((prev) => {
              const existingIdx = prev.findIndex((item) => item.id === assistantEntryId);
              if (existingIdx === -1) {
                return [
                  ...prev,
                  {
                    id: assistantEntryId,
                    kind: "assistant",
                    content: text,
                    mode: effectiveMode,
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
            if (!isActiveTurn()) return;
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
            if (!isActiveTurn()) return;
            conversationKnown = true;
            conversationIdRef.current = frame.conversationId;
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
            if (!isActiveTurn()) return;
            if (frame.conversationId) {
              conversationKnown = true;
              conversationIdRef.current = frame.conversationId;
              setConversationId(frame.conversationId);
            }
            setErrorBanner({
              code: frame.code,
              message: formatAgentError(frame.code),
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
      if (!isActiveTurn()) return;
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
          message: formatAgentError(error.code),
        });
      } else {
        setErrorBanner({
          code: "network",
          message: formatAgentError("network"),
        });
      }
    } finally {
      if (usedSceneContext && !conversationKnown) {
        // The turn never reached a saved conversation; send the scene context
        // again on retry instead of silently dropping it.
        sentSceneContextRef.current = false;
      }
      if (activeTurnRef.current === turnId) {
        activeTurnRef.current = null;
        streamingRef.current = false;
        if (abortRef.current === controller) abortRef.current = null;
        setStreaming(false);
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
  }

  function handleQuickLaunch() {
    if (streamingRef.current || loadAbortRef.current) return;
    const seed = draft.trim() || activeModeOption.quickActionPrompt;
    void sendMessage(seed, quickMode);
  }

  async function handleCardDecision(cardId: string, action: AgentCardAction) {
    if (cardBusyRef.current.has(cardId)) return;
    cardBusyRef.current.add(cardId);
    setCardBusy((prev) => ({ ...prev, [cardId]: action }));
    setCardErrors((prev) => ({ ...prev, [cardId]: null }));
    const signal = lifecycleSignal();

    try {
      const response = await decideAgentCard(cardId, action, { signal });
      if (!mountedRef.current || signal.aborted) return;
      setTimeline((prev) =>
        prev.map((item) =>
          item.kind === "card" && item.card.id === cardId
            ? { ...item, card: response.card }
            : item,
        ),
      );
      if (!response.ok) {
        setCardErrors((prev) => ({
          ...prev,
          [cardId]: response.error || formatAgentError("server"),
        }));
      }
      if (response.ok && response.card.status === "applied") {
        void actions.refreshRemote();
      }
    } catch (error) {
      if (!mountedRef.current || signal.aborted) return;
      if (error instanceof Error && error.name === "AbortError") return;
      const message =
        error instanceof AgentClientError
          ? formatAgentError(error.code)
          : "تعذّر حفظ القرار على البطاقة، حاول مرة أخرى.";
      setCardErrors((prev) => ({ ...prev, [cardId]: message }));
    } finally {
      cardBusyRef.current.delete(cardId);
      if (mountedRef.current) {
        setCardBusy((prev) => ({ ...prev, [cardId]: null }));
      }
    }
  }

  const starters: StarterItem[] =
    quickMode === "free"
      ? activeProject
        ? PROJECT_STARTERS
        : GLOBAL_STARTERS
      : activeModeOption.starters.map((item) => ({
          ...item,
          mode: quickMode,
        }));
  const ActiveModeIcon = activeModeOption.icon;

  return (
    <div
      dir="rtl"
      className="flex h-dvh flex-col overflow-hidden bg-gradient-to-b from-[#FAF6EE] via-[#FBF7EF] to-[#F5EFE2] text-[#1C1B18] [html[data-theme='dark']_&]:bg-paper [html[data-theme='dark']_&]:bg-none [html[data-theme='dark']_&]:text-ink"
    >
      {/* Top Bar */}
      <header className="relative z-30 shrink-0 border-b border-[#1C1B18]/8 bg-[#FAF6EE]/90 backdrop-blur-md [html[data-theme='dark']_&]:border-ink/15 [html[data-theme='dark']_&]:bg-paper/95">
        <div className="workspace-container mx-auto max-w-4xl px-3.5 py-2.5 sm:px-5">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
              <Link
                href={backHref}
                className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1 text-[12px] font-bold text-[#3A3730] transition-colors hover:bg-[#1C1B18]/5 sm:px-1.5 sm:text-[13px] [html[data-theme='dark']_&]:text-ink-soft [html[data-theme='dark']_&]:hover:bg-white/5"
              >
                <span>رجوع</span>
                <ArrowLeft className="h-4 w-4 shrink-0" />
              </Link>

              <h1 className="min-w-0 truncate font-manga text-[16px] font-bold leading-tight text-[#1C1B18] sm:text-[20px] [html[data-theme='dark']_&]:text-ink">
                الوكيل الإبداعي
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => startNewConversation()}
                className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#C58B2A]/40 bg-gradient-to-b from-[#F1D58B] to-[#DFB659] px-2.5 text-[12px] font-bold text-[#1C1B18] shadow-[0_1px_4px_rgba(197,139,42,0.2)] transition-all hover:brightness-95 active:scale-[0.98] sm:px-3"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">محادثة جديدة</span>
                <span className="sm:hidden">جديدة</span>
              </button>

              <button
                type="button"
                onClick={openHistory}
                aria-label="سجل المحادثات"
                className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 text-[12px] font-bold text-[#4A463E] transition-colors hover:bg-[#1C1B18]/5 sm:px-2 sm:text-[12.5px] [html[data-theme='dark']_&]:text-ink-soft [html[data-theme='dark']_&]:hover:bg-white/5"
              >
                <span className="hidden min-[380px]:inline">السجل</span>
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
                      !activeProject
                        ? "bg-[#C58B2A] text-[#1C1B18]"
                        : "hover:bg-white [html[data-theme='dark']_&]:hover:bg-paper-2",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Globe2 className="h-3.5 w-3.5 shrink-0" />
                      <span>عصف ذهني عام</span>
                    </span>
                    {!activeProject ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                  </button>

                  {hydrated && db.projects.length === 0 ? (
                    <p className="px-2.5 py-2 text-[11.5px] leading-relaxed text-[#6B6458] [html[data-theme='dark']_&]:text-muted">
                      لا توجد عوالم محفوظة بعد. استخدم العصف الذهني العام أو أنشئ عالماً جديداً.
                    </p>
                  ) : null}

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
        className="flex-1 overflow-x-hidden overflow-y-auto px-3.5 py-3 sm:px-5"
        onClick={() => {
          if (scopeOpen) setScopeOpen(false);
        }}
      >
        <div className="workspace-container mx-auto flex min-w-0 max-w-3xl flex-col gap-3 pb-4">
          {loadingConversation ? (
            <div className="flex items-center justify-center gap-2 py-16 text-[13px] font-bold text-[#6B6458]">
              <Loader2 className="h-4 w-4 animate-spin text-[#C58B2A]" />
              <span>جارٍ استعادة المحادثة…</span>
            </div>
          ) : timeline.length === 0 ? (
            <section
              className={cn(
                "animate-fade-up mx-auto w-full max-w-xl rounded-2xl border-2 p-3 shadow-[0_8px_28px_rgba(28,27,24,0.06)] sm:mt-1 sm:p-4",
                activeModeOption.accentBorder,
                activeModeOption.accentSoft,
              )}
            >
              <div className="flex flex-col items-center text-center">
                <span
                  className={cn(
                    "grid h-10 w-10 place-items-center rounded-xl border border-white/30 bg-gradient-to-b shadow-[0_4px_12px_rgba(28,27,24,0.14)]",
                    activeModeOption.accentGradient,
                    activeModeOption.iconText,
                  )}
                >
                  <ActiveModeIcon className="h-5 w-5" />
                </span>

                <h2 className="mt-2 font-manga text-[19px] font-bold leading-tight text-[#1C1B18] sm:text-[21px] [html[data-theme='dark']_&]:text-ink">
                  {activeModeOption.welcomeTitle}
                </h2>
                <p className="mt-0.5 line-clamp-1 text-[12px] font-medium text-[#5B554A] [html[data-theme='dark']_&]:text-muted">
                  {activeModeOption.welcomeSubtitle}
                </p>
              </div>

              {/* Starter Prompt Cards */}
              <div className="mt-3 space-y-1.5">
                <p className="px-0.5 text-[11px] font-semibold text-[#6B6458] [html[data-theme='dark']_&]:text-muted">
                  جرّب البداية بأحد هذه المقترحات:
                </p>
                <div className="flex flex-col gap-1.5">
                  {starters.map((item) => {
                    const StarterIcon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => void sendMessage(item.prompt, item.mode)}
                        disabled={streaming || loadingConversation}
                        className={cn(
                          "group flex w-full items-center gap-2.5 rounded-xl border bg-white/95 px-3 py-2.5 text-right shadow-[0_2px_8px_rgba(28,27,24,0.05)] transition-all hover:shadow-[0_4px_12px_rgba(28,27,24,0.1)] active:scale-[0.99] disabled:opacity-60 [html[data-theme='dark']_&]:bg-surface",
                          activeModeOption.accentBorder,
                        )}
                      >
                        <span
                          className={cn(
                            "grid h-8 w-8 shrink-0 place-items-center rounded-lg",
                            activeModeOption.iconTile,
                          )}
                        >
                          <StarterIcon className="h-4 w-4" />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-bold text-[#1C1B18] [html[data-theme='dark']_&]:text-ink">
                            {item.label}
                          </span>
                          <span className="mt-0.5 line-clamp-1 block text-[11.5px] leading-normal text-[#6B6458] [html[data-theme='dark']_&]:text-muted">
                            {item.prompt}
                          </span>
                        </span>

                        <ChevronLeft
                          className={cn(
                            "h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-0.5",
                            activeModeOption.accentText,
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          ) : (
            timeline.map((entry) => {
              if (entry.kind === "user") {
                const modeOption =
                  entry.mode && entry.mode !== "free"
                    ? getAgentModeOption(entry.mode)
                    : null;
                const ModeIcon = modeOption?.icon;
                return (
                  <div
                    key={entry.id}
                    className="animate-fade-up min-w-0 max-w-[88%] self-start break-words rounded-2xl rounded-ss-sm border border-[#C58B2A]/30 bg-[#F3E5C8] px-4 py-3 text-[#1C1B18] shadow-[0_2px_8px_rgba(28,27,24,0.05)] sm:max-w-[78%] [html[data-theme='dark']_&]:border-ink/25 [html[data-theme='dark']_&]:bg-accent/20 [html[data-theme='dark']_&]:text-ink"
                  >
                    {modeOption && ModeIcon ? (
                      <span
                        className={cn(
                          "mb-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                          modeOption.badge,
                        )}
                      >
                        <ModeIcon className="h-3 w-3 shrink-0" />
                        {modeOption.label}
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
                const effectiveMode =
                  entry.mode ?? inferAgentModeFromContent(entry.content);
                return (
                  <AgentResponseCard
                    key={entry.id}
                    content={entry.content}
                    mode={effectiveMode}
                    streaming={entry.streaming}
                  />
                );
              }

              return (
                <div key={entry.id} className="w-full min-w-0 max-w-[96%] self-end sm:max-w-[88%]">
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
        <div className="workspace-container mx-auto max-w-3xl space-y-2">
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

          {/* Active mode bar above the composer */}
          <div
            className={cn(
              "flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5",
              activeModeOption.accentBorder,
              activeModeOption.accentSoft,
            )}
          >
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <span
                className={cn(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-gradient-to-b",
                  activeModeOption.accentGradient,
                  activeModeOption.iconText,
                )}
              >
                <ActiveModeIcon className="h-3.5 w-3.5" />
              </span>
              <p className={cn("shrink-0 text-[12px] font-bold", activeModeOption.accentText)}>
                {activeModeOption.label}
              </p>
              <span className="min-w-0 flex-1 truncate text-[10.5px] font-medium text-[#5B554A] [html[data-theme='dark']_&]:text-muted">
                {activeModeOption.hint}
              </span>
            </div>
            <button
              type="button"
              onClick={handleQuickLaunch}
              disabled={streaming || loadingConversation}
              className={cn(
                "inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-bold transition-all active:scale-[0.98] disabled:opacity-50",
                activeModeOption.chipActive,
              )}
            >
              <Zap className="h-3 w-3 shrink-0" />
              <span>{activeModeOption.quickActionLabel}</span>
            </button>
          </div>

          {/* Mode selector: single horizontal scrollable row */}
          <div
            className="flex min-w-0 max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="group"
            aria-label="أوضاع الوكيل السريعة"
          >
            {QUICK_MODE_OPTIONS.map((opt) => {
              const active = quickMode === opt.value;
              const ModeIcon = opt.icon;
              return (
                <button
                  key={opt.value}
                  type="button"
                  title={opt.hint}
                  aria-pressed={active}
                  onClick={() => setQuickMode(opt.value)}
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[11.5px] font-bold transition-all",
                    active
                      ? opt.chipActive
                      : cn(
                          "border-[#1C1B18]/12 bg-white/95 shadow-[0_1px_3px_rgba(28,27,24,0.04)] hover:border-[#1C1B18]/30 [html[data-theme='dark']_&]:border-ink/20 [html[data-theme='dark']_&]:bg-surface",
                          opt.accentText,
                        ),
                  )}
                >
                  <ModeIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Input & Send Row */}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (streamingRef.current || loadAbortRef.current) return;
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
                // Never send while an IME is composing (Arabic/other keyboards).
                if (event.nativeEvent.isComposing) return;
                // Space always types a space; it never submits the form.
                if (event.key === " " || event.code === "Space") return;
                if (event.key !== "Enter") return;
                if (event.ctrlKey || event.metaKey) {
                  event.preventDefault();
                  if (streamingRef.current || loadAbortRef.current) return;
                  void sendMessage(draft);
                }
                // Plain Enter and Shift+Enter keep the native newline behavior.
              }}
              placeholder={
                quickMode === "free" && activeProject
                  ? `اسأل الوكيل عن «${activeProject.title}» أو اطلب تعديلاً…`
                  : activeModeOption.placeholder
              }
              aria-label="رسالتك للوكيل الإبداعي"
              className="bidi max-h-40 min-h-[42px] min-w-0 flex-1 resize-none overflow-y-hidden rounded-[24px] border border-[#1C1B18]/12 bg-white px-4 py-2.5 text-[13.5px] leading-relaxed text-[#1C1B18] shadow-[0_2px_8px_rgba(28,27,24,0.04)] [scrollbar-width:none] placeholder:text-[#8A8378] focus:border-[#C58B2A]/60 focus:outline-none [&::-webkit-scrollbar]:hidden [html[data-theme='dark']_&]:border-ink/25 [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink"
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
                disabled={!draft.trim() || loadingConversation}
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
