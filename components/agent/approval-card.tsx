"use client";

import Link from "next/link";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useInkStreamTheme, usePrefersReducedMotion } from "./ink-stream";
import styles from "./approval-card.module.css";

export type ApprovalCardMode =
  | "free"
  | "gap"
  | "opp"
  | "whatif"
  | "reader"
  | "manga"
  | "gap_detector"
  | "opponent_move"
  | "what_if"
  | "reader_lens"
  | "manga_director";

type CanonicalMode = "free" | "gap" | "opp" | "whatif" | "reader" | "manga";

export type ApprovalCardStatus =
  | "pending"
  | "loading"
  | "approved"
  | "dismissed"
  | "failed";

const MODE_MAP: Record<ApprovalCardMode, CanonicalMode> = {
  free: "free",
  gap: "gap",
  gap_detector: "gap",
  opp: "opp",
  opponent_move: "opp",
  whatif: "whatif",
  what_if: "whatif",
  reader: "reader",
  reader_lens: "reader",
  manga: "manga",
  manga_director: "manga",
};

const MODE_HEX: Record<CanonicalMode, { light: string; dark: string }> = {
  free: { light: "#B8862D", dark: "#E4B55C" },
  gap: { light: "#B84232", dark: "#EC7D6E" },
  opp: { light: "#8A2E46", dark: "#E27A94" },
  whatif: { light: "#405C99", dark: "#8FAEF0" },
  reader: { light: "#227063", dark: "#63CBB8" },
  manga: { light: "#1B1713", dark: "#F3EDE3" },
};

const SOUND_PREF_KEY = "origin.approval-card-sound.v1";

const soundListeners = new Set<() => void>();

function readSoundPref(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SOUND_PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

function getServerSoundPref(): boolean {
  return true;
}

function subscribeSoundPref(listener: () => void): () => void {
  soundListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SOUND_PREF_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    soundListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function writeSoundPref(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? "on" : "off");
  } catch {
    // Ignore storage errors.
  }
  soundListeners.forEach((listener) => listener());
}

let sharedAudioCtx: AudioContext | null = null;

function playTone(kind: "approve" | "dismiss" | "tick", enabled: boolean): void {
  if (!enabled || typeof window === "undefined") return;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;
    sharedAudioCtx = sharedAudioCtx || new AudioCtor();
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }
    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    if (kind === "approve") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.exponentialRampToValueAtTime(784, now + 0.11);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.29);
    } else if (kind === "dismiss") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.12);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(420, now);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
    }
  } catch {
    // Ignore audio errors on restricted devices.
  }
}

/* ------------------------------------------------------------------ */
/* Shared singleton Canvas 2D particle burst overlay (0% CPU at rest)  */
/* ------------------------------------------------------------------ */

type FxParticle =
  | {
      type: "ring";
      x: number;
      y: number;
      r: number;
      maxR: number;
      color: string;
      life: number;
      maxLife: number;
    }
  | {
      type: "ray";
      x: number;
      y: number;
      a: number;
      r0: number;
      r1: number;
      w: number;
      color: string;
      life: number;
      maxLife: number;
    }
  | {
      type: "dot" | "diamond" | "shard" | "star";
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      color: string;
      g: number;
      life: number;
      maxLife: number;
      rot: number;
    };

let fxCanvas: HTMLCanvasElement | null = null;
let fxCtx: CanvasRenderingContext2D | null = null;
let fxItems: FxParticle[] = [];
let fxRaf = 0;

function ensureFxCanvas(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return null;
  }
  if (!fxCanvas || !fxCanvas.isConnected) {
    fxCanvas = document.createElement("canvas");
    fxCanvas.setAttribute("aria-hidden", "true");
    fxCanvas.style.position = "fixed";
    fxCanvas.style.inset = "0";
    fxCanvas.style.width = "100%";
    fxCanvas.style.height = "100%";
    fxCanvas.style.pointerEvents = "none";
    fxCanvas.style.zIndex = "100";
    document.body.appendChild(fxCanvas);
    fxCtx = fxCanvas.getContext("2d");
  }
  if (!fxCtx) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const targetW = Math.round(window.innerWidth * dpr);
  const targetH = Math.round(window.innerHeight * dpr);
  if (fxCanvas.width !== targetW || fxCanvas.height !== targetH) {
    fxCanvas.width = targetW;
    fxCanvas.height = targetH;
  }
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return fxCtx;
}

