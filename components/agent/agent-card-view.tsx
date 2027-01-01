"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  BookMarked,
  Check,
  ChevronDown,
  Copy,
  FilePlus2,
  FilePenLine,
  Globe2,
  KeyRound,
  UserPlus,
} from "lucide-react";
import type {
  AgentCard,
  AgentCardAction,
  AgentMode,
  AgentWriteToolName,
  JsonObject,
  JsonValue,
} from "@/lib/ai/agent/types";
import {
  TOOL_ARABIC_LABEL,
  getCardApproveLabel,
} from "@/components/agent/agent-labels";
import {
  ApprovalCard,
  type ApprovalCardStatus,
} from "@/components/agent/approval-card";
import { cn } from "@/lib/utils";

const TOOL_ICONS: Record<AgentWriteToolName, typeof FilePlus2> = {
  create_scene: FilePlus2,
  update_scene: FilePenLine,
  upsert_character: UserPlus,
  upsert_world_rule: BookMarked,
  create_world: Globe2,
  upsert_secret: KeyRound,
};

const ROLE_LABELS: Record<string, string> = {
  protagonist: "البطل",
  antagonist: "الخصم",
  ally: "حليف",
  mentor: "مرشد",
  other: "أخرى",
};

const EMPTY_BEFORE_LABEL = "— فارغ —";

