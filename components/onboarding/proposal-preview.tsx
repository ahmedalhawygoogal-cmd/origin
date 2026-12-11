"use client";

import { t, type MessageKey } from "@/lib/i18n";
import type { OnboardingProposal } from "@/lib/data/starter";

const blockLabel: Record<string, MessageKey> = {
  action: "scene.block.action",
  dialogue: "scene.block.dialogue",
  parenthetical: "scene.block.parenthetical",
  transition: "scene.block.transition",
};

const keyLabel = (group: "genre" | "tone" | "format" | "visual", key: string) =>
  t(`${group}.${key}` as MessageKey);

/**
 * The four approval panels. Split into its own module so the onboarding route
 * can lazy-load it: the writer only needs this code after the proposal exists.
 */
export function ProposalPreview({ proposal }: { proposal: OnboardingProposal }) {
  return (
    <div className="space-y-3">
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
                {block.speaker ? <span className="font-bold">{block.speaker}: </span> : null}
                {block.text}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
