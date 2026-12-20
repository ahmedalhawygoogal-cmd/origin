"use client";

import dynamic from "next/dynamic";
import { use, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronRight, Share2 } from "lucide-react";
import { SceneEditor } from "@/components/studio/scene-editor";
import { t } from "@/lib/i18n";
import {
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
const StoryReader = dynamic(
  () => import("@/components/studio/story-reader").then((mod) => mod.StoryReader),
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

  /* Reading mode covers the studio shell, using the exact same shared StoryReader. */
  if (reading) {
    return (
      <StoryReader
        project={project}
        scenes={[scene]}
        images={db.images}
        exitVariant="close"
        onClose={() => setReading(false)}
      />
    );
  }

  const words = sceneWordCount(scene);

  return (
    <div className="flex min-w-0 max-w-full flex-1 flex-col overflow-x-clip animate-fade-up" dir="rtl">
      <header className="sticky top-0 z-30 -mx-2 mb-1.5 flex h-13 min-w-0 items-center justify-between gap-2 border-b border-line bg-paper/95 px-1.5 backdrop-blur-sm sm:-mx-4 sm:px-3">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href={`/p/${projectId}/script`}
            prefetch
            aria-label="رجوع"
            title="رجوع"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft outline-none transition-colors hover:bg-paper-2 hover:text-ink focus:outline-none focus-visible:outline-none active:bg-surface-3"
          >
            <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
          </Link>
          <div className="flex min-w-0 items-baseline gap-1.5">
            <h1 className="shrink-0 text-[15px] font-bold text-ink">
              {t("script.scene", { n: scene.order_index + 1 })}
            </h1>
            <span className="text-muted/50" aria-hidden>
              ·
            </span>
            <span className="truncate text-[11.5px] font-medium text-muted tabular-nums">
              {t("script.wordCount", { count: words })}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setReading(true)}
            aria-label={t("reader.enter")}
            title={t("reader.enter")}
            className="grid h-9 w-9 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink"
          >
            <BookOpen className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label={t("share.button")}
            title={t("share.button")}
            className="grid h-9 w-9 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink"
          >
            <Share2 className="h-4.5 w-4.5" />
          </button>
        </div>
      </header>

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

      <div key={tab} className="animate-origin-enter flex min-w-0 max-w-full flex-1 flex-col">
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
