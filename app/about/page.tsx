"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Compass,
  Layers,
  Rocket,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Brand } from "@/components/brand";

const ABOUT_CARDS = [
  {
    title: "ما هو Origin؟",
    body: "استوديو عربي متكامل لبناء العوالم وكتابة القصص والمانجا بالذكاء الاصطناعي.",
    icon: Sparkles,
  },
  {
    title: "من وراء التطبيق؟",
    body: null,
    icon: UserRound,
  },
  {
    title: "لماذا بُني Origin؟",
    body: "لجمع قوانين العالم (الكتاب المقدس)، كراسة الكتابة والقلم، تقمص الشخصيات، ورسم لوحات المانجا في مكان واحد مترابط.",
    icon: Layers,
  },
  {
    title: "المستقبل المتوقع",
    body: "تطوير مساعد ذكي مخصص للكاتب، دعم فصول مانجا كاملة متعددة اللوحات، وتجربة نشر ومشاركة أوسع للقصص المصورة.",
    icon: Rocket,
  },
] as const;

export default function AboutPage() {
  return (
    <div className="min-h-dvh bg-paper text-ink" dir="rtl">
      <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-3 sm:px-4">
          <Link href="/" aria-label="Origin" className="shrink-0">
            <Brand withTagline={false} />
          </Link>
          <Link
            href="/settings"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-ink/15 bg-surface px-3 text-[11.5px] font-bold text-ink hover:border-ink/35"
          >
            <span>رجوع</span>
            <ArrowLeft className="h-3 w-3" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 pb-20 pt-5 sm:px-5 sm:pt-7">
        <div className="flex items-center gap-2">
          <Compass className="h-5 w-5 text-accent" />
          <h1 className="font-manga text-[26px] leading-tight text-ink">
            حول Origin
          </h1>
        </div>

        <div className="space-y-3.5">
          {ABOUT_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <section key={card.title} className="manga-panel p-5">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h2 className="font-manga text-[18px] leading-tight text-ink">
                    {card.title}
                  </h2>
                </div>
                <p className="mt-3 text-[13.5px] leading-[1.9] text-ink-soft">
                  {card.body ?? (
                    <>
                      فكرة وتطوير{" "}
                      <strong className="font-bold text-ink">أحمد الحاوي</strong>{" "}
                      — صُمّم ليكون مساحة عربية مريحة تجمع الكتّاب والمؤلفين
                      بأدوات احترافية بدون تعقيد.
                    </>
                  )}
                </p>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
