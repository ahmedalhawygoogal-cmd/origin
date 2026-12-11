"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  ImageIcon,
  Layers,
  MessageSquareText,
  MessagesSquare,
  PenTool,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { DEMO_PROJECT_ID } from "@/lib/data/seed";
import { cn } from "@/lib/utils";

type GuideTab = "bible" | "roleplay" | "draw";

interface TutorialStep {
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
  exampleTitle: string;
  exampleInput: string;
  exampleOutput: string;
  ctaLabel: string;
  ctaHref: string;
}

const GUIDE_TRACKS: GuideTrack[] = [
  {
    id: "bible",
    label: "الكتاب المقدس",
    headline: "مرجع واحد يحفظ ذاكرة عالمك وشخصياتك للأبد",
    summary:
      "بدل أن تتبعثر ملاحظاتك بين ملفات متفرقة، يجمع الكتاب المقدس قوانين عالمك وبطاقات الشخصيات وأسلوب حديث كل بطل في مكان واحد يقرأه الاستوديو تلقائيًا في كل مشهد.",
    icon: BookOpen,
    steps: [
      {
        title: "دوّن القوانين الأساسية للعالم",
        detail:
          "أضف 3 إلى 5 حقائق واضحة تحكم عالمك (مثل حدود السحر، قوانين المكان، أو سر المدينة).",
      },
      {
        title: "أنشئ بطاقة لكل شخصية رئيسية",
        detail:
          "حدّد دور الشخصية، مظهرها البصري الثابت، وما يميزها عن غيرها حتى لا يتغير شكلها أو سلوكها.",
      },
      {
        title: "اضبط «بطاقة الصوت» لكل متحدث",
        detail:
          "اكتب كيف تتكلم الشخصية (جمل قصيرة؟ رسمية؟ ساخرة؟) وما الكلمات التي تكررها أو تتجنبها.",
      },
      {
        title: "اكتب بأمان مع تحديثات ذكية مقترحة",
        detail:
          "عند ظهور حقيقة جديدة داخل أي مشهد، يقترح النظام إضافتها للكتاب المقدس لتوافق عليها أو ترفضها.",
      },
    ],
    exampleTitle: "مثال تطبيقي: عالم «جسر الضباب»",
    exampleInput:
      "قانون العالم: «الفانوس الذهبي يصدّ الضباب، لكن زيته يكفي لساعة واحدة فقط.»\nبطاقة صوت (آسر): «يتكلم بجمل قصيرة، حاسمة، بلا مبالغة.»",
    exampleOutput:
      "عند كتابة المشهد أو طلب «أكمل المشهد»، سيتذكر النظام أن الضوء يضعف مع الوقت وأن آسر لا يلقي خطبًا طويلة، فيبقى السرد متماسكًا من الفصل الأول حتى الأخير.",
    ctaLabel: "افتح الكتاب المقدس وجرّبه",
    ctaHref: `/p/${DEMO_PROJECT_ID}/bible`,
  },
  {
    id: "roleplay",
    label: "عيش المشهد",
    headline: "تقمّص بطلك واكتشف الحوار الحقيقي أثناء اللعب",
    summary:
      "عندما تشعر بجمود في مشهد ما، تمنحك ميزة «عيش المشهد» جلسة حوار تفاعلية: أنت تكتب أفعال بطلك فقط، والمشرف يحرك بقية الشخصيات والمكان حسب قوانين الكتاب المقدس.",
    icon: MessagesSquare,
    steps: [
      {
        title: "افتح أي مشهد واختر تبويب «عيش المشهد»",
        detail:
          "اضغط «ابدأ المشهد» ليقرأ المشرف موقعك الحالي والشخصيات الحاضرة ويضعك داخل اللحظة.",
      },
      {
        title: "اكتب فعل بطلك أو جملته بحرية",
        detail:
          "صف ما يفعله البطل أو تقوله شخصيتك الآن. المشرف لا يتدخل أبدًا ليتكلم نيابة عن بطلك.",
      },
      {
        title: "تفاعل مع ردود الفعل الطبيعية للعالم",
        detail:
          "ترد عليك الشخصيات الأخرى بأسلوب صوتها الحقيقي وتتغير الأجواء تبعًا لقراراتك.",
      },
      {
        title: "احفظ الجلسة داخل السيناريو بضغطة زر",
        detail:
          "اختر حفظ الحوار فقط، أو الحوار مع إرشادات الحركة، أو ملخصًا للمشهد لينتقل فورًا إلى دفترك.",
      },
    ],
    exampleTitle: "مثال تطبيقي: مواجهة على الجسر",
    exampleInput:
      "أنت (آسر): «أطفئ الفانوس لثانيتين كي أرى إن كان الحارس يملك ضوءًا بديلًا.»",
    exampleOutput:
      "المشرف: يغرق الجسر في عتمة باردة؛ تسمع صوت الحارس زين يتراجع: «مجنون! هل تريد أن يبتلعنا الضباب معًا؟» — وعند الحفظ تتحول اللحظة مباشرة إلى فقرات سيناريو جاهزة.",
    ctaLabel: "جرّب عِش المشهد الآن",
    ctaHref: `/p/${DEMO_PROJECT_ID}/scene/scene-01`,
  },
  {
    id: "draw",
    label: "ارسم المشهد",
    headline: "لوحات بصرية بهوية واحدة وفقاعات عربية واضحة",
    summary:
      "بفضل «قفل الأسلوب» في إعدادات العالم، تُرسم مشاهدك بنفس الستايل والألوان، وتُضاف فوقها فقاعات الحوار العربية كطبقة حية حادة الخط لا تتشوه أبدًا.",
    icon: ImageIcon,
    steps: [
      {
        title: "تأكّد من قفل الأسلوب في إعدادات العالم",
        detail:
          "اختر ستايل الرسم ولوحة الألوان مرة واحدة (مثل: مانجا حبر داكن ولمسات ذهبية دافئة).",
      },
      {
        title: "افتح تبويب «ارسم المشهد» واضغط زر الرسم",
        detail:
          "يجمع الاستوديو أحداث المشهد ووصف الشخصيات من الكتاب المقدس ويبني لوحة متناسقة بلا نص مشوّه.",
      },
      {
        title: "املأ فقاعات الحوار والتعليقات العربية",
        detail:
          "أضف فقاعات يدويًا أو اسحب الحوار تلقائيًا من نص مشهدك، واسحب كل فقاعة لمكانها المناسب فوق اللوحة.",
      },
      {
        title: "صدّر اللوحة كاملة بصيغة PNG",
        detail:
          "تُدمج اللوحة مع الفقاعات العربية الواضحة في ملف صورة عالي الدقة جاهز للنشر أو القراءة.",
      },
    ],
    exampleTitle: "مثال تطبيقي: تحويل مشهد إلى بانيل مانجا",
    exampleInput:
      "المشهد المكتوب: «زين يطلب المفتاح عند حافة الجسر المعلّق تحت المطر.» + قفل الأسلوب: «مانجا حبر دافئ».",
    exampleOutput:
      "تظهر لوحة سينمائية صافية، وفوقها فقاعة «الحارس زين» وفقاعة «آسر» بخط عربي حاد قابل للتحريك والتنزيل بضغطة واحدة.",
    ctaLabel: "جرّب ارسم المشهد الآن",
    ctaHref: `/p/${DEMO_PROJECT_ID}/scene/scene-01`,
  },
];

