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
  ArrowDown,
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  GitBranch,
  Globe2,
  History,
  Loader2,
  Lock,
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
import { isAgentMode } from "@/lib/ai/agent/types";
import { projectScenes, useStudio } from "@/lib/data";
import { readSettings } from "@/lib/settings";
import { AgentCardView } from "@/components/agent/agent-card-view";
import { AgentHistoryDrawer } from "@/components/agent/agent-history-drawer";
import { AgentStepsTracker } from "@/components/agent/agent-steps-tracker";
import {
  AgentResponseCard,
  inferAgentModeFromContent,
} from "@/components/agent/agent-response-card";
import { hasVisibleAssistantContent } from "@/components/agent/agent-layout-blocks";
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
      provider?: string | null;
      model?: string | null;
    }
  | { id: string; kind: "card"; card: AgentCard };

type UserEntry = Extract<TimelineEntry, { kind: "user" }>;
type AssistantEntry = Extract<TimelineEntry, { kind: "assistant" }>;
type CardEntry = Extract<TimelineEntry, { kind: "card" }>;

type TimelineTurn = {
  key: string;
  user: UserEntry | null;
  steps: AgentStep[];
  assistants: AssistantEntry[];
  cards: CardEntry[];
};

/**
 * Group entries into natural turns: user message, one merged steps tracker,
 * assistant reply(s), then approval cards always below the reply.
 * Live events can arrive out of order (cards before final text), and stored
 * history sorts by timestamp, so this normalization fixes both paths.
 */
function groupTimelineIntoTurns(entries: TimelineEntry[]): TimelineTurn[] {
  const turns: TimelineTurn[] = [];
  let current: TimelineTurn | null = null;

  const ensureTurn = (): TimelineTurn => {
    if (!current) {
      current = {
        key: `turn-auto-${turns.length}`,
        user: null,
        steps: [],
        assistants: [],
        cards: [],
      };
      turns.push(current);
    }
    return current;
  };

  for (const entry of entries) {
    if (entry.kind === "user") {
      current = {
        key: entry.id,
        user: entry,
        steps: [],
        assistants: [],
        cards: [],
      };
      turns.push(current);
      continue;
    }

    const turn = ensureTurn();
    if (entry.kind === "steps") {
      for (const step of entry.steps) {
        const idx = turn.steps.findIndex((item) => item.id === step.id);
        if (idx === -1) turn.steps.push(step);
        else turn.steps[idx] = step;
      }
    } else if (entry.kind === "assistant") {
      turn.assistants.push(entry);
    } else {
      turn.cards.push(entry);
    }
  }

  return turns;
}

const NEAR_BOTTOM_PX = 96;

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

const CONVERSATION_PARAM = "c";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AGENT_DRAFT_PREFIX = "origin:agent:draft";
const AGENT_MODE_PREFIX = "origin:agent:mode";
const AGENT_WORLD_KEY = "origin:agent:world";
const AGENT_DRAFT_TTL_MS = 12 * 60 * 60 * 1000;

/** Keep `?c=<id>` in sync with the active conversation without a navigation. */
function syncConversationParam(id: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    const current = url.searchParams.get(CONVERSATION_PARAM);
    if (id ? current === id : current === null) return;
    if (id) url.searchParams.set(CONVERSATION_PARAM, id);
    else url.searchParams.delete(CONVERSATION_PARAM);
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  } catch {
    // A blocked history API must never break sending or switching chats.
  }
}

function agentDraftKey(id: string | null): string {
  return id ? `${AGENT_DRAFT_PREFIX}:${id}` : AGENT_DRAFT_PREFIX;
}

/** Unsent composer text survives an accidental refresh for this tab session. */
function readStoredDraft(id: string | null): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = window.sessionStorage.getItem(agentDraftKey(id));
    if (!raw) return "";
    const parsed = JSON.parse(raw) as { text?: unknown; at?: unknown };
    if (
      typeof parsed.text !== "string" ||
      typeof parsed.at !== "number" ||
      Date.now() - parsed.at > AGENT_DRAFT_TTL_MS
    ) {
      window.sessionStorage.removeItem(agentDraftKey(id));
      return "";
    }
    return parsed.text;
  } catch {
    return "";
  }
}

