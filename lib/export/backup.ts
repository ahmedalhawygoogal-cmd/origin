import type { Character, Project, Scene } from "@/lib/data/types";
import { t } from "@/lib/i18n";

/** A human-readable backup: the whole universe in one Markdown file. */

const blockLabels: Record<string, string> = {
  action: "حركة",
  dialogue: "حوار",
  parenthetical: "توجيه أداء",
  transition: "انتقال",
};

function canonSection(project: Project): string {
  if (project.canon.length === 0) return "_لا توجد قواعد بعد._";
  return project.canon.map((fact) => `- **${fact.key}:** ${fact.value}`).join("\n");
}

function characterSection(characters: Character[]): string {
  if (characters.length === 0) return "_لا توجد شخصيات بعد._";
  return characters
    .map((character) =>
      [
        `### ${character.name || "بلا اسم"}`,
        `- **الدور:** ${t(`bible.role.${character.role}`)}`,
        character.bio ? `- **نبذة:** ${character.bio}` : "",
        character.voice_card.style ? `- **أسلوب الكلام:** ${character.voice_card.style}` : "",
        character.voice_card.vocabulary
          ? `- **المفردات:** ${character.voice_card.vocabulary}`
          : "",
        character.voice_card.tics ? `- **عبارات متكررة:** ${character.voice_card.tics}` : "",
        character.appearance_prompt ? `- **الوصف البصري:** ${character.appearance_prompt}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n\n");
}

function sceneSection(scene: Scene, index: number): string {
  const header = `## مشهد ${index + 1} — ${scene.title || t("script.untitled")}`;
  const meta = `_الحالة: ${t(`script.status.${scene.status}`)} · اللغة: ${
    scene.language_hint ?? "تلقائي"
  }_`;

  const body =
    scene.blocks.length === 0
      ? "_لا توجد مقاطع بعد._"
      : scene.blocks
          .map((block) => {
            const label = blockLabels[block.type] ?? block.type;
            if (block.type === "dialogue") {
              return `**${block.speaker_name || label}:** ${block.text}`;
            }
            if (block.type === "parenthetical") {
              return `_(${block.text})_`;
            }
            return `> **${label}:** ${block.text}`;
          })
          .join("\n\n");

  return [
    header,
    meta,
    scene.beat ? `**الفكرة:** ${scene.beat}` : "",
    scene.summary ? `**الملخص:** ${scene.summary}` : "",
    "",
    body,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildProjectMarkdown(input: {
  project: Project;
  characters: Character[];
  scenes: Scene[];
}): string {
  const { project, characters, scenes } = input;

  return [
    `# ${project.title || t("script.untitled")}`,
    "",
    `_نسخة احتياطية من Origin — ${new Date().toISOString().slice(0, 10)}_`,
    "",
    `- **النوع:** ${project.genre}`,
    `- **النبرة:** ${project.tone}`,
    `- **لغة السرد:** ${project.language_mode}`,
    project.logline ? `\n**اللوغلاين:** ${project.logline}` : "",
    project.summary ? `\n**ملخص القصة:** ${project.summary}` : "",
    "",
    "---",
    "",
    "## قواعد العالم",
    "",
    canonSection(project),
    "",
    "## الشخصيات",
    "",
    characterSection(characters),
    "",
    "## السيناريو",
    "",
    scenes.map(sceneSection).join("\n\n---\n\n") || "_لا توجد مشاهد بعد._",
    "",
  ]
    .filter((part) => part !== "")
    .join("\n");
}

/** ASCII-only name: every browser and file system keeps it as written. */
export function backupFilename(): string {
  return `origin-backup-${new Date().toISOString().slice(0, 10)}.md`;
}

export function downloadMarkdown(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
