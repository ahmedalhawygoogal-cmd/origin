import type { MangaBubble } from "@/lib/manga/bubbles";

/**
 * Composites one generated scene image and its Arabic speech balloons into a
 * PNG. The browser shapes the Arabic (canvas does the joining), so the saved
 * panel reads exactly like the screen.
 *
 * Loaded only when the writer clicks save, so the canvas code stays out of the
 * first payload.
 */

const INK = "#1a1a1a";
const PAPER = "#ffffff";
const CAPTION_PAPER = "#fcfbf7";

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
    const timer = window.setTimeout(() => {
      image.onload = null;
      image.onerror = null;
      reject(new Error("image load timed out"));
    }, 30000);
    image.onload = () => {
      window.clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("image load failed"));
    };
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

  const stroke = Math.max(1.5, Math.round(width / 520));
  const baseFont = Math.max(13, Math.round(width / 46));

  for (const bubble of bubbles) {
    const text = bubble.text.trim();
    if (!text) continue;

    const widthFactor =
      bubble.width === "narrow" ? 0.18 : bubble.width === "wide" ? 0.29 : 0.23;
    const fontScale =
      bubble.fontSize === "sm" ? 0.91 : bubble.fontSize === "lg" ? 1.14 : 1;

    const boxWidth = width * widthFactor;
    const maxBoxHeight = height * 0.64;
    let size = Math.round(baseFont * fontScale);
    let lines: string[] = [];
    let lineHeight = 0;
    let padX = 0;
    let padY = 0;
    let boxHeight = 0;

    for (;;) {
      ctx.font = `600 ${size}px ${plex}`;
      padX = bubble.kind === "bubble" ? Math.round(size * 1.2) : Math.round(size * 0.8);
      padY = bubble.kind === "bubble" ? Math.round(size * 1.1) : Math.round(size * 0.6);
      lines = wrapText(ctx, text, Math.max(24, boxWidth - padX * 2));
      lineHeight = Math.round(size * 1.3);
      const naturalHeight = lines.length * lineHeight + padY * 2;
      boxHeight =
        bubble.kind === "bubble"
          ? Math.max(naturalHeight, Math.round(boxWidth * 1.18))
          : naturalHeight;
      if (boxHeight <= maxBoxHeight || size <= 10) break;
      size -= 1;
    }

    const centerX = (bubble.x / 100) * width;
    const anchorY = (bubble.y / 100) * height;
    // Match CSS `transform: translate(-50%, -50%)` identically.
    const left = Math.max(8, Math.min(width - boxWidth - 8, centerX - boxWidth / 2));
    const top = Math.max(8, Math.min(height - boxHeight - 8, anchorY - boxHeight / 2));

    ctx.save();
    ctx.fillStyle = bubble.kind === "caption" ? CAPTION_PAPER : PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = stroke;

    if (bubble.kind === "caption") {
      ctx.fillRect(left, top, boxWidth, boxHeight);
      ctx.strokeRect(left, top, boxWidth, boxHeight);
    } else {
      const cx = left + boxWidth / 2;
      const cy = top + boxHeight / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, boxWidth / 2, boxHeight / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const tailDir = bubble.tail ?? "right";
      if (tailDir !== "none") {
        ctx.beginPath();
        if (tailDir === "left") {
          const baseY = top + boxHeight * 0.68;
          ctx.moveTo(left + boxWidth * 0.14, baseY - stroke * 5);
          ctx.lineTo(left - stroke * 12, baseY + stroke * 3);
          ctx.lineTo(left + boxWidth * 0.14, baseY + stroke * 5);
        } else if (tailDir === "right") {
          const baseY = top + boxHeight * 0.68;
          ctx.moveTo(left + boxWidth * 0.86, baseY - stroke * 5);
          ctx.lineTo(left + boxWidth + stroke * 12, baseY + stroke * 3);
          ctx.lineTo(left + boxWidth * 0.86, baseY + stroke * 5);
        } else {
          ctx.moveTo(cx - stroke * 4, top + boxHeight * 0.9);
          ctx.lineTo(cx, top + boxHeight + stroke * 11);
          ctx.lineTo(cx + stroke * 4, top + boxHeight * 0.9);
        }
        ctx.closePath();
        ctx.fillStyle = PAPER;
        ctx.fill();
        ctx.stroke();
        // Mask seam inside the oval cleanly.
        ctx.fillStyle = PAPER;
        ctx.beginPath();
        ctx.ellipse(cx, cy, boxWidth / 2 - stroke * 0.7, boxHeight / 2 - stroke * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = INK;
    ctx.font = `600 ${size}px ${plex}`;
    const totalTextHeight = lines.length * lineHeight;
    const startY = top + (boxHeight - totalTextHeight) / 2 + lineHeight / 2;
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
