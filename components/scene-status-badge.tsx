import { Badge } from "@/components/ui/badge";
import { t } from "@/lib/i18n";
import type { SceneStatus } from "@/lib/data";

const tones = {
  beats: "muted",
  draft: "info",
  script: "success",
  locked: "accent",
} as const;

export function SceneStatusBadge({ status }: { status: SceneStatus }) {
  return <Badge tone={tones[status]}>{t(`script.status.${status}`)}</Badge>;
}
