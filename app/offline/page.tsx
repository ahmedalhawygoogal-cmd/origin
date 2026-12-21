"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCw, WifiOff } from "lucide-react";

const PARTICLES = [
  { left: "8%", size: 2, dur: "14s", delay: "-2s", driftX: "28px", alpha: 0.32 },
  { left: "16%", size: 3, dur: "18s", delay: "-9s", driftX: "-18px", alpha: 0.22 },
  { left: "24%", size: 1.8, dur: "13s", delay: "-5s", driftX: "22px", alpha: 0.38 },
  { left: "33%", size: 2.5, dur: "16s", delay: "-12s", driftX: "-24px", alpha: 0.25 },
  { left: "41%", size: 1.6, dur: "12s", delay: "-1s", driftX: "16px", alpha: 0.42 },
  { left: "50%", size: 2.2, dur: "17s", delay: "-7s", driftX: "-20px", alpha: 0.28 },
  { left: "58%", size: 3, dur: "19s", delay: "-14s", driftX: "30px", alpha: 0.2 },
  { left: "66%", size: 1.8, dur: "11s", delay: "-4s", driftX: "-14px", alpha: 0.36 },
  { left: "75%", size: 2.4, dur: "15s", delay: "-10s", driftX: "20px", alpha: 0.3 },
  { left: "83%", size: 1.6, dur: "13.5s", delay: "-6s", driftX: "-22px", alpha: 0.38 },
  { left: "90%", size: 2.6, dur: "17.5s", delay: "-13s", driftX: "-16px", alpha: 0.24 },
  { left: "46%", size: 2, dur: "14.5s", delay: "-3s", driftX: "34px", alpha: 0.3 },
] as const;

interface RippleItem {
  id: number;
  x: number;
  y: number;
}