function getCreatedWorldId(card: AgentCard): string | null {
  if (card.status !== "applied" || card.tool !== "create_world" || !card.result) {
    return null;
  }
  const raw = card.result.project_id ?? card.result.projectId;
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

function getEditedSceneHref(card: AgentCard): string | null {
  if (card.status !== "applied" || !card.projectId || !card.result) {
    return null;
  }
  if (card.tool !== "create_scene" && card.tool !== "update_scene") {
    return null;
  }
  const raw = card.result.scene_id ?? card.result.sceneId;
  const sceneId = typeof raw === "string" && raw.trim() ? raw.trim() : "";
  if (!sceneId) return null;
  return `/p/${card.projectId}/scene/${sceneId}`;
}

/* ------------------------------------------------------------------ */
/* Card payload helpers                                                */
/* ------------------------------------------------------------------ */

function readString(value: JsonValue | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function readObject(value: JsonValue | undefined): JsonObject | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : null;
}

function readArray(value: JsonValue | undefined): JsonValue[] {
  return Array.isArray(value) ? value : [];
}

function readNameList(value: JsonValue | undefined): string[] {
  return readArray(value).flatMap((item) => {
    if (typeof item === "string" && item.trim()) return [item.trim()];
    const obj = readObject(item);
    const name = obj ? readString(obj.name) : "";
    return name ? [name] : [];
  });
}

function renderPreviewBlocks(value: JsonValue | undefined): string {
  return readArray(value)
    .map((item) => {
      const obj = readObject(item);
      if (!obj) return "";
      const text = readString(obj.text);
      if (!text) return "";
      const type = readString(obj.type);
      if (type === "dialogue") {
        const speaker =
          readString(obj.speaker_name) || readString(obj.speaker) || "?";
        return `${speaker}: ${text}`;
      }
      if (type === "parenthetical") return `(${text})`;
      if (type === "transition") return `[انتقال] ${text}`;
      return text;
    })
    .filter(Boolean)
    .join("\n");
}



interface ScenePreviewData {
  title: string;
  beat: string;
  summary: string;
  sceneNumber: string;
  location: string;
  characters: string[];
  openingText: string;
}

function buildScenePreview(payload: JsonObject): ScenePreviewData {
  const numberRaw = payload.scene_number;
  const sceneNumber =
    typeof numberRaw === "number" && Number.isFinite(numberRaw)
      ? String(numberRaw)
      : typeof numberRaw === "string"
        ? numberRaw.trim()
        : "";
  const characters = readNameList(payload.characters);
  if (characters.length === 0) {
    characters.push(...readNameList(payload.character_names));
  }
  // Only the normalized blocks that apply_agent_card will save are previewed.
  const openingText = renderPreviewBlocks(payload.blocks);
  return {
    title: readString(payload.title),
    beat: readString(payload.beat),
    summary: readString(payload.summary),
    sceneNumber,
    location: readString(payload.location) || readString(payload.setting),
    characters,
    openingText,
  };
}

function buildSceneCopyText(data: ScenePreviewData): string {
  const lines: string[] = [];
  if (data.title) lines.push(`العنوان: ${data.title}`);
  if (data.sceneNumber) lines.push(`الترتيب: #${data.sceneNumber}`);
  if (data.beat) lines.push(`الفكرة: ${data.beat}`);
  if (data.summary) lines.push(`الملخص: ${data.summary}`);
  if (data.location) lines.push(`المكان: ${data.location}`);
  if (data.characters.length) {
    lines.push(`الشخصيات: ${data.characters.join("، ")}`);
  }
  if (data.openingText) lines.push("", data.openingText);
  return lines.join("\n").trim();
}

interface WorldCastMember {
  name: string;
  role: string;
  bio: string;
}

interface WorldRulePreview {
  key: string;
  value: string;
}

interface WorldPreviewData {
  title: string;
  logline: string;
  summary: string;
  canon: WorldRulePreview[];
  cast: WorldCastMember[];
  openingTitle: string;
  openingBeat: string;
  openingText: string;
  palette: string[];
  descriptor: string;
  negative: string;
}

function buildWorldPreview(payload: JsonObject): WorldPreviewData {
  const canon = readArray(payload.canon).flatMap((item): WorldRulePreview[] => {
    const obj = readObject(item);
    if (!obj) return [];
    const key = readString(obj.key);
    const value = readString(obj.value);
    return key || value ? [{ key, value }] : [];
  });
  const cast = readArray(payload.characters).flatMap(
    (item): WorldCastMember[] => {
      const obj = readObject(item);
      if (!obj) return [];
      const name = readString(obj.name);
      if (!name) return [];
      const roleKey = readString(obj.role);
      return [
        {
          name,
          role: ROLE_LABELS[roleKey] ?? roleKey,
          bio: readString(obj.bio),
        },
      ];
    },
  );
  const opening = readObject(payload.opening_scene);
  const style = readObject(payload.style_lock);
  const palette = style
    ? readArray(style.palette).flatMap((color) => {
        const value = typeof color === "string" ? color.trim() : "";
        return value ? [value] : [];
      })
    : [];
  return {
    title: readString(payload.title),
    logline: readString(payload.logline),
    summary: readString(payload.summary),
    canon,
    cast,
    openingTitle: opening ? readString(opening.title) : "",
    openingBeat: opening ? readString(opening.beat) : "",
    openingText: opening ? renderPreviewBlocks(opening.blocks) : "",
    palette,
    descriptor: style ? readString(style.descriptor) : "",
    negative: style ? readString(style.negative) : "",
  };
}

function buildWorldCopyText(data: WorldPreviewData): string {
  const lines: string[] = [];
  if (data.title) lines.push(`الاسم: ${data.title}`);
  if (data.logline) lines.push(`اللوغلاين: ${data.logline}`);
  if (data.summary) lines.push(`الملخص: ${data.summary}`);
  if (data.canon.length) {
    lines.push("", "القواعد الأساسية:");
    for (const rule of data.canon) {
      lines.push(`- ${rule.key ? `${rule.key}: ` : ""}${rule.value}`);
    }
  }
  if (data.cast.length) {
    lines.push("", "الشخصيات:");
    for (const member of data.cast) {
      lines.push(`- ${member.name}${member.role ? ` (${member.role})` : ""}`);
    }
  }
  if (data.openingTitle || data.openingBeat || data.openingText) {
    lines.push("", "المشهد الافتتاحي:");
    if (data.openingTitle) lines.push(data.openingTitle);
    if (data.openingBeat) lines.push(data.openingBeat);
    if (data.openingText) lines.push("", data.openingText);
  }
  if (data.descriptor || data.negative || data.palette.length) {
    lines.push("", "قفل الأسلوب:");
    if (data.palette.length) lines.push(`الألوان: ${data.palette.join("، ")}`);
    if (data.descriptor) lines.push(data.descriptor);
    if (data.negative) lines.push(`تجنّب: ${data.negative}`);
  }
  return lines.join("\n").trim();
}

function copyWithTextarea(text: string): boolean {
  if (typeof document === "undefined") return false;
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok =
      typeof document.execCommand === "function"
        ? document.execCommand("copy")
        : false;
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

async function writeClipboardText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return copyWithTextarea(text);
    }
  }
  return copyWithTextarea(text);
}

