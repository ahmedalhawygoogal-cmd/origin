"use client";

import dynamic from "next/dynamic";
import { use, useState } from "react";
import Link from "next/link";
import { ArrowRight, ImageIcon, MessagesSquare, PenLine } from "lucide-react";
import { SceneStatusBadge } from "@/components/scene-status-badge";
import { SceneEditor } from "@/components/studio/scene-editor";
import { t } from "@/lib/i18n";
import { getProject, getScene, useStudio } from "@/lib/data";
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
      <div className="tab-strip mb-4 gap-1 border-b-2 border-ink">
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

      {tab === "write" ? <SceneEditor project={project} scene={scene} /> : null}
      {tab === "roleplay" ? <RoleplayPanel project={project} scene={scene} /> : null}
      {tab === "image" ? <ImagePanel project={project} scene={scene} /> : null}
    </div>
  );
}
