"use client";

import { SceneNotebook } from "@/components/studio/scene-notebook";
import type { Project, Scene } from "@/lib/data";

/**
 * The scene's writing view is one notebook page now. Scene options (status,
 * summary, lock) live behind the compact gear, and the page saves itself.
 */
export function SceneEditor({
  project,
  scene,
}: {
  project: Project;
  scene: Scene;
}) {
  return (
    <SceneNotebook
      project={project}
      scene={scene}
      locked={scene.status === "locked"}
    />
  );
}
