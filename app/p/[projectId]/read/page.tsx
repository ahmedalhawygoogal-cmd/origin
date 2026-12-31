"use client";

import { use } from "react";
import Link from "next/link";
import { StoryReader } from "@/components/studio/story-reader";
import { getProject, projectScenes, useStudio } from "@/lib/data";
import { t } from "@/lib/i18n";

export default function ProjectReadPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const { db, hydrated } = useStudio();

  if (!hydrated) {
    return (
      <p className="py-20 text-center text-sm text-muted">
        {t("common.loading")}
      </p>
    );
  }

  const project = getProject(db, projectId);
  if (!project) {
    return (
      <p className="py-20 text-center text-sm text-muted">
        {t("script.untitled")} —{" "}
        <Link href="/dashboard" className="text-gold">
          {t("nav.backToDashboard")}
        </Link>
      </p>
    );
  }

  const scenes = projectScenes(db, projectId);

  return (
    <StoryReader
      project={project}
      scenes={scenes}
      images={db.images}
      exitVariant="back"
      showPublishButton
    />
  );
}
