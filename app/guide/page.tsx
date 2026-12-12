/* eslint-disable @next/next/no-img-element */
"use client";

import { FormEvent, Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  FileText,
  ImageIcon,
  MessagesSquare,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Brand } from "@/components/brand";

type GuideTab = "bible" | "roleplay" | "visual";
type BibleMode = "compatible" | "contradiction";
type ContradictionStatus = "alert" | "fixed" | "ignored";
type DialoguePresetId = "confrontation" | "challenge";

interface RoleplayEntry {
  id: string;
  role: "victor" | "user" | "narrator";
  label: string;
  text: string;
}

interface TabGuideMeta {
  id: GuideTab;
  label: string;
  icon: typeof BookOpen;
  title: string;
  whatIsIt: string;
  whyItMatters: string;
  quickSteps: [string, string, string];
}

const TABS: TabGuideMeta[] = [
  {
    id: "bible",
    label: "الكتاب المقدس",
    icon: BookOpen,
    title: "ما هو الكتاب المقدس؟",
    whatIsIt:
      "مرجع دائم يحفظ قوانين عالمك، نظام القوة، وبطاقات الشخصيات (المظهر والطباع وأسلوب الحوار) في مكان واحد ثابت.",
    whyItMatters:
      "يمنع تناقض الذكاء الاصطناعي مع قصتك؛ فلا يتغير لون درع بطلك فجأة ولا تظهر قدرات تخالف قواعد عالمك.",
    quickSteps: [
      "أضف القوانين الأساسية التي تحكم عالمك مرة واحدة.",
      "ثبّت بطاقة كل شخصية بمظهرها وطريقة حديثها.",
      "اكتب مشاهدك بحرّية وسينبّهك الاستوديو فور أي تعارض.",
    ],
  },
  {
    id: "roleplay",
    label: "عِش المشهد",
    icon: MessagesSquare,
    title: "كيف تعيش المشهد؟",
    whatIsIt:
      "مساحة لعب تفاعلية تتحكم فيها ببطل القصة وتكتب أفعاله وحواره، بينما يدير الذكاء الاصطناعي العالم وينطق بلسان الخصم.",
    whyItMatters:
      "تكسر جمود الصفحة البيضاء وتمنحك حواراً حياً وتوتراً طبيعياً بين الشخصيات قبل تثبيته في السيناريو.",
    quickSteps: [
      "اقرأ جملة الخصم الافتتاحية وتخيّل رد فعل بطلك.",
      "اختر حركة سريعة أو اكتب حركتك وحوارك بحرّية.",
      "حوّل المحادثة بضغطة واحدة إلى سيناريو منسّق في الكراسة.",
    ],
  },
  {
    id: "visual",
    label: "ارسم المشهد",
    icon: ImageIcon,
    title: "كيف ترسم المشهد؟",
    whatIsIt:
      "استوديو بصري يحوّل مشهدك المكتوب إلى لوحة مانجا بنفس الهوية البصرية لعالمك مع فقاعات حوار عربية في الزوايا.",
    whyItMatters:
      "يغنيك عن عناء تنسيق النص العربي فوق الصور ويبقي ملامح الشخصيات واضحة دون أن تغطيها الفقاعات.",
    quickSteps: [
      "ولّد لوحة المواجهة مع الحفاظ على تصميم شخصياتك الثابت.",
      "اضبط فقاعات الحوار في زوايا السماء أو جرّب صياغات مختلفة.",
      "احفظ اللوحة كاملة بصيغة PNG عالية الدقة بنقرة واحدة.",
    ],
  },
];

const QUICK_ACTIONS = [
  "أصدّ الهجوم بدرع صخري",
  "أواجهه بهدوء",
  "أطلق تيار الماء",
] as const;

const OPENING_VICTOR: RoleplayEntry = {
  id: "opening-victor",
  role: "victor",
  label: "Victor · الخصم",
  text: "«لن تخرج من هذه الصخرة سالماً!»",
};

const DIALOGUE_PRESETS: Record<
  DialoguePresetId,
  { label: string; victor: string; avatar: string }
