"use client";

import dynamic from "next/dynamic";
import { use, useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Plus, Printer, Trash2 } from "lucide-react";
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

/* The print sheet is only mounted while printing, so its layout code stays out
   of the script route's first JS payload. */
const PrintSheet = dynamic(
  () => import("@/components/studio/print-sheet").then((mod) => mod.PrintSheet),
  { ssr: false },
);

export default function ScriptPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const router = useRouter();
  const { db, hydrated, actions } = useStudio();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const closePrint = useCallback(() => setPrinting(false), []);

  if (!hydrated) {
    return <p className="py-20 text-center text-sm text-muted">{t("common.loading")}</p>;
  }

  const project = getProject(db, projectId);
  if (!project) return null;

  const scenes = projectScenes(db, projectId);

  return (
    <div className="animate-fade-up">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3 px-1">
        <div className="min-w-0">
          <h1 className="font-manga text-[26px] leading-tight">
            {t("script.title")}
          </h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
            {t("script.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setPrinting(true)}>
            <Printer className="h-3.5 w-3.5" />
            {t("print.button")}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              const id = actions.addScene(projectId);
              router.push(`/p/${projectId}/scene/${id}`);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            {t("script.addScene")}
          </Button>
        </div>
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
        <ol className="divide-y divide-ink/8 overflow-hidden rounded-2xl border border-ink/10 bg-surface">
          {scenes.map((scene, index) => {
            const words = sceneWordCount(scene);
            return (
              <li
                key={scene.id}
                className="group flex min-w-0 items-stretch gap-2 px-3 py-3 transition-colors hover:bg-paper-2/50 sm:gap-3 sm:px-4"
              >
                <span className="brand-latin mt-0.5 w-6 shrink-0 text-[11px] font-black text-muted/70">
                  {String(index + 1).padStart(2, "0")}
                </span>

                <Link
                  href={`/p/${projectId}/scene/${scene.id}`}
                  className="min-w-0 flex-1"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      dir="auto"
                      className="bidi min-w-0 font-manga text-[17px] leading-tight"
                    >
                      {scene.title || t("script.untitled")}
                    </span>
                    <SceneStatusBadge status={scene.status} />
                  </div>
                  <p
                    dir="auto"
                    className="bidi mt-1 line-clamp-2 text-[12px] leading-relaxed text-muted"
                  >
                    {scene.beat || "—"}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold text-muted">
                    <span>{t("script.wordCount", { count: words })}</span>
                    <span className="text-ink/20">·</span>
                    <span>{formatRelative(scene.updated_at)}</span>
                  </div>
                </Link>

                {/* Always reachable: hover-only controls are unusable on touch. */}
                <div className="flex shrink-0 flex-col items-center justify-center">
                  <button
                    type="button"
                    aria-label={t("script.moveUp")}
                    onClick={() => actions.moveScene(scene.id, "up")}
                    disabled={index === 0}
                    className="grid h-7 w-7 place-items-center rounded-full text-muted hover:bg-paper-2 hover:text-ink disabled:opacity-30"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={t("script.moveDown")}
                    onClick={() => actions.moveScene(scene.id, "down")}
                    disabled={index === scenes.length - 1}
                    className="grid h-7 w-7 place-items-center rounded-full text-muted hover:bg-paper-2 hover:text-ink disabled:opacity-30"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={t("scene.delete")}
                    onClick={() => setPendingDelete(scene.id)}
                    className="grid h-7 w-7 place-items-center rounded-full text-muted/60 hover:bg-[#fdecef] hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t("scene.delete")}
        body={t("scene.deleteConfirm")}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) actions.deleteScene(pendingDelete);
        }}
      />

      {printing ? (
        <PrintSheet
          project={project}
          scenes={scenes}
          images={db.images}
          onDone={closePrint}
        />
      ) : null}
    </div>
  );
}