function writeStoredDraft(id: string | null, text: string): void {
  if (typeof window === "undefined") return;
  try {
    if (!text) {
      window.sessionStorage.removeItem(agentDraftKey(id));
      return;
    }
    window.sessionStorage.setItem(
      agentDraftKey(id),
      JSON.stringify({ text, at: Date.now() }),
    );
  } catch {
    // Storage can be full or blocked; the composer still works in memory.
  }
}

function readStoredMode(id: string): AgentMode | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(`${AGENT_MODE_PREFIX}:${id}`);
    return isAgentMode(raw) ? raw : null;
  } catch {
    return null;
  }
}

function writeStoredMode(id: string, mode: AgentMode): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(`${AGENT_MODE_PREFIX}:${id}`, mode);
  } catch {
    // Ignore blocked storage.
  }
}

/** Last-used world survives navigation so `/agent` can reopen its thread. */
function readStoredWorldId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AGENT_WORLD_KEY);
    return raw && UUID_RE.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

function writeStoredWorldId(id: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (id) window.localStorage.setItem(AGENT_WORLD_KEY, id);
    else window.localStorage.removeItem(AGENT_WORLD_KEY);
  } catch {
    // Ignore blocked storage.
  }
}

function validProjectId(
  projects: { id: string }[],
  id: string | null | undefined,
): string | null {
  if (!id) return null;
  return projects.some((project) => project.id === id) ? id : null;
}

function pickWorldId(
  projects: { id: string }[],
  candidates: Array<string | null | undefined>,
): string | null {
  if (projects.length === 0) return null;
  for (const candidate of candidates) {
    const valid = validProjectId(projects, candidate);
    if (valid) return valid;
  }
  return projects[0]?.id ?? null;
}

