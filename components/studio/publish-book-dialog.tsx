"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  Share2,
  ShieldOff,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { useStudio, sceneWordCount, type Project, type Scene, type SceneImage } from "@/lib/data";
import { loadBubbles } from "@/lib/manga/bubbles";
import {
  BOOK_MOCK_NOTE,
  buildPublishedChapters,
  sceneHasContent,
  type PublishSceneInput,
  type PublishedBook,
  type PublishedPoll,
  type PublicBookMode,
} from "@/lib/data/book-publish";
import {
  loadMyPublishedBook,
  publishProjectBook,
  unpublishProjectBook,
} from "@/lib/data/supabase/book-publish";
import { usesSupabase } from "@/lib/supabase/config";
import { cn } from "@/lib/utils";

interface PollDraft {
  question: string;
  options: string[];
}

const STATUS_LABELS: Record<Scene["status"], string> = {
  beats: "أفكار",
  draft: "مسودة",
  script: "مكتوب",
  locked: "مقفل",
};

export function PublishBookDialog({
  open,
  project,
  scenes,
  images,
  onClose,
}: {
  open: boolean;
  project: Project;
  scenes: Scene[];
  images: SceneImage[];
  onClose: () => void;
}) {
  const { db } = useStudio();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [loading, setLoading] = useState(usesSupabase);
  const [existing, setExisting] = useState<PublishedBook | null>(null);
  const [loadMessage, setLoadMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>(() => {
    const defaults: Record<string, boolean> = {};
    for (const scene of scenes) {
      defaults[scene.id] = sceneHasContent(scene);
    }
    return defaults;
  });
  const [mode, setMode] = useState<PublicBookMode>("novel");
  const [authorName, setAuthorName] = useState(
    () => db.profile.display_name?.trim() ?? "",
  );
  const [polls, setPolls] = useState<Record<string, PollDraft>>({});
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [copied, setCopied] = useState(false);

  const orderedScenes = [...scenes].sort(
    (a, b) => a.order_index - b.order_index,
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  // Load the current published snapshot once when the dialog mounts. The
  // dialog is mounted only while open, so reopening starts from defaults.
  useEffect(() => {
    if (!open || !usesSupabase) return;
    let cancelled = false;
    void (async () => {
      const result = await loadMyPublishedBook(project.id);
      if (cancelled) return;
      setLoading(false);
      if (result.error) setLoadMessage(result.error);
      if (!result.book) return;

      const profileName = db.profile.display_name?.trim() ?? "";
      setExisting(result.book);
      setMode(result.book.defaultMode);
      setAuthorName(result.book.authorName ?? profileName);

      const bookSelected: Record<string, boolean> = {};
      for (const chapter of result.book.chapters) {
        if (scenes.some((scene) => scene.id === chapter.id)) {
          bookSelected[chapter.id] = true;
        }
      }
      if (Object.keys(bookSelected).length > 0) setSelected(bookSelected);

      const bookPolls: Record<string, PollDraft> = {};
      for (const chapter of result.book.chapters) {
        if (chapter.poll) {
          bookPolls[chapter.id] = {
            question: chapter.poll.question,
            options:
              chapter.poll.options.length >= 2
                ? [...chapter.poll.options]
                : ["", ""],
          };
        }
      }
      setPolls(bookPolls);
    })();

    return () => {
      cancelled = true;
    };
  }, [open, project.id, scenes, db.profile.display_name]);

  function toggleScene(sceneId: string) {
    setSelected((prev) => ({ ...prev, [sceneId]: !prev[sceneId] }));
  }

  function addPoll(sceneId: string) {
    setPolls((prev) =>
      prev[sceneId]
        ? prev
        : { ...prev, [sceneId]: { question: "", options: ["", ""] } },
    );
  }

  function removePoll(sceneId: string) {
    setPolls((prev) => {
      if (!prev[sceneId]) return prev;
      const next = { ...prev };
      delete next[sceneId];
      return next;
    });
  }

  function updatePollQuestion(sceneId: string, question: string) {
    setPolls((prev) => {
      const current = prev[sceneId];
      if (!current) return prev;
      return { ...prev, [sceneId]: { ...current, question } };
    });
  }

  function updatePollOption(sceneId: string, index: number, value: string) {
    setPolls((prev) => {
      const current = prev[sceneId];
      if (!current) return prev;
      return {
        ...prev,
        [sceneId]: {
          ...current,
          options: current.options.map((option, optionIndex) =>
            optionIndex === index ? value : option,
          ),
        },
      };
    });
  }

  function addPollOption(sceneId: string) {
    setPolls((prev) => {
      const current = prev[sceneId];
      if (!current || current.options.length >= 4) return prev;
      return {
        ...prev,
        [sceneId]: { ...current, options: [...current.options, ""] },
      };
    });
  }

  function removePollOption(sceneId: string, index: number) {
    setPolls((prev) => {
      const current = prev[sceneId];
      if (!current || current.options.length <= 2) return prev;
      return {
        ...prev,
        [sceneId]: {
          ...current,
          options: current.options.filter(
            (_option, optionIndex) => optionIndex !== index,
          ),
        },
      };
    });
  }

  async function handlePublish() {
    if (!usesSupabase) {
      setPublishError(BOOK_MOCK_NOTE);
      return;
    }
    setPublishError(null);
    setSuccess(null);

    const chosen = orderedScenes.filter(
      (scene) => selected[scene.id] && sceneHasContent(scene),
    );
    if (chosen.length === 0) {
      setPublishError("اختر فصلًا واحدًا على الأقل يحتوي على نص.");
      return;
    }

    const items: PublishSceneInput[] = [];
    for (const scene of chosen) {
      const draft = polls[scene.id];
      let poll: PublishedPoll | null = null;
      if (draft) {
        const question = draft.question.trim();
        const options = draft.options
          .map((option) => option.trim())
          .filter(Boolean)
          .slice(0, 4);
        if (!question || options.length < 2) {
          setPublishError(
            `أكمل سؤال الاستفتاء وخيارين على الأقل للفصل «${scene.title || "بدون عنوان"}».`,
          );
          return;
        }
        poll = { question, options };
      }
      const image =
        images.find((item) => item.scene_id === scene.id && item.is_active) ??
        null;
      const bubbles = image ? loadBubbles(image.id) : [];
      items.push({ scene, image, bubbles, poll });
    }

    const chapters = buildPublishedChapters(items);
    const wasPublished = Boolean(existing);
    setPublishing(true);
    const result = await publishProjectBook({
      projectId: project.id,
      title: project.title.trim() || "قصة بلا عنوان",
      authorName: authorName.trim() || null,
      defaultMode: mode,
      chapters,
      token: existing?.token ?? null,
    });
    setPublishing(false);

    if (result.error || !result.book) {
      setPublishError(result.error ?? "تعذّر نشر القصة. حاول مرة أخرى.");
      return;
    }

    setExisting(result.book);
    setLoadMessage(null);
    setSuccess(
      wasPublished
        ? "تم تحديث النسخة المنشورة."
        : "تم نشر القصة. شارك الرابط مع القرّاء.",
    );
    setConfirmUnpublish(false);
    setCopied(false);
  }

  async function handleUnpublish() {
    setPublishError(null);
    setSuccess(null);
    setUnpublishing(true);
    const result = await unpublishProjectBook(project.id);
    setUnpublishing(false);
    if (!result.ok) {
      setPublishError(result.error ?? "تعذّر إلغاء النشر. حاول مرة أخرى.");
      return;
    }
    setExisting(null);
    setLoadMessage(null);
    setConfirmUnpublish(false);
    setCopied(false);
    setSuccess("أُلغي النشر وأُبطل الرابط فورًا.");
  }

  async function copyLink() {
    if (!existing?.token) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/book/${existing.token}`,
      );
      setCopied(true);
    } catch {
      // Clipboard access can be blocked; the field is selectable as fallback.
    }
  }

  const path = existing?.token ? `/book/${existing.token}` : null;

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[min(560px,94vw)] max-w-[94vw] overflow-visible border-0 bg-transparent p-0 text-ink backdrop:bg-ink/55"
    >
      <div className="manga-panel animate-ink-in flex max-h-[88dvh] flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-paper-2/60 px-4 py-3">
          <h2 className="flex items-center gap-2 font-manga text-[16px] leading-tight">
            <Share2 className="h-4 w-4 shrink-0 text-accent" />
            نشر القصة
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-paper-2 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {!usesSupabase ? (
            <div className="rounded-2xl border border-accent/35 bg-accent/5 px-3.5 py-3 text-[12px] leading-relaxed text-ink-soft">
              {BOOK_MOCK_NOTE}
            </div>
          ) : null}

          {loadMessage ? (
            <div className="rounded-2xl border border-line bg-paper-2/60 px-3.5 py-3 text-[12px] leading-relaxed text-ink-soft">
              {loadMessage}
            </div>
          ) : null}

          {existing?.token && path ? (
            <div className="space-y-2.5 rounded-2xl border border-ok/30 bg-ok/5 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-ok/30 bg-ok/10 px-2 py-0.5 text-[10.5px] font-bold text-ok">
                  <Check className="h-3 w-3" />
                  منشورة الآن
                </span>
                <span className="text-[10.5px] text-muted">
                  أي تحديث يستبدل النسخة المنشورة
                </span>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-bold text-ink">
                  رابط القصة الموحّد
                </span>
                <input
                  readOnly
                  dir="ltr"
                  value={path}
                  onFocus={(event) => event.currentTarget.select()}
                  className={`${inputClass} font-mono text-[11.5px]`}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => void copyLink()}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "نُسخ الرابط." : "نسخ الرابط"}
                </Button>
                <a
                  href={path}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[12.5px] font-semibold text-ink transition-colors hover:bg-paper-2"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  فتح
                </a>
              </div>
            </div>
          ) : null}

          {loading ? (
            <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 py-3 text-[12px] text-muted">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              نتحقق من النسخة المنشورة…
            </div>
          ) : null}

          {success ? (
            <p
              role="status"
              className="rounded-2xl border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-[12px] font-semibold text-ok"
            >
              {success}
            </p>
          ) : null}

          {publishError ? (
            <p
              role="alert"
              className="rounded-2xl border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-[12px] font-semibold leading-relaxed text-danger"
            >
              {publishError}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[11.5px] font-bold text-muted">
                اسم الكاتب (اختياري)
              </span>
              <input
                value={authorName}
                onChange={(event) => setAuthorName(event.target.value)}
                placeholder="يظهر تحت عنوان القصة"
                maxLength={100}
                className={inputClass}
              />
            </label>
            <div>
              <span className="mb-1.5 block text-[11.5px] font-bold text-muted">
                الوضع الافتراضي للقراءة
              </span>
              <div
                role="group"
                aria-label="الوضع الافتراضي للقراءة"
                className="inline-flex w-full rounded-full border border-line bg-paper-2/60 p-1"
              >
                <button
                  type="button"
                  aria-pressed={mode === "novel"}
                  onClick={() => setMode("novel")}
                  className={cn(
                    "flex-1 rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors",
                    mode === "novel"
                      ? "bg-accent text-accent-fg"
                      : "text-muted hover:text-ink",
                  )}
                >
                  رواية
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "manga"}
                  onClick={() => setMode("manga")}
                  className={cn(
                    "flex-1 rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors",
                    mode === "manga"
                      ? "bg-accent text-accent-fg"
                      : "text-muted hover:text-ink",
                  )}
                >
                  مانجا
                </button>
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-[12px] font-bold text-ink">
                الفصول التي ستنشر
              </h3>
              <span className="text-[10.5px] text-muted">
                المسودات غير المختارة لا تُنشر
              </span>
            </div>

            <div className="space-y-2">
              {orderedScenes.length === 0 ? (
                <p className="rounded-xl border border-line bg-paper-2/40 px-3 py-4 text-center text-[12px] text-muted">
                  لا توجد مشاهد بعد. اكتب مشهدًا أولًا ثم عد لنشره.
                </p>
              ) : (
                orderedScenes.map((scene, index) => {
                  const hasContent = sceneHasContent(scene);
                  const isSelected = Boolean(selected[scene.id]) && hasContent;
                  const draft = polls[scene.id];
                  return (
                    <div
                      key={scene.id}
                      className={cn(
                        "rounded-2xl border p-3 transition-colors",
                        isSelected
                          ? "border-accent/40 bg-surface"
                          : "border-line bg-paper-2/35",
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          id={`publish-scene-${scene.id}`}
                          type="checkbox"
                          checked={isSelected}
                          disabled={!hasContent}
                          onChange={() => toggleScene(scene.id)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                        />
                        <label
                          htmlFor={`publish-scene-${scene.id}`}
                          className={cn(
                            "min-w-0 flex-1 select-none",
                            hasContent ? "cursor-pointer" : "cursor-not-allowed opacity-60",
                          )}
                        >
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-[12px] font-bold text-accent">
                              الفصل {index + 1}
                            </span>
                            <span
                              dir="auto"
                              className="bidi break-words text-[12.5px] font-bold text-ink"
                            >
                              {scene.title || "بدون عنوان"}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-[10.5px] text-muted">
                            {hasContent
                              ? `${sceneWordCount(scene)} كلمة · ${STATUS_LABELS[scene.status]}`
                              : "لا يوجد نص بعد — لن يُنشر"}
                          </span>
                        </label>
                      </div>

                      {isSelected ? (
                        <div className="mt-2.5 border-t border-line/70 pt-2.5 ps-6">
                          {draft ? (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-accent">
                                  تصويت القرّاء على هذا الفصل
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removePoll(scene.id)}
                                  className="text-[10.5px] font-bold text-muted transition-colors hover:text-danger"
                                >
                                  إزالة الاستفتاء
                                </button>
                              </div>
                              <input
                                value={draft.question}
                                onChange={(event) =>
                                  updatePollQuestion(scene.id, event.target.value)
                                }
                                placeholder="سؤال الاستفتاء"
                                maxLength={160}
                                className={`${inputClass} py-2 text-[12.5px]`}
                              />
                              <div className="space-y-1.5">
                                {draft.options.map((option, optionIndex) => (
                                  <div
                                    key={optionIndex}
                                    className="flex items-center gap-1.5"
                                  >
                                    <input
                                      value={option}
                                      onChange={(event) =>
                                        updatePollOption(
                                          scene.id,
                                          optionIndex,
                                          event.target.value,
                                        )
                                      }
                                      placeholder={`الخيار ${optionIndex + 1}`}
                                      maxLength={80}
                                      className={`${inputClass} min-w-0 flex-1 py-2 text-[12px]`}
                                    />
                                    {draft.options.length > 2 ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removePollOption(scene.id, optionIndex)
                                        }
                                        aria-label={`حذف الخيار ${optionIndex + 1}`}
                                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-muted transition-colors hover:bg-paper-2 hover:text-danger"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                              {draft.options.length < 4 ? (
                                <button
                                  type="button"
                                  onClick={() => addPollOption(scene.id)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-accent transition-opacity hover:opacity-80"
                                >
                                  <Plus className="h-3 w-3" />
                                  إضافة خيار
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addPoll(scene.id)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper-2/50 px-2.5 py-1 text-[11px] font-bold text-ink-soft transition-colors hover:border-accent/40 hover:text-ink"
                            >
                              <Plus className="h-3 w-3" />
                              إضافة استفتاء للقرّاء
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <Button
              size="md"
              variant="primary"
              disabled={publishing || loading || !usesSupabase}
              onClick={() => void handlePublish()}
              className="min-w-[140px]"
            >
              {publishing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              {existing ? "تحديث النسخة المنشورة" : "نشر القصة"}
            </Button>

            {existing ? (
              confirmUnpublish ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="md"
                    variant="danger"
                    disabled={unpublishing}
                    onClick={() => void handleUnpublish()}
                  >
                    {unpublishing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldOff className="h-4 w-4" />
                    )}
                    تأكيد إلغاء النشر
                  </Button>
                  <Button
                    size="md"
                    variant="ghost"
                    disabled={unpublishing}
                    onClick={() => setConfirmUnpublish(false)}
                  >
                    رجوع
                  </Button>
                </div>
              ) : (
                <Button
                  size="md"
                  variant="ghost"
                  onClick={() => setConfirmUnpublish(true)}
                >
                  <ShieldOff className="h-4 w-4" />
                  إلغاء النشر
                </Button>
              )
            ) : null}
          </div>

          {existing && confirmUnpublish ? (
            <p className="text-[11px] leading-relaxed text-danger">
              سيُحذف الرابط فورًا ويتوقف عن العمل لدى كل القرّاء. يمكنك نشر
              القصة من جديد لاحقًا برابط جديد.
            </p>
          ) : null}

          <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
            <Link2 className="mt-0.5 h-3 w-3 shrink-0" />
            تُنشر نسخة آمنة من الفصول المختارة فقط: النص والعنوان والفقاعات
            والاستفتاء. لا تُنشر المسودات غير المختارة ولا الأسرار ولا جلسات
            اللعب.
          </p>
        </div>
      </div>
    </dialog>
  );
}