/* ------------------------------------------------------------------ */
/* Preview sub-views                                                   */
/* ------------------------------------------------------------------ */

function PreviewRow({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  if (!value) return null;
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[10.5px] font-semibold text-[var(--mode-text)]">
        {label}
      </dt>
      <dd
        dir="auto"
        className="bidi mt-0.5 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-ink"
      >
        {value}
      </dd>
    </div>
  );
}

function ScenePreviewBody({ data }: { data: ScenePreviewData }) {
  return (
    <div className="space-y-2.5 rounded-xl border border-[var(--mode-border)] bg-[var(--mode-soft)] p-2.5">
      <dl className="grid gap-2 sm:grid-cols-2">
        <PreviewRow label="عنوان المشهد" value={data.title} />
        {data.sceneNumber ? (
          <PreviewRow label="الترتيب" value={`#${data.sceneNumber}`} />
        ) : null}
        <PreviewRow
          label="الفكرة"
          value={data.beat}
          className="sm:col-span-2"
        />
        <PreviewRow
          label="الملخص"
          value={data.summary}
          className="sm:col-span-2"
        />
        <PreviewRow label="المكان" value={data.location} />
        <PreviewRow label="الشخصيات" value={data.characters.join("، ")} />
      </dl>

      {data.openingText ? (
        <div>
          <p className="mb-1 text-[10.5px] font-semibold text-[var(--mode-text)]">
            النص الافتتاحي
          </p>
          <pre
            dir="auto"
            className="bidi max-h-56 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-surface p-2.5 font-sans text-[12px] leading-relaxed text-ink"
          >
            {data.openingText}
          </pre>
        </div>
      ) : null}
    </div>
  );
}

