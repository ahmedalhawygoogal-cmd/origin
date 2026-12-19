"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ImageIcon,
  Lightbulb,
  ListChecks,
  MessagesSquare,
  Sparkles,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { AgentEntryButton } from "@/components/agent/agent-entry-button";

type GuideTab = "bible" | "roleplay" | "draw";

interface TabGuideContent {
  id: GuideTab;
  label: string;
  icon: typeof BookOpen;
  whatIsItTitle: string;
  whatIsItBody: string;
  steps: [string, string, string];
  tips: [string, string, string];
}

const TABS: TabGuideContent[] = [
  {
    id: "bible",
    label: "دليل القصة",
    icon: BookOpen,
    whatIsItTitle: "ما هي هذه الأداة؟",
    whatIsItBody:
      "دليل القصة هو المرجع الدائم لعالم قصتك؛ يحفظ قوانين العالم، نظام القوة، وتفاصيل الشخصيات من مظهر وطباع وأسلوب حديث في مكان واحد ثابت يرجع إليه الاستوديو والذكاء الاصطناعي في كل مشهد.",
    steps: [
      "افتح قسم دليل القصة وأضف القوانين الأساسية التي تحكم عالمك ونظام القوة فيه.",
      "أنشئ بطاقة لكل شخصية تضم اسمها، مظهرها، دوافعها، وطريقة كلامها الخاصة.",
      "ارجع إلى المرجع أثناء الكتابة أو عدّل عليه متى تطوّر عالمك، ليحافظ الاستوديو على اتساق القصة.",
    ],
    tips: [
      "اجعل كل قانون قصيرًا وواضحًا في جملة واحدة ليسهل الالتزام به في المشاهد.",
      "ثبّت التفاصيل البصرية المميزة للشخصية (مثل لون المعطف أو القناع) قبل توليد اللوحات.",
      "سجّل العلاقات بين الشخصيات لتنعكس تلقائيًا على حواراتها وتصرفاتها.",
    ],
  },
  {
    id: "roleplay",
    label: "عِش المشهد",
    icon: MessagesSquare,
    whatIsItTitle: "ما هي هذه الأداة؟",
    whatIsItBody:
      "مساحة تفاعلية تتيح لك تقمّص دور بطلك وكتابة أفعاله وحواره خطوة بخطوة، بينما يتقمّص الذكاء الاصطناعي بقية العالم والشخصيات الأخرى ويردّ عليك داخل المشهد بحيوية.",
    steps: [
      "اختر المشهد والشخصية التي تريد تقمّصها، وحدّد موقف المواجهة أو البداية.",
      "اكتب حركة شخصيتك أو جملتها الحوارية، ودع الذكاء الاصطناعي يردّ بوصف المشهد وردّة فعل الخصم.",
      "بعد انتهاء الحوار، حوّل الجلسة إلى سيناريو منسّق داخل الكراسة بنقرة واحدة.",
    ],
    tips: [
      "اكتب الأفعال والحركات القصيرة مع الحوار لتمنح الذكاء الاصطناعي إشارات أدق لبناء التوتر.",
      "استخدم هذه الأداة لكسر جمود الصفحة البيضاء عندما تتردّد في كيفية بدء الحوار.",
      "يمكنك التعديل بحرّية على المشهد المحوّل داخل الكراسة لإضافة لمستك النهائية.",
    ],
  },
  {
    id: "draw",
    label: "ارسم المشهد",
    icon: ImageIcon,
    whatIsItTitle: "ما هي هذه الأداة؟",
    whatIsItBody:
      "استوديو اللوحات البصرية الذي يحوّل مشهدك المكتوب إلى لوحة مانجا متناسقة تحترم مظهر شخصياتك في دليل القصة، مع تحكم كامل بأبعاد اللوحة وفقاعات الحوار العربية.",
    steps: [
      "اختر المشهد الذي تريد تجسيده، وتأكّد من وضوح الوصف البصري وأسماء الشخصيات الحاضرة.",
      "حدّد أبعاد اللوحة المناسبة للمشهد (مثل سينمائي أو كوميكس أو طولي)، ثم ابدأ التوليد.",
      "اضبط فقاعات الحوار فوق اللوحة وتأكد من وضوحها، ثم احفظ اللوحة أو اقرأها في وضع المانجا.",
    ],
    tips: [
      "ركّز في كل لوحة على لحظة واحدة أو فعل رئيسي ليظهر التكوين واضحًا ومؤثرًا.",
      "اختر الأبعاد الطولية للّقطات العمودية والقتال القريب، والأبعاد السينمائية لمشاهد المواجهة الواسعة.",
      "اترك وصف الحوار مختصرًا داخل الفقاعات كي لا يغطّي ملامح الشخصيات وتفاصيل الرسم.",
    ],
  },
];

