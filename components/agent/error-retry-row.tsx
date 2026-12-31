"use client";

import Link from "next/link";
import { memo } from "react";
import type { AgentMode } from "@/lib/ai/agent/types";
import { useInkStreamTheme } from "@/components/agent/ink-stream";
import { cn } from "@/lib/utils";
import styles from "./error-retry-row.module.css";

export type AgentErrorRetryKind = "error" | "offline" | "stopped";

const STATE_CONFIG: Record<
  AgentErrorRetryKind,
  { title: string; sub: string; btn: string }
> = {
  offline: {
    title: "الاتصال اتقطع",
    sub: "تأكد من الشبكة وارجع جرّب",
    btn: "إعادة",
  },
  error: {
    title: "ما قدرناش نكمّل الرد",
    sub: "حصلت مشكلة مؤقتة، جرّب تاني",
    btn: "جرّب تاني",
  },
  stopped: {
    title: "تم إيقاف الرد",
    sub: "تقدر تكمّل من نفس النقطة",
    btn: "متابعة",
  },
};

function StateIcon({
  kind,
  retrying,
}: {
  kind: AgentErrorRetryKind;
  retrying: boolean;
}) {
  if (retrying) {
    return (
      <svg
        className={cn(styles.stateIcon, styles.spin)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      </svg>
    );
  }
  if (kind === "offline") {
    return (
      <svg
        className={styles.stateIcon}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 12.55a11 11 0 0 1 14.08 0" />
        <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
        <line x1="12" y1="20" x2="12.01" y2="20" />
        <line x1="2" y1="2" x2="22" y2="22" />
      </svg>
    );
  }
  if (kind === "stopped") {
    return (
      <svg
        className={styles.stateIcon}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="7" y="7" width="10" height="10" rx="2" />
      </svg>
    );
  }
  return (
    <svg
      className={styles.stateIcon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="8" x2="12" y2="12.5" />
      <circle cx="12" cy="16" r="0.6" fill="currentColor" />
    </svg>
  );
}

export const AgentErrorRetryRow = memo(function AgentErrorRetryRow({
  kind = "error",
  mode,
  subtitle,
  retrying = false,
  disabled = false,
  actionLabel,
  actionHref,
  onRetry,
  className,
}: {
  kind?: AgentErrorRetryKind;
  mode: AgentMode;
  subtitle?: string;
  retrying?: boolean;
  disabled?: boolean;
  actionLabel?: string;
  actionHref?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const theme = useInkStreamTheme();
  const cfg = STATE_CONFIG[kind];
  const title = retrying
    ? kind === "stopped"
      ? "جاري المتابعة…"
      : "جاري إعادة المحاولة…"
    : cfg.title;
  const sub = retrying ? "لحظة واحدة وهنكمّل" : subtitle || cfg.sub;
  const btnLabel = actionLabel || cfg.btn;

  return (
    <div
      className={className ? `${styles.stateRow} ${className}` : styles.stateRow}
      data-kind={kind}
      data-mode={mode}
      data-theme={theme}
      data-retrying={retrying ? "true" : "false"}
      role="status"
      aria-live="polite"
      dir="rtl"
    >
      <span className={styles.stateIconSlot} aria-hidden="true">
        <StateIcon kind={kind} retrying={retrying} />
      </span>
      <span className={styles.stateCopy}>
        <span className={styles.stateTitle}>{title}</span>
        <span className={styles.stateSub}>{sub}</span>
      </span>
      {actionHref ? (
        <Link href={actionHref} className={styles.retryBtn}>
          {btnLabel}
        </Link>
      ) : (
        <button
          type="button"
          className={styles.retryBtn}
          disabled={disabled || retrying}
          onClick={onRetry}
        >
          {btnLabel}
        </button>
      )}
    </div>
  );
});
