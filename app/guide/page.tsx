/* eslint-disable @next/next/no-img-element */
"use client";

import { FormEvent, Suspense, useState } from "react";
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

const TABS: {
  id: GuideTab;
  label: string;
  icon: typeof BookOpen;
  title: string;
  summary: string;
}[] = [
  {
    id: "bible",
    label: "الكتاب المقدس",
    icon: BookOpen,
    title: "ما هو الكتاب المقدس؟",
    summary:
      "مرجعك الدائم الذي يحفظ قوانين عالمك وصفات شخصياتك حتى لا يتناقض الذكاء الاصطناعي مع قصتك. كل قاعدة تضعها هنا يلتزم بها الاستوديو في كل مشهد تكتبه.",
  },
  {
    id: "roleplay",
    label: "عِش المشهد",
    icon: MessagesSquare,
    title: "كيف تعيش المشهد؟",
    summary:
      "أنت تتحكم في بطل القصة وتكتب أفعاله وحواره، بينما يتولى الذكاء الاصطناعي دور الخصم وتوجيه أحداث المشهد. بعدها يمكنك تحويل الحوار مباشرة إلى سيناريو منسّق.",
  },
  {
    id: "visual",
    label: "ارسم المشهد",
    icon: ImageIcon,
    title: "كيف ترسم المشهد؟",
    summary:
      "يحوّل هذا الاستوديو مشهدك إلى لوحة مانجا مع فقاعات حوار واضحة في الزوايا. اختر الحوار، اضبط الفقاعات، واحفظ اللوحة كصورة جاهزة بنقرة واحدة.",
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
        "تثبّت نظرك خلف القناع الأسود وسط هدير الأمواج، وتتدفق طاقة العناصر بهدوء حول ذراعيك.",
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

  // Tab 2: عِش المشهد interactive state
  const [messages, setMessages] = useState<RoleplayEntry[]>([OPENING_VICTOR]);
  const [customMove, setCustomMove] = useState("");
  const [showScriptPreview, setShowScriptPreview] = useState(false);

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
    if (!trimmed) return;
    const outcome = getActionOutcome(trimmed);
    setMessages((prev) => {
      const idx = prev.length;
      return [
        ...prev,
        { id: `u-${idx}`, role: "user", label: "أنت · Avatar", text: trimmed },
        {
          id: `n-${idx}`,
          role: "narrator",
          label: "الراوي",
          text: outcome.narrator,
        },
        {
          id: `v-${idx}`,
          role: "victor",
          label: "Victor · الخصم",
          text: outcome.victor,
        },
      ];
    });
    setCustomMove("");
  }

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    sendMove(customMove);
  }

  function resetRoleplay() {
    setMessages([OPENING_VICTOR]);
    setCustomMove("");
    setShowScriptPreview(false);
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

        {/* 2-Card Layout per Tab */}
        <div className="mt-5 space-y-4">
          {/* Card 1: Top Explanation Card */}
          <section className="manga-panel animate-fade-up p-4 sm:p-5">
            <h1 className="font-manga text-[22px] leading-tight text-ink sm:text-[25px]">
              {tabMeta.title}
            </h1>
            <p className="mt-2 text-[13.5px] leading-[1.9] text-ink-soft">
              {tabMeta.summary}
            </p>
          </section>

          {/* Card 2: Rich Interactive Playground Card */}
          {activeTab === "bible" ? (
            <section className="manga-panel animate-fade-up space-y-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[11.5px] font-bold text-accent-fg">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>جرّب بنفسك الآن</span>
                </span>
              </div>

              {/* Compact rule chip */}
              <div className="flex items-start gap-2 rounded-xl border border-accent/35 bg-paper px-3 py-2.5 text-[12.5px] font-bold text-ink">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>
                  قانون العالم: لا يوجد سحر — القوة من العناصر الطبيعية الثمانية فقط
                </span>
              </div>

              {/* 2 side-by-side clickable mode pills */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectBibleMode("compatible")}
                  className={
                    "rounded-full border px-3 py-2 text-xs font-bold transition-colors sm:text-[13px] [html[data-style='comic']_&]:rounded-[6px] " +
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
                    "rounded-full border px-3 py-2 text-xs font-bold transition-colors sm:text-[13px] [html[data-style='comic']_&]:rounded-[6px] " +
                    (bibleMode === "contradiction"
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-ink/20 bg-paper text-ink-soft hover:border-ink/40")
                  }
                >
                  جملة متناقضة ✕
                </button>
              </div>

              {/* Sentence preview box */}
              <div className="space-y-3 rounded-xl border border-ink/15 bg-paper p-3.5 sm:p-4">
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
                  <div className="animate-fade-up flex items-center justify-between gap-2 rounded-xl border border-success/35 bg-success/10 px-3 py-2.5 text-[12.5px] font-bold text-success">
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
                  <div className="animate-fade-up rounded-xl border border-danger/35 bg-danger/10 p-3.5">
                    <div className="flex items-start gap-2 text-[12.5px] font-bold text-danger">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>تناقض مع قانون العالم: لا يوجد سحر!</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setContradictionStatus("fixed")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-[12px] font-bold text-accent-fg transition-opacity hover:opacity-90"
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
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-ink/12 bg-surface px-3 py-2 text-[12px] text-muted">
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
            <section className="manga-panel animate-fade-up space-y-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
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

              {/* Live mini-chat container */}
              <div className="max-h-80 space-y-2.5 overflow-y-auto rounded-xl border border-ink/15 bg-paper p-3.5">
                {messages.map((entry) => {
                  if (entry.role === "victor") {
                    return (
                      <div key={entry.id} className="animate-fade-up flex justify-start">
                        <div className="max-w-[88%] rounded-2xl border border-ink/20 bg-[#262320] px-3.5 py-2.5 text-[#FAF7F0]">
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
                      <div key={entry.id} className="animate-fade-up flex justify-end">
                        <div className="max-w-[88%] rounded-2xl bg-accent px-3.5 py-2.5 text-accent-fg">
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
                    <div
                      key={entry.id}
                      className="animate-fade-up caption-box border border-ink/15 bg-surface px-3 py-2.5"
                    >
                      <span className="block text-[10.5px] font-bold text-accent">
                        {entry.label}:
                      </span>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-ink-soft">
                        {entry.text}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* 3 clickable quick-action chips */}
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ACTIONS.map((action) => (
                  <button
                    key={action}
                    type="button"
                    onClick={() => sendMove(action)}
                    className="rounded-full border border-ink/20 bg-paper px-3 py-1.5 text-[11.5px] font-bold text-ink transition-colors hover:border-accent hover:text-accent [html[data-style='comic']_&]:rounded-[6px]"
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
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 text-[12.5px] font-bold text-accent-fg transition-opacity hover:opacity-90"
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
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-ink/25 bg-surface px-4 py-2.5 text-[12.5px] font-bold text-ink transition-colors hover:border-accent hover:text-accent"
              >
                <FileText className="h-4 w-4" />
                <span>حوّل الحوار لسيناريو الكراسة</span>
              </button>

              {showScriptPreview ? (
                <div className="animate-fade-up space-y-2 rounded-xl border border-accent/35 bg-paper p-4 text-[12.5px] leading-[1.9]">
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
            <section className="manga-panel animate-fade-up space-y-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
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
                    <div className="animate-fade-up pointer-events-none absolute top-2 left-2 max-w-[36%] rounded-xl border border-ink/80 bg-white px-2.5 py-1 text-right text-[11px] font-bold leading-tight text-[#1C1917] shadow-sm sm:text-xs">
                      {currentPreset.avatar}
                    </div>

                    {/* Upper-right sky corner (above Victor) */}
                    <div className="animate-fade-up pointer-events-none absolute top-2 right-2 max-w-[36%] rounded-xl border border-ink/80 bg-white px-2.5 py-1 text-right text-[11px] font-bold leading-tight text-[#1C1917] shadow-sm sm:text-xs">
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
                      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-ink/20 transition-colors " +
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
                            "rounded-full border px-3 py-2 text-xs font-bold transition-colors sm:text-[13px] [html[data-style='comic']_&]:rounded-[6px] " +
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
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[13px] font-bold text-accent-fg transition-opacity hover:opacity-90"
                >
                  <Download className="h-4 w-4" />
                  <span>حفظ اللوحة كصورة PNG</span>
                </button>

                {pngSaved ? (
                  <div className="animate-fade-up flex items-center justify-between gap-2 rounded-xl border border-success/35 bg-success/10 px-3.5 py-2.5 text-[12.5px] font-bold text-success">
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
