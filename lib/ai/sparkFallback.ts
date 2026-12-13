import type { Character, Project } from "@/lib/data/types";

/**
 * The offline spark. It is deterministic for a given day, so the same card is
 * shown all day long without a network call or an AI provider.
 *
 * Placeholders: {who}, {canon}, {project}.
 */
const TEMPLATES = [
  "{who} يجد دليلًا صغيرًا على أن «{canon}» ليس كما يظن الجميع. لا نرى الدليل، بل نرى فقط وجه {who} لحظة الفهم.",
  "شخص يطلب من {who} خدمة صغيرة في وقت خطر. الخدمة نفسها بسيطة، لكنها تكشف أن أحدًا يعرف عنه أكثر مما ينبغي.",
  "انقطاع قصير في شيء يعتمد عليه الجميع داخل {project}. في تلك الدقائق، يقول {who} الحقيقة لأول مرة، لأن لا أحد يمكنه سماعها إلا شخص واحد.",
  "{who} يعيد زيارة مكان يحبه. شيء واحد تغيّر فيه منذ آخر مرة، وشيء واحد لم يتغير أبدًا. الثاني هو ما يخيفه.",
  "رسالة موجهة إلى {who} باسم قديم لا يعرفه أحد في {project}. الكاتب يطلب لقاءً في مكان عام، ويضع شرطًا واحدًا غريبًا.",
  "قرار صغير من {who} في أول المشهد ينقذ حياة شخص. في نهاية المشهد، نكتشف من كان سيموت لو لم يتخذ ذلك القرار.",
  "حديث عابر بين {who} وطفل عن «{canon}». الطفل يفهمه أفضل من الكبار، ويطرح السؤال الذي يتجنبه الجميع.",
] as const;

function daySeed(day: string): number {
  let seed = 0;
  for (const char of day) seed = (seed * 31 + char.charCodeAt(0)) % 1_000_003;
  return seed;
}

/**
 * `variant` rotates the template and the cast pick, so "another one" on the
 * same day never returns the exact card the writer just read.
 */
export function fallbackSpark(
  project: Project,
  characters: Character[],
  day: string,
  variant = 0,
): string {
  const seed = daySeed(day) + variant * 7;
  const names = characters.map((character) => character.name).filter(Boolean);
  // Prefer the protagonist, so the spark speaks about the person the writer follows.
  const protagonist = characters.find((character) => character.role === "protagonist");
  const who =
    protagonist?.name || (names.length > 0 ? names[seed % names.length] : "بطلك");
  const canon = project.canon[seed % Math.max(1, project.canon.length)]?.key ?? "العالم";
  const title = project.title || "عالمك";

  return TEMPLATES[seed % TEMPLATES.length]
    .replaceAll("{project}", title)
    .replaceAll("{who}", who)
    .replaceAll("{canon}", canon);
}
