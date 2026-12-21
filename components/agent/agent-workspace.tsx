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
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Globe2,
  History,
  Loader2,
  Lock,
  Plus,
  ScanSearch,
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

/** Tide handoff lands ~39% into the 1400ms lead sheet; cleanup clears the 1650ms glaze. */
const MODE_WAVE_THEME_DELAY_MS = 548;
const MODE_WAVE_CLEANUP_MS = 1680;

const PROJECT_STARTERS: StarterItem[] = [
  {
    label: "فحص الثغرات والتسلسل الزمني",
    prompt: "افحص دليل القصة والأسرار والمشاهد للبحث عن أي ثغرات أو تناقضات زمنية.",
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
            provider: msg.provider ?? null,
            model: msg.model ?? null,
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
  const [modeMenuOpen, setModeMenuOpen] = useState(false);

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [quickMode, setQuickMode] = useState<AgentMode>("free");
  // Visual theme token set: swaps ~35% into the upward tide so the new colors
  // appear to wash into place as the leading crest crosses the page.
  const [visualMode, setVisualMode] = useState<AgentMode>("free");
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

  const shellRef = useRef<HTMLDivElement>(null);
  const [modeWave, setModeWave] = useState<{
    key: number;
    mode: AgentMode;
  } | null>(null);
  const [btnPulseKey, setBtnPulseKey] = useState<number>(0);
  const waveSeqRef = useRef(0);
  const btnPulseSeqRef = useRef(0);
  const waveTimerRef = useRef<number | null>(null);
  const waveThemeTimerRef = useRef<number | null>(null);
  const btnPulseTimerRef = useRef<number | null>(null);

  const activeConversation = useMemo(
    () =>
      conversationId
        ? conversations.find((c) => c.id === conversationId) ?? null
        : null,
    [conversationId, conversations],
  );

  const activeProject = useMemo(() => {
    const candidates = [
      selectedProjectId,
      activeConversation?.projectId ?? null,
      urlProjectId,
    ];
    for (const id of candidates) {
      if (!id) continue;
      const found = db.projects.find((p) => p.id === id);
      if (found) return found;
    }
    if (db.projects.length === 1) return db.projects[0];
    return null;
  }, [activeConversation?.projectId, db.projects, selectedProjectId, urlProjectId]);

  const activeModeOption = useMemo(
    () => getAgentModeOption(quickMode),
    [quickMode],
  );

  const triggerBtnPulse = useCallback(() => {
    if (typeof window === "undefined") return;
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    if (btnPulseTimerRef.current !== null) {
      window.clearTimeout(btnPulseTimerRef.current);
      btnPulseTimerRef.current = null;
    }
    const nextKey = ++btnPulseSeqRef.current;
    setBtnPulseKey(nextKey);
    btnPulseTimerRef.current = window.setTimeout(() => {
      btnPulseTimerRef.current = null;
      setBtnPulseKey((prev) => (prev === nextKey ? 0 : prev));
    }, 580);
  }, []);

  const triggerModeWave = useCallback(
    (nextMode: AgentMode) => {
      if (typeof window === "undefined") return;
      const reduce =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        setVisualMode(nextMode);
        return;
      }

      // Cancel and replace any in-flight wave cleanly so rapid switches never stack.
      if (waveTimerRef.current !== null) {
        window.clearTimeout(waveTimerRef.current);
        waveTimerRef.current = null;
      }
      if (waveThemeTimerRef.current !== null) {
        window.clearTimeout(waveThemeTimerRef.current);
        waveThemeTimerRef.current = null;
      }

      const key = ++waveSeqRef.current;
      setModeWave({ key, mode: nextMode });
      triggerBtnPulse();

      // Swap the page's mode tokens during the wet handoff, then let the swell
      // and wet glaze finish dissolving before the layer is removed.
      waveThemeTimerRef.current = window.setTimeout(() => {
        waveThemeTimerRef.current = null;
        setVisualMode(nextMode);
      }, MODE_WAVE_THEME_DELAY_MS);

      waveTimerRef.current = window.setTimeout(() => {
        waveTimerRef.current = null;
        setModeWave((prev) => (prev?.key === key ? null : prev));
      }, MODE_WAVE_CLEANUP_MS);
    },
    [triggerBtnPulse],
  );

  // Keep the visual tokens in sync when the mode changes without a wave.
  useEffect(() => {
    if (waveTimerRef.current === null && waveThemeTimerRef.current === null) {
      setVisualMode(quickMode);
    }
  }, [quickMode]);

  const selectModeWithWave = useCallback(
    (nextMode: AgentMode) => {
      if (nextMode !== quickMode) {
        triggerModeWave(nextMode);
      }
      setQuickMode(nextMode);
      const cid = conversationIdRef.current;
      if (cid) writeStoredMode(cid, nextMode);
    },
    [quickMode, triggerModeWave],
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
      if (waveTimerRef.current !== null) {
        window.clearTimeout(waveTimerRef.current);
        waveTimerRef.current = null;
      }
      if (waveThemeTimerRef.current !== null) {
        window.clearTimeout(waveThemeTimerRef.current);
        waveThemeTimerRef.current = null;
      }
      if (btnPulseTimerRef.current !== null) {
        window.clearTimeout(btnPulseTimerRef.current);
        btnPulseTimerRef.current = null;
      }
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
        setConversations((prev) => {
          if (prev.some((conv) => conv.id === detail.conversation.id)) {
            return prev.map((conv) =>
              conv.id === detail.conversation.id ? detail.conversation : conv,
            );
          }
          return [detail.conversation, ...prev];
        });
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
        const linkedProjectId = validProjectId(db.projects, urlConversation?.projectId);
        if (linkedProjectId) {
          setSelectedProjectId(linkedProjectId);
          writeStoredWorldId(linkedProjectId);
        }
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
    if (overrideMode !== undefined && overrideMode !== quickMode) {
      triggerModeWave(overrideMode);
      setQuickMode(overrideMode);
    } else if (overrideMode !== undefined) {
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
      ref={shellRef}
      dir="rtl"
      data-agent-mode={visualMode}
      className="agent-shell relative flex h-dvh flex-col overflow-hidden bg-paper text-ink"
    >
      {/* Silky layered top Aurora mesh with soft canvas dissolve */}
      <div
        aria-hidden="true"
        className="agent-aurora-mask-top pointer-events-none absolute inset-x-0 top-0 z-0 h-[min(42dvh,340px)] overflow-hidden"
      >
        <div className="agent-aurora-top absolute inset-0" />
        <div className="agent-aurora-plume-a absolute inset-0" />
        <div className="agent-aurora-plume-b absolute inset-0" />
        <div className="agent-aurora-plume-c absolute inset-0" />
        {modeWave ? (
          <div
            key={`aurora-bloom-${modeWave.key}`}
            data-agent-mode={modeWave.mode}
            className="agent-aurora-bloom pointer-events-none absolute inset-0"
          />
        ) : null}
      </div>
      {/* Soft bottom ambient Aurora rising behind the composer */}
      <div
        aria-hidden="true"
        className="agent-aurora-mask-bottom pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[min(34dvh,270px)] overflow-hidden"
      >
        <div className="agent-aurora-bottom absolute inset-0" />
      </div>
      {/* Full-width two-layer liquid tide rising straight up from the bottom edge */}
      {modeWave ? (
        <div
          key={modeWave.key}
          data-agent-mode={modeWave.mode}
          aria-hidden="true"
          className="agent-paint-layer pointer-events-none absolute inset-0 z-[5] overflow-hidden"
        >
          {/* Softer trailing swell: one continuous SVG from crest to below the viewport */}
          <div className="agent-paint-sweep agent-paint-sweep-swell">
            <div className="agent-paint-veil agent-paint-veil-swell">
              <svg
                className="agent-paint-crest agent-paint-crest-swell"
                viewBox="0 0 1440 1000"
                preserveAspectRatio="none"
                aria-hidden="true"
                focusable="false"
              >
                <defs>
                  <linearGradient id="agent-paint-swell-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" className="agent-paint-stop-swell-top" />
                    <stop offset="12%" className="agent-paint-stop-swell-upper" />
                    <stop offset="34%" className="agent-paint-stop-swell-mid" />
                    <stop offset="58%" className="agent-paint-stop-swell-low" />
                    <stop offset="82%" className="agent-paint-stop-swell-fade" />
                    <stop offset="100%" className="agent-paint-stop-swell-base" />
                  </linearGradient>
                  <linearGradient
                    id="agent-paint-swell-rim"
                    x1="0"
                    y1="0"
                    x2="1440"
                    y2="0"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" className="agent-paint-rim-edge" />
                    <stop offset="18%" className="agent-paint-rim-mid" />
                    <stop offset="52%" className="agent-paint-rim-peak" />
                    <stop offset="84%" className="agent-paint-rim-mid" />
                    <stop offset="100%" className="agent-paint-rim-edge" />
                  </linearGradient>
                  <radialGradient
                    id="agent-paint-swell-sheen"
                    cx="360"
                    cy="96"
                    r="640"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" className="agent-paint-sheen-peak" />
                    <stop offset="46%" className="agent-paint-sheen-mid" />
                    <stop offset="100%" className="agent-paint-sheen-fade" />
                  </radialGradient>
                </defs>
                <path
                  fill="url(#agent-paint-swell-fill)"
                  d="M0,104 C88,76 156,44 252,52 C350,60 402,118 512,134 C622,150 684,112 786,88 C888,64 962,38 1070,48 C1178,58 1264,104 1352,108 C1390,110 1418,102 1440,94 L1440,1000 L0,1000 Z"
                />
                <path
                  className="agent-paint-sheen agent-paint-sheen-swell"
                  fill="url(#agent-paint-swell-sheen)"
                  d="M0,104 C88,76 156,44 252,52 C350,60 402,118 512,134 C622,150 684,112 786,88 C888,64 962,38 1070,48 C1178,58 1264,104 1352,108 C1390,110 1418,102 1440,94 L1440,1000 L0,1000 Z"
                />
                <path
                  className="agent-paint-caustic"
                  fill="none"
                  stroke="url(#agent-paint-swell-rim)"
                  d="M0,118 C88,90 156,58 252,66 C350,74 402,132 512,148 C622,164 684,126 786,102 C888,78 962,52 1070,62 C1178,72 1264,118 1352,122 C1390,124 1418,116 1440,108"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  className="agent-paint-rim-soft agent-paint-rim-swell"
                  fill="none"
                  stroke="url(#agent-paint-swell-rim)"
                  d="M0,104 C88,76 156,44 252,52 C350,60 402,118 512,134 C622,150 684,112 786,88 C888,64 962,38 1070,48 C1178,58 1264,104 1352,108 C1390,110 1418,102 1440,94"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  className="agent-paint-rim agent-paint-rim-swell"
                  fill="none"
                  stroke="url(#agent-paint-swell-rim)"
                  d="M0,104 C88,76 156,44 252,52 C350,60 402,118 512,134 C622,150 684,112 786,88 C888,64 962,38 1070,48 C1178,58 1264,104 1352,108 C1390,110 1418,102 1440,94"
                  vectorEffect="non-scaling-stroke"
                />
                <g className="agent-paint-spray agent-paint-spray-swell">
                  <ellipse className="agent-paint-droplet" cx="164" cy="26" rx="2.2" ry="4.6" />
                  <ellipse className="agent-paint-droplet" cx="986" cy="18" rx="2.8" ry="5.6" />
                  <ellipse className="agent-paint-droplet" cx="1362" cy="66" rx="2" ry="4.2" />
                </g>
              </svg>
            </div>
          </div>

          {/* Primary rich translucent crest: one continuous SVG, zero seams */}
          <div className="agent-paint-sweep agent-paint-sweep-primary">
            <div className="agent-paint-veil agent-paint-veil-primary">
              <svg
                className="agent-paint-crest agent-paint-crest-primary"
                viewBox="0 0 1440 1000"
                preserveAspectRatio="none"
                aria-hidden="true"
                focusable="false"
              >
                <defs>
                  <linearGradient id="agent-paint-primary-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" className="agent-paint-stop-primary-top" />
                    <stop offset="10%" className="agent-paint-stop-primary-upper" />
                    <stop offset="30%" className="agent-paint-stop-primary-mid" />
                    <stop offset="55%" className="agent-paint-stop-primary-low" />
                    <stop offset="78%" className="agent-paint-stop-primary-fade" />
                    <stop offset="100%" className="agent-paint-stop-primary-base" />
                  </linearGradient>
                  <linearGradient
                    id="agent-paint-primary-rim"
                    x1="0"
                    y1="0"
                    x2="1440"
                    y2="0"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" className="agent-paint-rim-edge" />
                    <stop offset="18%" className="agent-paint-rim-mid" />
                    <stop offset="52%" className="agent-paint-rim-peak" />
                    <stop offset="84%" className="agent-paint-rim-mid" />
                    <stop offset="100%" className="agent-paint-rim-edge" />
                  </linearGradient>
                  <radialGradient
                    id="agent-paint-primary-sheen"
                    cx="320"
                    cy="84"
                    r="760"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" className="agent-paint-sheen-peak" />
                    <stop offset="46%" className="agent-paint-sheen-mid" />
                    <stop offset="100%" className="agent-paint-sheen-fade" />
                  </radialGradient>
                </defs>
                <path
                  fill="url(#agent-paint-primary-fill)"
                  d="M0,126 C76,98 138,64 220,70 C312,77 356,134 458,142 C566,150 620,78 724,58 C824,39 894,92 974,116 C1054,140 1132,126 1206,98 C1282,69 1364,58 1440,80 L1440,1000 L0,1000 Z"
                />
                <path
                  className="agent-paint-sheen"
                  fill="url(#agent-paint-primary-sheen)"
                  d="M0,126 C76,98 138,64 220,70 C312,77 356,134 458,142 C566,150 620,78 724,58 C824,39 894,92 974,116 C1054,140 1132,126 1206,98 C1282,69 1364,58 1440,80 L1440,1000 L0,1000 Z"
                />
                <path
                  className="agent-paint-caustic"
                  fill="none"
                  stroke="url(#agent-paint-primary-rim)"
                  d="M0,140 C76,112 138,78 220,84 C312,91 356,148 458,156 C566,164 620,92 724,72 C824,53 894,106 974,130 C1054,154 1132,140 1206,112 C1282,83 1364,72 1440,94"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  className="agent-paint-rim-soft"
                  fill="none"
                  stroke="url(#agent-paint-primary-rim)"
                  d="M0,126 C76,98 138,64 220,70 C312,77 356,134 458,142 C566,150 620,78 724,58 C824,39 894,92 974,116 C1054,140 1132,126 1206,98 C1282,69 1364,58 1440,80"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  className="agent-paint-rim"
                  fill="none"
                  stroke="url(#agent-paint-primary-rim)"
                  d="M0,126 C76,98 138,64 220,70 C312,77 356,134 458,142 C566,150 620,78 724,58 C824,39 894,92 974,116 C1054,140 1132,126 1206,98 C1282,69 1364,58 1440,80"
                  vectorEffect="non-scaling-stroke"
                />
                <g className="agent-paint-spray agent-paint-spray-primary">
                  <ellipse className="agent-paint-droplet" cx="204" cy="32" rx="3" ry="6.2" />
                  <ellipse className="agent-paint-droplet" cx="652" cy="18" rx="2.2" ry="4.8" />
                  <ellipse className="agent-paint-droplet" cx="762" cy="30" rx="3.6" ry="7.2" />
                  <ellipse className="agent-paint-droplet" cx="1180" cy="60" rx="2.8" ry="5.8" />
                  <ellipse className="agent-paint-droplet" cx="1302" cy="46" rx="2" ry="4.4" />
                </g>
              </svg>
            </div>
          </div>

          {/* Wet glaze lingers briefly after the handoff, then dissolves */}
          <div className="agent-paint-glaze" />
        </div>
      ) : null}

      {/* Integrated Borderless Header over Aurora */}
      <header className="relative z-30 shrink-0">
        <div className="mx-auto flex h-[62px] max-w-4xl items-center justify-between gap-1.5 px-3 sm:px-5">
          {/* Right (start in RTL): Minimal thin chevron back button */}
          <Link
            href={backHref}
            aria-label="رجوع"
            title="رجوع"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white outline-none transition-colors hover:bg-white/15 focus:outline-none focus-visible:outline-none active:bg-white/20"
          >
            <ChevronRight strokeWidth={1.65} className="h-[23px] w-[23px] shrink-0" />
          </Link>

          {/* Center-right (start-aligned in RTL): Borderless world title + mode subtitle */}
          <div className="relative flex min-w-0 flex-1 items-center">
            {!hydrated || ((restoringConversation || loadingConversation) && !activeProject) ? (
              <div className="flex flex-col items-start">
                <span className="agent-header-title-shadow inline-flex items-center gap-2 text-[16px] font-bold leading-tight text-white">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--mode-accent-bright)]" />
                  <span className="truncate">جارٍ التحميل…</span>
                </span>
                <span className="agent-header-subtitle mt-0.5 text-[12px] font-medium leading-tight">
                  {quickMode === "free" ? "وضع حر" : activeModeOption.label}
                </span>
              </div>
            ) : db.projects.length > 0 || activeProject ? (
              <button
                type="button"
                onClick={() => {
                  setScopeOpen((open) => !open);
                  setModeMenuOpen(false);
                }}
                aria-expanded={scopeOpen}
                aria-haspopup="listbox"
                className="group flex max-w-full flex-col items-start rounded-xl px-1.5 py-1 text-right outline-none transition-colors hover:bg-white/10 focus:outline-none focus-visible:outline-none active:bg-white/15"
              >
                <span className="agent-header-title-shadow flex max-w-full items-center gap-2 text-[16.5px] font-bold leading-tight text-white">
                  <span dir="auto" className="truncate">
                    {activeProject ? activeProject.title : "اختر عالماً"}
                  </span>
                  {conversationId ? (
                    <span
                      key={modeWave ? `lock-${modeWave.key}` : "lock-rest"}
                      className={cn(
                        "inline-flex shrink-0 items-center",
                        modeWave && "agent-lock-bloom",
                      )}
                    >
                      <Lock
                        className="agent-header-lock agent-mode-transition h-[15px] w-[15px] shrink-0"
                        aria-label="عالم مرتبط"
                      />
                    </span>
                  ) : db.projects.length > 1 ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-white/85" />
                  ) : null}
                </span>
                <span className="agent-header-subtitle mt-0.5 text-[12px] font-medium leading-tight">
                  {quickMode === "free" ? "وضع حر" : activeModeOption.label}
                </span>
              </button>
            ) : (
              <div className="flex flex-col items-start px-1.5">
                <span className="agent-header-title-shadow inline-flex items-center gap-2 text-[16.5px] font-bold leading-tight text-white">
                  <Globe2 className="agent-header-lock agent-mode-transition h-[15px] w-[15px] shrink-0" />
                  <span>الوكيل الإبداعي</span>
                </span>
                <span className="agent-header-subtitle mt-0.5 text-[12px] font-medium leading-tight">
                  {quickMode === "free" ? "وضع حر" : activeModeOption.label}
                </span>
              </div>
            )}

            {scopeOpen && db.projects.length > 0 ? (
              <div
                role="listbox"
                aria-label="اختر العالم"
                className="animate-fade-in absolute start-0 top-full z-40 mt-1.5 w-[min(280px,84vw)] rounded-2xl border border-line bg-surface p-1.5 shadow-xl"
              >
                <p className="px-2.5 py-1.5 text-[11px] font-medium text-muted">
                  عالم المحادثة
                </p>
                <div className="max-h-56 space-y-0.5 overflow-y-auto">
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
                          "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-right text-[12.5px] font-medium outline-none transition-colors focus:outline-none focus-visible:outline-none",
                          active
                            ? "bg-[var(--mode-soft)] text-ink"
                            : "text-ink-soft hover:bg-paper-2 hover:text-ink",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <BookOpen className="h-3.5 w-3.5 shrink-0 text-muted" />
                          <span dir="auto" className="truncate">
                            {project.title}
                          </span>
                        </span>
                        {active ? <Lock className="h-3 w-3 shrink-0 text-[var(--mode-text)]" /> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          {/* Left (end in RTL): Minimal History & New Chat icon buttons */}
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={openHistory}
              aria-label="سجل المحادثات"
              title="سجل المحادثات"
              className="grid h-10 w-10 place-items-center rounded-full text-white outline-none transition-colors hover:bg-white/15 focus:outline-none focus-visible:outline-none active:bg-white/20"
            >
              <History strokeWidth={1.65} className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => startNewConversation()}
              aria-label="محادثة جديدة"
              title="محادثة جديدة"
              className="grid h-10 w-10 place-items-center rounded-full text-white outline-none transition-colors hover:bg-white/15 focus:outline-none focus-visible:outline-none active:bg-white/20"
            >
              <Plus strokeWidth={1.65} className="h-[19px] w-[19px]" />
            </button>
          </div>
        </div>
        <div className="relative h-px w-full">
          <div aria-hidden="true" className="agent-header-glow-rule absolute inset-0" />
          {modeWave ? (
            <div
              key={`rule-bloom-${modeWave.key}`}
              data-agent-mode={modeWave.mode}
              aria-hidden="true"
              className="agent-header-rule-bloom pointer-events-none absolute inset-0"
            />
          ) : null}
        </div>
      </header>

      {/* Stream & Timeline Area */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <main
          ref={scrollRef}
          onScroll={handleTimelineScroll}
          className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pt-3 pb-5 sm:px-6 sm:pt-4 sm:pb-7"
          onClick={() => {
            if (scopeOpen) setScopeOpen(false);
            if (modeMenuOpen) setModeMenuOpen(false);
          }}
        >
          <div className="mx-auto flex min-w-0 max-w-2xl flex-col gap-6 pb-6">
            {activeSceneInfo ? (
              <div className="flex justify-center">
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-surface/85 px-3 py-1 text-[11px] font-medium text-ink-soft">
                  <span className="truncate">
                    المشهد {activeSceneInfo.number}:{" "}
                    {activeSceneInfo.scene.title || "بدون عنوان"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSceneContextActive(false)}
                    aria-label="إزالة سياق المشهد"
                    className="rounded-full p-0.5 text-muted outline-none hover:bg-paper-2 hover:text-ink focus:outline-none focus-visible:outline-none"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              </div>
            ) : null}

            {loadingConversation || restoringConversation ? (
              <div className="flex items-center justify-center gap-2 py-20 text-[13px] font-medium text-muted">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--mode-text)]" />
                <span>جارٍ استعادة المحادثة…</span>
              </div>
            ) : timeline.length === 0 ? (
              <section className="animate-fade-up mx-auto flex w-full max-w-lg flex-col items-center pt-10 text-center sm:pt-14">
                <span className="agent-mode-circle-btn grid h-12 w-12 place-items-center rounded-2xl">
                  <ActiveModeIcon strokeWidth={1.85} className="h-5 w-5 text-white" />
                </span>

                <h1 className="mt-4 font-manga text-[22px] font-bold leading-tight text-ink sm:text-[24px]">
                  {activeModeOption.welcomeTitle}
                </h1>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                  {activeModeOption.welcomeSubtitle}
                </p>

                {/* Calm hairline starter rows on open canvas */}
                <div className="mt-7 w-full space-y-2 text-right">
                  {starters.map((item) => {
                    const StarterIcon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => void sendMessage(item.prompt, item.mode)}
                        disabled={streaming || loadingConversation}
                        className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-surface/70 px-3.5 py-3 text-right outline-none transition-colors hover:border-[var(--mode-border)] hover:bg-surface focus:outline-none focus-visible:outline-none disabled:opacity-60"
                      >
                        <StarterIcon className="agent-mode-transition h-4 w-4 shrink-0 text-[var(--mode-text)]" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-semibold text-ink">
                            {item.label}
                          </span>
                          <span className="mt-0.5 line-clamp-1 block text-[12px] text-muted">
                            {item.prompt}
                          </span>
                        </span>
                        <ChevronLeft className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:-translate-x-0.5 group-hover:text-ink" />
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : (
              <>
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
                        <div className="agent-msg-enter min-w-0 max-w-[85%] self-start break-words rounded-3xl rounded-ss-lg bg-paper-2 px-4 py-2.5 text-ink sm:max-w-[76%]">
                          {userModeOption && UserModeIcon ? (
                            <span
                              data-agent-mode={userModeOption.value}
                              className="mb-1 inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--mode-text)]"
                            >
                              <UserModeIcon className="h-3 w-3 shrink-0" />
                              {userModeOption.label}
                            </span>
                          ) : null}
                          <p
                            dir="auto"
                            className="bidi whitespace-pre-wrap break-words text-[14.5px] leading-7"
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
                          className="w-full min-w-0 max-w-full"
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

      </div>

      {/* Single Sleek Floating Composer Area */}
      <footer className="relative z-20 shrink-0 bg-transparent px-3 pt-1 pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:px-5">
        <div className="mx-auto max-w-2xl space-y-2">
          {showScrollButton ? (
            <div className="flex justify-end pe-1">
              <button
                type="button"
                onClick={jumpToLatest}
                aria-label="العودة للأحدث"
                title="العودة للأحدث"
                className="agent-mode-transition inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--mode-border)] bg-surface/80 text-[var(--mode-text)] shadow-md backdrop-blur-md hover:bg-surface/95 active:scale-95"
              >
                <ArrowDown strokeWidth={2} className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          ) : null}

          {errorBanner ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] font-medium text-danger"
            >
              <div className="flex min-w-0 items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{errorBanner.message}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {errorBanner.code === "unauthenticated" ? (
                  <Link
                    href="/auth"
                    className="rounded-lg border border-danger/30 bg-surface px-2.5 py-1 text-[11px] font-semibold text-danger"
                  >
                    تسجيل الدخول
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={retryLastAttempt}
                    disabled={streaming || loadingConversation}
                    className="rounded-lg border border-danger/30 bg-surface px-2.5 py-1 text-[11px] font-semibold text-danger disabled:opacity-50"
                  >
                    إعادة المحاولة
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  aria-label="إغلاق التنبيه"
                  className="rounded-lg p-1 hover:bg-ink/5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}

          {/* Compact quick-launch pill tinted with active mode accent */}
          <div className="flex justify-center">
            <button
              type="button"
              disabled={streaming || loadingConversation}
              onClick={handleQuickLaunch}
              className="agent-mode-pill-btn inline-flex h-9 max-w-full items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold whitespace-nowrap outline-none focus:outline-none focus-visible:outline-none active:scale-[0.97] disabled:opacity-45"
            >
              {modeWave ? (
                <span
                  key={`pill-bloom-${modeWave.key}`}
                  data-agent-mode={modeWave.mode}
                  aria-hidden="true"
                  className="agent-pill-bloom pointer-events-none absolute inset-0 rounded-full"
                />
              ) : null}
              <Zap className="relative z-10 h-3.5 w-3.5 shrink-0" />
              <span className="relative z-10 truncate">{activeModeOption.quickActionLabel}</span>
            </button>
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (streamingRef.current || loadAbortRef.current) return;
              void sendMessage(draft);
            }}
            className="relative"
          >
            {/* Mode Picker Popover */}
            {modeMenuOpen ? (
              <div
                role="menu"
                aria-label="أوضاع الوكيل"
                className="animate-fade-in absolute bottom-full start-0 z-40 mb-2 w-[min(290px,90vw)] rounded-2xl border border-line bg-surface p-1.5 shadow-xl"
              >
                <div className="space-y-0.5">
                  {QUICK_MODE_OPTIONS.map((opt) => {
                    const active = quickMode === opt.value;
                    const ModeIcon = opt.icon;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        data-agent-mode={opt.value}
                        onClick={() => {
                          selectModeWithWave(opt.value);
                          setModeMenuOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-right outline-none transition-colors focus:outline-none focus-visible:outline-none",
                          active
                            ? "bg-[var(--mode-soft)] text-ink"
                            : "text-ink-soft hover:bg-paper-2/70 hover:text-ink",
                        )}
                      >
                        <span
                          className={cn(
                            "grid h-7 w-7 shrink-0 place-items-center rounded-full border transition-colors",
                            active
                              ? "border-[var(--mode-border)] bg-surface text-[var(--mode-text)]"
                              : "border-transparent bg-[var(--mode-soft)] text-[var(--mode-text)]",
                          )}
                        >
                          <ModeIcon className="h-3.5 w-3.5 shrink-0" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-semibold leading-tight text-ink">
                            {opt.label}
                          </span>
                          <span className="block truncate text-[11px] text-muted">
                            {opt.hint}
                          </span>
                        </span>
                        {active ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--mode-text)]" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-1.5 border-t border-line pt-1.5">
                  <button
                    type="button"
                    disabled={streaming || loadingConversation}
                    onClick={() => {
                      setModeMenuOpen(false);
                      handleQuickLaunch();
                    }}
                    className="agent-mode-pill-btn flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-semibold outline-none focus:outline-none focus-visible:outline-none disabled:opacity-50"
                  >
                    <Zap className="h-3.5 w-3.5 shrink-0" />
                    <span>{activeModeOption.quickActionLabel}</span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* Frosted-glass bottom composer capsule */}
            <div className="agent-composer-shell flex items-end gap-1.5 rounded-[32px] border p-2 backdrop-blur-lg">
              <div className="relative h-11 w-11 shrink-0">
                {btnPulseKey ? (
                  <span
                    key={`btn-ripple-${btnPulseKey}`}
                    aria-hidden="true"
                    className="agent-mode-btn-ripple pointer-events-none absolute inset-0 rounded-full"
                  />
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    triggerBtnPulse();
                    setModeMenuOpen((open) => !open);
                    setScopeOpen(false);
                  }}
                  aria-expanded={modeMenuOpen}
                  aria-label="اختيار وضع الوكيل"
                  title={`الوضع الحالي: ${activeModeOption.label}`}
                  className="agent-mode-circle-btn agent-mode-circle-btn-live relative z-10 grid h-11 w-11 place-items-center rounded-full outline-none focus:outline-none focus-visible:outline-none active:scale-95"
                >
                  <span
                    key={btnPulseKey ? `icon-pop-${btnPulseKey}` : "icon-rest"}
                    className={cn(
                      "inline-flex items-center justify-center",
                      btnPulseKey > 0 && "agent-mode-btn-pop",
                    )}
                  >
                    <ActiveModeIcon strokeWidth={1.9} className="h-[19px] w-[19px] shrink-0 text-white" />
                  </span>
                </button>
              </div>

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
                placeholder={activeModeOption.placeholder}
                aria-label="رسالتك للوكيل الإبداعي"
                className="agent-composer-input bidi max-h-40 min-h-[44px] min-w-0 flex-1 resize-none overflow-x-hidden overflow-y-hidden border-0 bg-transparent px-1.5 py-[11px] text-[13.5px] leading-[1.6] text-ink outline-none [scrollbar-width:none] placeholder:whitespace-nowrap placeholder:text-ellipsis placeholder:text-muted/80 focus:outline-none focus-visible:outline-none sm:px-2 sm:text-[14px] [&::-webkit-scrollbar]:hidden"
              />

              {streaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  aria-label="إيقاف التوليد"
                  title="إيقاف التوليد"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-danger/15 text-danger outline-none transition-colors hover:bg-danger/25 focus:outline-none focus-visible:outline-none active:scale-95"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <div className="relative h-11 w-11 shrink-0">
                  {modeWave ? (
                    <span
                      key={`send-bloom-${modeWave.key}`}
                      data-agent-mode={modeWave.mode}
                      aria-hidden="true"
                      className="agent-send-bloom pointer-events-none absolute inset-0 rounded-full"
                    />
                  ) : null}
                  <button
                    type="submit"
                    disabled={!draft.trim() || loadingConversation}
                    aria-label="إرسال"
                    className={cn(
                      "agent-mode-circle-btn relative z-10 grid h-11 w-11 place-items-center rounded-full outline-none hover:opacity-95 focus:outline-none focus-visible:outline-none active:scale-95",
                      draft.trim() && !loadingConversation
                        ? "agent-mode-circle-btn-live"
                        : "agent-send-btn-idle",
                    )}
                  >
                    <ArrowUp className="h-[19px] w-[19px] stroke-[2.4] text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.5)]" />
                  </button>
                </div>
              )}
            </div>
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