export default function OfflinePage() {
  const [checking, setChecking] = useState(false);
  const [ambientPaused, setAmbientPaused] = useState(false);
  const [bgRipples, setBgRipples] = useState<RippleItem[]>([]);
  const [btnRipples, setBtnRipples] = useState<RippleItem[]>([]);
  const btnRef = useRef<HTMLButtonElement>(null);
  const rippleIdRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  // Freeze the looping gold atoms/orbits/radar while the tab is hidden.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const syncVisibility = () =>
      setAmbientPaused(document.visibilityState === "hidden");
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const prefersReduced = () =>
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const handleBackgroundPointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (prefersReduced()) return;
    if (btnRef.current?.contains(event.target as Node)) return;
    const id = ++rippleIdRef.current;
    const item = { id, x: event.clientX, y: event.clientY };
    setBgRipples((prev) => [...prev.slice(-6), item]);
    schedule(() => {
      setBgRipples((prev) => prev.filter((r) => r.id !== id));
    }, 920);
  };

  const handleRetry = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (checking) return;

    if (!prefersReduced() && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const id = ++rippleIdRef.current;
      const x = (event.clientX || rect.left + rect.width / 2) - rect.left;
      const y = (event.clientY || rect.top + rect.height / 2) - rect.top;
      setBtnRipples((prev) => [...prev.slice(-3), { id, x, y }]);
      schedule(() => {
        setBtnRipples((prev) => prev.filter((r) => r.id !== id));
      }, 680);
    }

    setChecking(true);

    // Safety reset so the button never stays stuck if the page does not unload.
    schedule(() => {
      setChecking(false);
    }, 3600);

    schedule(() => {
      window.location.reload();
    }, 1200);
  };

  return (
    <div
      dir="rtl"
      data-ambient-paused={ambientPaused ? "true" : undefined}
      onPointerDown={handleBackgroundPointerDown}
      className="relative flex min-h-dvh w-full cursor-pointer select-none flex-col items-center justify-center overflow-hidden bg-[#070605] px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.75rem,env(safe-area-inset-top))] text-[#f6efe2] [-webkit-tap-highlight-color:transparent]"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 70% 56% at 50% 38%, rgba(217, 178, 119, 0.14) 0%, rgba(184, 140, 74, 0.045) 42%, transparent 75%)",
      }}
    >
      <style>{`
        .offline-particle {
          position: absolute;
          bottom: -16px;
          border-radius: 999px;
          background: radial-gradient(circle, rgba(255, 240, 204, 0.95) 0%, rgba(217, 178, 119, 0.35) 55%, transparent 100%);
          opacity: 0;
          will-change: transform, opacity;
          animation: offlineParticleDrift var(--dur) linear var(--delay) infinite;
        }
        .offline-touch-ripple {
          position: fixed;
          width: 112px;
          height: 112px;
          border-radius: 999px;
          border: 1px solid rgba(232, 198, 138, 0.5);
          background: radial-gradient(circle, rgba(217, 178, 119, 0.16) 0%, rgba(217, 178, 119, 0.04) 48%, transparent 72%);
          pointer-events: none;
          will-change: transform, opacity;
          animation: offlineTouchRipple 860ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .offline-fade-up {
          animation: offlineFadeUp 650ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .offline-delay-1 { animation-delay: 90ms; }
        .offline-delay-2 { animation-delay: 140ms; }
        .offline-delay-3 { animation-delay: 180ms; }
        .offline-delay-4 { animation-delay: 210ms; }
        .offline-delay-5 { animation-delay: 250ms; }
        .offline-logo-breath {
          will-change: transform, opacity;
          animation: offlineLogoBreath 5.6s ease-in-out infinite;
        }
        .offline-orbit-cw {
          will-change: transform;
          animation: offlineOrbitCW 26s linear infinite;
        }
        .offline-orbit-ccw {
          will-change: transform;
          animation: offlineOrbitCCW 19s linear infinite;
        }
        .offline-radar {
          opacity: 0;
          will-change: transform, opacity;
          animation: offlineRadar 3.6s cubic-bezier(0.16, 1, 0.3, 1) infinite;
        }
        .offline-radar-delay {
          animation-delay: 1.8s;
        }
        .offline-icon-float {
          will-change: transform;
          animation: offlineIconFloat 4.4s ease-in-out infinite;
        }
        .offline-emblem-frame {
          box-shadow:
            0 0 0 1px rgba(10, 8, 6, 0.72),
            0 18px 44px -14px rgba(0, 0, 0, 0.88),
            0 0 38px -8px rgba(217, 178, 119, 0.36);
        }
        .offline-emblem-frame::after {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: 9999px;
          border: 1px solid rgba(255, 244, 214, 0.42);
          box-shadow:
            inset 0 0 0 3px rgba(24, 17, 10, 0.14),
            inset 0 10px 22px -12px rgba(255, 248, 228, 0.45),
            inset 0 -10px 20px -12px rgba(32, 22, 10, 0.35);
          pointer-events: none;
        }
        .offline-retry-btn::before {
          content: "";
          position: absolute;
          inset: -20% auto -20% 0;
          width: 44%;
          background: linear-gradient(90deg, transparent 0%, rgba(255, 250, 236, 0.48) 50%, transparent 100%);
          transform: translateX(-160%) skewX(-20deg);
          pointer-events: none;
          will-change: transform;
          animation: offlineBtnShimmer 4.4s cubic-bezier(0.4, 0, 0.2, 1) 1.1s infinite;
        }
        .offline-retry-btn.is-checking::before {
          animation: none;
          opacity: 0;
        }
        .offline-btn-ripple {
          position: absolute;
          width: 84px;
          height: 84px;
          border-radius: 999px;
          background: radial-gradient(circle, rgba(255, 248, 228, 0.68) 0%, rgba(255, 248, 228, 0.14) 55%, transparent 74%);
          pointer-events: none;
          transform: translate(-50%, -50%) scale(0);
          will-change: transform, opacity;
          animation: offlineBtnRipple 620ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .offline-spin {
          animation: offlineIconSpin 760ms linear infinite;
        }
        @keyframes offlineFadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes offlineLogoBreath {
          0%, 100% { opacity: 0.6; transform: scale(0.94); }
          50% { opacity: 1; transform: scale(1.08); }
        }
        @keyframes offlineOrbitCW {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes offlineOrbitCCW {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes offlineRadar {
          0% { opacity: 0.48; transform: scale(0.92); }
          75% { opacity: 0.08; }
          100% { opacity: 0; transform: scale(2.25); }
        }
        @keyframes offlineIconFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
        @keyframes offlineParticleDrift {
          0% { opacity: 0; transform: translate3d(0, 0, 0) scale(0.8); }
          15% { opacity: var(--alpha); }
          85% { opacity: var(--alpha); }
          100% { opacity: 0; transform: translate3d(var(--drift-x), -108vh, 0) scale(1.1); }
        }
        @keyframes offlineBtnShimmer {
          0%, 56% { transform: translateX(-160%) skewX(-20deg); }
          100% { transform: translateX(320%) skewX(-20deg); }
        }
        @keyframes offlineBtnRipple {
          from { opacity: 0.72; transform: translate(-50%, -50%) scale(0); }
          to { opacity: 0; transform: translate(-50%, -50%) scale(3); }
        }
        @keyframes offlineTouchRipple {
          from { opacity: 0.62; transform: translate(-50%, -50%) scale(0.22); }
          to { opacity: 0; transform: translate(-50%, -50%) scale(2.35); }
        }
        @keyframes offlineIconSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        [data-ambient-paused="true"] .offline-particle,
        [data-ambient-paused="true"] .offline-logo-breath,
        [data-ambient-paused="true"] .offline-orbit-cw,
        [data-ambient-paused="true"] .offline-orbit-ccw,
        [data-ambient-paused="true"] .offline-radar,
        [data-ambient-paused="true"] .offline-icon-float,
        [data-ambient-paused="true"] .offline-retry-btn::before {
          animation-play-state: paused !important;
        }
        /* Phones keep the exact same static scene (gold glow, static orbits)
           without continuous full-screen loops, so the screen stays cool. */
        @media (pointer: coarse), (max-width: 767px) {
          .offline-particles-layer {
            display: none;
          }
          .offline-logo-breath,
          .offline-orbit-cw,
          .offline-orbit-ccw,
          .offline-radar,
          .offline-icon-float,
          .offline-retry-btn::before {
            animation: none !important;
            will-change: auto;
          }
          .offline-logo-breath {
            opacity: 0.82;
            transform: none;
          }
          .offline-radar {
            display: none;
          }
          .offline-retry-btn::before {
            opacity: 0;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .offline-particle,
          .offline-touch-ripple,
          .offline-radar,
          .offline-orbit-cw,
          .offline-orbit-ccw,
          .offline-logo-breath,
          .offline-icon-float,
          .offline-fade-up,
          .offline-retry-btn::before,
          .offline-btn-ripple,
          .offline-spin {
            animation: none !important;
            transition: none !important;
          }
          .offline-particles-layer,
          .offline-radar {
            display: none;
          }
        }
      `}</style>

      {/* Ambient drifting warm-gold particles */}
      <div
        aria-hidden="true"
        className="offline-particles-layer pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {PARTICLES.map((p, index) => (
          <span
            key={index}
            className="offline-particle"
            style={
              {
                left: p.left,
                width: `${p.size}px`,
                height: `${p.size}px`,
                "--dur": p.dur,
                "--delay": p.delay,
                "--drift-x": p.driftX,
                "--alpha": p.alpha,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Interactive background touch ripples */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] overflow-hidden"
      >
        {bgRipples.map((r) => (
          <span
            key={r.id}
            className="offline-touch-ripple"
            style={{ left: `${r.x}px`, top: `${r.y}px` }}
          />
        ))}
      </div>

      <main
        role="main"
        aria-live="polite"
        className="relative z-10 flex w-full max-w-[380px] cursor-default flex-col items-center text-center"
      >
        {/* Origin emblem framed by dual opposite-rotating gold orbital rings */}
        <div
          aria-hidden="true"
          className="offline-fade-up relative mb-6 grid h-[184px] w-[184px] place-items-center"
        >
          <div
            className="offline-logo-breath pointer-events-none absolute -inset-6 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(226, 190, 128, 0.28) 0%, rgba(196, 152, 86, 0.09) 46%, transparent 72%)",
            }}
          />

          <svg
            className="offline-orbit-cw pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 184 184"
            fill="none"
          >
            <circle
              cx="92"
              cy="92"
              r="88"
              stroke="rgba(226, 194, 139, 0.28)"
              strokeWidth="1"
              strokeDasharray="46 20 8 22 72 24"
              strokeLinecap="round"
            />
            <circle cx="92" cy="4" r="1.8" fill="rgba(248, 224, 174, 0.72)" />
          </svg>

          <svg
            className="offline-orbit-ccw pointer-events-none absolute inset-[14px] h-[calc(100%-28px)] w-[calc(100%-28px)]"
            viewBox="0 0 156 156"
            fill="none"
          >
            <circle
              cx="78"
              cy="78"
              r="75"
              stroke="rgba(217, 178, 119, 0.16)"
              strokeWidth="1"
            />
            <circle
              cx="78"
              cy="78"
              r="75"
              stroke="rgba(245, 223, 178, 0.52)"
              strokeWidth="1.2"
              strokeDasharray="30 205"
              strokeLinecap="round"
            />
          </svg>

          <div className="offline-emblem-frame relative h-[128px] w-[128px] overflow-hidden rounded-full border border-[#ebc88a]/60 bg-[#f6e7c9]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/aistudio/origin-emblem-256.webp"
              alt="Origin"
              width={128}
              height={128}
              decoding="async"
              draggable={false}
              className="block h-full w-full select-none rounded-full object-cover object-center"
            />
          </div>
        </div>

        {/* Offline icon with expanding calm radar pulse rings */}
        <div
          aria-hidden="true"
          className="offline-fade-up offline-delay-1 relative mb-4 grid h-[50px] w-[50px] place-items-center"
        >
          <span className="offline-radar pointer-events-none absolute inset-1 rounded-full border border-[#e2c28b]/40" />
          <span className="offline-radar offline-radar-delay pointer-events-none absolute inset-1 rounded-full border border-[#e2c28b]/40" />
          <div className="offline-icon-float relative grid h-11 w-11 place-items-center rounded-full border border-[#d9b277]/30 bg-[#d9b277]/[0.08] text-[#eedab4]/90">
            <WifiOff className="h-5 w-5" strokeWidth={1.7} />
          </div>
        </div>

        <h1
          className="offline-fade-up offline-delay-2 m-0 bg-clip-text text-[clamp(1.375rem,4.8vw,1.7rem)] font-bold leading-[1.4] tracking-tight text-transparent"
          style={{
            backgroundImage:
              "linear-gradient(180deg, #fff5e1 0%, #e1bd82 65%, #be9452 100%)",
          }}
        >
          لا يوجد اتصال بالإنترنت
        </h1>

        <p className="offline-fade-up offline-delay-3 mt-2 max-w-[280px] text-[0.94rem] leading-[1.72] text-[#e8dcc6]/65">
          تحقق من الشبكة ثم أعد المحاولة
        </p>

        <div
          aria-hidden="true"
          className="offline-fade-up offline-delay-4 mb-6 mt-4 flex w-[124px] items-center justify-center gap-2.5"
        >
          <span
            className="h-px flex-1"
            style={{
              background:
                "linear-gradient(90deg, transparent, rgba(217, 178, 119, 0.42), transparent)",
            }}
          />
          <span className="h-[5px] w-[5px] rotate-45 border border-[#d9b277]/50" />
          <span
            className="h-px flex-1"
            style={{
              background:
                "linear-gradient(90deg, transparent, rgba(217, 178, 119, 0.42), transparent)",
            }}
          />
        </div>

        <button
          ref={btnRef}
          type="button"
          disabled={checking}
          aria-busy={checking}
          onClick={handleRetry}
          className={
            "offline-retry-btn offline-fade-up offline-delay-5 relative inline-flex h-[50px] min-w-[204px] items-center justify-center gap-2 overflow-hidden rounded-full border border-[#f7e0b2]/50 px-7 text-[0.95rem] font-bold text-[#140f09] outline-none transition-all duration-150 [-webkit-tap-highlight-color:transparent] focus:outline-none focus-visible:outline-none " +
            (checking
              ? "is-checking cursor-wait"
              : "cursor-pointer hover:brightness-105 active:scale-[0.95]")
          }
          style={{
            backgroundImage: "linear-gradient(180deg, #edd3a4 0%, #c89f5c 100%)",
            boxShadow: checking
              ? "inset 0 1px 1px rgba(255, 249, 234, 0.65), 0 0 32px rgba(217, 178, 119, 0.46)"
              : "inset 0 1px 1px rgba(255, 249, 234, 0.78), 0 10px 30px -12px rgba(217, 178, 119, 0.54)",
          }}
        >
          {btnRipples.map((r) => (
            <span
              key={r.id}
              aria-hidden="true"
              className="offline-btn-ripple"
              style={{ left: `${r.x}px`, top: `${r.y}px` }}
            />
          ))}
          <span className="relative z-10 inline-flex items-center gap-2">
            <RotateCw
              className={"h-4 w-4 shrink-0 " + (checking ? "offline-spin" : "")}
              strokeWidth={2}
            />
            <span>{checking ? "جاري التحقق..." : "إعادة المحاولة"}</span>
          </span>
        </button>
      </main>
    </div>
  );
}
