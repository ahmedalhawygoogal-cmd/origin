"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import type { AgentMode } from "@/lib/ai/agent/types";
import { useInkStreamTheme } from "./ink-stream";
import styles from "./user-message-bubble.module.css";

const MODE_ACCENTS: Record<AgentMode, string> = {
  free: "#DFB059",
  gap_detector: "#D93855",
  opponent_move: "#9B52BA",
  what_if: "#1B9AAA",
  reader_lens: "#3B82C4",
  manga_director: "#C87A3E",
};

export interface AgentUserMessageBubbleProps {
  content: string;
  mode?: AgentMode | null;
}

export function AgentUserMessageBubble({
  content,
  mode,
}: AgentUserMessageBubbleProps) {
  const theme = useInkStreamTheme();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const resolvedMode: AgentMode = mode && MODE_ACCENTS[mode] ? mode : "free";
  const accent = MODE_ACCENTS[resolvedMode];

  const handleCopy = async () => {
    let ok = false;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && typeof document !== "undefined") {
      try {
        const ta = document.createElement("textarea");
        ta.value = content;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1500);
  };

  return (
    <div
      className={`${styles.userMsgRow} agent-msg-enter`}
      data-theme={theme}
      data-agent-mode={resolvedMode}
      style={{ "--mode-accent": accent } as CSSProperties}
    >
      <div dir="auto" className={`${styles.userMsgBubble} bidi`}>
        {content}
      </div>
      <button
        type="button"
        onClick={() => void handleCopy()}
        className={
          copied
            ? `${styles.userMsgCopy} ${styles.userMsgCopyDone}`
            : styles.userMsgCopy
        }
        title={copied ? "تم النسخ" : "نسخ"}
        aria-label={copied ? "تم النسخ" : "نسخ"}
      >
        {copied ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="9" y="9" width="12" height="12" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        )}
      </button>
    </div>
  );
}