function WorldPreviewBody({ data }: { data: WorldPreviewData }) {
  const hasStyle =
    data.palette.length > 0 || Boolean(data.descriptor) || Boolean(data.negative);
  return (
    <div className="space-y-3 rounded-xl border border-[var(--mode-border)] bg-[var(--mode-soft)] p-2.5">
      <dl className="grid gap-2">
        <PreviewRow label="اسم العالم" value={data.title} />
        <PreviewRow label="اللوغلاين" value={data.logline} />
        <PreviewRow label="الملخص" value={data.summary} />
      </dl>

      {data.canon.length > 0 ? (
        <div>
          <p className="mb-1 text-[10.5px] font-semibold text-[var(--mode-text)]">
            القواعد الأساسية
          </p>
          <ul className="space-y-1">
            {data.canon.map((rule, index) => (
              <li
                key={`${rule.key}-${index}`}
                dir="auto"
                className="bidi flex min-w-0 items-start gap-1.5 text-[12px] leading-relaxed text-ink"
              >
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--mode-accent)]" />
                <span className="min-w-0 break-words">
                  {rule.key ? (
                    <span className="font-semibold">{rule.key}: </span>
                  ) : null}
                  {rule.value}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.cast.length > 0 ? (
        <div>
          <p className="mb-1 text-[10.5px] font-semibold text-[var(--mode-text)]">
            الشخصيات
          </p>
          <ul className="space-y-1.5">
            {data.cast.map((member, index) => (
              <li
                key={`${member.name}-${index}`}
                className="min-w-0 text-[12px] leading-relaxed text-ink"
              >
                <span dir="auto" className="bidi font-semibold">
                  {member.name}
                </span>
                {member.role ? (
                  <span className="text-muted"> — {member.role}</span>
                ) : null}
                {member.bio ? (
                  <span
                    dir="auto"
                    className="bidi mt-0.5 line-clamp-3 block break-words text-[11.5px] text-ink-soft"
                  >
                    {member.bio}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.openingTitle || data.openingBeat || data.openingText ? (
        <div>
          <p className="mb-1 text-[10.5px] font-semibold text-[var(--mode-text)]">
            المشهد الافتتاحي
          </p>
          {data.openingTitle ? (
            <p
              dir="auto"
              className="bidi break-words text-[12px] font-semibold text-ink"
            >
              {data.openingTitle}
            </p>
          ) : null}
          {data.openingBeat ? (
            <p
              dir="auto"
              className="bidi mt-0.5 break-words text-[12px] leading-relaxed text-ink-soft"
            >
              {data.openingBeat}
            </p>
          ) : null}
          {data.openingText ? (
            <pre
              dir="auto"
              className="bidi mt-1.5 max-h-56 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-surface p-2.5 font-sans text-[12px] leading-relaxed text-ink"
            >
              {data.openingText}
            </pre>
          ) : null}
        </div>
      ) : null}

      {hasStyle ? (
        <div>
          <p className="mb-1 text-[10.5px] font-semibold text-[var(--mode-text)]">
            قفل الأسلوب
          </p>
          {data.palette.length > 0 ? (
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
              {data.palette.map((color, index) => (
                <span
                  key={`${color}-${index}`}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-1.5 py-0.5 text-[10px] text-ink-soft"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-line"
                    style={{ backgroundColor: color }}
                  />
                  <span dir="ltr">{color}</span>
                </span>
              ))}
            </div>
          ) : null}
          {data.descriptor ? (
            <p
              dir="auto"
              className="bidi break-words text-[12px] leading-relaxed text-ink"
            >
              {data.descriptor}
            </p>
          ) : null}
          {data.negative ? (
            <p
              dir="auto"
              className="bidi mt-1 break-words text-[11.5px] leading-relaxed text-muted"
            >
              تجنّب: {data.negative}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Approval card                                                       */
/* ------------------------------------------------------------------ */

export const AgentCardView = memo(function AgentCardView({
  card,
  mode = "free",
  busyAction,
  errorText,
  onDecide,
}: {
  card: AgentCard;
  mode?: AgentMode;
  busyAction: AgentCardAction | null;
  errorText?: string | null;
  onDecide: (cardId: string, action: AgentCardAction) => Promise<boolean>;
  onRequestEdit?: (card: AgentCard) => void;
}) {
  const Icon = TOOL_ICONS[card.tool];
  const createdWorldId = getCreatedWorldId(card);
  const editedSceneHref = getEditedSceneHref(card);
  const isApplying = busyAction !== null;

  const approvalStatus: ApprovalCardStatus = isApplying
    ? "loading"
    : card.status === "applied"
      ? "approved"
      : card.status === "rejected"
        ? "dismissed"
        : card.status === "failed" || Boolean(errorText)
          ? "failed"
          : "pending";

  const isPreviewTool =
    card.tool === "create_scene" || card.tool === "create_world";
  const scenePreview =
    card.tool === "create_scene" ? buildScenePreview(card.payload) : null;
  const worldPreview =
    card.tool === "create_world" ? buildWorldPreview(card.payload) : null;
  const hasBody = Boolean(card.diff) || isPreviewTool;

  const isSettled = card.status === "applied" || card.status === "rejected";
  const defaultExpanded = hasBody && card.status === "pending" && !isPreviewTool;
  const [expandedState, setExpandedState] = useState<{
    status: AgentCard["status"];
    expanded: boolean;
  } | null>(null);
  const expanded =
    expandedState && expandedState.status === card.status
      ? expandedState.expanded
      : isSettled
        ? false
        : defaultExpanded;
  const toggleExpanded = () => {
    setExpandedState({ status: card.status, expanded: !expanded });
  };

  const copyText = card.diff
    ? card.diff.after
    : scenePreview
      ? buildSceneCopyText(scenePreview)
      : worldPreview
        ? buildWorldCopyText(worldPreview)
        : "";
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  async function handleCopy() {
    if (!copyText) return;
    const ok = await writeClipboardText(copyText);
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 1600);
  }

  const approveLabel = getCardApproveLabel(card.tool);
  const openHref =
    editedSceneHref ?? (createdWorldId ? `/p/${createdWorldId}/script` : null);
  const openLabel = editedSceneHref ? "افتح" : "افتح";
  const resolvedError =
    errorText ||
    (card.status === "failed" ? card.error : null) ||
    "تعذّر تنفيذ هذه البطاقة. حاول مرة أخرى.";

  const detailContent = expanded ? (
    card.diff ? (
      <div className="space-y-1.5">
        {card.diff.label ? (
          <p className="text-[11px] font-semibold text-muted">{card.diff.label}</p>
        ) : null}
        <div className="grid gap-2 md:grid-cols-2">
          <div className="rounded-xl border border-line bg-paper-2/60 p-2.5">
            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-danger">
              <span>قبل</span>
            </div>
            <pre
              dir="auto"
              className="bidi max-h-52 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[12px] leading-relaxed text-ink-soft"
            >
              {card.diff.before.trim() || EMPTY_BEFORE_LABEL}
            </pre>
          </div>

          <div className="rounded-xl border border-line bg-paper p-2.5">
            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-ok">
              <span>بعد</span>
            </div>
            <pre
              dir="auto"
              className="bidi max-h-52 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[12px] leading-relaxed text-ink"
            >
              {card.diff.after.trim() || EMPTY_BEFORE_LABEL}
            </pre>
          </div>
        </div>
      </div>
    ) : scenePreview ? (
      <ScenePreviewBody data={scenePreview} />
    ) : worldPreview ? (
      <WorldPreviewBody data={worldPreview} />
    ) : null
  ) : null;

  const bodyBlock = hasBody ? (
    isSettled ? (
      expanded ? (
        <div className="space-y-2">
          {copyText ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleCopy()}
                aria-label="نسخ النص المقترح"
                className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 text-[11px] font-semibold text-ink-soft transition-colors hover:text-ink"
              >
                {copied ? (
                  <Check className="h-3 w-3 shrink-0 text-ok" />
                ) : (
                  <Copy className="h-3 w-3 shrink-0" />
                )}
                <span>{copied ? "تم النسخ" : "نسخ"}</span>
              </button>
            </div>
          ) : null}
          {detailContent}
        </div>
      ) : null
    ) : (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={toggleExpanded}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-line bg-paper-2/60 px-3 text-[11.5px] font-semibold text-ink-soft transition-colors hover:text-ink active:scale-[0.98]"
          >
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 shrink-0 transition-transform",
                expanded && "rotate-180",
              )}
            />
            <span>{expanded ? "إخفاء التفاصيل" : "عرض التفاصيل"}</span>
          </button>

          {expanded && copyText ? (
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label="نسخ النص المقترح"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-line bg-surface px-3 text-[11.5px] font-semibold text-ink-soft transition-colors hover:text-ink active:scale-[0.98]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-ok" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{copied ? "تم النسخ" : "نسخ"}</span>
            </button>
          ) : null}
        </div>
        {detailContent}
      </div>
    )
  ) : null;

  const detailsToggle =
    isSettled && hasBody ? (
      <button
        type="button"
        aria-expanded={expanded}
        onClick={toggleExpanded}
        className="inline-flex h-8 items-center justify-center rounded-[10px] border border-line bg-surface px-2.5 text-[11px] font-bold text-muted transition-colors hover:bg-paper-2 hover:text-ink"
      >
        {expanded ? "إخفاء" : "التفاصيل"}
      </button>
    ) : null;

  return (
    <ApprovalCard
      mode={mode}
      title={card.title || TOOL_ARABIC_LABEL[card.tool]}
      subtitle={card.summary || TOOL_ARABIC_LABEL[card.tool]}
      status={approvalStatus}
      primaryLabel={approveLabel}
      icon={<Icon className="h-[18px] w-[18px]" />}
      errorText={approvalStatus === "failed" ? resolvedError : null}
      openHref={openHref}
      openLabel={openLabel}
      note={
        card.status === "applied" && card.tool === "upsert_secret"
          ? "تم حفظ السر. يمكن للوكيل قراءته في المحادثات القادمة."
          : undefined
      }
      detailsToggle={detailsToggle}
      onApprove={() => onDecide(card.id, "approve")}
      onDismiss={() => onDecide(card.id, "reject")}
      onRetry={() => onDecide(card.id, "approve")}
    >
      {bodyBlock}
    </ApprovalCard>
  );
});
