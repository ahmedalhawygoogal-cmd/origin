"use client";

import dynamic from "next/dynamic";
import { use, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ImageIcon,
  MessagesSquare,
  PenLine,
  Printer,
  Share2,
} from "lucide-react";
import { SceneStatusBadge } from "@/components/scene-status-badge";
import { SceneEditor } from "@/components/studio/scene-editor";
import { ShareSceneDialog } from "@/components/studio/share-scene-dialog";
import { t } from "@/lib/i18n";
import { activeSceneImage, getProject, getScene, useStudio } from "@/lib/data";
import { cn } from "@/lib/utils";

/* Both side tabs carry their own AI code, so each loads on first open instead
   of in the scene route's first JS payload. */
const panelLoading = () => (
  <p className="manga-panel-flat px-4 py-10 text-center text-[12.5px] text-muted">
    {t("common.loading")}
  </p>
);

const RoleplayPanel = dynamic(
  () => import("@/components/studio/roleplay-panel").then((mod) => mod.RoleplayPanel),
  { ssr: false, loading: panelLoading },
);

const ImagePanel = dynamic(
  () => import("@/components/studio/image-panel").then((mod) => mod.ImagePanel),
  { ssr: false, loading: panelLoading },
);

/* Reading mode is a full-screen layout the writer opens on purpose. */
const MangaReader = dynamic(
  () => import("@/components/studio/manga-reader").then((mod) => mod.MangaReader),
  { ssr: false, loading: () => null },
);

type Tab = "write" | "roleplay" | "image";

const tabs = [
  { id: "write", label: "scene.tab.write", icon: PenLine },
  { id: "roleplay", label: "scene.tab.roleplay", icon: MessagesSquare },
  { id: "image", label: "scene.tab.image", icon: ImageIcon },
] as const;

export default function ScenePage({
  params,
}: {
  params: Promise<{ projectId: string; sceneId: string }>;
}) {
  const { projectId, sceneId } = use(params);
  const { db, hydrated } = useStudio();
  const [tab, setTab] = useState<Tab>("write");
  const [reading, setReading] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  if (!hydrated) {
    return <p className="py-20 text-center text-sm text-muted">{t("common.loading")}</p>;
  }

  const project = getProject(db, projectId);
  const scene = getScene(db, sceneId);
  if (!project || !scene) {
    return (
      <p className="py-20 text-center text-sm text-muted">
        {t("script.untitled")} —{" "}
        <Link href={`/p/${projectId}/script`} className="text-accent">
          {t("nav.script")}
        </Link>
      </p>
    );
  }

  /* Reading mode covers the studio shell, so no editor toolbar stays on screen. */
  if (reading) {
    return (
      <div className="print-sheet fixed inset-0 z-50 animate-fade-up overflow-y-auto overscroll-contain bg-paper">
        <div className="mx-auto max-w-3xl px-3 py-4 sm:px-5 sm:py-6">
          <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setReading(false)}
              className="inline-flex h-8 items-center gap-1.5 border-2 border-ink bg-surface px-2.5 text-[12px] font-bold shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              <PenLine className="h-3.5 w-3.5" />
              {t("reader.exit")}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-8 items-center gap-1.5 border-2 border-ink bg-surface px-2.5 text-[12px] font-bold shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
              >
                <Printer className="h-3.5 w-3.5" />
                {t("print.button")}
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 border-2 border-ink bg-surface px-2.5 text-[12px] font-bold shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
              >
                <Share2 className="h-3.5 w-3.5" />
                {t("share.button")}
              </button>
            </div>
          </div>

          <MangaReader
            title={scene.title || t("script.untitled")}
            beat={scene.beat}
            blocks={scene.blocks}
            sceneNumber={scene.order_index + 1}
            image={activeSceneImage(db, scene.id)}
            projectTitle={project.title}
          />

          <ShareSceneDialog
            open={shareOpen}
            scene={scene}
            onClose={() => setShareOpen(false)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-1.5 text-[11.5px]">
        <Link
          href={`/p/${projectId}/script`}
          className="flex items-center gap-1 font-bold text-muted hover:text-ink"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          {t("nav.script")}
        </Link>
        <span className="text-ink/25">/</span>
        <span className="font-bold text-muted">
          {t("script.scene", { n: scene.order_index + 1 })}
        </span>
        <SceneStatusBadge status={scene.status} />
      </div>

      <h1
        dir="auto"
        className="bidi mb-3 min-w-0 break-words font-manga text-[24px] leading-tight sm:text-[28px]"
      >
        {scene.title || t("script.untitled")}
      </h1>

      {/* Scene tabs: the strip scrolls, so a 375px screen never overflows. */}
      <div className="mb-4 flex min-w-0 items-center gap-1.5 border-b-2 border-ink">
        <div className="tab-strip flex-1 gap-1">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-pressed={active}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 border-2 border-b-0 px-2.5 py-2 text-[12.5px] font-bold transition-colors sm:px-3.5",
                  active
                    ? "border-ink bg-surface text-ink"
                    : "border-transparent text-muted hover:text-ink",
                )}
              >
                <Icon
                  className={cn("h-3.5 w-3.5", active ? "text-accent" : "")}
                />
                {t(item.label)}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1 pb-1">
          <button
            type="button"
            onClick={() => setReading(true)}
            aria-label={t("reader.enter")}
            title={t("reader.enter")}
            className="inline-flex h-7 items-center gap-1 border-2 border-ink bg-surface px-1.5 text-[11px] font-bold text-ink shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("reader.enter")}</span>
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label={t("share.button")}
            title={t("share.button")}
            className="inline-flex h-7 items-center gap-1 border-2 border-ink bg-surface px-1.5 text-[11px] font-bold text-ink shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("share.button")}</span>
          </button>
        </div>
      </div>

      {tab === "write" ? <SceneEditor project={project} scene={scene} /> : null}
      {tab === "roleplay" ? <RoleplayPanel project={project} scene={scene} /> : null}
      {tab === "image" ? <ImagePanel project={project} scene={scene} /> : null}

      <ShareSceneDialog
        open={shareOpen}
        scene={scene}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}
