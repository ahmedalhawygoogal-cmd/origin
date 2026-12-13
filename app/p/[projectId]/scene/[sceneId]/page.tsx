"use client";

import dynamic from "next/dynamic";
import { use, useState } from "react";
import Link from "next/link";
import { BookOpen, Share2 } from "lucide-react";
import { SceneEditor } from "@/components/studio/scene-editor";
import { t } from "@/lib/i18n";
import {
  activeSceneImage,
  getProject,
  getScene,
  sceneWordCount,
  useStudio,
} from "@/lib/data";

/* Both side tabs carry their own AI code, so each loads on first open instead
   of in the scene route's first JS payload. */
const panelLoading = () => (
  <p className="rounded-2xl border border-ink/10 bg-surface px-4 py-10 text-center text-[12.5px] text-muted">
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

const ShareSceneDialog = dynamic(
  () => import("@/components/studio/share-scene-dialog").then((mod) => mod.ShareSceneDialog),
  { ssr: false, loading: () => null },
);

type Tab = "write" | "roleplay" | "image";

const tabs = [
  { id: "write", label: "scene.tab.write" },
  { id: "roleplay", label: "scene.tab.roleplay" },
  { id: "image", label: "scene.tab.image" },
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
        <Link href={`/p/${projectId}/script`} className="text-gold">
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
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/20 bg-surface px-3 text-[12px] font-bold hover:bg-paper-2"
            >
              {t("reader.exit")}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/20 bg-surface px-3 text-[12px] font-bold hover:bg-paper-2"
              >
                {t("print.button")}
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/20 bg-surface px-3 text-[12px] font-bold hover:bg-paper-2"
              >
                <Share2 className="h-3.5 w-3.5" />
                {t("share.button")}
              </button>
            </div>
          </div>

          <MangaReader
            sceneId={scene.id}
            title={scene.title || t("script.untitled")}
            beat={scene.beat}
            blocks={scene.blocks}
            sceneNumber={scene.order_index + 1}
            image={activeSceneImage(db, scene.id)}
            projectTitle={project.title}
          />

          {shareOpen ? (
            <ShareSceneDialog
              open={shareOpen}
              scene={scene}
              onClose={() => setShareOpen(false)}
            />
          ) : null}
        </div>
      </div>
    );
  }

  const words = sceneWordCount(scene);

  return (
    <div className="flex min-w-0 max-w-full flex-1 flex-col overflow-x-hidden animate-fade-up">
      <div className="flex min-w-0 items-center justify-between gap-2 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <Link
            href={`/p/${projectId}/script`}
            className="shrink-0 text-[12.5px] font-bold text-ink hover:text-gold"
          >
            {t("script.scene", { n: scene.order_index + 1 })}
          </Link>
          <span className="text-muted/60" aria-hidden>
            ·
          </span>
          <span className="truncate text-[11.5px] font-medium text-muted tabular-nums">
            {t("script.wordCount", { count: words })}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setReading(true)}
            aria-label={t("reader.enter")}
            title={t("reader.enter")}
            className="grid h-7 w-7 place-items-center rounded-full border border-ink/20 bg-surface text-ink transition-colors hover:border-ink/45"
          >
            <BookOpen className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label={t("share.button")}
            title={t("share.button")}
            className="grid h-7 w-7 place-items-center rounded-full border border-ink/20 bg-surface text-ink transition-colors hover:border-ink/45"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Compact pill switcher */}
      <div className="pill-group mb-2">
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-pressed={active}
              className="pill-item !py-1.5 !text-[12px]"
            >
              {t(item.label)}
            </button>
          );
        })}
      </div>

      <div key={tab} className="animate-fade-up flex min-w-0 max-w-full flex-1 flex-col">
        {tab === "write" ? (
          <SceneEditor key={scene.id} project={project} scene={scene} />
        ) : null}
        {tab === "roleplay" ? <RoleplayPanel project={project} scene={scene} /> : null}
        {tab === "image" ? <ImagePanel project={project} scene={scene} /> : null}
      </div>

      {shareOpen ? (
        <ShareSceneDialog
          open={shareOpen}
          scene={scene}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
    </div>
  );
}
