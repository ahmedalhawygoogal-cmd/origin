"use client";

import { RotateCw, WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <div
      dir="rtl"
      className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-x-hidden bg-[#070605] px-6 py-[max(2rem,env(safe-area-inset-top))] text-[#f6efe2]"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 68% 55% at 50% 38%, rgba(217, 178, 119, 0.13) 0%, rgba(184, 140, 74, 0.045) 42%, transparent 74%)",
      }}
    >
      <style>{`
        .offline-fade-up {
          animation: offlineFadeUp 650ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .offline-delay-1 { animation-delay: 90ms; }
        .offline-delay-2 { animation-delay: 140ms; }
        .offline-delay-3 { animation-delay: 180ms; }
        .offline-delay-4 { animation-delay: 210ms; }
        .offline-delay-5 { animation-delay: 250ms; }
        .offline-logo-breath {
          animation: offlineLogoBreath 5.6s ease-in-out infinite;
        }
        .offline-icon-float {
          animation: offlineFadeUp 650ms cubic-bezier(0.22, 1, 0.36, 1) 90ms both,
            offlineIconFloat 4.4s ease-in-out 700ms infinite;
        }
        .offline-emblem {
          mix-blend-mode: lighten;
          -webkit-mask-image: radial-gradient(circle, #000 56%, transparent 98%);
          mask-image: radial-gradient(circle, #000 56%, transparent 98%);
        }
        @keyframes offlineFadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes offlineLogoBreath {
          0%, 100% { opacity: 0.62; transform: scale(0.94); }
          50% { opacity: 1; transform: scale(1.07); }
        }
        @keyframes offlineIconFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .offline-fade-up,
          .offline-logo-breath,
          .offline-icon-float {
            animation: none !important;
          }
        }
      `}</style>

      <main
        role="main"
        aria-live="polite"
        className="relative z-10 flex w-full max-w-[380px] flex-col items-center text-center"
      >
        <div
          aria-hidden="true"
          className="offline-fade-up relative mb-7 grid h-[148px] w-[148px] place-items-center"
        >
          <div
            className="offline-logo-breath pointer-events-none absolute -inset-6 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(226, 190, 128, 0.28) 0%, rgba(196, 152, 86, 0.09) 46%, transparent 72%)",
            }}
          />
          <div
            className="offline-logo-breath pointer-events-none absolute inset-1 rounded-full border border-[#d9b277]/20"
            style={{
              background:
                "radial-gradient(circle at 50% 35%, rgba(217, 178, 119, 0.08) 0%, transparent 70%)",
            }}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="Origin"
            width={120}
            height={120}
            draggable={false}
            className="offline-emblem relative h-[120px] w-[120px] select-none rounded-full object-contain"
          />
        </div>

        <div
          aria-hidden="true"
          className="offline-icon-float mb-4 grid h-11 w-11 place-items-center rounded-full border border-[#d9b277]/20 bg-[#d9b277]/[0.06] text-[#e8d2aa]/80"
        >
          <WifiOff className="h-5 w-5" strokeWidth={1.7} />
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

        <p className="offline-fade-up offline-delay-3 mt-2.5 max-w-[280px] text-[0.94rem] leading-[1.75] text-[#e8dcc6]/65">
          تحقق من الشبكة ثم أعد المحاولة
        </p>

        <div
          aria-hidden="true"
          className="offline-fade-up offline-delay-4 mb-7 mt-3.5 flex w-[120px] items-center justify-center gap-2.5"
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
          type="button"
          onClick={() => window.location.reload()}
          className="offline-fade-up offline-delay-5 inline-flex h-12 min-w-[196px] items-center justify-center gap-2 rounded-full border border-[#f7e0b2]/45 px-7 text-[0.95rem] font-bold text-[#140f09] outline-none transition-all duration-150 [-webkit-tap-highlight-color:transparent] hover:brightness-105 focus:outline-none focus-visible:outline-none active:scale-[0.96]"
          style={{
            backgroundImage: "linear-gradient(180deg, #edd3a4 0%, #c89f5c 100%)",
            boxShadow:
              "inset 0 1px 1px rgba(255, 249, 234, 0.72), 0 10px 30px -12px rgba(217, 178, 119, 0.52)",
          }}
        >
          <RotateCw className="h-4 w-4 shrink-0" strokeWidth={2} />
          <span>إعادة المحاولة</span>
        </button>
      </main>
    </div>
  );
}
