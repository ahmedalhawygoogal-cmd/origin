"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Compass,
  Cpu,
  ImageIcon,
  Layers,
  MessagesSquare,
  PenTool,
  Rocket,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { AgentEntryButton } from "@/components/agent/agent-entry-button";

const CORE_TOOLS = [
  {
    name: "دليل القصة",
    desc: "مرجع دائم لقوانين العالم، أنظمة القوة، وبطاقات الشخصيات.",
    icon: BookOpen,
  },
  {
    name: "كراسة الكتابة والقلم الذكي",
    desc: "مساحة كتابة عربية هادئة مع إكمال واقتراحات تحترم سياق قصتك.",
    icon: PenTool,
  },
  {
    name: "عِش المشهد (تقمّص الشخصيات)",
    desc: "حوار حي تتقمّص فيه البطل ويردّ عليك العالم والخصوم ثم تحفظه كسيناريو.",
    icon: MessagesSquare,
  },
  {
    name: "رسم لوحات المانجا",
    desc: "توليد لوحات بصرية متناسقة مع هوية شخصياتك وبأبعاد متعددة وفقاعات عربية.",
    icon: ImageIcon,
  },
  {
    name: "وضع القراءة المجمّع",
    desc: "قراءة فصولك ولوحاتك بتسلسل عمودي أو صفحة بصفحة دون تشتيت.",
    icon: Layers,
  },
] as const;

export default function AboutPage() {
  const router = useRouter();

  function back() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.replace("/settings");
    }
  }

  return (
    <div className="min-h-dvh bg-paper text-ink" dir="rtl">
      <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Link href="/" aria-label="Origin" className="shrink-0">
              <Brand withTagline={false} />
            </Link>
            <AgentEntryButton />
          </div>
          <button
            type="button"
            onClick={back}
            aria-label="رجوع"
            title="رجوع"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink active:bg-surface-3"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 pb-20 pt-5 sm:px-5 sm:pt-7">
        <div className="flex items-center gap-2">
          <Compass className="h-5 w-5 text-accent" />
          <h1 className="font-manga text-[26px] leading-tight text-ink">
            عن Origin
          </h1>
        </div>

        <div className="space-y-4">
          {/* 1. ما هو Origin؟ */}
          <section className="manga-panel p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg">
                <Sparkles className="h-4 w-4" />
              </span>
              <h2 className="font-manga text-[18px] leading-tight text-ink">
                ما هو Origin؟
              </h2>
            </div>
            <p className="mt-3 text-[13.5px] leading-[1.9] text-ink-soft">
              استوديو عربي متكامل لبناء العوالم وكتابة القصص والمانجا بالذكاء
              الاصطناعي. يجمع لك كل ما تحتاجه من الفكرة الأولى وحتى المشهد
              المرسوم في مساحة واحدة منظّمة وواضحة.
            </p>
          </section>

          {/* 2. من وراء التطبيق ولمن صُمّم؟ */}
          <section className="manga-panel p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg">
                <UserRound className="h-4 w-4" />
              </span>
              <h2 className="font-manga text-[18px] leading-tight text-ink">
                من وراء التطبيق ولمن صُمّم؟
              </h2>
            </div>
            <p className="mt-3 text-[13.5px] leading-[1.9] text-ink-soft">
              فكرة وتطوير{" "}
              <strong className="font-bold text-ink">أحمد الحاوي</strong>، موجّه
              للروائيين وكتّاب السيناريو وصنّاع المانجا والكوميكس لتجميع أفكارهم
              وبناء عوالمهم في بيئة عربية مريحة بدون تعقيد.
            </p>
          </section>

          {/* 3. كيف يعمل من الداخل؟ */}
          <section className="manga-panel p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg">
                <Cpu className="h-4 w-4" />
              </span>
              <h2 className="font-manga text-[18px] leading-tight text-ink">
                كيف يعمل من الداخل؟
              </h2>
            </div>
            <p className="mt-3 text-[13.5px] leading-[1.9] text-ink-soft">
              يعتمد على منسّق ذكي يربط دليل القصة (قوانين العالم والشخصيات)
              بكل مشهد تكتبه أو تعيشه أو ترسمه، حتى تبقى القصة متماسكة ولا
              تتعارض التفاصيل أو ملامح الشخصيات بين الفصول.
            </p>
          </section>

          {/* 4. أدواته الأساسية */}
          <section className="manga-panel p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg">
                <Layers className="h-4 w-4" />
              </span>
              <h2 className="font-manga text-[18px] leading-tight text-ink">
                أدواته الأساسية
              </h2>
            </div>
            <ul className="mt-3.5 space-y-2.5">
              {CORE_TOOLS.map((tool) => {
                const Icon = tool.icon;
                return (
                  <li
                    key={tool.name}
                    className="flex items-start gap-3 rounded-xl border border-ink/10 bg-paper p-3"
                  >
                    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-paper-2 text-accent">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-[13px] font-bold text-ink">
                        {tool.name}
                      </h3>
                      <p className="mt-0.5 text-[12.5px] leading-[1.75] text-ink-soft">
                        {tool.desc}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* 5. المستقبل المتوقع */}
          <section className="manga-panel p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg">
                <Rocket className="h-4 w-4" />
              </span>
              <h2 className="font-manga text-[18px] leading-tight text-ink">
                المستقبل المتوقع
              </h2>
            </div>
            <p className="mt-3 text-[13.5px] leading-[1.9] text-ink-soft">
              إضافة مساعد ذكي تفاعلي (شات بوت) للكاتب يرافقه في التخطيط
              والمراجعة، دعم فصول مانجا متعددة اللوحات بتسلسل متكامل، وتطوير
              أدوات النشر والمشاركة الاحترافية للقصص المصورة.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
