"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ImageIcon,
  Layers,
  MessageSquareText,
  MessagesSquare,
  Save,
  ShieldCheck,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { Brand } from "@/components/brand";

type GuideTab = "bible" | "roleplay" | "visual";

interface TutorialStep {
  badge: string;
  title: string;
  detail: string;
}

interface GuideTrack {
  id: GuideTab;
  label: string;
  headline: string;
  summary: string;
  icon: typeof BookOpen;
  steps: TutorialStep[];
}

const GUIDE_TRACKS: GuideTrack[] = [
  {
    id: "bible",
    label: "الكتاب المقدس",
    headline: "مرجع واحد يحفظ قوانين عالمك وأصوات شخصياتك",
    summary:
      "كل قاعدة وشخصية تكتبها هنا يقرأها السيناريو وجلسات «عِش المشهد» و«ارسم المشهد» تلقائيًا كي يبقى عالمك متماسكًا من المشهد الأول حتى النهاية.",
    icon: BookOpen,
    steps: [
      {
        badge: "خطوة ١",
        title: "أضف قوانين العالم الأساسية",
        detail:
          "اكتب القواعد التي تحكم عالمك (مثل نظام العناصر، حدود القوى، أو قوانين المدينة) في بطاقات واضحة.",
      },
      {
        badge: "خطوة ٢",
        title: "أنشئ بطاقات الشخصيات والصوت",
        detail:
          "حدّد وصف كل شخصية ومظهرها الثابت وأسلوب كلامها حتى يتحدّث Avatar و Victor بنبرة مميزة في كل مشهد.",
      },
      {
        badge: "خطوة ٣",
        title: "راجع التحديثات المقترحة تلقائيًا",
        detail:
          "إذا ظهرت حقيقة جديدة أثناء الكتابة، يظهر لك اقتراح تحديث لتختار «اعتماد» أو «تجاهل» بضغطة واحدة.",
      },
    ],
  },
  {
    id: "roleplay",
    label: "عِش المشهد",
    headline: "تقمّص بطلك واختبر الحوار حيًّا قبل اعتماده",
    summary:
      "بدل التفكير الطويل أمام صفحة فارغة، ادخل المشهد وتفاعل مع الشخصيات: أنت تحرّك بطلك فقط، والمشرف يدير العالم والخصوم بواقعية كاملة.",
    icon: MessagesSquare,
    steps: [
      {
        badge: "خطوة ١",
        title: "ابدأ الجلسة داخل المشهد",
        detail:
          "افتح أي مشهد واختر تبويب «عِش المشهد» ثم اضغط «ابدأ المشهد» ليجهّز المشرف الأجواء من الكتاب المقدس.",
      },
      {
        badge: "خطوة ٢",
        title: "اكتب فعل بطلك بحرية",
        detail:
          "صف خطوة Avatar أو جملته؛ المشرف يتقمّص العالم وبقية الشخصيات مثل Victor ولا يتدخل أبدًا في قرارات بطلك.",
      },
      {
        badge: "خطوة ٣",
        title: "احفظ الحوار في الكراسة فورًا",
        detail:
          "عند انتهاء المواجهة اضغط «حفظ في الكراسة» لينتقل المشهد منسقًا بالحوار والحركة مباشرة إلى دفتر الكتابة.",
      },
    ],
  },
  {
    id: "visual",
    label: "ارسم المشهد",
    headline: "لوحات مانجا متسقة مع فقاعات عربية قابلة للتعديل",
    summary:
      "يرسم النظام لوحة واحدة متناسقة لكل مشهد وفق قفل الأسلوب، ويضع فوقها فقاعات حوار عربية حرة يمكنك تحريكها وتعبئتها بالذكاء الاصطناعي.",
    icon: ImageIcon,
    steps: [
      {
        badge: "خطوة ١",
        title: "ارسم لوحة المشهد بهوية عالمك",
        detail:
          "اضغط «ارسم المشهد» ليقرأ النظام تفاصيل المكان والشخصيات وقفل الأسلوب ويولّد لوحة متناسقة بلا نص مشوّه.",
      },
      {
        badge: "خطوة ٢",
        title: "عبّئ الفقاعات تلقائيًا أو يدويًا",
        detail:
          "اضغط «تعبئة بالذكاء الاصطناعي» لسحب حوارات Victor و Avatar من نص المشهد ووضعها في فقاعات واضحة فوق اللوحة.",
      },
      {
        badge: "خطوة ٣",
        title: "اضبط المواضع وصدّر اللوحة",
        detail:
          "حرّك كل فقاعة لمكانها المناسب فوق الشخصية المتحدثة، ثم احفظ اللوحة النهائية كصورة PNG عالية الدقة.",
      },
    ],
  },
];

