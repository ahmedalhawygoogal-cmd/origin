"use client";

import { use, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Download,
  Loader2,
  Map as MapIcon,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { StudioTabs } from "@/components/studio/studio-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { inputClass, textareaClass } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import {
  getProject,
  getScene,
  projectCanonProposals,
  projectCharacters,
  useStudio,
} from "@/lib/data";
import { cn } from "@/lib/utils";

function ExpandableBibleCard({
  label,
  text,
}: {
  label: string;
  text: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const value = text.trim();
  const isLong = value.length > 140 || value.split("\n").length > 3;

  return (
    <div className="manga-panel-soft p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold tracking-wide text-muted">{label}</p>
        {isLong ? (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="rounded-full border border-ink/15 px-2 py-0.5 text-[10.5px] font-bold text-ink-soft transition-colors hover:border-ink/40 hover:text-ink"
          >
            {expanded ? "طي" : "توسيع"}
          </button>
        ) : null}
      </div>
      <div
        className={cn(
          "mt-1.5 pr-0.5",
          !expanded && "max-h-56 overflow-y-auto scroll-slim",
        )}
      >
        <p
          dir="auto"
          className="bidi whitespace-pre-line text-[13.5px] leading-[1.85] text-ink"
        >
          {value || "—"}
        </p>
      </div>
    </div>
  );
}

export default function BiblePage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const { db, hydrated, actions } = useStudio();
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportError, setExportError] = useState(false);

  if (!hydrated) {
    return <p className="py-20 text-center text-sm text-muted">{t("common.loading")}</p>;
  }

  const project = getProject(db, projectId);
  if (!project) return null;

  const characters = projectCharacters(db, projectId);
  const proposals = projectCanonProposals(db, projectId);

  /* Canvas code loads on the first click, never with the page. */
  async function exportCard(target: typeof project, characterId: string, index: number) {
    if (!target) return;
    const character = characters.find((item) => item.id === characterId);
    if (!character) return;
    setExportError(false);
    setExportingId(characterId);
    try {
      const { exportCharacterCard } = await import("@/lib/export/character-card");
      await exportCharacterCard({ character, project: target, index });
    } catch {
      setExportError(true);
    } finally {
      setExportingId(null);
    }
  }

  return (
    <div className="animate-fade-up space-y-6 sm:space-y-8" dir="rtl">
      <header className="no-print sticky top-0 z-30 -mx-3 border-b border-line bg-paper/95 backdrop-blur-sm sm:-mx-4">
        <div className="flex h-14 items-center justify-between gap-2 px-2 sm:px-3">
          <div className="flex min-w-0 items-center gap-1">
            <Link
              href="/dashboard"
              prefetch
              aria-label="رجوع"
              title="رجوع"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft outline-none transition-colors hover:bg-paper-2 hover:text-ink focus:outline-none focus-visible:outline-none active:bg-surface-3"
            >
              <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
            </Link>
            <h1 className="truncate font-manga text-[19px] leading-tight text-ink sm:text-[21px]">
              {t("bible.title")}
            </h1>
          </div>
          <Link
            href={`/p/${projectId}/map`}
            prefetch
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[12px] font-semibold text-ink transition-colors hover:bg-paper-2"
          >
            <MapIcon className="h-3.5 w-3.5 shrink-0" />
            خريطة الشخصيات
          </Link>
        </div>
        <StudioTabs projectId={projectId} active="bible" />
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ExpandableBibleCard label={t("bible.logline")} text={project.logline} />
        <ExpandableBibleCard label={t("bible.summary")} text={project.summary} />
      </div>

      {proposals.length > 0 ? (
        <section className="rounded-2xl border border-ink/10 bg-[#fdf8e7] p-4">
          <h2 className="flex flex-wrap items-center gap-2 font-manga text-[16px] leading-tight text-ink">
            {t("bible.proposals")}
            <Badge tone="accent">{proposals.length}</Badge>
          </h2>
          <div className="mt-3 space-y-3">
            {proposals.map((proposal) => {
              const scene = getScene(db, proposal.scene_id);
              return (
                <div
                  key={proposal.id}
                  className="rounded-xl border border-ink/10 bg-surface p-3.5"
                >
                  <p className="text-[11px] font-bold text-muted">
                    {t("bible.proposalFrom", {
                      scene: scene?.title || "—",
                    })}
                  </p>
                  <ul className="mt-2 space-y-2.5">
                    {proposal.items.map((item, index) => (
                      <li key={index} className="text-[13px] leading-relaxed">
                        <div className="flex items-center gap-2">
                          <Badge tone={item.op === "remove" ? "danger" : "info"}>
                            {item.op === "add"
                              ? "إضافة"
                              : item.op === "modify"
                                ? "تعديل"
                                : "حذف"}
                          </Badge>
                          <span className="font-medium">{item.key}</span>
                        </div>
                        {item.value ? (
                          <p dir="auto" className="bidi mt-1 text-muted">
                            {item.value}
                          </p>
                        ) : null}
                        <p dir="auto" className="bidi mt-1 text-[11.5px] text-muted/80">
                          <span className="text-fg/60">{t("bible.proposalReason")} </span>
                          {item.reason}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => actions.resolveCanonProposal(proposal.id, "accepted")}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {t("bible.acceptProposal")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => actions.resolveCanonProposal(proposal.id, "rejected")}
                    >
                      <X className="h-3.5 w-3.5" />
                      {t("bible.rejectProposal")}
                    </Button>
                    {scene ? (
                      <Link
                        href={`/p/${projectId}/scene/${scene.id}`}
                        className="ms-auto flex min-w-0 max-w-full items-center gap-1 text-[11.5px] text-muted hover:text-fg"
                      >
                        <span className="truncate">{scene.title}</span>
                        <ArrowLeft className="h-3 w-3 shrink-0" />
                      </Link>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <p className="rounded-xl border border-ink/10 bg-surface px-4 py-3 text-[12px] text-muted">
          {t("bible.proposalsEmpty")}
        </p>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-ink/10 pb-2">
          <h2 className="font-manga text-[18px] leading-tight">
            {t("bible.canon")}
          </h2>
          <Badge tone="muted">{project.canon.length}</Badge>
        </div>

        <div className="space-y-2.5">
          {project.canon.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink/20 bg-surface/60 px-4 py-6 text-center text-[12.5px] text-muted">
              {t("bible.emptyCanon")}
            </p>
          ) : null}

          {project.canon.map((fact) => (
            <div
              key={fact.id}
              className="group grid min-w-0 grid-cols-1 gap-2 rounded-xl border border-ink/10 bg-surface p-3 sm:grid-cols-[160px_1fr_auto] sm:items-start"
            >
              <div className="flex items-center gap-2 sm:contents">
                <input
                  dir="auto"
                  defaultValue={fact.key}
                  onBlur={(event) =>
                    actions.updateCanonFact(projectId, fact.id, {
                      key: event.target.value,
                    })
                  }
                  className={cn(
                    inputClass,
                    "bidi min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-[13px] font-bold sm:order-1",
                  )}
                  aria-label={t("bible.factKey")}
                />
                <button
                  type="button"
                  onClick={() => actions.removeCanonFact(projectId, fact.id)}
                  aria-label={t("common.remove")}
                  className="shrink-0 justify-self-end rounded-lg p-1.5 text-muted/60 transition-colors hover:text-danger sm:order-3"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <textarea
                dir="auto"
                defaultValue={fact.value}
                rows={3}
                onBlur={(event) =>
                  actions.updateCanonFact(projectId, fact.id, {
                    value: event.target.value,
                  })
                }
                className={cn(
                  textareaClass,
                  "bidi resize-none bg-transparent px-2.5 py-2 text-[13px] leading-relaxed sm:order-2",
                )}
                aria-label={t("bible.factValue")}
              />
            </div>
          ))}
        </div>

        <form
          className="mt-3 grid gap-2 rounded-xl border border-dashed border-ink/20 bg-surface/50 p-3 sm:grid-cols-[160px_1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (!newKey.trim()) return;
            actions.addCanonFact(projectId, { key: newKey.trim(), value: newValue.trim() });
            setNewKey("");
            setNewValue("");
          }}
        >
          <input
            dir="auto"
            value={newKey}
            onChange={(event) => setNewKey(event.target.value)}
            placeholder={t("bible.factKey")}
            className={cn(inputClass, "bidi text-[12.5px]")}
          />
          <input
            dir="auto"
            value={newValue}
            onChange={(event) => setNewValue(event.target.value)}
            placeholder={t("bible.factValue")}
            className={cn(inputClass, "bidi text-[13px]")}
          />
          <Button type="submit" size="md" variant="secondary">
            <Plus className="h-3.5 w-3.5" />
            {t("bible.addFact")}
          </Button>
        </form>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-ink/10 pb-2">
          <h2 className="font-manga text-[18px] leading-tight">
            {t("bible.characters")}
          </h2>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => actions.addCharacter(projectId)}
          >
            <Plus className="h-3.5 w-3.5" />
            {t("bible.addCharacter")}
          </Button>
        </div>

        {exportError ? (
          <p role="status" className="mb-2 text-[11.5px] font-bold text-danger">
            {t("bible.exportFailed")}
          </p>
        ) : null}

        {characters.length === 0 ? (
          <EmptyState
            title={t("bible.characters")}
            body={t("bible.emptyCharacters")}
            action={
              <Button
                variant="secondary"
                onClick={() => actions.addCharacter(projectId)}
              >
                {t("bible.addCharacter")}
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {characters.map((character, characterIndex) => (
              <details
                key={character.id}
                className="group manga-panel-soft min-w-0 p-3.5"
              >
                <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span dir="auto" className="bidi truncate font-manga text-[16px] leading-tight">
                        {character.name}
                      </span>
                      <Badge tone="muted">{t(`bible.role.${character.role}`)}</Badge>
                    </div>
                    <p dir="auto" className="bidi mt-1 line-clamp-2 text-[12px] leading-relaxed text-muted">
                      {character.bio || "—"}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted group-open:text-fg">
                    {t("bible.editCharacter")}
                  </span>
                </summary>

                <div className="mt-3 space-y-3 border-t border-ink/8 pt-3">
                  <input
                    dir="auto"
                    defaultValue={character.name}
                    onBlur={(event) =>
                      actions.updateCharacter(character.id, { name: event.target.value })
                    }
                    className={cn(inputClass, "bidi")}
                    aria-label={t("bible.characterName")}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select
                      defaultValue={character.role}
                      onChange={(event) =>
                        actions.updateCharacter(character.id, {
                          role: event.target.value as typeof character.role,
                        })
                      }
                      className={inputClass}
                      aria-label={t("bible.characterRole")}
                    >
                      {(["protagonist", "antagonist", "ally", "mentor", "other"] as const).map(
                        (role) => (
                          <option key={role} value={role}>
                            {t(`bible.role.${role}`)}
                          </option>
                        ),
                      )}
                    </select>
                    <input
                      dir="auto"
                      defaultValue={character.appearance_prompt}
                      onBlur={(event) =>
                        actions.updateCharacter(character.id, {
                          appearance_prompt: event.target.value,
                        })
                      }
                      placeholder={t("bible.appearance")}
                      className={cn(inputClass, "bidi")}
                      aria-label={t("bible.appearance")}
                    />
                  </div>
                  <textarea
                    dir="auto"
                    defaultValue={character.bio}
                    rows={2}
                    onBlur={(event) =>
                      actions.updateCharacter(character.id, { bio: event.target.value })
                    }
                    placeholder={t("bible.characterBio")}
                    className={cn(textareaClass, "bidi")}
                  />

                  <div className="rounded-xl border border-ink/10 bg-paper-2/60 p-3">
                    <p className="mb-2 text-[11px] font-bold text-gold">
                      {t("bible.voiceCard")}
                    </p>
                    <div className="space-y-2">
                      <input
                        dir="auto"
                        defaultValue={character.voice_card.style}
                        onBlur={(event) =>
                          actions.updateCharacter(character.id, {
                            voice_card: {
                              ...character.voice_card,
                              style: event.target.value,
                            },
                          })
                        }
                        placeholder={t("bible.voiceStyle")}
                        className={cn(inputClass, "bidi text-[12.5px]")}
                      />
                      <input
                        dir="auto"
                        defaultValue={character.voice_card.vocabulary}
                        onBlur={(event) =>
                          actions.updateCharacter(character.id, {
                            voice_card: {
                              ...character.voice_card,
                              vocabulary: event.target.value,
                            },
                          })
                        }
                        placeholder={t("bible.voiceVocab")}
                        className={cn(inputClass, "bidi text-[12.5px]")}
                      />
                      <input
                        dir="auto"
                        defaultValue={character.voice_card.tics}
                        onBlur={(event) =>
                          actions.updateCharacter(character.id, {
                            voice_card: {
                              ...character.voice_card,
                              tics: event.target.value,
                            },
                          })
                        }
                        placeholder={t("bible.voiceTics")}
                        className={cn(inputClass, "bidi text-[12.5px]")}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/8 pt-2.5">
                    <button
                      type="button"
                      onClick={() => exportCard(project, character.id, characterIndex)}
                      disabled={exportingId === character.id}
                      className="flex items-center gap-1.5 rounded-full border border-ink/15 px-2.5 py-1 text-[11.5px] font-bold hover:border-ink/40 disabled:opacity-60"
                    >
                      {exportingId === character.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      {exportingId === character.id
                        ? t("bible.exportingCard")
                        : t("bible.exportCard")}
                    </button>
                    <button
                      type="button"
                      onClick={() => actions.removeCharacter(character.id)}
                      className="flex items-center gap-1.5 text-[11.5px] text-muted transition-colors hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t("bible.removeCharacter")}
                    </button>
                  </div>

                </div>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
