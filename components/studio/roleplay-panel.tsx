"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Send, Sparkles, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import { streamMockText } from "@/lib/ai/mockClient";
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

  async function startScene() {
    setNotice(null);
    if (!(await actions.consumeQuota("text"))) {
      setNotice(t("roleplay.quotaExhausted"));
      return;
    }
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    setStream("");
    try {
      const result = await streamMockText(
        "roleplay",
        { scene, project, characters },
        (chunk) => setStream((previous) => previous + chunk),
        { signal: controller.signal, simulateFailure: db.simulateFailure },
      );
      actions.appendTurn(scene.id, { role: "referee", text: result.text });
      setStream("");
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError") {
        setNotice(t("image.failed"));
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setNotice(null);
    if (!(await actions.consumeQuota("text"))) {
      setNotice(t("roleplay.quotaExhausted"));
      return;
    }

    actions.appendTurn(scene.id, { role: "user", text });
    setInput("");
    setBusy(true);
    setStream("");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await streamMockText(
        "roleplay",
        { scene, project, characters },
        (chunk) => setStream((previous) => previous + chunk),
        { signal: controller.signal, simulateFailure: db.simulateFailure },
      );
      actions.appendTurn(scene.id, { role: "referee", text: result.text });
      setStream("");

      const speaker =
        characters.find((character) => character.role === "antagonist") ??
        characters[0];
      if (speaker) {
        const line = await streamMockText(
          "character",
          { scene, project, characters, speaker },
          () => {},
          { signal: controller.signal, simulateFailure: db.simulateFailure },
        );
        actions.appendTurn(scene.id, {
          role: "character",
          character_id: speaker.id,
          speaker_name: speaker.name,
          text: line.text,
        });
      }
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError") {
        setNotice(t("image.failed"));
      }
    } finally {
      setBusy(false);
      setStream("");
      abortRef.current = null;
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <div className="flex min-h-[420px] flex-col rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <div>
            <h3 className="text-[13px] font-medium">{t("roleplay.title")}</h3>
            <p className="mt-0.5 text-[11px] text-muted">{t("roleplay.subtitle")}</p>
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
                  <div className="max-w-[85%] rounded-2xl rounded-ss-sm border border-line-strong bg-surface-3 px-3.5 py-2.5">
                    <p className="mb-1 flex items-center gap-1 text-[10.5px] text-muted">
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
                <p
                  key={turn.id}
                  dir="auto"
                  className="bidi border-s-2 border-line-strong ps-3 text-[12.5px] leading-[1.9] text-muted"
                >
                  <span className="me-1 text-[10px] uppercase tracking-wide text-muted/60">
                    {t("roleplay.referee")} ·
                  </span>
                  {turn.text}
                </p>
              );
            }

            return (
              <div key={turn.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-se-sm border border-accent/25 bg-[#171208] px-3.5 py-2.5">
                  <p dir="auto" className="bidi mb-1 text-[11px] font-medium text-accent">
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
            <p
              dir="auto"
              className="bidi animate-fade-up border-s-2 border-accent/50 ps-3 text-[12.5px] leading-[1.9] text-muted"
            >
              {stream}
              <span className="animate-pulse-soft">▍</span>
            </p>
          ) : null}
        </div>

        <div className="border-t border-line p-3">
          <div className="flex items-center gap-2">
            <input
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
              className={cn(inputClass, "bidi flex-1")}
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
            <p className="mt-2 text-[11.5px] text-accent">{notice}</p>
          ) : null}
        </div>
      </div>

      <aside className="space-y-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-[13px] font-medium">{t("roleplay.save")}</h3>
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
                      ? "border-accent/50 bg-[#171208]"
                      : "border-line bg-surface-2 hover:border-line-strong",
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
            <p className="mt-3 rounded-lg border border-[#1c4436] bg-[#0f241c] px-2.5 py-2 text-[11.5px] text-success">
              {notice}
            </p>
          ) : null}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-[13px] font-medium">قواعد الجلسة</h3>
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
