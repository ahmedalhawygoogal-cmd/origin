"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Download,
  ImageIcon,
  MessagesSquare,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { Brand } from "@/components/brand";

type GuideTab = "bible" | "roleplay" | "visual";

interface TabSummary {
  id: GuideTab;
  label: string;
  icon: typeof BookOpen;
  summary: string;
  steps: string[];
}

const TABS: TabSummary[] = [
  {
    id: "bible",
    label: "الكتاب المقدس",
    icon: BookOpen,
    summary:
      "مرجعك الدائم الذي يحفظ قوانين عالمك وصفات شخصياتك في مكان واحد. يقرأه الاستوديو مع كل مشهد كي لا يتناقض أي تفصيل مع عالمك.",
    steps: ["خطوة ١", "خطوة ٢", "خطوة ٣"],
  },
  {
    id: "roleplay",
    label: "عِش المشهد",
    icon: MessagesSquare,
    summary:
      "تدخل داخل المشهد لتتقمّص بطلك وتجرّب المواجهة حيّةً قبل كتابتها. أنت تتحكم بـ Avatar فقط، بينما يدير الذكاء الاصطناعي العالم وينطق بلسان Victor.",
    steps: ["خطوة ١", "خطوة ٢", "خطوة ٣"],
  },
  {
    id: "visual",
    label: "ارسم المشهد",
    icon: ImageIcon,
    summary:
      "يحوّل مشهدك المكتوب إلى لوحة مانجا بنفس الهوية البصرية لعالمك. ثم تضع فوقها فقاعات حوار عربية واضحة وتحفظها كصورة جاهزة.",
    steps: ["خطوة ١", "خطوة ٢", "خطوة ٣"],
  },
];

function parseTab(value: string | null): GuideTab {
  if (value === "roleplay") return "roleplay";
  if (value === "visual" || value === "draw") return "visual";
  return "bible";
}