/** Fallback mode restore when sessionStorage has no saved mode for this tab. */
function inferModeFromMessages(messages: AgentStoredMessage[]): AgentMode | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg.role !== "assistant" || !msg.content.trim()) continue;
    const inferred = inferAgentModeFromContent(msg.content);
    if (inferred !== "free") return inferred;
  }
  return null;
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
  const initialConversationParam = (searchParams.get(CONVERSATION_PARAM) ?? "").trim();
  const [restoringConversation, setRestoringConversation] = useState<boolean>(true);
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
  const lastAttemptRef = useRef<{ text: string; mode: AgentMode } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLElement>(null);
  const nearBottomRef = useRef(true);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mountedRef = useRef(true);
  const historyAbortRef = useRef<AbortController | null>(null);
  const historySeqRef = useRef(0);
  const lifecycleAbortRef = useRef<AbortController | null>(null);
  const initialConversationRef = useRef(initialConversationParam);
  const initialRestoreRef = useRef(false);
  const draftReadyRef = useRef(false);
  const instantScrollRef = useRef(false);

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

  const scrollToLatest = useCallback((smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth && !reduce ? "smooth" : "auto",
    });
  }, []);

  useEffect(() => {
    // Follow new tokens only while the reader is near the bottom.
    if (!nearBottomRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: streaming || reduce || instantScrollRef.current ? "auto" : "smooth",
    });
    instantScrollRef.current = false;
  }, [timeline, streaming]);

  function handleTimelineScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance <= NEAR_BOTTOM_PX;
    nearBottomRef.current = near;
    setShowScrollButton((prev) => (prev === !near ? prev : !near));
  }

  function jumpToLatest() {
    nearBottomRef.current = true;
    setShowScrollButton(false);
    scrollToLatest(true);
  }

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
    if (!draftReadyRef.current) return;
    writeStoredDraft(conversationId, draft);
  }, [conversationId, draft]);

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
        setHistoryError(error.message || formatAgentError(error.code));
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

  const cancelActiveTurn = useCallback(() => {
    activeTurnRef.current = null;
    streamingRef.current = false;
    const controller = abortRef.current;
    abortRef.current = null;
    if (controller) controller.abort();
    setStreaming(false);
  }, []);

  function startNewConversation(nextProjectId?: string | null) {
    loadSeqRef.current += 1;
    loadAbortRef.current?.abort();
    loadAbortRef.current = null;
    setLoadingConversation(false);
    setRestoringConversation(false);
    cancelActiveTurn();
    conversationIdRef.current = null;
    setConversationId(null);
    syncConversationParam(null);
    setTimeline([]);
    setErrorBanner(null);
    setCardErrors({});
    nearBottomRef.current = true;
    setShowScrollButton(false);
    draftReadyRef.current = true;
    setDraft(readStoredDraft(null));
    const targetWorld = pickWorldId(db.projects, [
      nextProjectId,
      selectedProjectId,
      readStoredWorldId(),
      urlProjectId,
    ]);
    setSelectedProjectId(targetWorld);
    writeStoredWorldId(targetWorld);
    setSceneContextActive(Boolean(targetWorld && targetWorld === urlProjectId && urlSceneId));
    setScopeOpen(false);
  }

  const selectConversation = useCallback(
    async (id: string, options: { fromUrl?: boolean } = {}) => {
      const fromUrl = Boolean(options.fromUrl);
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
        syncConversationParam(detail.conversation.id);
        const boundProjectId =
          validProjectId(db.projects, detail.conversation.projectId) ??
          pickWorldId(db.projects, [readStoredWorldId(), urlProjectId]);
        setSelectedProjectId(boundProjectId);
        writeStoredWorldId(boundProjectId);
        setSceneContextActive(
          Boolean(urlSceneId && boundProjectId && boundProjectId === urlProjectId),
        );
        const storedMode = readStoredMode(detail.conversation.id);
        setQuickMode(storedMode ?? inferModeFromMessages(detail.messages) ?? "free");
        draftReadyRef.current = true;
        setDraft(readStoredDraft(detail.conversation.id));
        setCardErrors({});
        instantScrollRef.current = true;
        nearBottomRef.current = true;
        setShowScrollButton(false);
        setTimeline(buildTimelineFromHistory(detail.messages, detail.cards));
        setHistoryOpen(false);
      } catch (error) {
        if (loadSeqRef.current !== loadSeq) return;
        if (error instanceof Error && error.name === "AbortError") return;
        const code = error instanceof AgentClientError ? error.code : "network";
        if (fromUrl) {
          // A refresh into a missing or foreign conversation falls back to a
          // fresh chat instead of re-trying the same URL on every reload.
          draftReadyRef.current = true;
          setDraft(readStoredDraft(null));
          if (code === "not_found") {
            syncConversationParam(null);
            return;
          }
          if (code === "unauthenticated") {
            syncConversationParam(null);
            setErrorBanner({
              code,
              message:
                error instanceof AgentClientError
                  ? error.message || formatAgentError(code)
                  : formatAgentError(code),
            });
            return;
          }
          setErrorBanner({
            code: "history",
            message:
              error instanceof AgentClientError
                ? error.message || formatAgentError(code)
                : "تعذّر فتح المحادثة.",
          });
          return;
        }
        setErrorBanner({
          code: "history",
          message:
            error instanceof AgentClientError
              ? error.message || formatAgentError(code)
              : "تعذّر فتح المحادثة.",
        });
      } finally {
        if (loadAbortRef.current === loadController) loadAbortRef.current = null;
        if (loadSeqRef.current === loadSeq) {
          setLoadingConversation(false);
          setRestoringConversation(false);
        }
      }
    },
    [cancelActiveTurn, db.projects, urlProjectId, urlSceneId],
  );

  useEffect(() => {
    if (initialRestoreRef.current || !hydrated) return;
    initialRestoreRef.current = true;
    const raw = initialConversationRef.current;

    void (async () => {
      let list: AgentConversation[] | null = null;
      try {
        list = await listAgentConversations({ signal: lifecycleSignal() });
        if (!mountedRef.current) return;
        setConversations(list);
      } catch (error) {
        if (!mountedRef.current) return;
        if (error instanceof Error && error.name === "AbortError") return;
        list = null;
      }
      if (!mountedRef.current) return;

      const urlId = raw && UUID_RE.test(raw) ? raw : null;
      const urlConversation =
        urlId && list ? list.find((conv) => conv.id === urlId) ?? null : null;
      if (raw && !urlId) syncConversationParam(null);
      if (urlId && list && !urlConversation) syncConversationParam(null);

      // A valid `?c=` thread wins; otherwise reopen the last thread for the
      // active/last-used world. Only a missing thread leaves a blank welcome.
      if (urlId && (!list || urlConversation)) {
        void selectConversation(urlId, { fromUrl: true });
        return;
      }

      const targetWorld = pickWorldId(db.projects, [
        urlProjectId,
        readStoredWorldId(),
        list?.find((conv) => validProjectId(db.projects, conv.projectId))?.projectId,
      ]);
      if (targetWorld) {
        setSelectedProjectId(targetWorld);
        writeStoredWorldId(targetWorld);
      }
      const autoConversation = targetWorld
        ? list?.find((conv) => conv.projectId === targetWorld) ?? null
        : db.projects.length === 0
          ? list?.[0] ?? null
          : null;
      if (autoConversation) {
        void selectConversation(autoConversation.id);
        return;
      }

      draftReadyRef.current = true;
      setDraft(readStoredDraft(null));
      setRestoringConversation(false);
      setSceneContextActive(Boolean(targetWorld && targetWorld === urlProjectId && urlSceneId));
    })();
  }, [hydrated, selectConversation, db.projects, urlProjectId, urlSceneId]);

  async function switchWorld(nextProjectId: string) {
    const targetWorld = validProjectId(db.projects, nextProjectId);
    setScopeOpen(false);
    if (!targetWorld) return;
    if (targetWorld === selectedProjectId) {
      writeStoredWorldId(targetWorld);
      return;
    }

    // Clear the previous conversation before looking up the new world's last
    // active thread, so the old `?c=` never lingers during the switch.
    loadSeqRef.current += 1;
    loadAbortRef.current?.abort();
    loadAbortRef.current = null;
    cancelActiveTurn();
    conversationIdRef.current = null;
    setConversationId(null);
    syncConversationParam(null);
    setTimeline([]);
    setErrorBanner(null);
    setCardErrors({});
    setSelectedProjectId(targetWorld);
    writeStoredWorldId(targetWorld);
    setSceneContextActive(Boolean(targetWorld === urlProjectId && urlSceneId));
    setLoadingConversation(true);

    let list: AgentConversation[] | null = null;
    try {
      list = await listAgentConversations({ signal: lifecycleSignal() });
      if (!mountedRef.current) return;
      setConversations(list);
    } catch (error) {
      if (!mountedRef.current) return;
      if (error instanceof Error && error.name === "AbortError") return;
      list = null;
    }
    if (!mountedRef.current) return;

    const targetConversation = (list ?? conversations).find(
      (conv) => conv.projectId === targetWorld,
    );
    if (targetConversation) {
      await selectConversation(targetConversation.id);
    } else {
      startNewConversation(targetWorld);
    }
  }

  function retryLastAttempt() {
    const attempt = lastAttemptRef.current;
    if (!attempt || streamingRef.current || loadAbortRef.current) return;
    void sendMessage(attempt.text, attempt.mode);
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
          ? error.message || formatAgentError(error.code)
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
    if (conversationId) {
      writeStoredMode(conversationId, effectiveMode);
    }
    lastAttemptRef.current = { text: trimmed, mode: effectiveMode };

    setDraft("");
    setErrorBanner(null);
    setScopeOpen(false);
    nearBottomRef.current = true;
    setShowScrollButton(false);

    const turnId = `turn-${++turnSeqRef.current}`;
    const userEntryId = `user-${turnId}`;
    const stepsEntryId = `steps-${turnId}`;
    const assistantEntryId = `assistant-${turnId}`;

    const outgoingMessage = trimmed;
    // Scene context is sent on every turn and refreshed when the scene changes.
    const activeSceneId = activeSceneInfo?.scene.id ?? null;
    let streamedAssistantText = "";
    // Cards stay hidden until the reply is complete; never pop up mid-stream.
    const liveCards: AgentCard[] = [];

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
          sceneId: activeSceneId,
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
            streamedAssistantText += text;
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
            if (!liveCards.some((item) => item.id === card.id)) liveCards.push(card);
          },
          onDone: (frame) => {
            if (!isActiveTurn()) return;
            conversationIdRef.current = frame.conversationId;
            setConversationId(frame.conversationId);
            syncConversationParam(frame.conversationId);
            writeStoredMode(frame.conversationId, effectiveMode);
            const now = new Date().toISOString();
            setConversations((prev) => {
              if (prev.some((conv) => conv.id === frame.conversationId)) {
                return prev
                  .map((conv) =>
                    conv.id === frame.conversationId ? { ...conv, updatedAt: now } : conv,
                  )
                  .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
              }
              const created: AgentConversation = {
                id: frame.conversationId,
                projectId: selectedProjectId ?? null,
                title: trimmed.replace(/\s+/g, " ").slice(0, 80) || "New conversation",
                createdAt: now,
                updatedAt: now,
              };
              return [created, ...prev];
            });
            const hasReply = hasVisibleAssistantContent(streamedAssistantText);
            if (!hasReply) {
              setErrorBanner({
                code: "empty_stream",
                message: formatAgentError("empty_stream"),
              });
            }
            setTimeline((prev) => {
              const next: TimelineEntry[] = prev.map((item): TimelineEntry => {
                if (item.id === assistantEntryId && item.kind === "assistant") {
                  return {
                    ...item,
                    streaming: false,
                    provider: frame.provider,
                    model: frame.model ?? null,
                  };
                }
                if (item.id === stepsEntryId && item.kind === "steps") {
                  return {
                    ...item,
                    steps: item.steps.map((s) =>
                      s.status === "active" ? { ...s, status: "done" as const } : s,
                    ),
                  };
                }
                return item;
              });
              if (!hasReply || liveCards.length === 0) return next;
              const additions: TimelineEntry[] = [];
              for (const card of liveCards) {
                const cardEntryId = `card-${card.id}`;
                if (next.some((item) => item.id === cardEntryId)) continue;
                additions.push({ id: cardEntryId, kind: "card", card });
              }
              return additions.length > 0 ? [...next, ...additions] : next;
            });
          },
          onError: (frame) => {
            if (!isActiveTurn()) return;
            if (frame.conversationId) {
              conversationIdRef.current = frame.conversationId;
              setConversationId(frame.conversationId);
              syncConversationParam(frame.conversationId);
              writeStoredMode(frame.conversationId, effectiveMode);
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
          message: error.message || formatAgentError(error.code),
        });
      } else {
        setErrorBanner({
          code: "network",
          message: formatAgentError("network"),
        });
      }
    } finally {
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
          ? error.message || formatAgentError(error.code)
          : "تعذّر حفظ القرار على البطاقة، حاول مرة أخرى.";
      setCardErrors((prev) => ({ ...prev, [cardId]: message }));
    } finally {
      cardBusyRef.current.delete(cardId);
      if (mountedRef.current) {
        setCardBusy((prev) => ({ ...prev, [cardId]: null }));
      }
    }
  }

  const displayTurns = useMemo(() => groupTimelineIntoTurns(timeline), [timeline]);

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
      className="flex h-dvh flex-col overflow-hidden bg-gradient-to-b from-paper via-paper to-paper-2 text-ink"
    >
      {/* Top Bar */}
      <header className="relative z-30 shrink-0 border-b border-line/60 bg-paper/90 backdrop-blur-md">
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

          {/* Locked World Selector */}
          <div className="relative mt-2 flex flex-wrap items-center gap-2">
            {!hydrated ? (
              <span className="inline-flex h-8 items-center gap-2 rounded-full border border-line/70 bg-surface/85 px-2.5 text-[11.5px] font-bold text-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                <span>جارٍ تحديد العالم…</span>
              </span>
            ) : db.projects.length > 0 ? (
              <button
                type="button"
                onClick={() => setScopeOpen((open) => !open)}
                aria-expanded={scopeOpen}
                aria-haspopup="listbox"
                className="inline-flex h-7 max-w-[min(70vw,280px)] items-center gap-1.5 rounded-full border border-line/60 bg-surface/80 px-2 text-[11.5px] font-bold text-ink transition-colors hover:border-accent/50"
              >
                <BookOpen className="h-3 w-3 shrink-0 text-accent" />
                <span dir="auto" className="truncate">
                  {activeProject ? activeProject.title : "اختر عالماً"}
                </span>
                {conversationId ? (
                  <Lock className="h-2.5 w-2.5 shrink-0 text-accent" aria-label="عالم مرتبط" />
                ) : null}
                {db.projects.length > 1 ? (
                  <ChevronDown className="h-3 w-3 shrink-0 text-muted" />
                ) : null}
              </button>
            ) : (
              <span className="inline-flex h-8 items-center gap-2 rounded-full border border-line/70 bg-surface/85 px-2.5 text-[12px] font-bold text-muted">
                <Globe2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>عصف ذهني عام</span>
              </span>
            )}

            {activeSceneInfo ? (
              <span className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-accent/30 bg-accent/12 px-2.5 text-[11px] font-bold text-ink">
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

            {scopeOpen && db.projects.length > 0 ? (
              <div
                role="listbox"
                aria-label="اختر العالم"
                className="animate-fade-in absolute start-0 top-9 z-40 w-[min(300px,88vw)] rounded-2xl border border-line/70 bg-surface p-2 shadow-[0_12px_28px_rgba(28,27,24,0.14)]"
              >
                <p className="px-2 py-1 text-[11px] font-bold text-muted">
                  عالم المحادثة (مرتبط تلقائياً)
                </p>
                <div className="mt-1 max-h-56 space-y-1 overflow-y-auto">
                  {db.projects.map((project) => {
                    const active = selectedProjectId === project.id;
                    return (
                      <button
                        key={project.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => void switchWorld(project.id)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-right text-[12.5px] font-bold transition-colors",
                          active
                            ? "bg-accent text-accent-fg"
                            : "hover:bg-paper-2 [html[data-theme='dark']_&]:hover:bg-paper-2",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <BookOpen className="h-3.5 w-3.5 shrink-0" />
                          <span dir="auto" className="truncate">
                            {project.title}
                          </span>
                        </span>
                        {active ? <Lock className="h-3.5 w-3.5 shrink-0" /> : null}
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
      <div className="relative flex min-h-0 flex-1 flex-col">
        <main
          ref={scrollRef}
          onScroll={handleTimelineScroll}
          className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-4 sm:px-6 sm:py-6"
          onClick={() => {
            if (scopeOpen) setScopeOpen(false);
          }}
        >
        <div className="workspace-container mx-auto flex min-w-0 max-w-3xl flex-col gap-5 pb-8">
          {loadingConversation || restoringConversation ? (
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
            <>
              {conversationId && activeProject ? (
                <div className="inline-flex w-fit max-w-full items-center gap-1.5 self-start rounded-full bg-surface-2/70 px-2.5 py-0.5 text-[10.5px] font-bold text-muted">
                  <Lock className="h-2.5 w-2.5 shrink-0 text-accent" />
                  <span className="shrink-0">محادثة مرتبطة بعالم</span>
                  <span dir="auto" className="truncate text-ink">
                    {activeProject.title}
                  </span>
                </div>
              ) : null}
            {displayTurns.map((turn, turnIndex) => {
              const isRunningTurn =
                streaming && turnIndex === displayTurns.length - 1;
              const userModeOption =
                turn.user?.mode && turn.user.mode !== "free"
                  ? getAgentModeOption(turn.user.mode)
                  : null;
              const UserModeIcon = userModeOption?.icon;

              return (
                <div key={turn.key} className="flex min-w-0 flex-col gap-3.5">
                  {turn.user ? (
                    <div className="agent-msg-enter min-w-0 max-w-[88%] self-start break-words rounded-2xl rounded-ss-md bg-[#EFE2C6] px-4 py-2.5 text-[#1C1B18] sm:max-w-[78%] [html[data-theme='dark']_&]:bg-accent/18 [html[data-theme='dark']_&]:text-ink">
                      {userModeOption && UserModeIcon ? (
                        <span
                          className={cn(
                            "mb-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                            userModeOption.badge,
                          )}
                        >
                          <UserModeIcon className="h-3 w-3 shrink-0" />
                          {userModeOption.label}
                        </span>
                      ) : null}
                      <p
                        dir="auto"
                        className="bidi whitespace-pre-wrap break-words text-[14px] font-medium leading-7"
                      >
                        {turn.user.content}
                      </p>
                    </div>
                  ) : null}

                  {turn.steps.length > 0 || isRunningTurn ? (
                    <AgentStepsTracker
                      steps={turn.steps}
                      running={isRunningTurn}
                    />
                  ) : null}

                  {turn.assistants.map((entry) => {
                    const effectiveMode =
                      entry.mode ?? inferAgentModeFromContent(entry.content);
                    return (
                      <AgentResponseCard
                        key={entry.id}
                        content={entry.content}
                        mode={effectiveMode}
                        streaming={entry.streaming}
                        provider={entry.provider}
                        model={entry.model}
                      />
                    );
                  })}

                  {turn.cards.map((entry) => (
                    <div
                      key={entry.id}
                      className="w-full min-w-0 max-w-[96%] self-end sm:max-w-[88%]"
                    >
                      <AgentCardView
                        card={entry.card}
                        busyAction={cardBusy[entry.card.id] ?? null}
                        errorText={cardErrors[entry.card.id] ?? null}
                        onDecide={handleCardDecision}
                      />
                    </div>
                  ))}
                </div>
              );
            })}
            </>
          )}

          <div ref={bottomRef} />
        </div>
        </main>

        {showScrollButton ? (
          <button
            type="button"
            onClick={jumpToLatest}
            aria-label="العودة للأحدث"
            title="العودة للأحدث"
            className="absolute bottom-4 end-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-line/60 bg-paper/95 text-[#7A510D] shadow-[0_3px_10px_rgba(28,27,24,0.14)] backdrop-blur transition-colors hover:border-accent/50 active:scale-[0.96] [html[data-theme='dark']_&]:bg-surface/95 [html[data-theme='dark']_&]:text-[#F2C374]"
          >
            <ArrowDown className="h-4 w-4 shrink-0" />
          </button>
        ) : null}
      </div>

      {/* Bottom Composer Area */}
      <footer className="shrink-0 border-t border-line/60 bg-paper/95 px-3.5 pt-2.5 pb-[max(0.7rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:px-5">
        <div className="workspace-container mx-auto max-w-3xl space-y-1.5">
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
                ) : (
                  <button
                    type="button"
                    onClick={retryLastAttempt}
                    disabled={streaming || loadingConversation}
                    className="rounded-lg border border-[#991B1B]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#991B1B] disabled:opacity-50"
                  >
                    إعادة المحاولة
                  </button>
                )}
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
              "flex min-h-7 items-center justify-between gap-2 rounded-xl border px-2 py-0.5",
              activeModeOption.accentBorder,
              activeModeOption.accentSoft,
            )}
          >
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <span
                className={cn(
                  "grid h-5 w-5 shrink-0 place-items-center rounded-md bg-gradient-to-b",
                  activeModeOption.accentGradient,
                  activeModeOption.iconText,
                )}
              >
                <ActiveModeIcon className="h-3 w-3" />
              </span>
              <p className={cn("shrink-0 text-[11.5px] font-bold", activeModeOption.accentText)}>
                {activeModeOption.label}
              </p>
              <span className="hidden min-w-0 flex-1 truncate text-[10.5px] font-medium text-[#5B554A] min-[390px]:inline [html[data-theme='dark']_&]:text-muted">
                {activeModeOption.hint}
              </span>
            </div>
            <button
              type="button"
              onClick={handleQuickLaunch}
              disabled={streaming || loadingConversation}
              className={cn(
                "inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[10.5px] font-bold transition-all active:scale-[0.98] disabled:opacity-50",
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
                  onClick={() => {
                    setQuickMode(opt.value);
                    const cid = conversationIdRef.current;
                    if (cid) writeStoredMode(cid, opt.value);
                  }}
                  className={cn(
                    "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-bold transition-all active:scale-[0.97]",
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
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-[#B91C1C]/25 bg-[#FEE2E2] text-[#991B1B] shadow-xs transition-all hover:bg-[#FECACA] active:scale-[0.98] sm:w-auto sm:gap-1.5 sm:px-3.5"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span className="hidden text-[12.5px] font-bold sm:inline">إيقاف</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draft.trim() || loadingConversation}
                aria-label="إرسال"
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-[#C58B2A] text-white shadow-[0_3px_10px_rgba(197,139,42,0.3)] transition-all hover:bg-[#B87E22] active:scale-[0.98] disabled:opacity-45 disabled:shadow-none disabled:active:scale-100 sm:w-auto sm:gap-1.5 sm:px-4"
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