> = {
  confrontation: {
    label: "حوار المواجهة",
    victor: "«لن تهرب الليلة!»",
    avatar: "«لن أحتاج للهرب.»",
  },
  challenge: {
    label: "حوار التحدي",
    victor: "«أرني قوتك الحقيقية!»",
    avatar: "«ستندم على طلبك.»",
  },
};

function parseTab(value: string | null): GuideTab {
  if (value === "roleplay") return "roleplay";
  if (value === "visual" || value === "draw") return "visual";
  return "bible";
}

function getActionOutcome(action: string): {
  narrator: string;
  victor: string;
} {
  if (action.includes("درع") || action.includes("صخر")) {
    return {
      narrator:
        "تنشقّ الصخرة تحت قدميك ويرتفع جدارٌ حجريٌ صلب، فتصطدم به شرارات الظلام وتتناثر في الهواء.",
      victor: "«درع صلب... لكن إلى متى ستصمد خلف الصخور؟»",
    };
  }
  if (action.includes("هدوء") || action.includes("أواجه")) {
    return {
      narrator:
        "تثبّت نظرك خلف القناع الداكن وسط هدير الأمواج، وتتدفق طاقة العناصر بهدوء حول ذراعيك.",
      victor: "«هذا البرود يثير غضبي... أرني ما لديك إذن!»",
    };
  }
  if (action.includes("الماء") || action.includes("تيار")) {
    return {
      narrator:
        "تندفع موجة ماءٍ هادرة من كفّك نحو الحافة الصخرية، فتُطفئ خيوط النار الملتفة حول عباءة Victor.",
      victor: "«تباً! لم أتوقع سرعة العناصر الثمانية هذه!»",
    };
  }
  return {
    narrator:
      "تتردد أصداء حركتك على الصخرة المنعزلة، وتتبدل تيارات الهواء والماء من حولكما استعداداً للاشتباك.",
    victor: "«حركة جريئة يا Avatar... لكن الليلة لم تنتهِ بعد!»",
  };
}

function GuideContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = parseTab(searchParams.get("tab"));

  // Tab 1: الكتاب المقدس interactive state
  const [bibleMode, setBibleMode] = useState<BibleMode>("contradiction");
  const [contradictionStatus, setContradictionStatus] =
    useState<ContradictionStatus>("alert");

  // Tab 2: عِش المشهد interactive state (100% local static simulation)
  const [messages, setMessages] = useState<RoleplayEntry[]>([OPENING_VICTOR]);
  const [customMove, setCustomMove] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [showScriptPreview, setShowScriptPreview] = useState(false);
  const replyTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Tab 3: ارسم المشهد interactive state
  const [showBubbles, setShowBubbles] = useState(true);
  const [preset, setPreset] = useState<DialoguePresetId>("confrontation");
  const [pngSaved, setPngSaved] = useState(false);

  const tabMeta = TABS.find((item) => item.id === activeTab) ?? TABS[0];
  const hasUserMoved = messages.some((m) => m.role === "user");
  const latestUser = [...messages].reverse().find((m) => m.role === "user");
  const latestNarrator = [...messages]
    .reverse()
    .find((m) => m.role === "narrator");
  const latestVictor = [...messages].reverse().find((m) => m.role === "victor");
  const currentPreset = DIALOGUE_PRESETS[preset];

  useEffect(() => {
    return () => {
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (activeTab !== "roleplay") return;
    if (messages.length <= 1 && !isTyping) return;
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeTab, messages.length, isTyping]);

  function switchTab(next: GuideTab) {
    router.replace(`/guide?tab=${next}`, { scroll: false });
  }

  function handleSelectBibleMode(mode: BibleMode) {
    setBibleMode(mode);
    if (mode === "contradiction") {
      setContradictionStatus("alert");
    }
  }

  function sendMove(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;
    const outcome = getActionOutcome(trimmed);
    setMessages((prev) => [
      ...prev,
      { id: `u-${prev.length}`, role: "user", label: "أنت", text: trimmed },
    ]);
    setCustomMove("");
    setIsTyping(true);

    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
    }

    replyTimerRef.current = window.setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: `n-${prev.length}`,
          role: "narrator",
          label: "الراوي",
          text: outcome.narrator,
        },
        {
          id: `v-${prev.length + 1}`,
          role: "victor",
          label: "Victor · الخصم",
          text: outcome.victor,
        },
      ]);
      setIsTyping(false);
      replyTimerRef.current = null;
    }, 450);
  }

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    sendMove(customMove);
  }

  function resetRoleplay() {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    setIsTyping(false);
    setMessages([OPENING_VICTOR]);
    setCustomMove("");
    setShowScriptPreview(false);
  }

  return (
    <div className="min-h-dvh bg-paper text-ink" dir="rtl">
      <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-2 px-4 sm:px-5">
          <Link href="/" aria-label="Origin">
            <Brand withTagline={false} />
          </Link>

          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/20 bg-surface px-3.5 text-[12px] font-bold text-ink hover:border-ink/40"
          >
            <span>رجوع</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-5 sm:pt-8">
        {/* 3-tab pill bar */}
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

        {/* 2-Card Layout per Tab */}
        <div className="mt-5 space-y-5">
          {/* Card 1: Rich 3-Part Explanation Card */}
          <section className="manga-panel p-4 sm:p-6">
            <h1 className="font-manga text-[22px] leading-tight text-ink sm:text-[26px]">
              {tabMeta.title}
            </h1>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-ink/10 bg-paper p-3.5">
                <h2 className="text-[12px] font-bold text-accent">
                  ١. ما هي الأداة؟
                </h2>
                <p className="mt-1.5 text-[13px] leading-[1.85] text-ink-soft">
                  {tabMeta.whatIsIt}
                </p>
              </div>

              <div className="rounded-xl border border-ink/10 bg-paper p-3.5">
                <h2 className="text-[12px] font-bold text-accent">
                  ٢. لماذا تهمك ككاتب؟
                </h2>
                <p className="mt-1.5 text-[13px] leading-[1.85] text-ink-soft">
                  {tabMeta.whyItMatters}
                </p>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-ink/10 bg-paper p-3.5">
              <h2 className="text-[12px] font-bold text-accent">
                ٣. كيف تستخدمها في ٣ خطوات سريعة
              </h2>
              <ol className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-ink">
                {tabMeta.quickSteps.map((step, index) => (
                  <li key={step} className="flex items-start gap-2">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-bold text-accent-fg">
                      {index + 1}
                    </span>
                    <span className="text-ink-soft">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* Card 2: Interactive Playground Card */}
          {activeTab === "bible" ? (
            <section className="manga-panel space-y-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[11.5px] font-bold text-accent-fg">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>جرّب بنفسك الآن</span>
                </span>
                <span className="text-[11.5px] font-bold text-muted">
                  مرجع القوانين والشخصيات
                </span>
              </div>

              {/* Vivid Story-World Example: Rule + Character */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-accent/35 bg-paper p-3.5">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-accent">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>قانون العالم</span>
                  </div>
                  <p className="mt-1.5 text-[12.5px] font-medium leading-[1.8] text-ink">
                    «لا يوجد سحر في هذا العالم — القوة تعتمد على العناصر الطبيعية الثمانية فقط (الماء، الصخر، النار، الهواء، البرق، الجليد، المعدن، والظلال).»
                  </p>
                </div>

                <div className="rounded-xl border border-ink/15 bg-paper p-3.5">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-accent">
                    <UserRound className="h-4 w-4 shrink-0" />
                    <span>بطاقة الشخصية</span>
                  </div>
                  <p className="mt-1.5 text-[12.5px] font-medium leading-[1.8] text-ink">
                    «Avatar: هادئ، يتحكم بالعناصر الثمانية، يرتدي قناعاً داكناً ودرعاً أخضر وطوبياً — لا يتراجع أثناء المواجهة.»
                  </p>
                </div>
              </div>

              {/* 2 side-by-side clickable mode pills */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleSelectBibleMode("compatible")}
                  className={
                    "rounded-full border px-3 py-2 text-xs font-bold sm:text-[13px] [html[data-style='comic']_&]:rounded-[6px] " +
                    (bibleMode === "compatible"
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-ink/20 bg-paper text-ink-soft hover:border-ink/40")
                  }
                >
                  جملة متوافقة
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectBibleMode("contradiction")}
                  className={
                    "rounded-full border px-3 py-2 text-xs font-bold sm:text-[13px] [html[data-style='comic']_&]:rounded-[6px] " +
                    (bibleMode === "contradiction"
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-ink/20 bg-paper text-ink-soft hover:border-ink/40")
                  }
                >
                  جملة متناقضة ✕
                </button>
              </div>

              {/* Sentence preview box */}
              <div className="space-y-3 rounded-xl border border-ink/15 bg-paper p-4">
                <p className="text-[11px] font-bold text-muted">
                  معاينة الجملة في المشهد:
                </p>
                <p className="text-[13.5px] font-bold leading-[1.9] text-ink">
                  {bibleMode === "compatible"
                    ? "«رفع Avatar يده فانفجر تيار من الماء والصخر حول الصخرة.»"
                    : contradictionStatus === "fixed"
                      ? "«استدعى البطل عاصفة من الضباب ليتوارى عن الأنظار.»"
                      : "«تمتم البطل بتعويذة سحرية ليختفي في الهواء.»"}
                </p>

                {bibleMode === "compatible" || contradictionStatus === "fixed" ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-success/35 bg-success/10 px-3.5 py-2.5 text-[12.5px] font-bold text-success">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>متوافق مع الكتاب المقدس ✓</span>
                    </span>
                    {bibleMode === "contradiction" ? (
                      <button
                        type="button"
                        onClick={() => setContradictionStatus("alert")}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-soft hover:text-ink"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>إعادة</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {bibleMode === "contradiction" &&
                contradictionStatus === "alert" ? (
                  <div className="rounded-xl border border-danger/35 bg-danger/10 p-3.5">
                    <div className="flex items-start gap-2 text-[12.5px] font-bold text-danger">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>تناقض مع قانون العالم: لا يوجد سحر!</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setContradictionStatus("fixed")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-[12px] font-bold text-accent-fg hover:opacity-90"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>تصحيح تلقائي</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setContradictionStatus("ignored")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-ink/20 bg-surface px-3.5 py-2 text-[12px] font-bold text-ink-soft hover:text-ink"
                      >
                        <span>تجاهل</span>
                      </button>
                    </div>
                  </div>
                ) : null}

                {bibleMode === "contradiction" &&
                contradictionStatus === "ignored" ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-ink/12 bg-surface px-3.5 py-2.5 text-[12px] text-muted">
                    <span>تم تجاهل التنبيه وبقيت الجملة كما هي.</span>
                    <button
                      type="button"
                      onClick={() => setContradictionStatus("alert")}
                      className="inline-flex items-center gap-1 font-bold text-accent hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>إعادة الفحص</span>
                    </button>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {activeTab === "roleplay" ? (
            <section className="manga-panel space-y-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[11.5px] font-bold text-accent-fg">
                  <MessagesSquare className="h-3.5 w-3.5" />
                  <span>محاكي المشهد الحي</span>
                </span>
                {hasUserMoved ? (
                  <button
                    type="button"
                    onClick={resetRoleplay}
                    className="inline-flex items-center gap-1 text-[11.5px] font-bold text-muted hover:text-ink"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>إعادة المحاولة</span>
                  </button>
                ) : null}
              </div>

              {/* Clean Messaging-App Chat Container */}
              <div className="overflow-hidden rounded-2xl border border-ink/15 bg-paper">
                {/* Chat Header */}
                <div className="flex items-center justify-between border-b border-ink/10 bg-surface px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full bg-success"
                      aria-hidden="true"
                    />
                    <span className="text-[12.5px] font-bold text-ink">
                      Victor · الخصم
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-muted">
                    مشهد المواجهة
                  </span>
                </div>

                {/* Fixed-height Scrollable Messages Area */}
                <div className="scroll-slim h-64 space-y-3 overflow-y-auto p-3.5">
                  {messages.map((entry) => {
                    if (entry.role === "victor") {
                      return (
                        <div key={entry.id} className="flex justify-start">
                          <div className="max-w-[85%] rounded-2xl border border-ink/15 bg-[#262320] px-3.5 py-2.5 text-[#FAF7F0]">
                            <span className="block text-[10px] font-bold text-[#E5B869]">
                              {entry.label}
                            </span>
                            <p className="mt-0.5 text-[12.5px] leading-relaxed">
                              {entry.text}
                            </p>
                          </div>
                        </div>
                      );
                    }
                    if (entry.role === "user") {
                      return (
                        <div key={entry.id} className="flex justify-end">
                          <div className="max-w-[85%] rounded-2xl bg-accent px-3.5 py-2.5 text-accent-fg">
                            <span className="block text-[10px] font-bold opacity-90">
                              أنت
                            </span>
                            <p className="mt-0.5 text-[12.5px] leading-relaxed">
                              {entry.text}
                            </p>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div key={entry.id} className="flex justify-center py-0.5">
                        <p className="max-w-[92%] rounded-full bg-paper-2 px-3.5 py-1.5 text-center text-[11.5px] leading-relaxed text-ink-soft">
                          <span className="font-bold text-accent">
                            {entry.label}:{" "}
                          </span>
                          {entry.text}
                        </p>
                      </div>
                    );
                  })}

                  {isTyping ? (
                    <div className="flex justify-start">
                      <div className="rounded-2xl border border-ink/10 bg-surface px-3.5 py-2 text-[11.5px] font-bold text-muted">
                        Victor يكتب...
                      </div>
                    </div>
                  ) : null}

                  <div ref={chatEndRef} />
                </div>
              </div>

              {/* 3 clickable quick-action chips */}
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ACTIONS.map((action) => (
                  <button
                    key={action}
                    type="button"
                    disabled={isTyping}
                    onClick={() => sendMove(action)}
                    className="rounded-full border border-ink/20 bg-paper px-3 py-1.5 text-[11.5px] font-bold text-ink hover:border-accent hover:text-accent disabled:opacity-50 [html[data-style='comic']_&]:rounded-[6px]"
                  >
                    {action}
                  </button>
                ))}
              </div>

              {/* Real text input + var(--accent) Submit button */}
              <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={customMove}
                  onChange={(e) => setCustomMove(e.target.value)}
                  placeholder="اكتب حركتك..."
                  aria-label="اكتب حركتك"
                  className="ink-input h-10 min-w-0 flex-1 px-3 text-[13px] text-ink placeholder:text-muted"
                />
                <button
                  type="submit"
                  disabled={isTyping || !customMove.trim()}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 text-[12.5px] font-bold text-accent-fg hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5 rotate-180" />
                  <span>إرسال</span>
                </button>
              </form>

              {/* Full-width outline button to toggle script preview */}
              <button
                type="button"
                onClick={() => setShowScriptPreview((prev) => !prev)}
                aria-expanded={showScriptPreview}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-ink/25 bg-surface px-4 py-2.5 text-[12.5px] font-bold text-ink hover:border-accent hover:text-accent"
              >
                <FileText className="h-4 w-4" />
                <span>حوّل الحوار لسيناريو الكراسة</span>
              </button>

              {showScriptPreview ? (
                <div className="space-y-2 rounded-xl border border-accent/35 bg-paper p-4 text-[12.5px] leading-[1.9]">
                  <p className="text-[11px] font-bold text-accent">
                    معاينة السيناريو المنسّق:
                  </p>
                  <p className="text-ink-soft">
                    <strong>وصف المشهد:</strong>{" "}
                    {latestNarrator
                      ? latestNarrator.text
                      : "أمواج غاضبة تضرب الصخرة المنعزلة تحت ضوء القمر، والظلال المشتعلة تحيط بـ Victor."}
                  </p>
                  <p className="text-ink">
                    <strong className="brand-latin text-accent">Victor:</strong>{" "}
                    {latestVictor ? latestVictor.text : OPENING_VICTOR.text}
                  </p>
                  <p className="text-ink">
                    <strong className="brand-latin text-accent">Avatar:</strong>{" "}
                    {latestUser
                      ? `«${latestUser.text}»`
                      : "«تقدّم خطوة أخرى إذن... ولنرَ إن كانت ظلالك تصمد أمام العناصر الثمانية.»"}
                  </p>
                </div>
              ) : null}
            </section>
          ) : null}

          {activeTab === "visual" ? (
            <section className="manga-panel space-y-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
                <h2 className="font-manga text-[19px] text-ink sm:text-[21px]">
                  استوديو اللوحة والفقاعات
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[11px] font-bold text-accent-fg">
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>معاينة حيّة</span>
                </span>
              </div>

              {/* Manga panel with 2 compact speech bubbles strictly in top-left & top-right sky corners */}
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-ink/20 bg-paper-2">
                <img
                  src="/guide-manga-panel.jpg"
                  alt="لوحة المواجهة بين Avatar و Victor"
                  className="h-full w-full object-cover"
                />

                {showBubbles ? (
                  <>
                    {/* Upper-left sky corner (above Avatar) */}
                    <div className="pointer-events-none absolute top-2 left-2 max-w-[36%] rounded-xl border border-ink/80 bg-white px-2.5 py-1 text-right text-[11px] font-bold leading-tight text-[#1C1917] shadow-sm sm:text-xs">
                      {currentPreset.avatar}
                    </div>

                    {/* Upper-right sky corner (above Victor) */}
                    <div className="pointer-events-none absolute top-2 right-2 max-w-[36%] rounded-xl border border-ink/80 bg-white px-2.5 py-1 text-right text-[11px] font-bold leading-tight text-[#1C1917] shadow-sm sm:text-xs">
                      {currentPreset.victor}
                    </div>
                  </>
                ) : null}
              </div>

              {/* Interactive Controls */}
              <div className="space-y-3">
                {/* Toggle switch "إظهار الفقاعات" */}
                <div className="flex items-center justify-between rounded-xl border border-ink/15 bg-paper px-3.5 py-2.5">
                  <span className="text-[13px] font-bold text-ink">
                    إظهار الفقاعات
                  </span>
                  <button
                    type="button"
                    role="switch"
                    dir="ltr"
                    aria-checked={showBubbles}
                    aria-label="إظهار الفقاعات"
                    onClick={() => setShowBubbles((prev) => !prev)}
                    className={
                      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-ink/20 " +
                      (showBubbles ? "bg-accent" : "bg-surface-3")
                    }
                  >
                    <span
                      className={
                        "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform " +
                        (showBubbles ? "translate-x-6" : "translate-x-1")
                      }
                    />
                  </button>
                </div>

                {/* 2 dialogue preset pills */}
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(DIALOGUE_PRESETS) as DialoguePresetId[]).map(
                    (key) => {
                      const active = preset === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setPreset(key);
                            setShowBubbles(true);
                          }}
                          className={
                            "rounded-full border px-3 py-2 text-xs font-bold sm:text-[13px] [html[data-style='comic']_&]:rounded-[6px] " +
                            (active
                              ? "border-accent bg-accent text-accent-fg"
                              : "border-ink/20 bg-paper text-ink-soft hover:border-ink/40")
                          }
                        >
                          {DIALOGUE_PRESETS[key].label}
                        </button>
                      );
                    },
                  )}
                </div>

                {/* Full-width var(--accent) Save PNG button */}
                <button
                  type="button"
                  onClick={() => setPngSaved(true)}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[13px] font-bold text-accent-fg hover:opacity-90"
                >
                  <Download className="h-4 w-4" />
                  <span>حفظ اللوحة كصورة PNG</span>
                </button>

                {pngSaved ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-success/35 bg-success/10 px-3.5 py-2.5 text-[12.5px] font-bold text-success">
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="h-4 w-4 shrink-0" />
                      <span>تم تجهيز اللوحة بصيغة PNG بدقة عالية ✓</span>
                    </span>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>

        {/* Single Bottom CTA Button to /dashboard */}
        <div className="mt-6 flex justify-center">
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
