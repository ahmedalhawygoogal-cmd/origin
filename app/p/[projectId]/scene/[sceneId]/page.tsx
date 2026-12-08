"use client";

import { use, useState } from "react";
import Link from "next/link";
import { ArrowRight, ImageIcon, MessagesSquare, PenLine } from "lucide-react";
import { SceneStatusBadge } from "@/components/scene-status-badge";
import { SceneEditor } from "@/components/studio/scene-editor";
import { RoleplayPanel } from "@/components/studio/roleplay-panel";
import { ImagePanel } from "@/components/studio/image-panel";
import { t } from "@/lib/i18n";
import { getProject, getScene, useStudio } from "@/lib/data";
import { cn } from "@/lib/utils";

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
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link
          href={`/p/${projectId}/script`}
          className="flex items-center gap-1 text-[11.5px] text-muted hover:text-fg"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          {t("nav.script")}
        </Link>
        <span className="text-line-strong">/</span>
        <span className="text-[11.5px] text-muted">
          {t("script.scene", { n: scene.order_index + 1 })}
        </span>
        <SceneStatusBadge status={scene.status} />
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-1 border-b border-line">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "relative flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] transition-colors",
                tab === item.id ? "text-fg" : "text-muted hover:text-fg/80",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t(item.label)}
              {tab === item.id ? (
                <span className="absolute inset-x-2 -bottom-px h-px bg-accent" />
              ) : null}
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
