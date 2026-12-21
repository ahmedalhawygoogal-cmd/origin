"use client";

import { Suspense, useEffect, useRef } from "react";
import { AgentWorkspace } from "@/components/agent/agent-workspace";
import { clearAgentConversationCache } from "@/lib/ai/agent/conversation-cache";
import { useStudio } from "@/lib/data";

const CONVERSATION_PARAM = "c";

const AGENT_SESSION_PREFIXES = [
  "origin:agent:draft",
  "origin:agent:mode",
  "origin:agent:cache",
];

function clearAgentSessionState(): void {
  if (typeof window === "undefined") return;
  try {
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = window.sessionStorage.key(i);
      if (key && AGENT_SESSION_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore blocked storage.
  }
}

function clearConversationParam(): void {
  if (typeof window === "undefined") return;
  clearAgentSessionState();
  const url = new URL(window.location.href);
  if (!url.searchParams.has(CONVERSATION_PARAM)) return;
  url.searchParams.delete(CONVERSATION_PARAM);
  window.history.replaceState(
    window.history.state,
    "",
    `${url.pathname}${url.search}${url.hash}`,
  );
}

function AgentPageContent() {
  const { authEpoch, hydrated } = useStudio();
  const previousRef = useRef({ authEpoch, hydrated });

  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = { authEpoch, hydrated };
    // Once the studio has loaded, an epoch change means sign-out or an account
    // switch: drop the active conversation id so nothing leaks across accounts.
    // Pre-hydration bumps are the first session resolving and keep `?c=`.
    if (previous.hydrated && hydrated && authEpoch !== previous.authEpoch) {
      clearAgentConversationCache();
      clearConversationParam();
    }
  }, [authEpoch, hydrated]);

  // Remounting on sign-out / account switch drops all user-scoped local state
  // and runs the workspace unmount cleanup for streams and fetches.
  return <AgentWorkspace key={authEpoch} />;
}

export default function AgentPage() {
  return (
    <Suspense
      fallback={
        <div
          dir="rtl"
          className="flex min-h-dvh items-center justify-center bg-[#FAF6EE] px-4 text-center text-sm font-bold text-[#6B6458]"
        >
          جارٍ فتح الوكيل الإبداعي…
        </div>
      }
    >
      <AgentPageContent />
    </Suspense>
  );
}
