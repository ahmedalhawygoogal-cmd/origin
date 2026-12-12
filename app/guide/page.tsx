/* eslint-disable @next/next/no-img-element */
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
      "مرجعك الدائم الذي يحفظ قوانين عالمك وصفات شخصياتك في مكان واحد. يقرأه الاستوديو مع كل مشهد كي لا يتناقض أي تفصيل مع قواعد قصتك.",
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

function MangaPanelPreview({
  showBubbles,
  alt = "لوحة المواجهة",
}: {
  showBubbles: boolean;
  alt?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-ink/20 bg-paper-2">
      <img
        src="/guide-manga-panel.jpg"
        alt={alt}
        className="block w-full rounded-xl object-cover"
      />

      {/* Overlaid Arabic speech bubbles positioned cleanly in the upper sky area */}
      {showBubbles ? (
        <div className="animate-fade-up pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-2 sm:inset-x-3 sm:top-3 sm:gap-3">
          {/* Victor stands on the right half in RTL */}
          <div className="max-w-[48%] rounded-xl border-2 border-ink bg-surface/95 px-2.5 py-1.5 text-right shadow-[2px_2px_0_var(--ink)] sm:max-w-[43%] sm:px-3 sm:py-2">
            <span className="brand-latin block text-[9.5px] font-black text-accent sm:text-[10.5px]">
              Victor
            </span>
            <p className="text-[10px] font-bold leading-snug text-ink sm:text-[12px]">
              كفّ عن الاختباء خلف القناع! الليلة ستدفع ثمن وقوفك في طريقي.
            </p>
          </div>

          {/* Avatar stands on the left half in RTL */}
          <div className="max-w-[48%] rounded-xl border-2 border-ink bg-surface/95 px-2.5 py-1.5 text-right shadow-[2px_2px_0_var(--ink)] sm:max-w-[43%] sm:px-3 sm:py-2">
            <span className="brand-latin block text-[9.5px] font-black text-accent sm:text-[10.5px]">
              Avatar
            </span>
            <p className="text-[10px] font-bold leading-snug text-ink sm:text-[12px]">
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
  const [proposalAction, setProposalAction] = useState<
    "pending" | "accepted" | "ignored"
  >("pending");
  const [roleplaySent, setRoleplaySent] = useState(false);
  const [bubblesFilled, setBubblesFilled] = useState(false);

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
        {/* 3 Clean Tabs synced with ?tab= — sized so الكتاب المقدس never truncates at 375px */}
        <div
          role="tablist"
          aria-label="مسارات الاستوديو"
          className="pill-group items-center"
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
                  "inline-flex flex-auto items-center justify-center gap-1 rounded-full px-2.5 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:flex-1 sm:gap-1.5 sm:text-sm [html[data-style='comic']_&]:rounded-[4px] " +
                  (selected
                    ? "bg-accent text-accent-fg"
                    : "text-ink-soft hover:text-ink")
                }
              >
                <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span>{item.label}</span>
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
                    ثبّت شكل البطل وطباعه في كل مكان
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">
                    هكذا يتذكّر الاستوديو مظهر بطلك وأسلوب كلامه في الحوار والرسم معًا.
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
                      البطل الرئيسي
                    </span>
                  </div>
                  <p className="mt-3 text-[13.5px] font-bold leading-relaxed text-ink">
                    هادئ، يتحكم بالعناصر الثمانية، بدلة خضراء وطوبية وقناع أسود
                  </p>
                  <p className="mt-1.5 text-[12px] text-muted">
                    أسلوب الكلام: جمل قصيرة وحاسمة، ولا يتراجع أمام تهديدات Victor.
                  </p>
                </div>
              </div>
            ) : null}

            {activeTab === "bible" && stepIndex === 2 ? (
              <div className="space-y-4">
                <div>
                  <span className="inline-block rounded-lg bg-accent px-2.5 py-0.5 text-[11px] font-bold text-accent-fg">
                    خطوة ٣ · كشف التناقض
                  </span>
                  <h2 className="mt-2 font-manga text-[20px] text-ink">
                    اختبر ما يحدث إذا خالف مشهدٌ قانون العالم
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">
                    تخيل أنك كتبت في المسودة سطرًا يذكر «سحرًا» رغم أن قانون عالمك يمنعه:
                  </p>
                </div>

                <div className="rounded-xl border border-ink/15 bg-paper p-3.5">
                  <p className="text-[11px] font-bold text-muted">مسودة المشهد:</p>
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
                          تنبيه اتساق: «تعويذة سحرية» تخالف قانون العناصر الثمانية
                        </p>
                        <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                          التعديل المقترح: استبدالها بـ «موجة ظلال ولهب طبيعية» أو
                          تحديث قانون العالم ليسمح بالاستثناء.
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
                    أنت تقود Avatar فقط، والذكاء الاصطناعي يدير العالم
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">
                    لا يتكلم النظام أبدًا نيابة عن بطلك؛ أنت تحرّك{" "}
                    <span className="brand-latin font-bold">Avatar</span> وحدك، بينما
                    يصف المشرف الأجواء وينطق بلسان{" "}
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
                    <span className="text-[11px] font-bold text-muted">
                      دور الذكاء الاصطناعي
                    </span>
                    <p className="mt-1 text-[13px] font-bold text-ink">
                      إدارة العالم وصوت Victor
                    </p>
                    <p className="mt-1 text-[12px] text-muted">
                      يصف البيئة ويحرّك الخصوم وفق الكتاب المقدس.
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
                    أرسل حركة لترى رد المشرف و Victor مباشرة
                  </h2>
                </div>

                <div className="space-y-3 rounded-xl border border-ink/15 bg-paper p-3.5">
                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl bg-accent px-3.5 py-2.5 text-accent-fg">
                      <span className="brand-latin block text-[10px] font-bold opacity-90">
                        Avatar (أنت)
                      </span>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed">
                        أثبت قدمي على الصخرة المتشققة وأرفع يدي فتشتعل حلقة نار في
                        يميني وكرة ماءٍ وبرق في يساري.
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
                          مشرف المشهد
                        </span>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">
                          يهتز الجرف الصخري تحت المطر وتضرب الأمواج أطرافه، بينما تلتف
                          خيوط الظل والشرر المشتعل حول عباءة Victor.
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
                    بضغطة على «حفظ في الكراسة»، يُنقل الحوار والسرد مباشرة إلى صفحة
                    الكتابة المسطرة بصيغة سيناريو نظيفة.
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
                      يتشقق الصخر تحت قدمي Victor والظلال المشتعلة تلتف حول ذراعيه،
                      بينما يرفع Avatar يده فتشتعل حلقة النار وشرارة الماء في الهواء.
                    </p>
                    <p>
                      <strong className="brand-latin text-accent">Victor:</strong> كفّ
                      عن الاختباء خلف القناع! الليلة ستدفع ثمن وقوفك في طريقي.
                    </p>
                    <p>
                      <strong className="brand-latin text-accent">Avatar:</strong> تقدّم
                      خطوة أخرى إذن... ولنرَ إن كانت ظلالك تصمد أمام العناصر الثمانية.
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
                    يقرأ الاستوديو تفاصيل Avatar و Victor وأجواء الصخرة المنعزلة ليلاً
                    ليرسم اللوحة صافيةً قبل إضافة الحوار.
                  </p>
                </div>

                <img
                  src="/guide-manga-panel.jpg"
                  alt="لوحة المواجهة"
                  className="w-full rounded-xl object-cover"
                />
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
                      أضف حوار Victor و Avatar في سماء اللوحة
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

                <MangaPanelPreview
                  showBubbles={bubblesFilled}
                  alt="لوحة المواجهة مع فقاعات الحوار"
                />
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
                    تُدمج الرسمة مع الفقاعات العربية الواضحة في ملف واحد جاهز للنشر أو
                    الطباعة.
                  </p>
                </div>

                <MangaPanelPreview
                  showBubbles={true}
                  alt="معاينة التصدير النهائي للوحة"
                />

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
