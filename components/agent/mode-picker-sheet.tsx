"use client";

import type { CSSProperties, ReactNode } from "react";
import type { AgentMode } from "@/lib/ai/agent/types";
import { useInkStreamTheme } from "./ink-stream";
import styles from "./mode-picker-sheet.module.css";

interface PickerModeItem {
  id: AgentMode;
  name: string;
  desc: string;
  accent: string;
  hi: string;
  rgb: string;
  grad: string;
  glow: string;
  icon: ReactNode;
}

const PICKER_MODES: readonly PickerModeItem[] = [
  {
    id: "free",
    name: "حر",
    desc: "مساحة مفتوحة لأي فكرة أو سؤال أو حكاية",
    accent: "#DFB059",
    hi: "#FCE4A2",
    rgb: "223,176,89",
    grad: "linear-gradient(145deg, #FCE4A2 0%, #DFB059 54%, #7A5414 100%)",
    glow: "rgba(223,176,89,0.58)",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="7.5" strokeOpacity="0.9" />
        <ellipse cx="12" cy="12" rx="7.5" ry="3.2" transform="rotate(-32 12 12)" strokeOpacity="0.72" />
        <path d="M12 6.8l1.2 3.8 3.8 1.4-3.8 1.4-1.2 3.8-1.2-3.8L7 12l3.8-1.4z" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    id: "gap_detector",
    name: "كاشف الثغرات",
    desc: "فحص دقيق يكشف التناقضات ونقط الضعف",
    accent: "#D93855",
    hi: "#FF859E",
    rgb: "217,56,85",
    grad: "linear-gradient(145deg, #FF99AD 0%, #D93855 54%, #6D1126 100%)",
    glow: "rgba(217,56,85,0.58)",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="7.2" strokeOpacity="0.88" />
        <path d="M12 3.2v3.1M12 17.7v3.1M3.2 12h3.1M17.7 12h3.1" />
        <path d="M12 8.7l2.5 3.3-2.5 3.3-2.5-3.3z" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    id: "opponent_move",
    name: "خطوة الخصم",
    desc: "فكّر بعقلية الخصم وتوقّع نقلته المضادة",
    accent: "#9B52BA",
    hi: "#D3A2EC",
    rgb: "155,82,186",
    grad: "linear-gradient(145deg, #D5A6EE 0%, #8E44AD 54%, #4B1D61 100%)",
    glow: "rgba(142,68,173,0.58)",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        <path d="M18 19H6.5v-1.8l2-1.8v-2.6l-1.9-.6c-.8-.25-1.15-1-.75-1.7l2.5-4.1c.3-.5.8-.9 1.35-1.05L10.3 3.8l1.6 1.2h1.6c2.6 0 4.2 2.1 4.2 4.8 0 2.3-1.05 4.25-2.75 5.45L18 17.2V19z" fill="currentColor" fillOpacity="0.22" />
        <path d="M6.2 19h12" strokeWidth="1.8" />
        <circle cx="11.4" cy="8.2" r="0.95" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    id: "what_if",
    name: "ماذا لو؟",
    desc: "فرّع الفكرة أو القصة إلى مسارات بديلة",
    accent: "#1B9AAA",
    hi: "#5FE0EB",
    rgb: "27,154,170",
    grad: "linear-gradient(145deg, #6CE3EE 0%, #1B9AAA 54%, #0B4D57 100%)",
    glow: "rgba(27,154,170,0.56)",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 18.8V12" />
        <path d="M12 12c0-2.6-2.4-3.8-4.7-5.6" />
        <path d="M12 12c0-2.6 2.4-3.8 4.7-5.6" />
        <circle cx="12" cy="19" r="1.9" fill="currentColor" stroke="none" />
        <circle cx="6.7" cy="5.9" r="1.9" fill="currentColor" stroke="none" />
        <circle cx="17.3" cy="5.9" r="1.9" fill="currentColor" stroke="none" />
        <circle cx="12" cy="11.7" r="1.25" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    id: "reader_lens",
    name: "عين القارئ",
    desc: "قراءة نقدية تقيس إحساس الجمهور وإيقاع النص",
    accent: "#3B82C4",
    hi: "#7CC0FA",
    rgb: "59,130,196",
    grad: "linear-gradient(145deg, #86C3FA 0%, #3B82C4 54%, #1A4670 100%)",
    glow: "rgba(59,130,196,0.56)",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M3.2 12c2.1-3.9 5.2-5.7 8.8-5.7s6.7 1.8 8.8 5.7c-2.1 3.9-5.2 5.7-8.8 5.7s-6.7-1.8-8.8-5.7z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" fill="currentColor" fillOpacity="0.16" />
        <circle cx="12" cy="12" r="3.4" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.28" />
        <circle cx="12" cy="12" r="1.45" fill="currentColor" />
        <circle cx="13.2" cy="10.8" r="0.85" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: "manga_director",
    name: "مخرج المانجا",
    desc: "تقسيم بانلز وزوايا كاميرا وتوقيت درامي",
    accent: "#C87A3E",
    hi: "#F4C892",
    rgb: "200,122,62",
    grad: "linear-gradient(145deg, #F4C892 0%, #C87A3E 54%, #663412 100%)",
    glow: "rgba(200,122,62,0.58)",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="7.8" strokeWidth="1.7" />
        <path d="M14.3 4.6l-2.6 5.2M19.3 9.4l-5.7-.1M17.8 16.5l-2.9-4.9M11.6 19.8l1.2-5.6M5.4 16.2l4.7-3.1M6.1 7.6l4.4 3.6" strokeOpacity="0.88" />
        <circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
];

export interface AgentModePickerSheetProps {
  activeMode: AgentMode;
  onSelect: (mode: AgentMode) => void;
}

export function AgentModePickerSheet({
  activeMode,
  onSelect,
}: AgentModePickerSheetProps) {
  const theme = useInkStreamTheme();
  const current = PICKER_MODES.find((m) => m.id === activeMode) ?? PICKER_MODES[0];

  const sheetVars = {
    "--active-hi": theme === "night" ? current.hi : current.accent,
  } as CSSProperties;

  return (
    <section
      role="menu"
      aria-label="اختار وضع التفكير"
      data-theme={theme}
      className={styles.sheet}
      style={sheetVars}
    >
      <span className={styles.sheetRim} aria-hidden="true" />
      <div className={styles.sheetHandle} aria-hidden="true" />
      <div className={styles.sheetHead}>
        <span className={styles.sheetTitle}>اختار وضع التفكير</span>
        <span className={styles.sheetHint}>6 أوضاع</span>
      </div>
      <div className={styles.list}>
        {PICKER_MODES.map((m) => {
          const isActive = m.id === activeMode;
          const rowVars = {
            "--c": m.accent,
            "--c-soft": `rgba(${m.rgb}, 0.13)`,
            "--g": m.grad,
            "--gl": m.glow,
          } as CSSProperties;
          return (
            <button
              key={m.id}
              type="button"
              role="menuitemradio"
              aria-checked={isActive}
              data-id={m.id}
              data-agent-mode={m.id}
              onClick={() => onSelect(m.id)}
              className={isActive ? `${styles.mRow} ${styles.mRowActive}` : styles.mRow}
              style={rowVars}
            >
              <span className={styles.rOrb}>{m.icon}</span>
              <span className={styles.rTxt}>
                <span className={styles.rName}>{m.name}</span>
                <span className={styles.rDesc}>{m.desc}</span>
              </span>
              <span className={styles.rCheck} aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
