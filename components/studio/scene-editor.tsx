"use client";

import { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleStop,
  Loader2,
  Lock,
  LockOpen,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { inputClass, textareaClass } from "@/components/ui/field";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { WritingDesk } from "@/components/studio/writing-desk";
import { t } from "@/lib/i18n";
import {
  isAbortError,
  newRequestId,
  noticeForError,
  streamAiText,
} from "@/lib/ai/client";
import { proposeCanonUpdates } from "@/lib/ai/prompts";
import { usesSupabase } from "@/lib/supabase/config";
import {
  BLOCK_TYPES,
  projectCharacters,
  sceneProposals,
  sceneWordCount,
  useStudio,
  type Block,
  type BlockType,
  type Project,
  type Scene,
  type SceneStatus,
} from "@/lib/data";
import { cn } from "@/lib/utils";

const blockKey = (type: BlockType) =>
  ({
    action: "scene.block.action",
    dialogue: "scene.block.dialogue",
    parenthetical: "scene.block.parenthetical",
    transition: "scene.block.transition",
  })[type] as
    | "scene.block.action"
    | "scene.block.dialogue"
    | "scene.block.parenthetical"
    | "scene.block.transition";

const statusOptions: SceneStatus[] = ["beats", "draft", "script", "locked"];

const panelNumber = (index: number) => `#${String(index + 1).padStart(2, "0")}`;

export function SceneEditor({
  project,
  scene,
}: {
  project: Project;
  scene: Scene;
}) {
  const { db, actions } = useStudio();
  const characters = projectCharacters(db, project.id);
  const proposals = sceneProposals(db, scene.id);
  const locked = scene.status === "locked";

  const [streamingBlock, setStreamingBlock] = useState<string | null>(null);
  const [streamText, setStreamText] = useState("");
  const [sceneBusy, setSceneBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const pendingByBlock = useMemo(() => {
    const map = new Map<string, (typeof proposals)[number]>();
    for (const proposal of proposals) {
      if (proposal.block_id && !map.has(proposal.block_id)) {
        map.set(proposal.block_id, proposal);
      }
    }
    return map;
  }, [proposals]);

  async function proposeBlock(block: Block) {
    if (locked) return;
    setNotice(null);
    // In Supabase mode the route charges the quota itself, so it can also skip
    // the charge on a free retry of the same request id.
    if (!usesSupabase && !(await actions.consumeQuota("text"))) {
      setNotice(t("roleplay.quotaExhausted"));
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setStreamingBlock(block.id);
    setStreamText("");

    try {
      const result = await streamAiText({
        projectId: project.id,
        sceneId: scene.id,
        task: "block",
        blockId: block.id,
        requestId: newRequestId(),
        signal: controller.signal,
        onDelta: (chunk) => setStreamText((previous) => previous + chunk),
        mock: { project, scene, characters, block },
      });
      actions.proposeSceneEdit(scene.id, block.id, result.text);
      if (result.quota?.used != null) actions.applyQuota("text", result.quota.used);
      if (result.switched) {
        setNotice("تعذّر المزوّد الأساسي، فتم التبديل تلقائيًا إلى المزوّد البديل.");
      }
    } catch (error) {
      if (!isAbortError(error)) {
        setNotice(
          noticeForError(error) === "quota"
            ? t("roleplay.quotaExhausted")
            : t("image.failed"),
        );
      }
    } finally {
      setStreamingBlock(null);
      setStreamText("");
      abortRef.current = null;
    }
  }

  async function regenerateScene() {
    if (locked || scene.blocks.length === 0) return;
    setNotice(null);
    if (!usesSupabase && !(await actions.consumeQuota("text"))) {
      setNotice(t("roleplay.quotaExhausted"));
      return;
    }

    setSceneBusy(true);
    try {
      let last: Awaited<ReturnType<typeof streamAiText>> | null = null;
      for (const [index, block] of scene.blocks.entries()) {
        // The last block carries the continuity guard, so one click produces at
        // most one canon proposal instead of one per block.
        last = await streamAiText({
          projectId: project.id,
          sceneId: scene.id,
          task: "block",
          blockId: block.id,
          withCanon: index === scene.blocks.length - 1,
          requestId: newRequestId(),
          mock: { project, scene, characters, block },
        });
        actions.proposeSceneEdit(scene.id, block.id, last.text);
      }

      if (usesSupabase) {
        if (last?.canon) {
          actions.applyServerCanonProposal({
            id: last.canon.id,
            projectId: project.id,
            sceneId: scene.id,
            items: last.canon.items,
          });
        }
      } else {
        const items = proposeCanonUpdates(scene);
        if (items.length > 0) {
          actions.appendCanonProposal(scene.project_id, scene.id, items);
        }
      }

      if (last?.quota?.used != null) actions.applyQuota("text", last.quota.used);
    } catch (error) {
      setNotice(
        noticeForError(error) === "quota"
          ? t("roleplay.quotaExhausted")
          : t("image.failed"),
      );
    } finally {
      setSceneBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <WritingDesk scene={scene} locked={locked} />

      <section className="manga-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-paper-2 px-3.5 py-2.5">
          <h2 className="flex items-center gap-2 font-manga text-[16px] leading-tight">
            <span className="grid h-6 min-w-6 place-items-center border-2 border-ink bg-accent px-1 text-[11px] font-bold text-accent-fg">
              {panelNumber(scene.order_index)}
            </span>
            {t("scene.title")}
          </h2>
          <span className="text-[10.5px] font-bold text-muted">
            {t("scene.wordTarget", { count: sceneWordCount(scene) })}
          </span>
        </div>

        <div className="space-y-3 p-3.5 sm:p-4">
          <div className="grid gap-2.5 md:grid-cols-[1fr_150px_160px]">
            <input
              dir="auto"
              defaultValue={scene.title}
              onBlur={(event) =>
                actions.updateScene(scene.id, { title: event.target.value })
              }
              placeholder={t("scene.title")}
              disabled={locked}
              className={cn(
                inputClass,
                "bidi text-[15px] font-bold disabled:opacity-60",
              )}
              aria-label={t("scene.title")}
            />
            <select
              value={scene.status}
              onChange={(event) =>
                actions.updateScene(scene.id, {
                  status: event.target.value as SceneStatus,
                })
              }
              className={inputClass}
              aria-label={t("scene.status")}
            >
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {t(`script.status.${status}`)}
                </option>
              ))}
            </select>
            <select
              value={scene.language_hint ?? "auto"}
              onChange={(event) =>
                actions.updateScene(scene.id, {
                  language_hint:
                    event.target.value === "auto"
                      ? undefined
                      : (event.target.value as Scene["language_hint"]),
                })
              }
              className={inputClass}
              aria-label={t("scene.language")}
              disabled={locked}
            >
              <option value="auto">{t("scene.language.auto")}</option>
              <option value="ar">{t("settings.language.ar")}</option>
              <option value="en">{t("settings.language.en")}</option>
              <option value="mixed">{t("settings.language.mixed")}</option>
            </select>
          </div>

          <AutoTextarea
            dir="auto"
            defaultValue={scene.beat}
            rows={2}
            onBlur={(event) =>
              actions.updateScene(scene.id, { beat: event.target.value })
            }
            placeholder={t("scene.beatPlaceholder")}
            disabled={locked}
            className={cn(
              textareaClass,
              "bidi max-h-[40dvh] text-[13px] disabled:opacity-60",
            )}
            aria-label={t("scene.beat")}
          />

          <div className="flex flex-wrap items-center gap-2 border-t-2 border-ink/15 pt-3">
            <span className="text-[11px] text-muted">{t("scene.manualNote")}</span>
            <div className="ms-auto flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  actions.updateScene(scene.id, {
                    status: locked ? "draft" : "locked",
                  })
                }
              >
                {locked ? (
                  <LockOpen className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                {locked ? t("scene.unlock") : t("scene.lock")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={regenerateScene}
                disabled={locked || sceneBusy || scene.blocks.length === 0}
              >
                {sceneBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t("scene.generating")}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-accent-2" />
                    {t("scene.regenerate")}
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {notice ? (
        <p
          dir="auto"
          role="status"
          className="bidi border-2 border-ink bg-[#fdf3d7] px-3.5 py-2.5 text-[12px] font-bold leading-relaxed text-ink shadow-[2px_2px_0_var(--ink)]"
        >
          {notice}
        </p>
      ) : null}

      {scene.blocks.length === 0 ? (
        <p className="screentone-soft border-2 border-dashed border-ink bg-paper px-4 py-10 text-center text-[13px] text-muted">
          {t("scene.emptyBlocks")}
        </p>
      ) : (
        <div className="space-y-3">
          {scene.blocks.map((block, index) => {
            const proposal = pendingByBlock.get(block.id);
            const isStreaming = streamingBlock === block.id;
            const character = characters.find((c) => c.id === block.character_id);
            const isDialogue = block.type === "dialogue";

            return (
              <article
                key={block.id}
                className={cn(
                  "manga-panel-soft cv-panel animate-ink-in p-3.5",
                  isStreaming && "ring-2 ring-[var(--accent-2)] ring-offset-2",
                  isDialogue && "bg-surface",
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="grid h-6 min-w-6 place-items-center border-2 border-ink bg-ink px-1 text-[10.5px] font-bold text-paper">
                    {panelNumber(index)}
                  </span>
                  <Badge tone={isDialogue ? "accent" : "muted"}>
                    {t(blockKey(block.type))}
                  </Badge>

                  {isDialogue ? (
                    <select
                      value={block.character_id ?? ""}
                      onChange={(event) =>
                        actions.setBlockSpeaker(
                          scene.id,
                          block.id,
                          event.target.value || null,
                        )
                      }
                      disabled={locked}
                      className="max-w-[160px] rounded-[2px] border-2 border-ink bg-paper-2 px-1.5 py-1 text-[11px] font-bold text-ink"
                      aria-label={t("scene.speaker")}
                    >
                      <option value="">{t("scene.speakerCustom")}</option>
                      {characters.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  ) : null}

                  <div className="ms-auto flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={t("script.moveUp")}
                      onClick={() => actions.moveBlock(scene.id, block.id, "up")}
                      disabled={index === 0 || locked}
                      className="grid h-7 w-7 place-items-center border border-transparent text-muted hover:border-ink hover:text-ink disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={t("script.moveDown")}
                      onClick={() => actions.moveBlock(scene.id, block.id, "down")}
                      disabled={index === scene.blocks.length - 1 || locked}
                      className="grid h-7 w-7 place-items-center border border-transparent text-muted hover:border-ink hover:text-ink disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={t("common.remove")}
                      onClick={() => actions.removeBlock(scene.id, block.id)}
                      disabled={locked}
                      className="grid h-7 w-7 place-items-center border border-transparent text-muted/70 hover:border-ink hover:text-danger disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div
                  className={cn(
                    "mt-2.5",
                    isDialogue ? "speech-bubble px-3.5 py-2.5" : "caption-box px-3 py-2.5",
                  )}
                >
                  {isDialogue && character ? (
                    <p className="mb-1 text-[11px] font-bold text-accent">
                      {character.name}
                    </p>
                  ) : null}
                  <AutoTextarea
                    dir="auto"
                    defaultValue={block.text}
                    rows={block.type === "action" ? 3 : 2}
                    onBlur={(event) =>
                      actions.updateBlock(scene.id, block.id, event.target.value)
                    }
                    disabled={locked || isStreaming}
                    placeholder={
                      character ? character.name : t(blockKey(block.type))
                    }
                    className={cn(
                      textareaClass,
                      "bidi min-h-0 border-0 bg-transparent p-0 text-[13.5px] leading-[1.95] shadow-none focus:shadow-none disabled:opacity-60",
                    )}
                  />
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => proposeBlock(block)}
                    disabled={locked || isStreaming || sceneBusy}
                    className="flex items-center gap-1 border border-transparent px-1.5 py-1 text-[11.5px] font-bold text-muted transition-colors hover:border-ink hover:text-accent-2 disabled:opacity-40"
                  >
                    <Sparkles className="h-3 w-3" />
                    {t("scene.propose")}
                  </button>
                  <span className="text-[10px] text-muted/70">
                    {t("scene.aiDisclosure")}
                  </span>
                </div>

                {isStreaming ? (
                  <div className="mt-2 border-2 border-ink bg-[#e6f6fa] p-3">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-accent-2">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        {t("scene.generating")}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => abortRef.current?.abort()}
                      >
                        <CircleStop className="h-3.5 w-3.5" />
                        {t("scene.stop")}
                      </Button>
                    </div>
                    <p dir="auto" className="bidi text-[13px] leading-[1.9] text-ink">
                      {streamText}
                      <span className="animate-pulse-soft">▍</span>
                    </p>
                  </div>
                ) : null}

                {proposal ? (
                  <div className="mt-2.5 border-2 border-ink bg-[#fdf3d7] shadow-[2px_2px_0_var(--ink)]">
                    <div className="flex flex-wrap items-center justify-between gap-1 border-b-2 border-ink px-3 py-1.5">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
                        <Sparkles className="h-3 w-3" />
                        {t("scene.proposal")}
                        <span className="font-normal text-muted">
                          · {t("scene.proposalPending")}
                        </span>
                      </span>
                    </div>
                    <div className="p-3">
                      <p dir="auto" className="bidi text-[13px] leading-[1.9]">
                        {proposal.proposed_text}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            actions.resolveSceneProposal(proposal.id, "accepted")
                          }
                        >
                          <Check className="h-3.5 w-3.5" />
                          {t("common.accept")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            actions.resolveSceneProposal(proposal.id, "rejected")
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                          {t("common.reject")}
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      <div className="manga-panel-flat flex flex-wrap items-center gap-2 p-3">
        <span className="flex items-center gap-1 text-[11.5px] font-bold text-ink-soft">
          <Plus className="h-3.5 w-3.5" />
          {t("scene.addBlock")}
        </span>
        {BLOCK_TYPES.map((type) => (
          <Button
            key={type}
            size="sm"
            variant="secondary"
            disabled={locked}
            onClick={() => actions.addBlock(scene.id, type)}
          >
            {t(blockKey(type))}
          </Button>
        ))}
      </div>
    </div>
  );
}