function MangaCliffIllustration({
  showBubbles,
}: {
  showBubbles: boolean;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-ink bg-[#12131a] shadow-[3px_4px_0_var(--ink)]">
      {/* Crisp dramatic SVG manga panel: moonlit cliff, stormy waves, speed lines, Victor & Avatar */}
      <svg
        viewBox="0 0 800 440"
        className="block h-auto w-full"
        role="img"
        aria-label="لوحة مانجا لمواجهة على الصخرة المنعزلة ليلاً"
      >
        <defs>
          <linearGradient id="mangaNight" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0d1018" />
            <stop offset="55%" stopColor="#1b2234" />
            <stop offset="100%" stopColor="#0c0d12" />
          </linearGradient>
          <radialGradient id="moonGlow" cx="50%" cy="32%" r="42%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.45" />
            <stop offset="45%" stopColor="#94a3b8" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#0d1018" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Night sky */}
        <rect width="800" height="440" fill="url(#mangaNight)" />
        <rect width="800" height="440" fill="url(#moonGlow)" />

        {/* Manga radial speed lines */}
        <g stroke="#e2e8f0" strokeOpacity="0.16" strokeWidth="1.5">
          <line x1="400" y1="180" x2="0" y2="20" />
          <line x1="400" y1="180" x2="0" y2="110" />
          <line x1="400" y1="180" x2="0" y2="220" />
          <line x1="400" y1="180" x2="800" y2="20" />
          <line x1="400" y1="180" x2="800" y2="120" />
          <line x1="400" y1="180" x2="800" y2="230" />
          <line x1="400" y1="180" x2="180" y2="0" />
          <line x1="400" y1="180" x2="620" y2="0" />
          <line x1="400" y1="180" x2="90" y2="0" />
          <line x1="400" y1="180" x2="710" y2="0" />
        </g>

        {/* Full Moon */}
        <circle cx="400" cy="126" r="56" fill="#fef9e7" opacity="0.92" />
        <circle cx="416" cy="116" r="14" fill="#e2e8f0" opacity="0.28" />
        <circle cx="382" cy="142" r="9" fill="#e2e8f0" opacity="0.22" />

        {/* Stormy Sea & Horizon */}
        <path
          d="M0 305 Q120 288 240 305 T480 305 T720 305 T800 302 L800 440 L0 440 Z"
          fill="#090c14"
        />
        <path
          d="M0 330 Q100 318 200 330 T400 328 T600 332 T800 326"
          fill="none"
          stroke="#94a3b8"
          strokeOpacity="0.28"
          strokeWidth="2"
        />
        <path
          d="M20 356 Q160 345 300 358 T620 354 T800 360"
          fill="none"
          stroke="#64748b"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />

        {/* Isolated Cliff Silhouette */}
        <path
          d="M80 440 L145 312 L255 288 L545 288 L645 318 L720 440 Z"
          fill="#111217"
          stroke="#cbd5e1"
          strokeOpacity="0.25"
          strokeWidth="2"
        />
        {/* Cliff cracks */}
        <path
          d="M240 289 L255 325 L235 358 M520 289 L505 332 L525 370"
          fill="none"
          stroke="#94a3b8"
          strokeOpacity="0.24"
          strokeWidth="2"
        />

        {/* Left silhouette: Avatar (with lightning & water spark) */}
        <g transform="translate(215, 198)">
          {/* Cape & body */}
          <path
            d="M24 22 L42 22 L52 92 L12 92 Z"
            fill="#07080c"
            stroke="#e2e8f0"
            strokeOpacity="0.4"
            strokeWidth="1.5"
          />
          <circle cx="33" cy="13" r="10" fill="#07080c" stroke="#e2e8f0" strokeOpacity="0.45" strokeWidth="1.5" />
          {/* Raised arm + lightning spark */}
          <path d="M40 34 L68 18" stroke="#07080c" strokeWidth="6" strokeLinecap="round" />
          <path
            d="M70 16 L84 4 L77 18 L92 14 L74 28"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="74" cy="18" r="10" fill="#38bdf8" opacity="0.28" />
        </g>

        {/* Right silhouette: Victor (with dark shadow tendrils) */}
        <g transform="translate(510, 192)">
          {/* Shadow tendrils */}
          <path
            d="M40 50 Q76 30 92 6 M42 64 Q85 58 106 38 M18 52 Q-12 36 -24 18"
            fill="none"
            stroke="#020305"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M16 26 L44 26 L56 98 L6 98 Z"
            fill="#050609"
            stroke="#94a3b8"
            strokeOpacity="0.32"
            strokeWidth="1.5"
          />
          <circle cx="30" cy="14" r="10.5" fill="#050609" stroke="#94a3b8" strokeOpacity="0.4" strokeWidth="1.5" />
        </g>

        {/* Rain streaks */}
        <g stroke="#cbd5e1" strokeOpacity="0.18" strokeWidth="1">
          <line x1="120" y1="30" x2="105" y2="85" />
          <line x1="280" y1="55" x2="265" y2="115" />
          <line x1="560" y1="40" x2="545" y2="95" />
          <line x1="680" y1="75" x2="665" y2="130" />
          <line x1="450" y1="210" x2="435" y2="260" />
        </g>
      </svg>

      {/* Overlaid interactive Arabic speech bubbles */}
      {showBubbles ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
          {/* Victor bubble top-right */}
          <div className="ms-auto max-w-[78%] rounded-2xl border-2 border-ink bg-surface/95 px-3 py-2 text-right shadow-[2px_3px_0_var(--ink)] sm:max-w-[60%]">
            <span className="brand-latin block text-[10px] font-black text-accent">
              Victor
            </span>
            <p className="text-[11.5px] font-bold leading-snug text-ink sm:text-[12.5px]">
              كفّ عن الاختباء خلف القناع! الليلة ستدفع ثمن وقوفك في طريقي.
            </p>
          </div>

          {/* Avatar bubble bottom-left */}
          <div className="me-auto max-w-[78%] rounded-2xl border-2 border-ink bg-surface/95 px-3 py-2 text-right shadow-[2px_3px_0_var(--ink)] sm:max-w-[60%]">
            <span className="brand-latin block text-[10px] font-black text-accent">
              Avatar
            </span>
            <p className="text-[11.5px] font-bold leading-snug text-ink sm:text-[12.5px]">
              تقدّم خطوة أخرى إذن... ولنرَ إن كانت ظلالك تصمد أمام العناصر الثمانية.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function GuideContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = parseTab(searchParams.get("tab"));
  const [stepIndex, setStepIndex] = useState(0);

  // Interactive states for each tab's demos
  const [contradictionTested, setContradictionTested] = useState(false);
  const [proposalAction, setProposalAction] = useState<"pending" | "accepted" | "ignored">("pending");
  const [roleplaySent, setRoleplaySent] = useState(false);
  const [bubblesFilled, setBubblesFilled] = useState(true);

  const tabMeta = TABS.find((item) => item.id === activeTab) ?? TABS[0];

  function switchTab(next: GuideTab) {
    setStepIndex(0);
    router.replace(`/guide?tab=${next}`, { scroll: false });
  }

  return (
    <div className="min-h-dvh bg-paper text-ink" dir="rtl">
      <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-2 px-4 sm:px-5">
          <Link href="/" aria-label="Origin">
            <Brand withTagline={false} />
          </Link>

          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/20 bg-surface px-3.5 text-[12px] font-bold text-ink transition-colors hover:border-ink/40"
          >
            <span>رجوع</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-5 sm:pt-9">
        {/* 3 Clean Tabs synced with ?tab= */}
        <div
          role="tablist"
          aria-label="مسارات الاستوديو"
          className="pill-group"
        >
          {TABS.map((item) => {
            const Icon = item.icon;
            const selected = item.id === activeTab;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => switchTab(item.id)}
                className={
                  "pill-item inline-flex items-center justify-center gap-1.5 py-2.5 " +
                  (selected ? "bg-accent text-accent-fg" : "")
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Clear 2-sentence plain-Arabic summary */}
        <section className="animate-fade-up mt-5 rounded-2xl border border-ink/12 bg-surface p-4 sm:p-5">
          <h1 className="font-manga text-[23px] leading-tight text-ink sm:text-[26px]">
            {tabMeta.label}
          </h1>
          <p className="mt-1.5 text-[13.5px] leading-[1.9] text-ink-soft">
            {tabMeta.summary}
          </p>
        </section>

        {/* Interactive 3-Step Stepper */}
        <section className="mt-5">
          {/* Stepper Pills */}
          <div className="grid grid-cols-3 gap-2">
            {tabMeta.steps.map((label, idx) => {
              const isCurrent = stepIndex === idx;
              const isDone = stepIndex > idx;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={
                    "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-[12.5px] font-bold transition-colors " +
                    (isCurrent
                      ? "border-accent bg-accent text-accent-fg"
                      : isDone
                        ? "border-accent/45 bg-accent/10 text-accent"
                        : "border-ink/15 bg-surface text-muted hover:border-ink/35 hover:text-ink")
                  }
                >
                  {isDone ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Focused Active Step Card */}
          <div className="manga-panel animate-fade-up mt-3.5 p-4 sm:p-6">
            {/* TAB 1: الكتاب المقدس */}
            {activeTab === "bible" && stepIndex === 0 ? (
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-lg bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-fg">
                    خطوة ١ · قانون العالم
                  </span>
                  <h2 className="mt-2 font-manga text-[20px] text-ink">
                    اكتب القاعدة الأساسية التي تحكم عالمك
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">
                    بدل تشتّت الملاحظات، ضع القانون هنا مرة واحدة ليحترمه كل مشهد لاحق.
                  </p>
                </div>

                <div className="rounded-xl border border-accent/40 bg-paper p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-accent">
                      بطاقة قانون العالم
                    </span>
                    <ShieldCheck className="h-4 w-4 text-accent" />
                  </div>
                  <p className="mt-2 text-[14px] font-bold leading-relaxed text-ink">
                    «لا يوجد سحر في العالم — القوة تعتمد على العناصر الطبيعية الثمانية فقط»
                  </p>
                </div>
              </div>
            ) : null}

            {activeTab === "bible" && stepIndex === 1 ? (
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-lg bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-fg">
                    خطوة ٢ · بطاقة الشخصية
                  </span>
                  <h2 className="mt-2 font-manga text-[20px] text-ink">
                    ثبّت شخصية البطل وأسلوب صوته
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">
                    هكذا يتذكّر الاستوديو شكل بطلك وهدوءه في الحوار والرسم معًا.
                  </p>
                </div>

                <div className="rounded-xl border border-ink/15 bg-paper p-4">
                  <div className="flex items-center justify-between border-b border-ink/10 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-accent-fg">
                        <UserRound className="h-4 w-4" />
                      </span>
                      <span className="brand-latin text-[16px] font-black text-ink">
                        Avatar
                      </span>
                    </div>
                    <span className="rounded-full bg-accent/12 px-2.5 py-0.5 text-[11px] font-bold text-accent">
                      البطل
                    </span>
                  </div>
                  <p className="mt-3 text-[13.5px] font-medium leading-relaxed text-ink">
                    هادئ، يتحكم بالعناصر الثمانية، يرتدي قناعاً أسود
                  </p>
                  <p className="mt-2 text-[12px] text-muted">
                    أسلوب الكلام: جمل قصيرة وحاسمة، ولا يتراجع أمام تهديدات Victor.
                  </p>
                </div>
              </div>
            ) : null}

            {activeTab === "bible" && stepIndex === 2 ? (
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-lg bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-fg">
                    خطوة ٣ · حماية الاتساق
                  </span>
                  <h2 className="mt-2 font-manga text-[20px] text-ink">
                    اختبر كشف التناقض والتحديث المقترح
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">
                    ماذا يحدث لو كتبنا سطرًا يخالف قانون العالم ويذكر كلمة «سحر»؟ جرّب الآن:
                  </p>
                </div>

                <div className="rounded-xl border border-ink/15 bg-paper p-3.5">
                  <p className="text-[11px] font-bold text-muted">مسودة مشهد:</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink">
                    «رفع <span className="brand-latin font-bold">Victor</span> يده وأطلق{" "}
                    <span className="underline decoration-danger decoration-wavy underline-offset-4">
                      تعويذة سحرية
                    </span>{" "}
                    مظلمة نحو الصخرة!»
                  </p>
                </div>

                {!contradictionTested ? (
                  <button
                    type="button"
                    onClick={() => {
                      setContradictionTested(true);
                      setProposalAction("pending");
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[12.5px] font-bold text-accent-fg transition-opacity hover:opacity-90"
                  >
                    <AlertTriangle className="h-4 w-4" />
                    <span>اختبر التناقض</span>
                  </button>
                ) : (
                  <div className="animate-fade-up rounded-xl border border-accent/45 bg-paper-2/75 p-4">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-bold text-ink">
                          تنبيه اتساق: «تعويذة سحرية» تخالف قانون العالم
                        </p>
                        <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                          التعديل المقترح: استبدالها بـ «موجة ظلال طبيعية كثيفة» للحفاظ
                          على قاعدة العناصر الثمانية.
                        </p>

                        {proposalAction === "pending" ? (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setProposalAction("accepted")}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-bold text-accent-fg"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>اعتماد</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setProposalAction("ignored")}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-ink/20 bg-surface px-3 py-1.5 text-[12px] font-bold text-muted hover:text-ink"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>تجاهل</span>
                            </button>
                          </div>
                        ) : (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink/12 bg-surface px-3 py-2 text-[12px]">
                            <span className="font-bold text-accent">
                              {proposalAction === "accepted"
                                ? "تم اعتماد التعديل وبقي العالم متسقًا."
                                : "تم تجاهل الاقتراح مع بقاء مسودتك كما هي."}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setContradictionTested(false);
                                setProposalAction("pending");
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-muted hover:text-ink"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>إعادة</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {/* TAB 2: عِش المشهد */}
            {activeTab === "roleplay" && stepIndex === 0 ? (
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-lg bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-fg">
                    خطوة ١ · تقسيم الأدوار
                  </span>
                  <h2 className="mt-2 font-manga text-[20px] text-ink">
                    أنت تقود البطل، والمشرف يقود بقية العالم
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">
                    أنت تتحكم في <span className="brand-latin font-bold">Avatar</span>{" "}
                    فقط؛ ولا يتكلم النظام أبدًا نيابة عنك، بل يصف البيئة ويرد بصوت{" "}
                    <span className="brand-latin font-bold">Victor</span>.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-accent/40 bg-accent/10 p-3.5">
                    <span className="text-[11px] font-bold text-accent">دورك أنت</span>
                    <p className="mt-1 text-[13px] font-bold text-ink">
                      التحكم الكامل في Avatar
                    </p>
                    <p className="mt-1 text-[12px] text-muted">
                      تختار حركته وردة فعله وكلماته في كل جولة.
                    </p>
                  </div>
                  <div className="rounded-xl border border-ink/15 bg-paper p-3.5">
                    <span className="text-[11px] font-bold text-muted">دور الاستوديو</span>
                    <p className="mt-1 text-[13px] font-bold text-ink">
                      المشرف + صوت Victor
                    </p>
                    <p className="mt-1 text-[12px] text-muted">
                      يصف الأجواء ويحرّك الخصوم وفق الكتاب المقدس.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === "roleplay" && stepIndex === 1 ? (
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-lg bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-fg">
                    خطوة ٢ · تجربة المواجهة حيّةً
                  </span>
                  <h2 className="mt-2 font-manga text-[20px] text-ink">
                    أرسل حركة لترى كيف يرد المشرف و Victor
                  </h2>
                </div>

                <div className="space-y-3 rounded-xl border border-ink/15 bg-paper p-3.5">
                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl bg-accent px-3.5 py-2.5 text-accent-fg">
                      <span className="brand-latin block text-[10px] font-bold opacity-90">
                        Avatar (أنت)
                      </span>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed">
                        أثبت قدمي على الصخرة المتشققة وأرفع يدي لتشتعل شرارة برقٍ وماء في الهواء.
                      </p>
                    </div>
                  </div>

                  {!roleplaySent ? (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => setRoleplaySent(true)}
                        className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[12.5px] font-bold text-accent-fg transition-opacity hover:opacity-90"
                      >
                        <Send className="h-3.5 w-3.5 rotate-180" />
                        <span>جرّب إرسال حركة</span>
                      </button>
                    </div>
                  ) : (
                    <div className="animate-fade-up space-y-2.5">
                      <div className="caption-box p-3">
                        <span className="block text-[10.5px] font-bold text-accent">
                          المشرف
                        </span>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">
                          يهتز الصخر تحت قدميك ويزأر الموج أسفل الجرف، فيما تلتف الظلال السوداء حول ذراعي Victor.
                        </p>
                      </div>

                      <div className="speech-bubble px-3.5 py-2.5">
                        <span className="brand-latin mb-1 inline-block rounded bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-fg">
                          Victor
                        </span>
                        <p className="text-[12.5px] leading-relaxed text-ink">
                          كفّ عن الاختباء خلف القناع! الليلة ستدفع ثمن وقوفك في طريقي.
                        </p>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setRoleplaySent(false)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-muted hover:text-ink"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>إعادة التجربة</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {activeTab === "roleplay" && stepIndex === 2 ? (
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-lg bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-fg">
                    خطوة ٣ · حفظ في الكراسة
                  </span>
                  <h2 className="mt-2 font-manga text-[20px] text-ink">
                    حوّل الجلسة إلى سطور سيناريو مرتّبة
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">
                    بضغطة على «حفظ في الكراسة»، يُنقل الحوار والسرد مباشرة إلى صفحة الكتابة المسطرة.
                  </p>
                </div>

                <div className="rounded-xl border border-ink/15 bg-paper p-4">
                  <div className="mb-3 flex items-center justify-between border-b border-ink/10 pb-2">
                    <span className="text-[11.5px] font-bold text-accent">
                      معاينة الكراسة بعد الحفظ
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-fg">
                      <Save className="h-3 w-3" />
                      <span>حفظ في الكراسة</span>
                    </span>
                  </div>
                  <div className="space-y-2 text-[12.5px] leading-[1.9] text-ink">
                    <p className="text-ink-soft">
                      يتشقق الصخر تحت قدمي Victor والظلال السوداء تلتف حول ذراعيه، بينما يرفع Avatar يده فتشتعل شرارة برقٍ وماء.
                    </p>
                    <p>
                      <strong className="brand-latin text-accent">Victor:</strong> كفّ عن الاختباء خلف القناع! الليلة ستدفع ثمن وقوفك في طريقي.
                    </p>
                    <p>
                      <strong className="brand-latin text-accent">Avatar:</strong> تقدّم خطوة أخرى إذن... ولنرَ إن كانت ظلالك تصمد أمام العناصر الثمانية.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {/* TAB 3: ارسم المشهد */}
            {activeTab === "visual" && stepIndex === 0 ? (
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-lg bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-fg">
                    خطوة ١ · لوحة المشهد
                  </span>
                  <h2 className="mt-2 font-manga text-[20px] text-ink">
                    توليد لوحة مانجا درامية بهوية عالمك
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">
                    يقرأ النظام أجواء الصخرة المنعزلة ليلاً وتفاصيل Avatar و Victor ويرسم اللوحة بلا نص مشوّه.
                  </p>
                </div>

                <MangaCliffIllustration showBubbles={false} />
              </div>
            ) : null}

            {activeTab === "visual" && stepIndex === 1 ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="inline-block rounded-lg bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-fg">
                      خطوة ٢ · فقاعات الحوار
                    </span>
                    <h2 className="mt-2 font-manga text-[20px] text-ink">
                      أضف حوار Victor و Avatar فوق اللوحة
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBubblesFilled((prev) => !prev)}
                    aria-pressed={bubblesFilled}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-[12px] font-bold text-accent-fg transition-opacity hover:opacity-90"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {bubblesFilled
                        ? "إخفاء الفقاعات للمقارنة"
                        : "تعبئة الفقاعات تلقائياً"}
                    </span>
                  </button>
                </div>

                <MangaCliffIllustration showBubbles={bubblesFilled} />
              </div>
            ) : null}

            {activeTab === "visual" && stepIndex === 2 ? (
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-lg bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-fg">
                    خطوة ٣ · التصدير النهائي
                  </span>
                  <h2 className="mt-2 font-manga text-[20px] text-ink">
                    احفظ اللوحة كاملة كصورة PNG عالية الدقة
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">
                    تُدمج الرسمة مع الفقاعات العربية الواضحة في ملف صورة جاهز للمشاركة والطباعة.
                  </p>
                </div>

                <MangaCliffIllustration showBubbles={true} />

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/40 bg-paper p-3.5">
                  <div className="text-[12px]">
                    <p className="font-bold text-ink">scene-01-cliff.png</p>
                    <p className="text-muted">جاهزة بدقة عالية مع الفقاعات العربية</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-[12px] font-bold text-accent-fg">
                    <Download className="h-3.5 w-3.5" />
                    <span>حفظ كصورة PNG</span>
                  </span>
                </div>
              </div>
            ) : null}

            {/* Stepper Next / Previous Controls */}
            <div className="mt-5 flex items-center justify-between border-t border-ink/10 pt-4">
              <button
                type="button"
                disabled={stepIndex === 0}
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink/20 bg-paper px-3.5 text-[12.5px] font-bold text-ink transition-colors hover:border-ink/40 disabled:opacity-40"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>السابق</span>
              </button>

              <span className="text-[11.5px] font-bold text-muted">
                {tabMeta.steps[stepIndex]} من ٣
              </span>

              <button
                type="button"
                disabled={stepIndex === tabMeta.steps.length - 1}
                onClick={() =>
                  setStepIndex((prev) =>
                    Math.min(tabMeta.steps.length - 1, prev + 1),
                  )
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-4 text-[12.5px] font-bold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <span>التالي</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Clean CTA Button to /dashboard */}
        <div className="mt-6 flex justify-center">
          <Link
            href="/dashboard"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-7 text-[14px] font-bold text-accent-fg shadow-sm transition-opacity hover:opacity-90"
          >
            <Sparkles className="h-4 w-4" />
            <span>ابدأ الآن</span>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>
      </main>
    </div>
  );
}

export default function GuidePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-paper text-sm text-muted">
          جارٍ التحميل…
        </div>
      }
    >
      <GuideContent />
    </Suspense>
  );
}