function parseTab(value: string | null): GuideTab {
  if (value === "roleplay") return "roleplay";
  if (value === "visual" || value === "draw") return "visual";
  return "bible";
}

function GuideVisualPreview({ tab }: { tab: GuideTab }) {
  if (tab === "bible") {
    return (
      <div className="manga-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/12 pb-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-accent-fg">
              <BookOpen className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13px] font-bold text-ink">
                محاكاة شاشة الكتاب المقدس
              </p>
              <p className="text-[11px] text-muted">
                قانون العالم · بطاقة شخصية · اقتراح تحديث
              </p>
            </div>
          </div>
          <span className="rounded-full border border-accent/35 bg-accent/10 px-2.5 py-0.5 text-[10.5px] font-bold text-accent">
            مرجع حي
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {/* World Rule Card */}
          <div className="rounded-xl border border-ink/15 bg-paper p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-accent">قانون العالم</span>
              <ShieldCheck className="h-3.5 w-3.5 text-accent" />
            </div>
            <p className="mt-2 text-[12.5px] font-bold text-ink">
              توازن العناصر الثمانية
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">
              الجمع بين البرق والماء يضاعف القوة، لكنه يرهق الجسد بعد كل ضربة مباشرة.
            </p>
          </div>

          {/* Character Card: Avatar */}
          <div className="rounded-xl border border-ink/15 bg-paper p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-accent">
                <UserRound className="h-3.5 w-3.5" />
                بطاقة الشخصية
              </span>
              <span className="rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-fg">
                البطل
              </span>
            </div>
            <p className="brand-latin mt-2 text-right text-[14px] font-black text-ink">
              Avatar
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">
              <strong>بطاقة الصوت:</strong> جمل حاسمة وهادئة، لا يتراجع أمام التهديد.
            </p>
          </div>

          {/* Canon Proposal Card */}
          <div className="rounded-xl border border-accent/40 bg-paper-2/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-accent">
                تحديث مقترح
              </span>
              <Sparkles className="h-3.5 w-3.5 text-accent" />
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-ink">
              إضافة قناع «Victor» كمصدر لطاقة الظلال في ملف العالم؟
            </p>
            <div className="mt-3 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-fg">
                <Check className="h-3 w-3" />
                اعتماد
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-ink/20 bg-surface px-2.5 py-1 text-[11px] font-bold text-muted">
                <X className="h-3 w-3" />
                تجاهل
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (tab === "roleplay") {
    return (
      <div className="manga-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/12 pb-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-accent-fg">
              <MessagesSquare className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[13px] font-bold text-ink">
                محاكاة جلسة عِش المشهد
              </p>
              <p className="text-[11px] text-muted">
                الصخرة المنعزلة · Avatar ضد Victor
              </p>
            </div>
          </div>
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-[10.5px] font-bold text-accent-fg">
            جلسة تفاعلية
          </span>
        </div>

        <div className="mt-4 space-y-3">
          {/* Protagonist action */}
          <div className="flex justify-end">
            <div className="max-w-[88%] rounded-2xl border border-accent/45 bg-accent px-3.5 py-2.5 text-accent-fg">
              <span className="block text-[10.5px] font-bold opacity-90">
                فعل البطل · Avatar (أنت)
              </span>
              <p className="mt-1 text-[12.5px] leading-relaxed">
                أغرس قدمي في الصخر المتشقق وأرفع يدي لتشتعل شرارة برق وماء في الهواء.
              </p>
            </div>
          </div>

          {/* Scene Referee narration + Victor response */}
          <div className="caption-box p-3.5">
            <span className="block text-[10.5px] font-bold text-accent">
              المشرف (سرد العالم)
            </span>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">
              يهتز الهواء حول الصخرة المنعزلة، وتلتف الظلال السوداء حول ذراعي Victor
              استعدادًا للاشتباك.
            </p>
            <div className="speech-bubble mt-2.5 px-3 py-2">
              <span className="mb-1 inline-block rounded bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-fg">
                Victor
              </span>
              <p className="text-[12.5px] leading-relaxed text-ink">
                كفّ عن الاختباء خلف القناع! الليلة ستدفع ثمن وقوفك في طريقي.
              </p>
            </div>
          </div>

          {/* Save to Notebook bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/15 bg-paper-2/75 px-3.5 py-2.5">
            <span className="text-[11.5px] font-bold text-ink">
              أعجبك ما جرى؟ انقله فورًا إلى دفترك:
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-[11.5px] font-bold text-accent-fg">
              <Save className="h-3.5 w-3.5" />
              <span>حفظ في الكراسة</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="manga-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/12 pb-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-accent-fg">
            <Layers className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[13px] font-bold text-ink">
              محاكاة لوحة ارسم المشهد والفقاعات
            </p>
            <p className="text-[11px] text-muted">
              إطار بانيل مانجا + فقاعات عربية تفاعلية
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-[11px] font-bold text-accent-fg">
          <Sparkles className="h-3.5 w-3.5" />
          <span>تعبئة بالذكاء الاصطناعي</span>
        </span>
      </div>

      {/* Manga panel frame mockup */}
      <div className="mt-4 overflow-hidden rounded-2xl border-2 border-ink bg-paper-2 p-3 sm:p-4">
        <div className="screentone-soft relative rounded-xl border border-ink/20 bg-surface p-4">
          <div className="mb-3 flex items-center justify-between text-[10.5px] font-bold text-muted">
            <span className="brand-latin rounded bg-accent px-2 py-0.5 text-accent-fg">
              PANEL 01
            </span>
            <span>مشهد ١ · الصخرة المنعزلة</span>
          </div>

          <div className="space-y-3 py-2">
            {/* Victor bubble */}
            <div className="ms-auto max-w-[82%] rounded-2xl border-2 border-ink bg-surface px-3.5 py-2.5 shadow-[2px_2px_0_var(--ink)]">
              <span className="brand-latin block text-[10px] font-black text-accent">
                Victor
              </span>
              <p className="mt-0.5 text-[12px] font-bold leading-relaxed text-ink">
                كفّ عن الاختباء خلف القناع! الليلة ستدفع ثمن وقوفك في طريقي.
              </p>
            </div>

            {/* Center visual cue strip */}
            <div className="mx-auto flex max-w-xs items-center justify-center gap-2 rounded-full border border-ink/15 bg-paper px-3 py-1 text-[10.5px] font-bold text-muted">
              <Sparkles className="h-3 w-3 text-accent" />
              <span>شرارة برق وماء أمام ظلال سوداء</span>
            </div>

            {/* Avatar bubble */}
            <div className="me-auto max-w-[82%] rounded-2xl border-2 border-ink bg-surface px-3.5 py-2.5 shadow-[2px_2px_0_var(--ink)]">
              <span className="brand-latin block text-[10px] font-black text-accent">
                Avatar
              </span>
              <p className="mt-0.5 text-[12px] font-bold leading-relaxed text-ink">
                تقدّم خطوة أخرى إذن... ولنرَ إن كانت ظلالك تصمد أمام العناصر الثمانية.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-muted">
          <span className="inline-flex items-center gap-1.5">
            <MessageSquareText className="h-3.5 w-3.5 text-accent" />
            اضغط أي فقاعة لتعديل نصها أو سحب موضعها
          </span>
          <span className="text-accent">جاهز للتصدير PNG</span>
        </div>
      </div>
    </div>
  );
}

function GuideContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = parseTab(searchParams.get("tab"));
  const track = GUIDE_TRACKS.find((item) => item.id === activeTab) ?? GUIDE_TRACKS[0];
  const TrackIcon = track.icon;

  function selectTab(next: GuideTab) {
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

      <main className="mx-auto max-w-4xl px-4 pb-16 pt-7 sm:px-5 sm:pt-10">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/35 bg-accent/10 px-3 py-1 text-[11px] font-bold text-accent">
            <Sparkles className="h-3.5 w-3.5" />
            دليل المبدع السريع
          </span>
          <h1 className="mt-3 font-manga text-[28px] leading-tight text-ink sm:text-[36px]">
            شرح تفصيلي لمسارات Origin
          </h1>
          <p className="mt-2 max-w-2xl text-[13.5px] leading-[1.9] text-muted">
            تعلّم في ثلاث خطوات كيف يعمل كل مسار داخل الاستوديو مع معاينة تفاعلية
            لشكله الفعلي.
          </p>
        </div>

        {/* 3 Clean Tabs synced with ?tab= */}
        <div
          role="tablist"
          aria-label="مسارات الاستوديو"
          className="pill-group mt-6"
        >
          {GUIDE_TRACKS.map((item) => {
            const Icon = item.icon;
            const selected = item.id === activeTab;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => selectTab(item.id)}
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

        {/* Active Tab Body */}
        <section
          key={track.id}
          role="tabpanel"
          className="animate-fade-up mt-6 space-y-6"
        >
          {/* Intro summary */}
          <div className="manga-panel-soft p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg">
                <TrackIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h2 className="font-manga text-[21px] leading-snug text-ink sm:text-[24px]">
                  {track.headline}
                </h2>
                <p className="mt-1.5 text-[13.5px] leading-[1.9] text-ink-soft">
                  {track.summary}
                </p>
              </div>
            </div>
          </div>

          {/* 3-Step Numbered Tutorial */}
          <div>
            <h3 className="flex items-center gap-2 font-manga text-[18px] text-ink">
              <span className="h-4 w-1.5 bg-accent" aria-hidden />
              كيف تستخدم الميزة؟
            </h3>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {track.steps.map((step) => (
                <div
                  key={step.badge}
                  className="manga-panel-soft p-4"
                >
                  <span className="inline-block rounded-lg bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-fg">
                    {step.badge}
                  </span>
                  <h4 className="mt-2.5 text-[14px] font-bold text-ink">
                    {step.title}
                  </h4>
                  <p className="mt-1.5 text-[12.5px] leading-[1.85] text-muted">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Styled Visual UI Preview Mockup */}
          <div>
            <h3 className="mb-3 flex items-center gap-2 font-manga text-[18px] text-ink">
              <span className="h-4 w-1.5 bg-accent" aria-hidden />
              معاينة الواجهة داخل الاستوديو
            </h3>
            <GuideVisualPreview tab={track.id} />
          </div>

          {/* Clear CTA button linking to /dashboard */}
          <div className="manga-panel flex flex-col items-stretch justify-between gap-3 p-5 sm:flex-row sm:items-center">
            <div>
              <p className="font-manga text-[19px] text-ink">
                جاهز لخوض التجربة بنفسك؟
              </p>
              <p className="mt-0.5 text-[12.5px] text-muted">
                افتح لوحة العوالم وابدأ مباشرة على عالمك أو على المشروع التجريبي.
              </p>
            </div>
            <Link
              href="/dashboard"
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-[13.5px] font-bold text-accent-fg transition-opacity hover:opacity-90"
            >
              <Sparkles className="h-4 w-4" />
              <span>جرّبها الآن</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </section>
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