function tickFx() {
  fxRaf = 0;
  const ctx = fxCtx;
  if (!ctx || !fxCanvas) {
    fxItems = [];
    return;
  }
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  const next: FxParticle[] = [];

  for (let i = 0; i < fxItems.length; i++) {
    const p = fxItems[i];
    p.life += 1;
    if (p.life >= p.maxLife) continue;
    const t = p.life / p.maxLife;
    const alpha = Math.max(0, 1 - t * t);
    ctx.save();
    ctx.globalAlpha = alpha;

    if (p.type === "ring") {
      const r = p.r + (p.maxR - p.r) * (1 - Math.pow(1 - t, 3));
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(0.5, 3 * (1 - t));
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.type === "ray") {
      const len = p.r0 + (p.r1 - p.r0) * Math.pow(t, 0.5);
      const start = p.r0 + len * 0.45 * t;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.w * (1 - t);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(p.a) * start, p.y + Math.sin(p.a) * start);
      ctx.lineTo(p.x + Math.cos(p.a) * len, p.y + Math.sin(p.a) * len);
      ctx.stroke();
    } else {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.g;
      p.vx *= 0.96;
      ctx.translate(p.x, p.y);
      ctx.fillStyle = p.color;
      if (p.type === "diamond") {
        ctx.rotate(p.rot + t * 1.4);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      } else if (p.type === "shard") {
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size, -1.6, p.size * 2, 3.2);
      } else if (p.type === "star") {
        ctx.rotate(p.rot + t * 2);
        ctx.fillRect(-p.size / 2, -1.2, p.size, 2.4);
        ctx.fillRect(-1.2, -p.size / 2, 2.4, p.size);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    next.push(p);
  }

  fxItems = next;
  if (fxItems.length > 0) {
    fxRaf = window.requestAnimationFrame(tickFx);
  } else {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}

export function fireApprovalCardParticles(
  x: number,
  y: number,
  mode: ApprovalCardMode,
  isDark: boolean,
): void {
  const ctx = ensureFxCanvas();
  if (!ctx) return;
  const modeId = MODE_MAP[mode] ?? "free";
  const hex = isDark ? MODE_HEX[modeId].dark : MODE_HEX[modeId].light;
  const ok = isDark ? "#55C993" : "#1B7249";

  // Expanding shockwave ring for all modes
  fxItems.push({
    type: "ring",
    x,
    y,
    r: 10,
    maxR: modeId === "reader" ? 115 : 88,
    color: hex,
    life: 0,
    maxLife: modeId === "reader" ? 40 : 26,
  });

  if (modeId === "manga") {
    for (let i = 0; i < 20; i++) {
      const a = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.14;
      fxItems.push({
        type: "ray",
        x,
        y,
        a,
        r0: 14,
        r1: 42 + Math.random() * 68,
        w: 1.8 + Math.random() * 2.4,
        color: hex,
        life: 0,
        maxLife: 20 + Math.random() * 10,
      });
    }
  } else if (modeId === "reader") {
    fxItems.push({
      type: "ring",
      x,
      y,
      r: 22,
      maxR: 150,
      color: ok,
      life: 0,
      maxLife: 50,
    });
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.4 + Math.random() * 2.8;
      fxItems.push({
        type: "dot",
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.1,
        size: 3 + Math.random() * 4,
        color: i % 2 ? hex : ok,
        g: -0.02,
        life: 0,
        maxLife: 48 + Math.random() * 16,
        rot: 0,
      });
    }
  } else if (modeId === "gap") {
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.2;
      const sp = 3 + Math.random() * 5;
      fxItems.push({
        type: "diamond",
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 4 + Math.random() * 4.5,
        color: i % 3 ? hex : ok,
        g: 0.08,
        life: 0,
        maxLife: 30 + Math.random() * 12,
        rot: a,
      });
    }
  } else if (modeId === "opp") {
    for (let i = 0; i < 22; i++) {
      const a = (Math.PI * 2 * i) / 22 + (Math.random() - 0.5) * 0.25;
      const sp = 3.2 + Math.random() * 5.2;
      fxItems.push({
        type: "shard",
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.8,
        size: 6 + Math.random() * 7,
        color: i % 3 === 0 ? (isDark ? "#F9EAEF" : "#1B1713") : hex,
        g: 0.12,
        life: 0,
        maxLife: 32 + Math.random() * 14,
        rot: a,
      });
    }
  } else if (modeId === "whatif") {
    for (let i = 0; i < 26; i++) {
      const branch = i % 2 === 0 ? -0.55 : 0.55;
      const a = -Math.PI / 2 + branch + (Math.random() - 0.5) * 0.55;
      const sp = 2.6 + Math.random() * 4.6;
      fxItems.push({
        type: "star",
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: 3.5 + Math.random() * 4,
        color: i % 3 === 0 ? ok : hex,
        g: 0.09,
        life: 0,
        maxLife: 44 + Math.random() * 18,
        rot: Math.random() * Math.PI,
      });
    }
  } else {
    const colors = [hex, ok, isDark ? "#F3EDE3" : "#D9A84E"];
    for (let i = 0; i < 30; i++) {
      const a = (Math.PI * 2 * i) / 30 + (Math.random() - 0.5) * 0.35;
      const sp = 2.2 + Math.random() * 4.6;
      fxItems.push({
        type: "dot",
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.9,
        size: 2.5 + Math.random() * 4,
        color: colors[i % 3],
        g: 0.11,
        life: 0,
        maxLife: 42 + Math.random() * 18,
        rot: 0,
      });
    }
  }

  if (!fxRaf) {
    fxRaf = window.requestAnimationFrame(tickFx);
  }
}