function parseTab(value: string | null): GuideTab {
  if (value === "roleplay" || value === "draw" || value === "bible") {
    return value;
  }
  return "bible";
}

function GuideVisualPreview({ tab }: { tab: GuideTab }) {
  if (tab === "bible") {
    return (
      <div className="rounded-2xl border-2 border-ink bg-surface p-4 shadow-[4px_4px_0_var(--ink)]">
        <div className="flex items-center justify-between border-b border-ink/15 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#1C1917] text-[#C99A4E]">
              <BookOpen className="h-3.5 w-3.5" />
            </span>
            <span className="text-[12.5px] font-bold text-ink">
              معاينة شاشة الكتاب المقدس
            </span>
          </div>
          <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[10.5px] font-bold text-gold">
            مرجع مشترك
          </span>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-ink/15 bg-paper p-3">
            <p className="text-[11px] font-bold text-gold">قوانين العالم</p>
            <ul className="mt-2 space-y-2 text-[12px] leading-relaxed text-ink">
              <li className="border-s-2 border-gold ps-2">
                <strong className="block text-[11.5px]">الفانوس الذهبي</strong>
                <span className="text-muted">نوره يحمي من الضباب لساعة واحدة فقط.</span>
              </li>
              <li className="border-s-2 border-ink/30 ps-2">
                <strong className="block text-[11.5px]">جسر الضباب</strong>
                <span className="text-muted">المعبر الوحيد بين المدينة القديمة والبرج.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-ink/15 bg-paper p-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold text-gold">بطاقة الصوت · آسر</p>
              <span className="rounded bg-[#1C1917] px-1.5 py-0.5 text-[10px] font-bold text-[#FAF7F0]">
                البطل
              </span>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-ink">
              <strong>الأسلوب:</strong> جمل قصيرة وحازمة، لا يشرح مشاعره كثيرًا.
            </p>
            <p className="mt-1.5 text-[11.5px] text-muted">
              <strong>مظهر ثابت:</strong> معطف داكن وفانوس نحاسي معلّق بالخصر.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (tab === "roleplay") {
    return (
      <div className="rounded-2xl border-2 border-ink bg-surface p-4 shadow-[4px_4px_0_var(--ink)]">
        <div className="flex items-center justify-between border-b border-ink/15 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#1C1917] text-[#C99A4E]">
              <MessagesSquare className="h-3.5 w-3.5" />
            </span>
            <span className="text-[12.5px] font-bold text-ink">
              معاينة جلسة عِش المشهد
            </span>
          </div>
          <span className="rounded-full bg-[#1C1917] px-2.5 py-0.5 text-[10px] font-bold text-[#C99A4E]">
            جلسة حيّة
          </span>
        </div>

        <div className="mt-3 space-y-2.5">
          <div className="rounded-xl border border-ink/15 bg-paper px-3 py-2">
            <span className="text-[10px] font-bold text-gold">المشرف (العالم)</span>
            <p className="mt-0.5 text-[12px] leading-relaxed text-ink-soft">
              المطر يشتد على الألواح الخشبية. زين يرفع رمحه ويصرخ وسط العاصفة: «لماذا
              عدت الآن؟»
            </p>
          </div>

          <div className="flex justify-end">
            <div className="max-w-[85%] rounded-xl border border-gold/45 bg-[#1C1917] px-3 py-2 text-[#FAF7F0]">
              <span className="text-[10px] font-bold text-[#C99A4E]">أنت (آسر)</span>
              <p className="mt-0.5 text-[12px] leading-relaxed">
                أفتح غطاء الفانوس ببطء: «لأن مفتاح البرج ما زال معي.»
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-gold/50 bg-gold/10 px-3 py-2">
            <span className="text-[11px] font-bold text-ink">
              أعجبك الحوار؟ اختر صيغة الحفظ في السيناريو:
            </span>
            <div className="flex flex-wrap gap-1.5 text-[10.5px] font-bold">
              <span className="rounded-full bg-[#1C1917] px-2.5 py-1 text-[#FAF7F0]">
                حوار مع الحركة
              </span>
              <span className="rounded-full border border-ink/20 bg-surface px-2.5 py-1 text-ink">
                الحوار فقط
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border-2 border-ink bg-surface p-4 shadow-[4px_4px_0_var(--ink)]">
      <div className="flex items-center justify-between border-b border-ink/15 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#1C1917] text-[#C99A4E]">
            <Layers className="h-3.5 w-3.5" />
          </span>
          <span className="text-[12.5px] font-bold text-ink">
            معاينة لوحة ارسم المشهد
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-gold/45 bg-gold/10 px-2.5 py-0.5 text-[10px] font-bold text-gold">
          <ShieldCheck className="h-3 w-3" />
          قفل الأسلوب مفعّل
        </span>
      </div>

      <div className="mt-3 space-y-3">
        <div className="relative overflow-hidden rounded-xl border-2 border-ink bg-gradient-to-br from-[#292524] via-[#1C1917] to-[#44403C] p-4 text-white">
          <div className="flex flex-col gap-3">
            <div className="ms-auto max-w-[78%] rounded-[20px] border-2 border-ink bg-white px-3 py-2 text-right text-ink shadow-[2px_2px_0_var(--ink)]">
              <span className="block text-[9.5px] font-bold text-gold">الحارس زين</span>
              <span className="text-[11.5px] font-medium">
                سلّمني المفتاح قبل أن يبتلع الضباب الجسر!
              </span>
            </div>

            <div className="me-auto max-w-[78%] rounded-[20px] border-2 border-ink bg-white px-3 py-2 text-right text-ink shadow-[2px_2px_0_var(--ink)]">
              <span className="block text-[9.5px] font-bold text-gold">آسر</span>
              <span className="text-[11.5px] font-medium">
                هذا الفانوس آخر ما تبقّى لنا… لن أسلّمه.
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2 text-[10px] text-[#E7E5E4]">
            <span>مشهد ١ · ستايل حبر وذهب عتيق</span>
            <span>طبقة فقاعات عربية حرة</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 text-muted">
            <MessageSquareText className="h-3.5 w-3.5 text-gold" />
            اسحب كل فقاعة وعدّل نصها بحرية
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#1C1917] px-3 py-1 text-[10.5px] text-[#FAF7F0]">
            <Download className="h-3 w-3 text-[#C99A4E]" />
            حفظ اللوحة (PNG)
          </span>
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
      <header className="sticky top-0 z-30 border-b-2 border-ink bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-2 px-4 sm:px-5">
          <Link href="/" aria-label="Origin">
            <Brand withTagline={false} />
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/onboarding"
              className="hidden h-9 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-bold text-accent-fg transition-opacity hover:opacity-90 sm:inline-flex"
            >
              <PenTool className="h-3.5 w-3.5 text-gold-bright [html[data-theme='dark']_&]:text-accent-fg" />
              <span>ابدأ عالمك</span>
            </Link>
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border-2 border-ink bg-surface px-3.5 text-[12px] font-bold text-ink shadow-[2px_2px_0_var(--ink)] transition-colors hover:bg-paper-2"
            >
              <span>رجوع</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-16 pt-7 sm:px-5 sm:pt-10">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/45 bg-gold/10 px-3 py-1 text-[11px] font-bold text-gold">
            <Sparkles className="h-3.5 w-3.5" />
            دليل المبتدئ السريع
          </span>
          <h1 className="mt-3 font-manga text-[28px] leading-tight text-ink sm:text-[36px]">
            كيف تعمل مسارات Origin الثلاثة؟
          </h1>
          <p className="mt-2 max-w-2xl text-[13.5px] leading-[1.9] text-muted">
            خطوات عملية وأمثلة واضحة تساعدك على بناء عالم متماسك، وعيش حواراته،
            ورسم مشاهده من اليوم الأول.
          </p>
        </div>

        {/* 3 Clean Tabs */}
        <div
          role="tablist"
          aria-label="مسارات الاستوديو"
          className="mt-6 grid grid-cols-3 gap-1.5 rounded-2xl border-2 border-ink bg-surface p-1.5 shadow-[3px_3px_0_var(--ink)]"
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
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-[12px] font-bold transition-colors sm:text-[13px]",
                  selected
                    ? "bg-[#1C1917] text-[#FAF7F0] shadow-sm"
                    : "text-ink-soft hover:bg-paper-2",
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    selected ? "text-[#C99A4E]" : "text-gold",
                  )}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Tab Content */}
        <section
          key={track.id}
          role="tabpanel"
          className="animate-fade-up mt-7 space-y-6"
        >
          {/* Overview banner */}
          <div className="rounded-2xl border border-ink/15 bg-surface p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#1C1917] text-[#C99A4E]">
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

          {/* Step-by-step tutorial */}
          <div>
            <h3 className="flex items-center gap-2 font-manga text-[18px] text-ink">
              <span className="h-4 w-1.5 bg-gold" aria-hidden />
              خطوات البداية (1 – 4)
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {track.steps.map((step, index) => (
                <div
                  key={step.title}
                  className="rounded-2xl border border-ink/15 bg-surface p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="brand-latin grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#1C1917] text-[12px] font-black text-[#C99A4E]">
                      0{index + 1}
                    </span>
                    <h4 className="text-[13.5px] font-bold text-ink">{step.title}</h4>
                  </div>
                  <p className="mt-2 text-[12.5px] leading-[1.85] text-muted">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Styled visual UI preview card */}
          <div>
            <h3 className="mb-3 flex items-center gap-2 font-manga text-[18px] text-ink">
              <span className="h-4 w-1.5 bg-gold" aria-hidden />
              كيف يظهر داخل الاستوديو؟
            </h3>
            <GuideVisualPreview tab={track.id} />
          </div>

          {/* Complete practical example */}
          <div className="rounded-2xl border border-gold/45 bg-surface p-5">
            <div className="flex items-center gap-2 text-[13.5px] font-bold text-gold">
              <CheckCircle2 className="h-4 w-4" />
              <span>{track.exampleTitle}</span>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-ink/12 bg-paper p-3.5">
                <p className="text-[11px] font-bold text-muted">ما تكتبه أنت:</p>
                <p className="mt-1.5 whitespace-pre-line text-[12.5px] leading-[1.9] text-ink">
                  {track.exampleInput}
                </p>
              </div>
              <div className="rounded-xl border border-gold/35 bg-paper p-3.5">
                <p className="text-[11px] font-bold text-gold">النتيجة في الاستوديو:</p>
                <p className="mt-1.5 whitespace-pre-line text-[12.5px] leading-[1.9] text-ink">
                  {track.exampleOutput}
                </p>
              </div>
            </div>
          </div>

          {/* Bottom CTA */}
          <div className="flex flex-col items-stretch justify-between gap-3 rounded-2xl border-2 border-ink bg-surface p-5 shadow-[4px_4px_0_var(--ink)] sm:flex-row sm:items-center">
            <div>
              <p className="font-manga text-[18px] text-ink">جاهز للتجربة بنفسك؟</p>
              <p className="mt-0.5 text-[12.5px] text-muted">
                ادخل إلى عالم تجريبي جاهز أو أنشئ عالمك الخاص في ثلاث خطوات.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href={track.ctaHref}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[13px] font-bold text-accent-fg transition-opacity hover:opacity-90"
              >
                <Sparkles className="h-4 w-4 text-gold-bright [html[data-theme='dark']_&]:text-accent-fg" />
                <span>{track.ctaLabel}</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/onboarding"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border-2 border-ink bg-paper px-4 text-[13px] font-bold text-ink hover:bg-paper-2"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>أنشئ عالمًا جديدًا</span>
              </Link>
            </div>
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
