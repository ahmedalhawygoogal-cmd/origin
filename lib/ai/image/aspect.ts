/**
 * The five shapes a manga panel can take.
 *
 * The aspect is a UI choice, never a provider detail: the route resolves it to
 * exact pixels once and every provider receives the same width and height.
 */

export type SceneAspectRatio = "16:9" | "4:3" | "1:1" | "3:4" | "9:16";

export const SCENE_ASPECT_RATIOS: SceneAspectRatio[] = ["16:9", "4:3", "1:1", "3:4", "9:16"];

export const DEFAULT_ASPECT_RATIO: SceneAspectRatio = "16:9";

/** Multiples of 32, so every image model accepts them. */
export const ASPECT_SIZES: Record<SceneAspectRatio, { width: number; height: number }> = {
  "16:9": { width: 1024, height: 576 },
  "4:3": { width: 1024, height: 768 },
  "1:1": { width: 1024, height: 1024 },
  "3:4": { width: 768, height: 1024 },
  "9:16": { width: 576, height: 1024 },
};

export function isSceneAspectRatio(value: unknown): value is SceneAspectRatio {
  return (
    value === "16:9" || value === "4:3" || value === "1:1" || value === "3:4" || value === "9:16"
  );
}

export function resolveAspect(value: unknown): {
  ratio: SceneAspectRatio;
  width: number;
  height: number;
} {
  const ratio = isSceneAspectRatio(value) ? value : DEFAULT_ASPECT_RATIO;
  return { ratio, ...ASPECT_SIZES[ratio] };
}