/* ------------------------------------------------------------------ */
/* Reusable Approval Card 2.0 Component                                */
/* ------------------------------------------------------------------ */

export interface ApprovalCardProps {
  mode: ApprovalCardMode;
  title: string;
  subtitle?: string;
  status: ApprovalCardStatus;
  primaryLabel?: string;
  badgeLabel?: string;
  icon?: ReactNode;
  note?: string;
  errorText?: string | null;
  openHref?: string | null;
  openLabel?: string;
  children?: ReactNode;
  onApprove?: () => void | Promise<unknown>;
  onDismiss?: () => void | Promise<unknown>;
  onUndo?: () => void;
  onOpen?: () => void;
  onRetry?: () => void | Promise<unknown>;
  detailsToggle?: ReactNode;
}

function DefaultModeIcon({ mode }: { mode: CanonicalMode }) {
  if (mode === "gap") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
    );
  }
  if (mode === "opp") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M12 2 4 7v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V7l-8-5Z" />
      </svg>
    );
  }
  if (mode === "whatif") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="18" cy="18" r="3" />
        <circle cx="6" cy="6" r="3" />
        <path d="M6 21V9a9 9 0 0 0 9 9" />
      </svg>
    );
  }
  if (mode === "reader") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }
  if (mode === "manga") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="9" cy="9" r="2" />
        <path d="m21 15-3-3-8 8" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    </svg>
  );
}

