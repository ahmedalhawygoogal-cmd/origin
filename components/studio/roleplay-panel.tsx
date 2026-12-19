"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Send, Sparkles, UserRound } from "lucide-react";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import {
  isAbortError,
  newRequestId,
  noticeForError,
  streamAiRoleplay,
} from "@/lib/ai/client";
import { usesSupabase } from "@/lib/supabase/config";
import { useAppSettings } from "@/lib/settings";
import {
  projectCharacters,
  sceneSession,
  useStudio,
  type Project,
  type Scene,
} from "@/lib/data";
import { cn } from "@/lib/utils";

type SaveMode = "dialogue" | "full" | "summary";

/** One visible turn of one character's own thread. */
interface ThreadTurn {
  id: string;
  role: "user" | "referee" | "character";
  character_id?: string;
  speaker_name?: string;
  text: string;
}

/** A stable empty array, so each render does not allocate a new one. */
const EMPTY_THREAD: ThreadTurn[] = [];

export function RoleplayPanel({
  project,
  scene,
}: {
  project: Project;
  scene: Scene;
}) {
  const { db, actions } = useStudio();
  const { settings } = useAppSettings();
  const characters = projectCharacters(db, project.id);
  // The saved scene session is what "save to script" reads, so its size is
  // what enables the button. The visible thread is per character.
  const savedTurns = sceneSession(db, scene.id)?.transcript.length ?? 0;

  const [input, setInput] = useState("");
  // The writer meets whoever they choose. `narrator` keeps the scene open with
  // the referee alone, so the antagonist is never forced onto the session.
  const [targetId, setTargetId] = useState<string>("narrator");
  // The voice the writer speaks with. `protagonist` resolves to the Bible's
  // hero, so a project with no hero still has the anonymous passerby option.
  const [speakerId, setSpeakerId] = useState<string>("protagonist");
  const protagonist = characters.find((character) => character.role === "protagonist") ?? null;
  const speakerCharacterId =
    speakerId === "protagonist" ? (protagonist?.id ?? "passerby") : speakerId;
  // The AI character never answers itself, and the list never offers a person
  // who is already the one listening.
  const speakerOptions = characters.filter((character) => character.id !== targetId);
  /**
   * One clean thread per character. Switching the character starts a new
   * conversation with a fresh opening beat, so an old scene or another
   * character's lines never leak into the new thread.
   */
  const [threads, setThreads] = useState<Record<string, ThreadTurn[]>>({});
  const [stream, setStream] = useState<{ text: string; role: "referee" | "character" }>({
    text: "",
    role: "referee",
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveMode, setSaveMode] = useState<SaveMode>("full");
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // A monotonic counter keeps turn ids stable and pure: no clock, no random.
  const turnSeq = useRef(0);

  const thread = threads[targetId] ?? EMPTY_THREAD;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: settings.motionStrength === "none" ? "auto" : "smooth",
    });
  }, [settings.motionStrength, thread.length, stream.text]);

  function appendLocal(target: string, turn: Omit<ThreadTurn, "id">) {
    turnSeq.current += 1;
    const entry: ThreadTurn = { ...turn, id: `turn-${turnSeq.current}` };
    setThreads((previous) => ({
      ...previous,
      [target]: [...(previous[target] ?? []), entry],
    }));
  }

  /**
   * One paid request produces one beat: the referee's, or the chosen
   * character's own. The protagonist is never voiced by the model.
   */
  async function run(mode: "open" | "reply", message?: string, overrideTarget?: string) {
    const target = overrideTarget ?? targetId;
    setNotice(null);
    if (!usesSupabase && !(await actions.consumeQuota("text"))) {
      setNotice(t("roleplay.quotaExhausted"));
      return;
    }

    setBusy(true);
    setStream({ text: "", role: "referee" });
    const controller = new AbortController();
    abortRef.current = controller;

    const speaker =
      target === "narrator"
        ? undefined
        : characters.find((character) => character.id === target);

    try {
      const result = await streamAiRoleplay({
        projectId: project.id,
        sceneId: scene.id,
        mode,
        message,
        requestId: newRequestId(),
        targetCharacterId: target,
        speakerCharacterId,
        roleplayStyle: settings.roleplayStyle,
        aiLanguage: settings.aiLanguage,
        aiLength: settings.aiLength,
        signal: controller.signal,
        transcript: (threads[target] ?? EMPTY_THREAD).map((turn) => ({
          role: turn.role,
          speakerName: turn.speaker_name,
          text: turn.text,
        })),
        onDelta: (chunk, role) =>
          setStream((previous) => ({ role, text: previous.text + chunk })),
        onTurn: (turn) => {
          setStream({ text: "", role: "referee" });
          appendLocal(target, {
            role: turn.role,
            character_id: turn.characterId,
            speaker_name: turn.speakerName,
            text: turn.text,
          });
          // The scene session is still the source for "save to script".
          actions.appendTurn(scene.id, {
            role: turn.role === "referee" ? "referee" : "character",
            character_id: turn.characterId,
            speaker_name: turn.speakerName,
            text: turn.text,
          });
        },
        mock: { project, scene, characters, speaker },
      });

      if (result.quota?.used != null) actions.applyQuota("text", result.quota.used);
    } catch (error) {
      if (!isAbortError(error)) {
        setNotice(
          noticeForError(error) === "quota"
            ? t("roleplay.quotaExhausted")
            : t("roleplay.failed"),
        );
      }
    } finally {
      // A newer request may have replaced this one (character switch): its
      // loading state and controller must not be cleared by the old request.
      if (abortRef.current === controller) {
        setBusy(false);
        setStream({ text: "", role: "referee" });
        abortRef.current = null;
      }
    }
  }

  function startScene() {
    void run("open");
  }

  /** Selecting a character opens a brand-new thread and its opening beat. */
  function pick(id: string) {
    if (id === targetId) return;
    abortRef.current?.abort();
    abortRef.current = null;
    setTargetId(id);
    // You cannot speak as the person you are talking to.
    if (speakerId === id) setSpeakerId("protagonist");
    setThreads((previous) => ({ ...previous, [id]: [] }));
    setStream({ text: "", role: "referee" });
    setNotice(null);
    void run("open", undefined, id);
  }

  function send() {
    const text = input.trim();
    if (!text || busy) return;
    appendLocal(targetId, { role: "user", text });
    actions.appendTurn(scene.id, { role: "user", text });
    setInput("");
    void run("reply", text);
  }

  return (
    <div className="grid min-w-0 max-w-full gap-4 overflow-x-hidden lg:grid-cols-[1.5fr_1fr]">
      <div className="manga-panel flex min-h-[58vh] max-h-[76dvh] w-full min-w-0 max-w-full flex-col overflow-hidden">
        {/* Character selector: every Bible character plus the narrator. */}
        <div className="min-w-0 shrink-0 border-b border-ink/10 bg-surface px-3 py-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
            <p className="text-[10.5px] font-bold tracking-wide text-muted">
              {t("roleplay.cast")}
            </p>
            {thread.length > 0 ? (
              <span className="text-[10.5px] font-bold text-muted tabular-nums">
                {t("roleplay.turns", { count: thread.length })}
              </span>
            ) : null}
          </div>
          <div
            role="tablist"
            aria-label={t("roleplay.cast")}
            className="tab-strip flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={targetId === "narrator"}
              onClick={() => pick("narrator")}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition-colors [html[data-style='comic']_&]:rounded-[6px]",
                targetId === "narrator"
                  ? "border-accent bg-accent text-accent-fg"
                  : "border-ink/15 bg-paper text-ink hover:border-ink/35",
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
                  onClick={() => pick(character.id)}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition-colors [html[data-style='comic']_&]:rounded-[6px]",
                    active
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-ink/15 bg-paper text-ink hover:border-ink/35",
                  )}
                >
                  {character.name}
                </button>
              );
            })}
          </div>
          {/* Who the writer speaks as: the hero, another character, or a stranger. */}
          <div className="mt-2 flex flex-wrap items-center gap-2 px-1">
            <span className="shrink-0 text-[10.5px] font-bold tracking-wide text-muted">
              {t("roleplay.speakAs")}
            </span>
            <select
              value={speakerId}
              onChange={(event) => setSpeakerId(event.target.value)}
              disabled={busy}
              aria-label={t("roleplay.speakAs")}
              className="min-w-0 flex-1 rounded-lg border border-ink/15 bg-paper px-2 py-1 text-[11.5px] font-bold text-ink outline-none transition-colors focus:border-accent/60 disabled:opacity-50 sm:max-w-[240px]"
            >
              <option value="protagonist">
                {protagonist?.name ?? t("roleplay.speakerPasserby")}
              </option>
              {speakerOptions
                .filter((character) => character.role !== "protagonist")
                .map((character) => (
                  <option key={character.id} value={character.id}>
                    {character.name}
                  </option>
                ))}
              {protagonist ? (
                <option value="passerby">{t("roleplay.speakerPasserby")}</option>
              ) : null}
            </select>
          </div>
        </div>

        {/* Scrollable chat thread */}
        <div
          ref={scrollRef}
          className="scroll-slim flex-1 space-y-3.5 overflow-y-auto overscroll-contain bg-paper/45 px-3.5 py-4 sm:px-5"
        >
          {thread.length === 0 && !stream.text ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3.5 text-center">
              <div className="space-y-1">
                <h3 className="font-manga text-[18px] leading-tight text-ink">
                  {t("roleplay.title")}
                </h3>
                <p className="max-w-xs text-[12.5px] leading-relaxed text-muted">
                  {t("roleplay.empty")}
                </p>
              </div>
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

          {thread.map((turn) => {
            if (turn.role === "user") {
              return (
                <div key={turn.id} className="animate-fade-up flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-se-sm border border-accent/30 bg-accent/12 px-4 py-3 text-ink shadow-xs sm:max-w-[78%]">
                    <p className="mb-1 flex items-center gap-1 text-[10.5px] font-bold text-accent">
                      <UserRound className="h-3 w-3 shrink-0" />
                      <span>{t("roleplay.you")}</span>
                    </p>
                    <p dir="auto" className="bidi break-words text-[13.5px] leading-[1.8]">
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
                  className="animate-fade-up mx-auto max-w-[92%] rounded-xl border border-ink/10 bg-surface/90 px-4 py-2.5 text-center"
                >
                  <span className="mb-1 block text-[10px] font-bold tracking-wide text-muted">
                    ✦ {t("roleplay.referee")}
                  </span>
                  <p
                    dir="auto"
                    className="bidi break-words text-[12.5px] leading-[1.85] text-ink-soft"
                  >
                    {turn.text}
                  </p>
                </div>
              );
            }

            return (
              <div key={turn.id} className="animate-fade-up flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-ss-sm border border-ink/12 bg-white px-4 py-3 text-ink shadow-sm sm:max-w-[78%] [html[data-theme='dark']_&]:bg-surface">
                  {turn.speaker_name ? (
                    <span
                      dir="auto"
                      className="bidi mb-1.5 inline-flex items-center rounded-full border border-ink/10 bg-paper-2 px-2.5 py-0.5 text-[10.5px] font-black text-accent"
                    >
                      {turn.speaker_name}
                    </span>
                  ) : null}
                  <p dir="auto" className="bidi break-words text-[13.5px] leading-[1.8]">
                    {turn.text}
                  </p>
                </div>
              </div>
            );
          })}

          {stream.text ? (
            stream.role === "character" ? (
              <div className="animate-fade-up flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-ss-sm border border-ink/12 bg-white px-4 py-3 text-ink shadow-sm sm:max-w-[78%] [html[data-theme='dark']_&]:bg-surface">
                  <span
                    dir="auto"
                    className="bidi mb-1.5 inline-flex items-center rounded-full border border-ink/10 bg-paper-2 px-2.5 py-0.5 text-[10.5px] font-black text-accent"
                  >
                    {characters.find((character) => character.id === targetId)?.name ??
                      t("roleplay.referee")}
                  </span>
                  <p dir="auto" className="bidi break-words text-[13.5px] leading-[1.8]">
                    {stream.text}
                    <span className="animate-pulse-soft">▍</span>
                  </p>
                </div>
              </div>
            ) : (
              <div className="animate-fade-up mx-auto max-w-[92%] rounded-xl border border-ink/10 bg-surface/90 px-4 py-2.5 text-center">
                <span className="mb-1 block text-[10px] font-bold tracking-wide text-muted">
                  ✦ {t("roleplay.referee")}
                </span>
                <p dir="auto" className="bidi break-words text-[12.5px] leading-[1.85] text-ink-soft">
                  {stream.text}
                  <span className="animate-pulse-soft">▍</span>
                </p>
              </div>
            )
          ) : null}
        </div>

        {/* Sticky single-row bottom message composer */}
        <div className="sticky bottom-0 z-10 w-full min-w-0 shrink-0 border-t border-ink/10 bg-surface/95 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-sm">
          <div className="flex w-full min-w-0 items-end gap-2 rounded-2xl border border-ink/15 bg-paper px-3 py-1.5 transition-colors focus-within:border-accent/60">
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
              className="bidi max-h-[26dvh] min-h-[38px] min-w-0 flex-1 resize-none border-0 bg-transparent py-1.5 text-[13px] leading-relaxed text-ink placeholder:text-muted focus:outline-none"
            />
            {busy ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => abortRef.current?.abort()}
                aria-label={t("scene.stop")}
                className="mb-0.5 shrink-0"
              >
                {t("scene.stop")}
              </Button>
            ) : (
              <button
                type="button"
                onClick={send}
                disabled={!input.trim()}
                aria-label={t("roleplay.send")}
                className="mb-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Send className="h-4 w-4 rotate-180" />
              </button>
            )}
          </div>
          {notice ? (
            <p className="mt-1.5 px-1 text-[11.5px] font-medium text-gold">{notice}</p>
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
              disabled={savedTurns === 0}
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
            <p className="mt-3 rounded-xl border border-ok/30 bg-ok/10 px-3 py-2 text-[11.5px] font-semibold text-ok">
              {notice}
            </p>
          ) : null}
        </div>

        <div className="manga-panel-soft p-4">
          <h3 className="font-manga text-[15px] leading-tight">قواعد الجلسة</h3>
          <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
            <li>• المشرف يدير العالم، ولا يتكلم أو يقرر مكان بطلك.</li>
            <li>• الشخصيات تتحدث بصوتها وبطاقتها، لا بصوتك.</li>
            <li>• لكل شخصية محادثة خاصة بها، وتبدأ من جديد عند تبديلها.</li>
            <li>• ما يحدث هنا لا يدخل السيناريو إلا إذا اخترت حفظه.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
