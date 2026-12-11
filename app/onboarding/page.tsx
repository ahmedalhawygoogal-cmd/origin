"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { textareaClass, inputClass } from "@/components/ui/field";
import { Field } from "@/components/ui/field";
import { t, type MessageKey } from "@/lib/i18n";
import { useStudio } from "@/lib/data";
import { buildFallbackProposal, type OnboardingProposal } from "@/lib/data/starter";
import { cn } from "@/lib/utils";

const genres = ["scifi", "superhero", "fantasy", "thriller"] as const;
const tones = ["dark", "epic", "mysterious", "satirical"] as const;
const formats = ["prose", "script", "manga"] as const;
const visuals = [
  "manga_bw",
  "anime_cinematic",
  "comic_bold",
  "cyberpunk_neon",
] as const;

const blockLabel: Record<string, MessageKey> = {
  action: "scene.block.action",
  dialogue: "scene.block.dialogue",
  parenthetical: "scene.block.parenthetical",
  transition: "scene.block.transition",
};

const keyLabel = (group: "genre" | "tone" | "format" | "visual", key: string) =>
  t(`${group}.${key}` as MessageKey);

export default function OnboardingPage() {
  const router = useRouter();
  const { actions } = useStudio();
  const [step, setStep] = useState(0);
  const [genre, setGenre] = useState<string>("scifi");
  const [tone, setTone] = useState<string>("dark");
  const [format, setFormat] = useState<string>("script");
  const [visualStyle, setVisualStyle] = useState<string>("anime_cinematic");
  const [title, setTitle] = useState("");
  const [hero, setHero] = useState("");
  const [idea, setIdea] = useState("");
  const [generating, setGenerating] = useState(false);
  const [proposal, setProposal] = useState<OnboardingProposal | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [manual, setManual] = useState(false);

  const total = 6;
  const answers = { genre, tone, format, visualStyle, title, hero, idea };
  const previewing = proposal !== null && step === total;

  async function generate() {
    if (generating) return;
    setGenerating(true);
    try {
      const response = await fetch("/api/ai/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(answers),
      });
      if (!response.ok) throw new Error(`onboarding ${response.status}`);
      const payload = (await response.json()) as { proposal?: OnboardingProposal };
      if (!payload.proposal) throw new Error("onboarding: empty proposal");
      setProposal(payload.proposal);
      setStep(total);
    } catch {
      // No route (mock mode) or no network: never dead-end the writer.
      setProposal(buildFallbackProposal(answers));
      setStep(total);
    } finally {
      setGenerating(false);
    }
  }

  function approve() {
    if (!proposal) return;
    const id = actions.createProjectFromProposal(proposal);
    setManual(false);
    setCreatedId(id);
  }

  function createManually() {
    const id = actions.createManualProject(answers);
    setManual(true);
    setCreatedId(id);
  }

  if (createdId) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-14 sm:px-5">
        <div className="manga-panel animate-fade-up p-6 text-center sm:p-7">
          <span className="mx-auto grid h-12 w-12 place-items-center border-2 border-ink bg-accent text-accent-fg shadow-[2px_2px_0_var(--ink)]">
            <Sparkles className="h-5 w-5" />
          </span>
          <h1 className="mt-4 font-manga text-[24px] leading-tight">
            {t(manual ? "onboarding.result.manualTitle" : "onboarding.result.title")}
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            {t(manual ? "onboarding.result.manualBody" : "onboarding.result.body")}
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
            className="mt-3 block text-[12px] font-bold text-muted hover:text-ink"
          >
            {t("nav.backToDashboard")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 py-6 sm:px-5 sm:py-8">
      <header className="flex items-center justify-between gap-2">
        <Link href="/" aria-label="Origin" className="min-w-0">
          <Brand withTagline={false} />
        </Link>
        <Link
          href="/dashboard"
          className="shrink-0 text-[12px] font-bold text-muted transition-colors hover:text-ink"
        >
          {t("onboarding.skip")}
        </Link>
      </header>

      <div className="mt-7">
        <div className="flex items-center gap-1.5">
          {Array.from({ length: total }).map((_, index) => (
            <span
              key={index}
              className={cn(
                "h-2 flex-1 border border-ink transition-colors",
                index <= step ? "bg-accent" : "bg-surface",
              )}
            />
          ))}
        </div>
        <p className="mt-2 text-[11px] font-bold text-muted">
          {t("onboarding.step", {
            current: Math.min(step + 1, total),
            total,
          })}
        </p>
      </div>

      <main className="flex flex-1 flex-col justify-center py-8">
        {step === 0 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[26px] leading-tight">
              {t("onboarding.q.genre")}
            </h1>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {genres.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setGenre(item)}
                  aria-pressed={genre === item}
                  className={cn(
                    "min-w-0 border-2 border-ink px-3 py-5 text-start transition-all",
                    genre === item
                      ? "bg-accent text-accent-fg shadow-[3px_3px_0_var(--ink)]"
                      : "bg-surface text-ink hover:bg-paper-2",
                  )}
                >
                  <span className="font-manga text-[17px] leading-tight">
                    {t(`genre.${item}`)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {step === 1 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[26px] leading-tight">
              {t("onboarding.q.tone")}
            </h1>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {tones.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTone(item)}
                  aria-pressed={tone === item}
                  className={cn(
                    "min-w-0 border-2 border-ink px-3 py-5 text-start transition-all",
                    tone === item
                      ? "bg-accent text-accent-fg shadow-[3px_3px_0_var(--ink)]"
                      : "bg-surface text-ink hover:bg-paper-2",
                  )}
                >
                  <span className="font-manga text-[17px] leading-tight">
                    {t(`tone.${item}`)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[26px] leading-tight">
              {t("onboarding.q.format")}
            </h1>
            <div className="mt-5 grid grid-cols-1 gap-2.5">
              {formats.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFormat(item)}
                  aria-pressed={format === item}
                  className={cn(
                    "min-w-0 border-2 border-ink px-3 py-4 text-start transition-all",
                    format === item
                      ? "bg-accent text-accent-fg shadow-[3px_3px_0_var(--ink)]"
                      : "bg-surface text-ink hover:bg-paper-2",
                  )}
                >
                  <span className="font-manga text-[17px] leading-tight">
                    {t(`format.${item}`)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[26px] leading-tight">
              {t("onboarding.q.visual")}
            </h1>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {visuals.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setVisualStyle(item)}
                  aria-pressed={visualStyle === item}
                  className={cn(
                    "min-w-0 border-2 border-ink px-3 py-5 text-start transition-all",
                    visualStyle === item
                      ? "bg-accent text-accent-fg shadow-[3px_3px_0_var(--ink)]"
                      : "bg-surface text-ink hover:bg-paper-2",
                  )}
                >
                  <span className="font-manga text-[15px] leading-tight">
                    {t(`visual.${item}`)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {step === 4 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[26px] leading-tight">
              {t("onboarding.q.world")}
            </h1>
            <div className="mt-5 space-y-3.5">
              <Field label={t("settings.projectTitle")} htmlFor="title">
                <input
                  id="title"
                  dir="auto"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className={cn(inputClass, "bidi")}
                  placeholder={t("settings.projectTitle")}
                />
              </Field>
              <Field label={t("onboarding.q.hero")} htmlFor="hero">
                <textarea
                  id="hero"
                  dir="auto"
                  value={hero}
                  onChange={(event) => setHero(event.target.value)}
                  placeholder={t("onboarding.heroPlaceholder")}
                  rows={4}
                  className={cn(textareaClass, "bidi text-[14px]")}
                />
              </Field>
              <p className="text-[11px] text-muted">{t("common.optional")}</p>
            </div>
          </section>
        ) : null}

        {step === 5 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[23px] leading-snug sm:text-[26px]">
              {t("onboarding.q.idea")}
            </h1>
            <div className="mt-4">
              <textarea
                id="idea"
                dir="auto"
                value={idea}
                onChange={(event) => setIdea(event.target.value)}
                placeholder={t("onboarding.ideaPlaceholder")}
                rows={10}
                className={cn(textareaClass, "bidi text-[14px] leading-[1.95]")}
              />
              <p className="mt-2 text-[11px] text-muted">{t("common.optional")}</p>
            </div>
          </section>
        ) : null}

        {previewing && proposal ? (
          <section className="animate-fade-up space-y-3">
            <div>
              <h1 className="font-manga text-[24px] leading-tight">
                {t("onboarding.preview.title")}
              </h1>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                {t("onboarding.preview.body")}
              </p>
            </div>

            {proposal.source === "fallback" ? (
              <p className="border border-ink/40 bg-paper-2 px-2.5 py-2 text-[11px] leading-relaxed text-ink-soft">
                {t("onboarding.preview.fallback")}
              </p>
            ) : null}

            <div className="manga-panel p-3.5">
              <h2 className="font-manga text-[19px] leading-tight">{proposal.title}</h2>
              <p dir="auto" className="bidi mt-1.5 text-[12.5px] leading-relaxed text-muted">
                {proposal.logline}
              </p>
              <p dir="auto" className="bidi mt-2 text-[12.5px] leading-[1.9]">
                {proposal.summary}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5 border-t-2 border-ink/10 pt-2 text-[10.5px] font-bold text-ink-soft">
                <span className="border border-ink/30 bg-paper-2 px-1.5 py-0.5">
                  {keyLabel("genre", proposal.genre)}
                </span>
                <span className="border border-ink/30 bg-paper-2 px-1.5 py-0.5">
                  {keyLabel("tone", proposal.tone)}
                </span>
                <span className="border border-ink/30 bg-paper-2 px-1.5 py-0.5">
                  {keyLabel("format", proposal.format)}
                </span>
                <span className="border border-ink/30 bg-paper-2 px-1.5 py-0.5">
                  {keyLabel("visual", proposal.visualStyle)}
                </span>
              </div>
              <div className="mt-2 flex gap-1" aria-hidden>
                {proposal.style_lock.palette.slice(0, 5).map((color) => (
                  <span
                    key={color}
                    className="h-5 flex-1 border border-ink"
                    style={{ background: color }}
                  />
                ))}
              </div>
            </div>

            <div className="manga-panel p-3.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wide text-muted">
                {t("onboarding.preview.rules")}
              </h2>
              <ul className="mt-2 space-y-2">
                {proposal.rules.map((rule) => (
                  <li key={rule.key} className="border-s-2 border-accent ps-2">
                    <span className="block text-[12.5px] font-bold">{rule.key}</span>
                    <span dir="auto" className="bidi block text-[12px] leading-relaxed text-muted">
                      {rule.value}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="manga-panel p-3.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wide text-muted">
                {t("onboarding.preview.characters")}
              </h2>
              <ul className="mt-2 space-y-2">
                {proposal.characters.map((character) => (
                  <li key={character.name} className="border border-ink/25 bg-paper-2 px-2 py-1.5">
                    <span className="block text-[12.5px] font-bold">
                      {character.name}
                      <span className="ms-1.5 text-[10.5px] font-normal text-muted">
                        {t(`bible.role.${character.role}`)}
                      </span>
                    </span>
                    <span dir="auto" className="bidi block text-[11.5px] leading-relaxed text-muted">
                      {character.bio}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="manga-panel p-3.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wide text-muted">
                {t("onboarding.preview.scene")} · {proposal.scene.title}
              </h2>
              <p dir="auto" className="bidi mt-1 text-[11.5px] leading-relaxed text-muted">
                {proposal.scene.beat}
              </p>
              <ol className="mt-2 space-y-1.5">
                {proposal.scene.blocks.map((block, index) => (
                  <li key={`${block.type}-${index}`} className="flex gap-2 text-[12px] leading-relaxed">
                    <span className="shrink-0 border border-ink/30 bg-paper-2 px-1 text-[10px] font-bold text-ink-soft">
                      {t(blockLabel[block.type] ?? "scene.block.action")}
                    </span>
                    <span dir="auto" className="bidi min-w-0">
                      {block.speaker ? (
                        <span className="font-bold">{block.speaker}: </span>
                      ) : null}
                      {block.text}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        ) : null}
      </main>

      <footer className="border-t-2 border-ink pt-4">
        {previewing && proposal ? (
          <div className="space-y-2.5">
            <Button variant="primary" size="lg" className="w-full" onClick={approve}>
              <Sparkles className="h-4 w-4" />
              {t("onboarding.approve")}
            </Button>
            <Button variant="secondary" size="lg" className="w-full" onClick={createManually}>
              {t("onboarding.manual")}
            </Button>
            <p className="text-center text-[10.5px] leading-relaxed text-muted">
              {t("onboarding.manualNote")}
            </p>
            <div className="flex items-center justify-between gap-2">
              <Button variant="ghost" onClick={() => setStep(total - 1)}>
                {t("common.back")}
              </Button>
              <button
                type="button"
                onClick={generate}
                disabled={generating}
                className="text-[11.5px] font-bold text-muted hover:text-ink disabled:opacity-60"
              >
                {t("onboarding.retry")}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            {step > 0 ? (
              <Button
                variant="ghost"
                onClick={() => setStep(step - 1)}
                disabled={generating}
              >
                {t("common.back")}
              </Button>
            ) : (
              <span />
            )}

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
          </div>
        )}
      </footer>
    </div>
  );
}
