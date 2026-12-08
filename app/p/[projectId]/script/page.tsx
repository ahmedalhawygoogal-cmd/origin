"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { SceneStatusBadge } from "@/components/scene-status-badge";
import { formatRelative } from "@/lib/format";
import { t } from "@/lib/i18n";
import {
  getProject,
  projectScenes,
  sceneWordCount,
  useStudio,
} from "@/lib/data";
import { cn } from "@/lib/utils";

export default function ScriptPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const router = useRouter();
  const { db, hydrated, actions } = useStudio();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  if (!hydrated) {
    return <p className="py-20 text-center text-sm text-muted">{t("common.loading")}</p>;
  }

  const project = getProject(db, projectId);
  if (!project) return null;

  const scenes = projectScenes(db, projectId);

  return (
    <div className="animate-fade-up">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("script.title")}</h1>
          <p className="mt-1.5 text-[13px] text-muted">{t("script.subtitle")}</p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            const id = actions.addScene(projectId);
            router.push(`/p/${projectId}/scene/${id}`);
          }}
        >
          <Plus className="h-4 w-4" />
          {t("script.addScene")}
        </Button>
      </header>

      {scenes.length === 0 ? (
        <EmptyState
          title={t("script.empty.title")}
          body={t("script.empty.body")}
          action={
            <Button
              variant="primary"
              onClick={() => {
                const id = actions.addScene(projectId);
                router.push(`/p/${projectId}/scene/${id}`);
              }}
            >
              {t("script.empty.cta")}
            </Button>
          }
        />
      ) : (
        <ol className="space-y-2.5">
          {scenes.map((scene, index) => {
            const words = sceneWordCount(scene);
            return (
              <li
                key={scene.id}
                className="group relative flex items-stretch gap-3 rounded-2xl border border-line bg-surface p-3.5 transition-colors hover:border-line-strong"
              >
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-line bg-surface-2 text-[12px] font-medium text-muted">
                  {index + 1}
                </span>

                <Link
                  href={`/p/${projectId}/scene/${scene.id}`}
                  className="min-w-0 flex-1"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span dir="auto" className="bidi text-[14.5px] font-medium">
                      {scene.title || t("script.untitled")}
                    </span>
                    <SceneStatusBadge status={scene.status} />
                  </div>
                  <p
                    dir="auto"
                    className="bidi mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-muted"
                  >
                    {scene.beat || "—"}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-muted/80">
                    <span>{t("script.wordCount", { count: words })}</span>
                    <span className="text-line-strong">·</span>
                    <span>{formatRelative(scene.updated_at)}</span>
                  </div>
                </Link>

                <div className="flex shrink-0 flex-col items-center justify-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    aria-label={t("script.moveUp")}
                    onClick={() => actions.moveScene(scene.id, "up")}
                    disabled={index === 0}
                    className="rounded-md p-1 text-muted hover:text-fg disabled:opacity-30"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={t("script.moveDown")}
                    onClick={() => actions.moveScene(scene.id, "down")}
                    disabled={index === scenes.length - 1}
                    className="rounded-md p-1 text-muted hover:text-fg disabled:opacity-30"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={t("scene.delete")}
                    onClick={() => setPendingDelete(scene.id)}
                    className="rounded-md p-1 text-muted/70 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <p className="mt-6 flex items-center gap-1.5 text-[11.5px] text-muted">
        <Badge tone="muted">ملاحظة</Badge>
        <span className={cn("bidi")}>{t("scene.manualNote")}</span>
      </p>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t("scene.delete")}
        body={t("scene.deleteConfirm")}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) actions.deleteScene(pendingDelete);
        }}
      />

      <Link
        href={`/p/${projectId}/bible`}
        className="mt-8 inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg"
      >
        {t("nav.bible")}
        <ArrowLeft className="h-3 w-3" />
      </Link>
    </div>
  );
}