export function ApprovalCard({
  mode,
  title,
  subtitle,
  status,
  primaryLabel = "اعتماد",
  badgeLabel,
  icon,
  note,
  errorText,
  openHref,
  openLabel = "افتح",
  children,
  onApprove,
  onDismiss,
  onUndo,
  onOpen,
  onRetry,
  detailsToggle,
}: ApprovalCardProps) {
  const theme = useInkStreamTheme();
  const isDark = theme === "night";
  const reduceMotion = usePrefersReducedMotion();
  const modeId = MODE_MAP[mode] ?? "free";

  const soundOn = useSyncExternalStore(
    subscribeSoundPref,
    readSoundPref,
    getServerSoundPref,
  );
  const [prevStatus, setPrevStatus] = useState<ApprovalCardStatus>(status);
  const [exiting, setExiting] = useState<"approve" | "dismiss" | null>(null);
  const [displayedStatus, setDisplayedStatus] = useState<ApprovalCardStatus>(status);

  if (status !== prevStatus) {
    const becameApproved =
      status === "approved" &&
      (prevStatus === "pending" || prevStatus === "loading" || prevStatus === "failed");
    const becameDismissed =
      status === "dismissed" &&
      (prevStatus === "pending" || prevStatus === "loading" || prevStatus === "failed");
    setPrevStatus(status);
    if (becameApproved && !reduceMotion) {
      setExiting("approve");
    } else if (becameDismissed && !reduceMotion) {
      setExiting("dismiss");
    } else {
      setExiting(null);
      setDisplayedStatus(status);
    }
  }

  const approveBtnRef = useRef<HTMLButtonElement | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const prevEffectStatusRef = useRef<ApprovalCardStatus>(status);
  const soundOnRef = useRef<boolean>(soundOn);
  const isDarkRef = useRef<boolean>(isDark);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  // Complete exit animation deterministically.
  useEffect(() => {
    if (!exiting) return;
    const target: ApprovalCardStatus = exiting === "approve" ? "approved" : "dismissed";
    const delay = exiting === "approve" ? 220 : 230;
    const timer = window.setTimeout(() => {
      setExiting(null);
      setDisplayedStatus(target);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [exiting]);

  // Trigger audio and particle bursts once per status transition.
  useEffect(() => {
    const prev = prevEffectStatusRef.current;
    prevEffectStatusRef.current = status;

    const becameApproved =
      status === "approved" &&
      (prev === "pending" || prev === "loading" || prev === "failed");
    const becameDismissed =
      status === "dismissed" &&
      (prev === "pending" || prev === "loading" || prev === "failed");

    if (becameApproved) {
      playTone("approve", soundOnRef.current);
      if (!reduceMotion) {
        const originEl = approveBtnRef.current ?? cardRef.current;
        if (originEl) {
          const r = originEl.getBoundingClientRect();
          fireApprovalCardParticles(
            r.left + r.width / 2,
            r.top + r.height / 2,
            modeId,
            isDarkRef.current,
          );
        }
      }
      return;
    }

    if (becameDismissed) {
      playTone("dismiss", soundOnRef.current);
    }
  }, [status, modeId, reduceMotion]);

  const toggleSound = () => {
    const next = !soundOn;
    writeSoundPref(next);
    if (next) playTone("tick", true);
  };

  const addRipple = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (reduceMotion) return;
    const btn = e.currentTarget;
    const r = btn.getBoundingClientRect();
    const sz = Math.max(r.width, r.height);
    const span = document.createElement("span");
    span.className = styles.ripple;
    span.style.width = `${sz}px`;
    span.style.height = `${sz}px`;
    span.style.left = `${e.clientX - r.left - sz / 2}px`;
    span.style.top = `${e.clientY - r.top - sz / 2}px`;
    btn.appendChild(span);
    window.setTimeout(() => span.remove(), 600);
  };

  const handleOpenClick = (e: ReactMouseEvent<HTMLElement>) => {
    playTone("approve", soundOn);
    if (!reduceMotion) {
      const r = e.currentTarget.getBoundingClientRect();
      fireApprovalCardParticles(
        r.left + r.width / 2,
        r.top + r.height / 2,
        modeId,
        isDark,
      );
    }
    onOpen?.();
  };

  const effectiveStatus = exiting ? "loading" : displayedStatus;

  if (effectiveStatus === "approved") {
    return (
      <div
        className={styles.root}
        data-theme={isDark ? "dark" : "light"}
        data-mode={modeId}
        dir="rtl"
      >
        <div className={styles.stripWrap}>
          <div className={`${styles.strip} ${styles.isApproved}`}>
            <div className={styles.sLeft}>
              <span className={styles.sIco} aria-hidden="true">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path className={styles.checkPath} d="M20 6 9 17l-5-5" />
                </svg>
              </span>
              <div className={styles.sText}>
                <span className={styles.sTitle}>تم الاعتماد</span>
                {title ? (
                  <span dir="auto" className={`${styles.sSub} bidi`}>
                    {title}
                  </span>
                ) : null}
              </div>
            </div>

            <div className={styles.sBtns}>
              {detailsToggle}
              {onUndo ? (
                <button
                  type="button"
                  className={`${styles.mini} ${styles.miniGhost}`}
                  onClick={() => {
                    playTone("tick", soundOn);
                    onUndo();
                  }}
                >
                  تراجع
                </button>
              ) : null}
              {openHref ? (
                <Link
                  href={openHref}
                  className={styles.mini}
                  onClick={handleOpenClick}
                >
                  {openLabel}
                </Link>
              ) : onOpen ? (
                <button
                  type="button"
                  className={styles.mini}
                  onClick={handleOpenClick}
                >
                  {openLabel}
                </button>
              ) : null}
            </div>
          </div>

          {note ? <p className={styles.note}>{note}</p> : null}
          {children ? <div className={styles.detailsPanel}>{children}</div> : null}
        </div>
      </div>
    );
  }

  if (effectiveStatus === "dismissed") {
    return (
      <div
        className={styles.root}
        data-theme={isDark ? "dark" : "light"}
        data-mode={modeId}
        dir="rtl"
      >
        <div className={styles.stripWrap}>
          <div className={`${styles.strip} ${styles.isDismissed}`}>
            <div className={styles.sLeft}>
              <span className={styles.sIco} aria-hidden="true">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </span>
              <div className={styles.sText}>
                <span className={styles.sTitle}>تم التجاهل</span>
                {title ? (
                  <span dir="auto" className={`${styles.sSub} bidi`}>
                    {title}
                  </span>
                ) : null}
              </div>
            </div>

            <div className={styles.sBtns}>
              {detailsToggle}
              {onUndo ? (
                <button
                  type="button"
                  className={styles.mini}
                  onClick={() => {
                    playTone("tick", soundOn);
                    onUndo();
                  }}
                >
                  استرجاع
                </button>
              ) : null}
            </div>
          </div>
          {children ? <div className={styles.detailsPanel}>{children}</div> : null}
        </div>
      </div>
    );
  }

  const loading = status === "loading" && !exiting;
  const failed = status === "failed" && !exiting;
  const resolvedBadge =
    badgeLabel ?? (loading ? "جاري…" : failed ? "تعذّر" : "للموافقة");

  const cardClass = [
    styles.card,
    loading || exiting === "approve" ? styles.isLoading : "",
    loading ? styles.shimmer : "",
    exiting === "approve" ? styles.exitApprove : "",
    exiting === "dismiss" ? styles.exitDismiss : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={styles.root}
      data-theme={isDark ? "dark" : "light"}
      data-mode={modeId}
      dir="rtl"
    >
      <article ref={cardRef} className={cardClass}>
        <div className={styles.prog} aria-hidden="true" />
        <div className={styles.glow} aria-hidden="true" />
        <div className={styles.rail} aria-hidden="true" />

        <div className={styles.cardHead}>
          <div className={styles.cardId}>
            <div className={styles.orb}>
              {icon ?? <DefaultModeIcon mode={modeId} />}
            </div>
            <div className={styles.titleWrap}>
              <h3 dir="auto" className={`${styles.title} bidi`}>
                {title}
              </h3>
              {subtitle ? (
                <p dir="auto" className={`${styles.subtitle} bidi`}>
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>

          <div className={styles.headRight}>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundOn ? "كتم صوت البطاقة" : "تفعيل صوت البطاقة"}
              title={soundOn ? "كتم الصوت" : "تفعيل الصوت"}
              className={
                soundOn ? styles.muteBtn : `${styles.muteBtn} ${styles.muteBtnOff}`
              }
            >
              {soundOn ? (
                <svg
                  width="13.5"
                  height="13.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
              ) : (
                <svg
                  width="13.5"
                  height="13.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="22" y1="9" x2="16" y2="15" />
                  <line x1="16" y1="9" x2="22" y2="15" />
                </svg>
              )}
            </button>
            <span
              className={
                failed ? `${styles.badge} ${styles.badgeFailed}` : styles.badge
              }
            >
              {resolvedBadge}
            </span>
          </div>
        </div>

        {children ? <div className={styles.body}>{children}</div> : null}

        {failed && errorText ? (
          <div className={styles.errorBox} role="alert">
            <div className={styles.errorRow}>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ flexShrink: 0, marginTop: 2 }}
                aria-hidden="true"
              >
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <span dir="auto" className="bidi">
                {errorText}
              </span>
            </div>
            {onRetry ? (
              <button
                type="button"
                disabled={loading}
                onClick={() => void onRetry()}
                className={styles.retryBtn}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                  <path d="M21 3v5h-5" />
                </svg>
                <span>إعادة المحاولة</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {!failed ? (
          <div className={styles.actions}>
            <button
              ref={approveBtnRef}
              type="button"
              disabled={loading || exiting !== null}
              onClick={(e) => {
                addRipple(e);
                void onApprove?.();
              }}
              className={styles.btnApprove}
            >
              {loading ? (
                <>
                  <span className={styles.spin} aria-hidden="true" />
                  <span>جاري</span>
                </>
              ) : (
                <>
                  <span className={styles.btnIco} aria-hidden="true">
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  </span>
                  <span>{primaryLabel}</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={loading || exiting !== null}
              onClick={() => void onDismiss?.()}
              className={styles.btnDismiss}
            >
              تجاهل
            </button>
          </div>
        ) : null}
      </article>
    </div>
  );
}