const ARABIC_NUMBERS = ["١", "٢", "٣"] as const;

function parseTab(value: string | null): GuideTab {
  if (value === "roleplay") return "roleplay";
  if (value === "draw" || value === "visual") return "draw";
  return "bible";
}

function GuideContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = parseTab(searchParams.get("tab"));
  const tabMeta = TABS.find((item) => item.id === activeTab) ?? TABS[0];

  function switchTab(next: GuideTab) {
    router.replace(`/guide?tab=${next}`, { scroll: false });
  }

  return (
    <div className="min-h-dvh bg-paper text-ink" dir="rtl">
      <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-2 px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Link href="/" aria-label="Origin" className="shrink-0">
              <Brand withTagline={false} />
            </Link>
            <AgentEntryButton />
          </div>

          <Link
            href="/"
            aria-label="رجوع"
            title="رجوع"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink active:bg-surface-3"
          >
            <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-5 sm:pt-8">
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
                  "inline-flex flex-auto items-center justify-center gap-1 rounded-full px-2.5 py-2 text-xs font-bold whitespace-nowrap sm:flex-1 sm:gap-1.5 sm:text-sm [html[data-style='comic']_&]:rounded-[4px] " +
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

        <div className="mt-5 space-y-4">
          {/* Card 1: ما هي هذه الأداة؟ */}
          <section className="manga-panel p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg">
                <tabMeta.icon className="h-4 w-4" />
              </span>
              <h1 className="font-manga text-[20px] leading-tight text-ink sm:text-[23px]">
                {tabMeta.whatIsItTitle}
              </h1>
            </div>
            <p className="mt-3 text-[13.5px] leading-[1.95] text-ink-soft">
              {tabMeta.whatIsItBody}
            </p>
          </section>

          {/* Card 2: خطوات الاستخدام */}
          <section className="manga-panel p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-paper-2 text-accent">
                <ListChecks className="h-4 w-4" />
              </span>
              <h2 className="font-manga text-[18px] leading-tight text-ink sm:text-[20px]">
                خطوات الاستخدام
              </h2>
            </div>
            <ol className="mt-4 space-y-3">
              {tabMeta.steps.map((step, index) => (
                <li
                  key={step}
                  className="flex items-start gap-3 rounded-xl border border-ink/10 bg-paper p-3.5"
                >
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-[12px] font-bold text-accent-fg">
                    {ARABIC_NUMBERS[index]}
                  </span>
                  <p className="text-[13px] leading-[1.85] text-ink-soft">
                    {step}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          {/* Card 3: نصائح سريعة */}
          <section className="manga-panel p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-paper-2 text-accent">
                <Lightbulb className="h-4 w-4" />
              </span>
              <h2 className="font-manga text-[18px] leading-tight text-ink sm:text-[20px]">
                نصائح سريعة
              </h2>
            </div>
            <ul className="mt-4 space-y-2.5">
              {tabMeta.tips.map((tip) => (
                <li
                  key={tip}
                  className="flex items-start gap-2.5 rounded-xl border border-ink/10 bg-paper px-3.5 py-3 text-[13px] leading-[1.85] text-ink-soft"
                >
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                  />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Bottom CTA Button to /dashboard */}
        <div className="mt-7 flex justify-center">
          <Link
            href="/dashboard"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-7 text-[14px] font-bold text-accent-fg shadow-sm hover:opacity-90"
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
