"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Send, Sparkles, UserRound } from "lucide-react";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import {
  isAbortError,
  newRequestId,
  noticeForError,
  streamAiRoleplay,
} from "@/lib/ai/client";
import { usesSupabase } from "@/lib/supabase/config";
import {
  projectCharacters,
  sceneSession,
  useStudio,
  type Project,
  type Scene,
} from "@/lib/data";
import { cn } from "@/lib/utils";

type SaveMode = "dialogue" | "full" | "summary";

export function RoleplayPanel({
  project,
  scene,
}: {
  project: Project;
  scene: Scene;
}) {
  const { db, actions } = useStudio();
  const characters = projectCharacters(db, project.id);
  const session = sceneSession(db, scene.id);
  const transcript = session?.transcript ?? [];

  const [input, setInput] = useState("");
  // The writer meets whoever they choose. `narrator` keeps the scene open with
  // the referee alone, so the antagonist is never forced onto the session.
  const [targetId, setTargetId] = useState<string>("narrator");
  const [stream, setStream] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveMode, setSaveMode] = useState<SaveMode>("full");
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [transcript.length, stream]);

  /**
   * One paid request produces the referee beat, and in reply mode also the line
   * from a supporting character. The protagonist is never voiced by the model:
   * the server drops any line it tries to attribute to them.
   */
  async function run(mode: "open" | "reply", message?: string) {
    setNotice(null);
    if (!usesSupabase && !(await actions.consumeQuota("text"))) {
      setNotice(t("roleplay.quotaExhausted"));
      return;
    }

    setBusy(true);
    setStream("");
    const controller = new AbortController();
    abortRef.current = controller;

    const speaker =
      targetId === "narrator"
        ? undefined
        : characters.find((character) => character.id === targetId);

    try {
      const result = await streamAiRoleplay({
        projectId: project.id,
        sceneId: scene.id,
        mode,
        message,
        requestId: newRequestId(),
        targetCharacterId: targetId,
        signal: controller.signal,
        transcript: transcript.map((turn) => ({
          role: turn.role,
          speakerName: turn.speaker_name,
          text: turn.text,
        })),
        onDelta: (chunk) => setStream((previous) => previous + chunk),
        onTurn: (turn) => {
          setStream("");
          if (turn.role === "referee") {
            actions.appendTurn(scene.id, { role: "referee", text: turn.text });
          } else {
            actions.appendTurn(scene.id, {
              role: "character",
              character_id: turn.characterId,
              speaker_name: turn.speakerName,
              text: turn.text,
            });
          }
        },
        mock: { project, scene, characters, speaker },
      });

      if (result.quota?.used != null) actions.applyQuota("text", result.quota.used);
    } catch (error) {
      if (!isAbortError(error)) {
        setNotice(
          noticeForError(error) === "quota"
            ? t("roleplay.quotaExhausted")
            : t("image.failed"),
        );
      }
    } finally {
      setBusy(false);
      setStream("");
      abortRef.current = null;
    }
  }

  function startScene() {
    void run("open");
  }

  function send() {
    const text = input.trim();
    if (!text || busy) return;
    actions.appendTurn(scene.id, { role: "user", text });
    setInput("");
    void run("reply", text);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <div className="manga-panel flex min-h-[420px] min-w-0 flex-col">
        {/* Character selector: every Bible character plus the narrator. */}
        <div className="border-b border-ink/10 px-3 py-2">
          <p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
            {t("roleplay.cast")}
          </p>
          <div
            role="tablist"
            aria-label={t("roleplay.cast")}
            className="scroll-slim flex gap-1.5 overflow-x-auto pb-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={targetId === "narrator"}
              onClick={() => setTargetId("narrator")}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-bold",
                targetId === "narrator"
                  ? "border-accent bg-accent text-accent-fg"
                  : "border-ink/20 bg-surface text-ink hover:bg-paper-2",
              )}
            >
              {t("roleplay.narrator")}
            </button>
            {characters.map((character) => {
              const active = targetId === character.id;
              return (
                <button
                  key={character.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTargetId(character.id)}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-bold",
                    active
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-ink/20 bg-surface text-ink hover:bg-paper-2",
                  )}
                >
                  {character.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 px-4 py-3">
          <div className="min-w-0">
            <h3 className="font-manga text-[16px] leading-tight">
              {t("roleplay.title")}
            </h3>
            <p className="mt-0.5 text-[11px] leading-snug text-muted">
              {t("roleplay.subtitle")}
            </p>
          </div>
          {transcript.length > 0 ? (
            <Badge tone="muted">
              {t("roleplay.turns", { count: transcript.length })}
            </Badge>
          ) : null}
        </div>

        <div
          ref={scrollRef}
          className="scroll-slim flex-1 space-y-3 overflow-y-auto px-4 py-4"
        >
          {transcript.length === 0 && !stream ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <p className="max-w-xs text-[12.5px] leading-relaxed text-muted">
                {t("roleplay.empty")}
              </p>
              <Button variant="primary" onClick={startScene} disabled={busy}>
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("roleplay.starting")}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {t("roleplay.start")}
                  </>
                )}
              </Button>
            </div>
          ) : null}

          {transcript.map((turn) => {
            if (turn.role === "user") {
              return (
                <div key={turn.id} className="flex justify-start">
                  <div className="speech-bubble max-w-[88%] px-3.5 py-2.5">
                    <p className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted">
                      <UserRound className="h-3 w-3" />
                      {t("roleplay.you")}
                    </p>
                    <p dir="auto" className="bidi text-[13px] leading-[1.85]">
                      {turn.text}
                    </p>
                  </div>
                </div>
              );
            }

            if (turn.role === "referee") {
              return (
                <div
                  key={turn.id}
                  className="caption-box px-3 py-2"
                >
                  <span className="mb-1 block text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted">
                    {t("roleplay.referee")}
                  </span>
                  <p
                    dir="auto"
                    className="bidi text-[12.5px] leading-[1.9] text-ink-soft"
                  >
                    {turn.text}
                  </p>
                </div>
              );
            }

            return (
              <div key={turn.id} className="flex justify-end">
                <div className="speech-bubble max-w-[88%] px-3.5 py-2.5">
                  <p dir="auto" className="bidi mb-1 inline-block rounded-md border-b-2 border-gold bg-accent px-1.5 py-0.5 text-[10.5px] font-bold text-accent-fg">
                    {turn.speaker_name}
                  </p>
                  <p dir="auto" className="bidi text-[13px] leading-[1.85]">
                    {turn.text}
                  </p>
                </div>
              </div>
            );
          })}

          {stream ? (
            <div className="caption-box animate-fade-up px-3 py-2">
              <p dir="auto" className="bidi text-[12.5px] leading-[1.9] text-ink-soft">
                {stream}
                <span className="animate-pulse-soft">▍</span>
              </p>
            </div>
          ) : null}
        </div>

        <div className="border-t border-ink/10 p-3">
          <div className="flex min-w-0 items-center gap-2">
            <AutoTextarea
              dir="auto"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send();
                }
              }}
              placeholder={t("roleplay.placeholder")}
              disabled={busy}
              rows={1}
              className={cn(inputClass, "bidi max-h-[32dvh] min-h-[42px] flex-1")}
            />
            {busy ? (
              <Button
                variant="secondary"
                onClick={() => abortRef.current?.abort()}
                aria-label={t("scene.stop")}
              >
                {t("scene.stop")}
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={send}
                disabled={!input.trim()}
                aria-label={t("roleplay.send")}
              >
                <Send className="h-4 w-4 rotate-180" />
              </Button>
            )}
          </div>
          {notice ? (
            <p className="mt-2 text-[11.5px] font-medium text-gold">{notice}</p>
          ) : null}
        </div>
      </div>

      <aside className="min-w-0 space-y-4">
        <div className="manga-panel-soft p-4">
          <h3 className="font-manga text-[15px] leading-tight">
            {t("roleplay.save")}
          </h3>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            {t("roleplay.saveTitle")}
          </p>

          {!saveOpen ? (
            <Button
              variant="secondary"
              className="mt-3 w-full"
              disabled={transcript.length === 0}
              onClick={() => setSaveOpen(true)}
            >
              {t("roleplay.save")}
            </Button>
          ) : (
            <div className="mt-3 space-y-2">
              {(
                [
                  ["dialogue", "roleplay.saveDialogue", "roleplay.saveDialogueHint"],
                  ["full", "roleplay.saveFull", "roleplay.saveFullHint"],
                  ["summary", "roleplay.saveSummary", "roleplay.saveSummaryHint"],
                ] as const
              ).map(([mode, label, hint]) => (
                <label
                  key={mode}
                  className={cn(
                    "flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition-colors",
                    saveMode === mode
                      ? "border-ink/40 bg-[#fdf8e7]"
                      : "border-ink/10 hover:border-ink/30",
                  )}
                >
                  <input
                    type="radio"
                    name="save-mode"
                    checked={saveMode === mode}
                    onChange={() => setSaveMode(mode)}
                    className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent)]"
                  />
                  <span>
                    <span className="block text-[12.5px]">{t(label)}</span>
                    <span className="block text-[11px] text-muted">{t(hint)}</span>
                  </span>
                </label>
              ))}

              <div className="flex items-center gap-2 pt-1">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    actions.saveRoleplayToScript(scene.id, saveMode);
                    setSaveOpen(false);
                    setNotice(t("roleplay.saved"));
                  }}
                >
                  <Check className="h-3.5 w-3.5" />
                  {t("roleplay.saveConfirm")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSaveOpen(false)}>
                  {t("common.cancel")}
                </Button>
              </div>
            </div>
          )}

          {notice ? (
            <p className="mt-3 border-2 border-ink bg-[#dcfce7] px-2.5 py-2 text-[11.5px] font-bold text-[#166534]">
              {notice}
            </p>
          ) : null}
        </div>

        <div className="manga-panel-soft p-4">
          <h3 className="font-manga text-[15px] leading-tight">قواعد الجلسة</h3>
          <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
            <li>• المشرف يدير العالم، ولا يتكلم أو يقرر مكان بطلك.</li>
            <li>• الشخصيات تتحدث بصوتها وبطاقتها، لا بصوتك.</li>
            <li>• ما يحدث هنا لا يدخل السيناريو إلا إذا اخترت حفظه.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
