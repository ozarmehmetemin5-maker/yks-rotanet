/** Instagram-story sized (1080x1920) share cards and QR codes, drawn in the browser and handed over as PNG files. */
import type { ExportFile } from "./export";

const W = 1080, H = 1920, PAD = 72;
const NAVY = "#0f1a2e", PANEL = "#18263f", AMBER = "#f5a524", TEXT = "#f8fafc", MUTED = "#9fb0c8";
const FONT = `"Plus Jakarta Sans", Inter, system-ui, sans-serif`;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function qrCanvas(text: string, size: number): Promise<HTMLCanvasElement> {
  const QRCode = (await import("qrcode")).default;
  const canvas = document.createElement("canvas");
  await QRCode.toCanvas(canvas, text, { width: size, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f1a2e", light: "#ffffff" } });
  return canvas;
}

function toFile(canvas: HTMLCanvasElement, filename: string): Promise<ExportFile> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve({ blob, filename }) : reject(new Error("Görsel hazırlanamadı."))), "image/png"));
}

/** A downloadable QR code that opens the given link. */
export async function buildQrFile(url: string, name: string): Promise<ExportFile> {
  return toFile(await qrCanvas(url, 1024), `${name}-qr.png`);
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Breaks text into at most `maxLines` lines that fit `width`; the last line ends with … when cut. */
export function wrapLines(measure: (s: string) => number, text: string, width: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : (words[i] ?? "");
    if (measure(next) <= width || !line) { line = next; continue; }
    lines.push(line);
    line = words[i] ?? "";
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) lines.push(line);
  const used = lines.join(" ").split(" ").length;
  if (used < words.length) {
    let last = lines[lines.length - 1] ?? "";
    while (last && measure(`${last}…`) > width) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last.trimEnd()}…`;
  }
  return lines;
}

async function base(): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> {
  if (document.fonts?.ready) await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Görsel hazırlanamadı.");
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = AMBER;
  ctx.fillRect(0, 0, W, 14);
  // The site's own mark; served from the site itself so the picture can be saved.
  const logo = await loadImage("/favicon.png");
  if (logo) ctx.drawImage(logo, PAD, 96, 104, 104);
  ctx.fillStyle = TEXT;
  ctx.textBaseline = "middle";
  ctx.font = `800 68px ${FONT}`;
  ctx.fillText("Rotanet", PAD + (logo ? 132 : 0), 150);
  return { canvas, ctx };
}

async function footer(ctx: CanvasRenderingContext2D, headline: string, url: string) {
  const size = 280, y = H - PAD - size - 40;
  ctx.fillStyle = PANEL;
  rounded(ctx, PAD, y - 40, W - PAD * 2, size + 80, 40);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  rounded(ctx, W - PAD - size - 40, y, size, size, 24);
  ctx.fill();
  ctx.drawImage(await qrCanvas(url, size - 24), W - PAD - size - 28, y + 12, size - 24, size - 24);
  const width = W - PAD * 2 - size - 120;
  ctx.fillStyle = TEXT;
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 52px ${FONT}`;
  wrapLines((s) => ctx.measureText(s).width, headline, width, 2).forEach((line, i) => ctx.fillText(line, PAD + 40, y + 76 + i * 64));
  ctx.fillStyle = AMBER;
  ctx.font = `700 36px ${FONT}`;
  const link = url.replace(/^https?:\/\//, "");
  wrapLines((s) => ctx.measureText(s).width, link, width, 2).forEach((line, i) => ctx.fillText(line, PAD + 40, y + 216 + i * 46));
}

export type QuestionCard = { title: string; label: string; imageUrl: string | null; url: string; kind: "soru" | "cozum" };

/** Story card of a question ("can you solve it?") or of its solution ("the solution is on Rotanet"). */
export async function buildQuestionCard(card: QuestionCard, name: string): Promise<ExportFile> {
  const { canvas, ctx } = await base();
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 34px ${FONT}`;
  const chip = card.kind === "cozum" ? `ÇÖZÜM · ${card.label}` : card.label;
  const chipW = ctx.measureText(chip).width + 56;
  ctx.fillStyle = AMBER;
  rounded(ctx, PAD, 270, chipW, 68, 34);
  ctx.fill();
  ctx.fillStyle = NAVY;
  ctx.fillText(chip, PAD + 28, 316);
  ctx.fillStyle = TEXT;
  ctx.font = `800 64px ${FONT}`;
  const lines = wrapLines((s) => ctx.measureText(s).width, card.title, W - PAD * 2, 3);
  lines.forEach((line, i) => ctx.fillText(line, PAD, 440 + i * 80));
  const top = 440 + lines.length * 80, bottom = H - PAD - 400;
  const image = card.imageUrl ? await loadImage(card.imageUrl) : null;
  if (image) {
    const boxW = W - PAD * 2, boxH = bottom - top - 40;
    ctx.fillStyle = "#ffffff";
    rounded(ctx, PAD, top, boxW, boxH, 40);
    ctx.fill();
    const scale = Math.min((boxW - 48) / image.width, (boxH - 48) / image.height);
    const w = image.width * scale, h = image.height * scale;
    ctx.drawImage(image, PAD + (boxW - w) / 2, top + (boxH - h) / 2, w, h);
  }
  await footer(ctx, card.kind === "cozum" ? "Adım adım çözümü Rotanet’te" : "Çözebilir misin? Çözümü Rotanet’te", card.url);
  return toFile(canvas, `${name}-${card.kind === "cozum" ? "cozum" : "soru"}-kart.png`);
}

export type WeeklyCard = { name: string; solved: number; minutesText: string; streak: number; level: string; url: string };

/** Story card of the week's numbers. */
export async function buildWeeklyCard(card: WeeklyCard): Promise<ExportFile> {
  const { canvas, ctx } = await base();
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = AMBER;
  ctx.font = `700 40px ${FONT}`;
  ctx.fillText("HAFTALIK ÖZETİM", PAD, 330);
  ctx.fillStyle = TEXT;
  ctx.font = `800 76px ${FONT}`;
  wrapLines((s) => ctx.measureText(s).width, card.name, W - PAD * 2, 1).forEach((line) => ctx.fillText(line, PAD, 430));
  const rows: Array<[string, string]> = [[String(card.solved), "soru çözdüm"], [card.minutesText, "çalıştım"], [`${card.streak} gün`, "günlük seri"], [card.level, "seviye"]];
  rows.forEach(([value, label], i) => {
    const y = 520 + i * 230;
    ctx.fillStyle = PANEL;
    rounded(ctx, PAD, y, W - PAD * 2, 200, 36);
    ctx.fill();
    ctx.fillStyle = TEXT;
    ctx.font = `800 88px ${FONT}`;
    ctx.fillText(value, PAD + 48, y + 128);
    ctx.fillStyle = MUTED;
    ctx.font = `600 40px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText(label, W - PAD - 48, y + 122);
    ctx.textAlign = "left";
  });
  await footer(ctx, "Sen de Rotanet’te çalış", card.url);
  return toFile(canvas, "rotanet-haftalik-ozet.png");
}
