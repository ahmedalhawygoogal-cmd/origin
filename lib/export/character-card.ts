import type { Character, Project } from "@/lib/data/types";
import { t } from "@/lib/i18n";

/**
 * The PNG character card. Loaded only when the writer clicks export, so the
 * canvas code never reaches the first page load.
 *
 * Arabic is drawn with `ctx.direction = "rtl"` and the app's own next/font
 * families, read from the CSS variables: the browser shapes the letters, so the
 * card matches what the screen shows.
 */

const WIDTH = 1080;
const HEIGHT = 1440;
const INK = "#141418";
const PAPER = "#f7f4ed";
const ACCENT = "#e11d48";

function fontFamily(variable: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const value = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(variable)
    .trim();
  return value || fallback;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !current) {
      current = next;
      continue;
    }
    lines.push(current);
    current = word;
    if (lines.length === maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.،]$/, "")}…`;
  }
  return lines;
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  start: number,
  min: number,
  maxWidth: number,
): number {
  let size = start;
  while (size > min) {
    ctx.font = `700 ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 4;
  }
  return size;
}

function screentone(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = "rgba(20,20,24,0.16)";
  for (let dotX = x; dotX < x + w; dotX += 12) {
    for (let dotY = y; dotY < y + h; dotY += 12) {
      ctx.beginPath();
      ctx.arc(dotX, dotY, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export async function exportCharacterCard(input: {
  character: Character;
  project: Project;
  index: number;
}): Promise<void> {
  const { character, project, index } = input;
  const lalezar = fontFamily("--font-lalezar", "sans-serif");
  const plex = fontFamily("--font-plex", "sans-serif");
  const latin = fontFamily("--font-latin", "sans-serif");

  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");

  ctx.direction = "rtl";
  ctx.textBaseline = "alphabetic";

  // Paper, ink frame, white card.
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  screentone(ctx, 0, 0, 120, HEIGHT);
  screentone(ctx, WIDTH - 90, 0, 90, HEIGHT);

  ctx.fillStyle = INK;
  ctx.fillRect(32, 32, WIDTH - 64, HEIGHT - 64);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(52, 52, WIDTH - 104, HEIGHT - 104);

  const right = WIDTH - 96;
  const left = 96;
  const innerWidth = right - left;

  // Header: brand on the left, universe on the right.
  ctx.fillStyle = INK;
  ctx.font = `900 26px ${latin}`;
  ctx.textAlign = "left";
  ctx.direction = "ltr";
  ctx.fillText("ORIGIN", left, 122);

  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.font = `700 30px ${plex}`;
  ctx.fillStyle = "#3b3b45";
  ctx.fillText(project.title || "—", right, 120);

  ctx.fillStyle = ACCENT;
  ctx.fillRect(left, 150, innerWidth, 8);

  // Character name.
  const name = character.name || t("bible.characterName");
  const nameSize = fitFont(ctx, name, lalezar, 96, 44, innerWidth);
  ctx.fillStyle = INK;
  ctx.font = `700 ${nameSize}px ${lalezar}`;
  ctx.textAlign = "right";
  ctx.fillText(name, right, 268);

  // Role badge.
  const role = t(`bible.role.${character.role}`);
  ctx.font = `700 26px ${plex}`;
  const roleWidth = ctx.measureText(role).width + 44;
  ctx.fillStyle = ACCENT;
  ctx.fillRect(right - roleWidth, 300, roleWidth, 52);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(role, right - 22, 337);

  let y = 420;

  // Bio block.
  if (character.bio) {
    ctx.textAlign = "right";
    ctx.font = `700 24px ${plex}`;
    ctx.fillStyle = ACCENT;
    ctx.fillText(t("bible.characterBio"), right, y);
    y += 16;

    ctx.fillStyle = INK;
    ctx.font = `400 34px ${plex}`;
    const lines = wrapText(ctx, character.bio, innerWidth, 5);
    for (const line of lines) {
      y += 54;
      ctx.fillText(line, right, y);
    }
    y += 40;
  }

  // Voice card.
  const voiceRows: Array<[string, string]> = [
    [t("bible.voiceStyle"), character.voice_card.style],
    [t("bible.voiceVocab"), character.voice_card.vocabulary],
    [t("bible.voiceTics"), character.voice_card.tics],
  ].filter(([, value]) => Boolean(value)) as Array<[string, string]>;

  if (voiceRows.length > 0) {
    const boxTop = y;
    ctx.fillStyle = "#fbf8f1";
    ctx.fillRect(left, boxTop, innerWidth, 380);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.strokeRect(left, boxTop, innerWidth, 380);
    screentone(ctx, left, boxTop, 26, 380);

    ctx.textAlign = "right";
    ctx.fillStyle = ACCENT;
    ctx.font = `700 26px ${plex}`;
    ctx.fillText(t("bible.voiceCard"), right - 24, boxTop + 52);

    let row = boxTop + 96;
    for (const [label, value] of voiceRows.slice(0, 3)) {
      ctx.fillStyle = "#3b3b45";
      ctx.font = `700 22px ${plex}`;
      ctx.fillText(label, right - 24, row);
      ctx.fillStyle = INK;
      ctx.font = `400 28px ${plex}`;
      const lines = wrapText(ctx, value, innerWidth - 96, 2);
      for (const line of lines) {
        row += 38;
        ctx.fillText(line, right - 24, row);
      }
      row += 40;
    }
    y = boxTop + 380 + 56;
  }

  // Appearance, when there is still room.
  if (character.appearance_prompt && y < HEIGHT - 260) {
    ctx.fillStyle = "#3b3b45";
    ctx.font = `700 22px ${plex}`;
    ctx.textAlign = "right";
    ctx.fillText(t("bible.appearance"), right, y);
    y += 44;
    ctx.fillStyle = INK;
    ctx.font = `400 28px ${plex}`;
    for (const line of wrapText(ctx, character.appearance_prompt, innerWidth, 3)) {
      ctx.fillText(line, right, y);
      y += 40;
    }
  }

  const footerTop = HEIGHT - 168;

  // A short card leaves space: fill it with an inked screentone band instead of
  // a blank hole.
  if (y < footerTop - 140) {
    const top = y + 24;
    const height = footerTop - top - 40;
    ctx.fillStyle = PAPER;
    ctx.fillRect(left, top, innerWidth, height);
    screentone(ctx, left, top, innerWidth, height);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.strokeRect(left, top, innerWidth, height);
  }

  ctx.fillStyle = INK;
  ctx.fillRect(52, footerTop, WIDTH - 104, 116);

  ctx.fillStyle = PAPER;
  ctx.font = `900 24px ${latin}`;
  ctx.textAlign = "left";
  ctx.direction = "ltr";
  ctx.fillText(`CHARACTER ${String(index + 1).padStart(2, "0")}`, left + 28, footerTop + 70);

  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.font = `400 24px ${plex}`;
  ctx.fillText(t("brand.tagline"), right - 28, footerTop + 70);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((value) => resolve(value), "image/png"),
  );
  if (!blob) throw new Error("png export failed");

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `origin-character-${String(index + 1).padStart(2, "0")}.png`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
