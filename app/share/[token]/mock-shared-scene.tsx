"use client";

import Link from "next/link";
import { MangaReader } from "@/components/studio/manga-reader";
import { t } from "@/lib/i18n";
import { useStudio } from "@/lib/data";

/**
 * Mock mode keeps every scene in this browser's localStorage, so a share link
 * only resolves on the device that created it. The layout is the same clean
 * reader used by the public Supabase page.
 */
export function MockSharedScene({ token }: { token: string }) {
  const { db, hydrated } = useStudio();

  if (!hydrated) {
    return <p className="py-20 text-center text-sm text-muted">{t("common.loading")}</p>;
  }

  const scene = db.scenes.find((item) => item.share_token === token);

  if (!scene) {
    return (
      <div className="manga-panel mx-auto max-w-md px-5 py-8 text-center">
        <p dir="auto" className="bidi font-manga text-[20px] leading-tight">
          {t("reader.notFound")}
        </p>
        <Link
          href="/dashboard"
          className="mt-4 inline-flex h-10 items-center rounded-full border border-line bg-surface px-4 text-[12.5px] font-bold text-ink hover:bg-paper-2"
        >
          {t("nav.backToDashboard")}
        </Link>
      </div>
    );
  }

  const project = db.projects.find((item) => item.id === scene.project_id);

  return (
    <MangaReader
      sceneId={scene.id}
      title={scene.title || t("script.untitled")}
      beat={scene.beat}
      blocks={scene.blocks}
      sceneNumber={scene.order_index + 1}
      image={db.images.find((item) => item.scene_id === scene.id && item.is_active)}
      projectTitle={project?.title}
    />
  );
}
