import type { MangaBubble } from "@/lib/manga/bubbles";

/**
 * Composites one generated scene image and its Arabic speech balloons into a
 * PNG. The browser shapes the Arabic (canvas does the joining), so the saved
 * panel reads exactly like the screen.
 *
 * Loaded only when the writer clicks save, so the canvas code stays out of the
 * first payload.
 */

const INK = "#1C1917";
const PAPER = "#ffffff";
const ACCENT = "#B8863B";

function fontFamily(variable: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const value = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(variable)
    .trim();
  return value || fallback;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image load failed"));
    image.src = url;
  });
}

/** Splits a word that is wider than the balloon, so nothing runs off the box. */
function breakWord(
  ctx: CanvasRenderingContext2D,
  word: string,
  maxWidth: number,
): string[] {
  if (ctx.measureText(word).width <= maxWidth) return [word];
  const parts: string[] = [];
  let chunk = "";
  for (const char of Array.from(word)) {
    if (chunk && ctx.measureText(chunk + char).width > maxWidth) {
      parts.push(chunk);
      chunk = char;
    } else {
      chunk += char;
    }
  }
  if (chunk) parts.push(chunk);
  return parts;
}

/**
 * Wraps the whole line into as many rows as it needs. There is no line cap and
 * no ellipsis: the exported balloon must show every word the writer typed.
 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];

  for (const paragraph of text.split(/\n/)) {
    const words = paragraph
      .split(/\s+/)
      .filter(Boolean)
      .flatMap((word) => breakWord(ctx, word, maxWidth));
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth || !current) {
        current = next;
        continue;
      }
      lines.push(current);
      current = word;
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [text];
}

function roundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export async function exportMangaPage(input: {
  imageUrl: string;
  bubbles: MangaBubble[];
  title: string;
  sceneNumber: number;
}): Promise<void> {
  const { imageUrl, bubbles, title, sceneNumber } = input;
  const plex = fontFamily("--font-plex", "sans-serif");

  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const picture = await loadImage(imageUrl);
  const width = Math.min(1600, Math.max(1024, picture.naturalWidth || 1024));
  const height = Math.round(width * 0.5625);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");

  // Cover-crop the still into the 16:9 page.
  const scale = Math.max(width / picture.naturalWidth, height / picture.naturalHeight);
  const drawWidth = picture.naturalWidth * scale;
  const drawHeight = picture.naturalHeight * scale;
  ctx.drawImage(picture, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);

  ctx.direction = "rtl";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.lineJoin = "round";

  const stroke = Math.max(2, Math.round(width / 360));
  const baseFont = Math.max(14, Math.round(width / 34));

  for (const bubble of bubbles) {
    const text = bubble.text.trim();
    if (!text) continue;

    const widthFactor =
      bubble.kind === "caption"
        ? bubble.width === "narrow"
          ? 0.3
          : bubble.width === "wide"
            ? 0.56
            : 0.42
        : bubble.width === "narrow"
          ? 0.28
          : bubble.width === "wide"
            ? 0.52
            : 0.36;
    const fontScale =
      bubble.fontSize === "sm" ? 0.84 : bubble.fontSize === "lg" ? 1.2 : 1;

    const boxWidth = width * widthFactor;
    // Shrink the type until every line fits on the page; never drop a line.
    const maxBoxHeight = height * 0.64;
    let size = Math.round(baseFont * fontScale);
    let lines: string[] = [];
    let lineHeight = 0;
    let padding = 0;
    let boxHeight = 0;

    for (;;) {
      ctx.font = `700 ${size}px ${plex}`;
      lines = wrapText(ctx, text, boxWidth - size * 1.6);
      lineHeight = Math.round(size * 1.45);
      padding = Math.round(size * 0.9);
      boxHeight = lines.length * lineHeight + padding * 2;
      if (boxHeight <= maxBoxHeight || size <= 11) break;
      size -= 1;
    }

    const centerX = (bubble.x / 100) * width;
    const anchorY = (bubble.y / 100) * height;
    // Same anchoring as the on-screen layer: the top row hangs down, the bottom
    // row grows up, and only the middle row is centered on its preset.
    const wantedTop =
      bubble.y <= 30
        ? anchorY
        : bubble.y >= 70
          ? anchorY - boxHeight
          : anchorY - boxHeight / 2;
    const left = Math.max(8, Math.min(width - boxWidth - 8, centerX - boxWidth / 2));
    const top = Math.max(8, Math.min(height - boxHeight - 8, wantedTop));

    ctx.save();
    ctx.fillStyle = PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = stroke;

    if (bubble.kind === "caption") {
      ctx.fillRect(left, top, boxWidth, boxHeight);
      ctx.strokeRect(left, top, boxWidth, boxHeight);
      // A thin accent bar on the reading side keeps captions distinct.
      ctx.fillStyle = ACCENT;
      ctx.fillRect(left + boxWidth - stroke * 2, top, stroke * 2, boxHeight);
    } else {
      const radius = Math.min(boxWidth, boxHeight) * 0.45;
      roundedBox(ctx, left, top, boxWidth, boxHeight, radius);
      ctx.fill();
      ctx.stroke();

      const tailDir = bubble.tail ?? "right";
      if (tailDir !== "none") {
        const tailBaseX =
          tailDir === "left"
            ? left + boxWidth * 0.25
            : tailDir === "bottom"
              ? left + boxWidth * 0.5
              : left + boxWidth * 0.75;
        const tipOffset =
          tailDir === "left" ? -stroke * 5 : tailDir === "bottom" ? 0 : stroke * 5;
        ctx.beginPath();
        ctx.moveTo(tailBaseX - stroke * 5, top + boxHeight - radius * 0.35);
        ctx.lineTo(tailBaseX + tipOffset, top + boxHeight + stroke * 12);
        ctx.lineTo(tailBaseX + stroke * 5, top + boxHeight - radius * 0.35);
        ctx.closePath();
        ctx.fillStyle = PAPER;
        ctx.fill();
        ctx.stroke();
        // Repaint the seam so the tail joins the balloon.
        ctx.fillStyle = PAPER;
        ctx.fillRect(
          tailBaseX - stroke * 4,
          top + boxHeight - radius * 0.4,
          stroke * 8,
          stroke * 2,
        );
      }

      if (bubble.speaker.trim()) {
        ctx.fillStyle = INK;
        ctx.font = `700 ${Math.round(size * 0.72)}px ${plex}`;
        ctx.fillText(
          bubble.speaker.trim(),
          Math.max(8, Math.min(width - 8, centerX)),
          Math.max(size * 0.9, top - size * 0.8),
        );
      }
    }

    ctx.fillStyle = INK;
    ctx.font = `700 ${size}px ${plex}`;
    const startY = top + padding + lineHeight / 2;
    lines.forEach((line, index) => {
      ctx.fillText(line, left + boxWidth / 2, startY + index * lineHeight);
    });
    ctx.restore();
  }

  // Footer strip: scene number and title, inked like the rest of the app.
  ctx.save();
  const footer = Math.round(width * 0.075);
  ctx.fillStyle = "rgba(20,20,24,0.82)";
  ctx.fillRect(0, height - footer, width, footer);
  ctx.fillStyle = "#f7f4ed";
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.font = `700 ${Math.round(footer * 0.42)}px ${plex}`;
  ctx.fillText(title.slice(0, 70), width - footer * 0.3, height - footer / 2);
  ctx.textAlign = "left";
  ctx.font = `700 ${Math.round(footer * 0.34)}px ${plex}`;
  ctx.fillText(`SCENE ${String(sceneNumber).padStart(2, "0")}`, footer * 0.3, height - footer / 2);
  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((value) => resolve(value), "image/png"),
  );
  if (!blob) throw new Error("png export failed");

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `origin-manga-scene-${String(sceneNumber).padStart(2, "0")}.png`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
