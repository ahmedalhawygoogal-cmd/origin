"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { textareaClass } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import { useStudio } from "@/lib/data";
import { cn } from "@/lib/utils";

const genres = ["scifi", "superhero", "fantasy", "thriller"] as const;
const tones = ["dark", "epic", "hopeful", "satirical"] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const { actions } = useStudio();
  const [step, setStep] = useState(0);
  const [genre, setGenre] = useState<string>("scifi");
  const [tone, setTone] = useState<string>("dark");
  const [hero, setHero] = useState("");
  const [generating, setGenerating] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const total = 3;

  async function generate() {
    setGenerating(true);
    await new Promise((resolve) => setTimeout(resolve, 900));
    const id = actions.createStarterProject({ genre, tone, hero });
    setCreatedId(id);
    setGenerating(false);
  }

  if (createdId) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-5 py-16">
        <div className="animate-fade-up rounded-2xl border border-line bg-surface p-7 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-accent/30 bg-[#171208] text-accent">
            <Sparkles className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-xl font-semibold">{t("onboarding.result.title")}</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            {t("onboarding.result.body")}
          </p>
          <Button
            variant="primary"
            size="lg"
            className="mt-6 w-full"
            onClick={() => router.push(`/p/${createdId}/script`)}
          >
            {t("onboarding.enterStudio")}
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <Link
            href="/dashboard"
            className="mt-3 block text-[12px] text-muted hover:text-fg"
          >
            {t("nav.backToDashboard")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 py-8">
      <header className="flex items-center justify-between">
        <Link href="/" aria-label="Origin">
          <Brand withTagline={false} />
        </Link>
        <Link
          href="/dashboard"
          className="text-[12px] text-muted transition-colors hover:text-fg"
        >
          {t("onboarding.skip")}
        </Link>
      </header>

      <div className="mt-8">
        <div className="flex items-center gap-1.5">
          {Array.from({ length: total }).map((_, index) => (
            <span
              key={index}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors",
                index <= step ? "bg-accent" : "bg-surface-3",
              )}
            />
          ))}
        </div>
        <p className="mt-2 text-[11.5px] text-muted">
          {t("onboarding.step", { current: step + 1, total })}
        </p>
      </div>

      <main className="flex flex-1 flex-col justify-center py-10">
        {step === 0 ? (
          <section className="animate-fade-up">
            <h1 className="text-2xl font-semibold leading-snug">
              {t("onboarding.q.genre")}
            </h1>
            <div className="mt-6 grid grid-cols-2 gap-2.5">
              {genres.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setGenre(item)}
                  className={cn(
                    "rounded-2xl border px-4 py-5 text-start transition-colors",
                    genre === item
                      ? "border-accent/60 bg-[#171208] text-fg"
                      : "border-line bg-surface text-muted hover:text-fg",
                  )}
                >
                  <span className="text-[15px] font-medium">
                    {t(`genre.${item}`)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {step === 1 ? (
          <section className="animate-fade-up">
            <h1 className="text-2xl font-semibold leading-snug">
              {t("onboarding.q.tone")}
            </h1>
            <div className="mt-6 grid grid-cols-2 gap-2.5">
              {tones.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTone(item)}
                  className={cn(
                    "rounded-2xl border px-4 py-5 text-start transition-colors",
                    tone === item
                      ? "border-accent/60 bg-[#171208] text-fg"
                      : "border-line bg-surface text-muted hover:text-fg",
                  )}
                >
                  <span className="text-[15px] font-medium">
                    {t(`tone.${item}`)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="animate-fade-up">
            <h1 className="text-2xl font-semibold leading-snug">
              {t("onboarding.q.hero")}
            </h1>
            <textarea
              dir="auto"
              value={hero}
              onChange={(event) => setHero(event.target.value)}
              placeholder={t("onboarding.heroPlaceholder")}
              rows={4}
              className={cn(textareaClass, "bidi mt-6 bg-surface")}
            />
            <p className="mt-2 text-[11.5px] text-muted">
              {t("common.optional")}
            </p>
          </section>
        ) : null}
      </main>

      <footer className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          onClick={() => (step === 0 ? router.push("/dashboard") : setStep(step - 1))}
          disabled={generating}
        >
          {t("common.back")}
        </Button>

        {step < total - 1 ? (
          <Button variant="primary" size="lg" onClick={() => setStep(step + 1)}>
            {t("common.continue")}
            <ArrowLeft className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            variant="primary"
            size="lg"
            onClick={generate}
            disabled={generating}
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("onboarding.generating")}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {t("onboarding.generate")}
              </>
            )}
          </Button>
        )}
      </footer>
    </div>
  );
}
