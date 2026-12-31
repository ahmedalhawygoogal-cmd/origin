"use client";

import { use } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { StudioTabs } from "@/components/studio/studio-shell";
import { StoryMap } from "@/components/studio/story-map";
import { t } from "@/lib/i18n";
import {
  getProject,
  projectCharacters,
  projectScenes,
  useStudio,
} from "@/lib/data";

export default function MapPage({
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

  const characters = projectCharacters(db, projectId);
  const scenes = projectScenes(db, projectId);

  return (
    <div className="animate-fade-up" dir="rtl">
      <header className="no-print sticky top-0 z-30 -mx-3 mb-4 border-b border-line bg-paper/95 backdrop-blur-sm sm:-mx-4">
        <div className="flex h-14 items-center justify-between gap-2 px-2 sm:px-3">
          <div className="flex min-w-0 items-center gap-1">
            <Link
              href={`/p/${projectId}/bible`}
              prefetch
              aria-label="رجوع إلى دليل القصة"
              title="رجوع"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft outline-none transition-colors hover:bg-paper-2 hover:text-ink focus:outline-none focus-visible:outline-none active:bg-surface-3"
            >
              <ChevronRight
                strokeWidth={1.75}
                className="h-[22px] w-[22px] shrink-0"
              />
            </Link>
            <h1 className="truncate font-manga text-[19px] leading-tight text-ink sm:text-[21px]">
              خريطة الشخصيات
            </h1>
          </div>
        </div>
        <StudioTabs projectId={projectId} active="bible" />
      </header>

      <StoryMap projectId={projectId} characters={characters} scenes={scenes} />
    </div>
  );
}
