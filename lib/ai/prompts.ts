import type { CanonProposalItem, Scene } from "@/lib/data/types";

/**
 * The continuity guard, in mock form: after a scene is written the assistant
 * proposes canon updates instead of silently inventing facts. Phase 3 will ask
 * the model for this JSON; Phase 1 derives it from the scene itself.
 */
export function proposeCanonUpdates(scene: Scene): CanonProposalItem[] {
  const source = scene.summary || scene.beat;
  if (!source) return [];

  return [
    {
      op: "add",
      key: `حدث مؤكد: ${scene.title || "مشهد"}`,
      value: source,
      reason:
        "أصبح هذا الحدث جزءًا من السيناريو، ويجب أن يعرفه كل من يكتب أو يمثّل المشهد لاحقًا.",
    },
  ];
}
