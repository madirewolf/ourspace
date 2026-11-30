import * as THREE from "three";
import { createRng, randInt, randRange } from "@ourspace/core";
import { finish, grain, makeCanvas } from "../components/paint";

/** A spinning record: grooves, a run-out and a label in the owner's colour. */
export function recordTexture(accent: string, seed: string): THREE.CanvasTexture {
  const size = 256;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng(`rave-record-${seed}`);
  context.fillStyle = "#000";
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#0c0b0f";
  context.beginPath();
  context.arc(128, 128, 127, 0, Math.PI * 2);
  context.fill();
  for (let radius = 50; radius < 124; radius += randRange(rng, 1.6, 3.2)) {
    context.strokeStyle = `rgba(255, 255, 255, ${randRange(rng, 0.02, 0.07)})`;
    context.lineWidth = 1;
    context.beginPath();
    context.arc(128, 128, radius, 0, Math.PI * 2);
    context.stroke();
  }
  // A sheen wedge so the spin reads.
  context.fillStyle = "rgba(255, 255, 255, 0.08)";
  context.beginPath();
  context.moveTo(128, 128);
  context.arc(128, 128, 124, -0.5, -0.2);
  context.closePath();
  context.fill();
  context.fillStyle = accent;
  context.beginPath();
  context.arc(128, 128, 44, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "rgba(255, 255, 255, 0.35)";
  context.fillRect(100, 116, 56, 5);
  context.fillRect(108, 136, 40, 4);
  context.fillStyle = "#000";
  context.beginPath();
  context.arc(128, 128, 4, 0, Math.PI * 2);
  context.fill();
  const texture = finish(canvas, false);
  return texture;
}

type PosterPainter = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

const DISPLAY = `900 {s}px "Arial Black", Impact, Arial, sans-serif`;
const display = (size: number) => DISPLAY.replace("{s}", String(size));

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: (size: number) => string,
  size: number,
  max: number,
) {
  ctx.font = font(size);
  const width = ctx.measureText(text).width;
  if (width > max) ctx.font = font(Math.floor((size * max) / width));
}

/**
 * Four wheat-pasted gig posters for the side walls, all advertising this
 * profile's own night. Cells are 256 × 360 side by side.
 */
export function posterAtlas(title: string, handle: string): THREE.CanvasTexture {
  const cellW = 256;
  const cellH = 360;
  const { canvas, context } = makeCanvas(cellW * 4, cellH);
  const rng = createRng(`rave-posters-${handle}`);
  const name = title.trim().toUpperCase() || "LIVE";
  const at = `@${handle}`;

  const painters: PosterPainter[] = [
    // Synth sunset
    (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#2b1450");
      sky.addColorStop(0.55, "#d8456a");
      sky.addColorStop(1, "#f6b25a");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      const sun = ctx.createLinearGradient(0, 120, 0, 260);
      sun.addColorStop(0, "#ffe27a");
      sun.addColorStop(1, "#ff5f8f");
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(w / 2, 200, 78, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2b1450";
      for (let band = 0; band < 6; band++) ctx.fillRect(0, 206 + band * 12, w, 2 + band);
      ctx.fillStyle = "#fff4e2";
      ctx.textAlign = "center";
      fitText(ctx, "LIVE", display, 76, w - 30);
      ctx.fillText("LIVE", w / 2, 82);
      fitText(ctx, name, display, 30, w - 30);
      ctx.fillText(name, w / 2, 316);
      ctx.font = `700 16px "Courier New", monospace`;
      ctx.fillText(at, w / 2, 342);
    },
    // Midnight rings
    (ctx, w, h) => {
      ctx.fillStyle = "#15132e";
      ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = 7;
      for (let ring = 0; ring < 9; ring++) {
        ctx.strokeStyle = ring % 2 ? "#ff3dcc" : "#3dffd8";
        ctx.beginPath();
        ctx.arc(w / 2, 150, 18 + ring * 14, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = "#f3eaff";
      ctx.textAlign = "center";
      ctx.font = display(40);
      ctx.fillText("ALL NIGHT", w / 2, 296);
      ctx.font = `italic 700 22px Georgia, serif`;
      ctx.fillText("long, with", w / 2, 324);
      ctx.font = `700 16px "Courier New", monospace`;
      ctx.fillText(at, w / 2, 348);
    },
    // Acid
    (ctx, w, h) => {
      ctx.fillStyle = "#c8ff3d";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#14120f";
      for (let y = 0; y < h; y += 14) {
        for (let x = (y / 14) % 2 ? 7 : 0; x < w; x += 14) {
          const radius = 1 + (y / h) * 4.5;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = "#c8ff3d";
      ctx.fillRect(18, 40, w - 36, 120);
      ctx.fillStyle = "#14120f";
      ctx.textAlign = "center";
      ctx.font = display(96);
      ctx.fillText("B2B", w / 2, 136);
      ctx.fillStyle = "#c8ff3d";
      ctx.fillRect(18, 300, w - 36, 44);
      ctx.fillStyle = "#14120f";
      fitText(ctx, name, display, 26, w - 50);
      ctx.fillText(name, w / 2, 332);
    },
    // Warm sessions
    (ctx, w, h) => {
      ctx.fillStyle = "#efe3cc";
      ctx.fillRect(0, 0, w, h);
      const hills: Array<[string, number]> = [
        ["#d9895a", 210],
        ["#b4583c", 240],
        ["#7a3a2c", 268],
      ];
      for (const [tone, base] of hills) {
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(0, base + randRange(rng, -10, 10));
        for (let x = 0; x <= w; x += 42) ctx.lineTo(x, base + randRange(rng, -34, 22));
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "#e9a23b";
      ctx.beginPath();
      ctx.arc(176, 128, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3a2218";
      ctx.textAlign = "left";
      ctx.font = `italic 700 34px Georgia, serif`;
      ctx.fillText("ourspace", 22, 62);
      ctx.font = `italic 400 22px Georgia, serif`;
      ctx.fillText("sessions · vol. 03", 22, 92);
      ctx.fillStyle = "#efe3cc";
      ctx.font = `700 16px "Courier New", monospace`;
      ctx.fillText(at, 22, 338);
    },
  ];

  painters.forEach((paint, index) => {
    context.save();
    context.translate(index * cellW, 0);
    context.beginPath();
    context.rect(0, 0, cellW, cellH);
    context.clip();
    paint(context, cellW, cellH);
    // Paper: a fold, edge wear and a little sun-fade.
    context.fillStyle = "rgba(255, 255, 255, 0.12)";
    context.fillRect(0, cellH / 2, cellW, 1);
    context.fillStyle = "rgba(0, 0, 0, 0.1)";
    context.fillRect(0, cellH / 2 + 1, cellW, 1);
    const wear = context.createRadialGradient(
      cellW / 2,
      cellH / 2,
      cellH * 0.3,
      cellW / 2,
      cellH / 2,
      cellH * 0.72,
    );
    wear.addColorStop(0, "rgba(0, 0, 0, 0)");
    wear.addColorStop(1, "rgba(30, 18, 12, 0.32)");
    context.fillStyle = wear;
    context.fillRect(0, 0, cellW, cellH);
    context.restore();
  });
  grain(context, rng, 16);
  return finish(canvas, false);
}

/** A heavy velvet curtain: deep folds, a butter tassel fringe at the hem. One tile is one curtain. */
export function curtainTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 512;
  const { canvas, context } = makeCanvas(width, height);
  const rng = createRng("rave-curtain");
  const folds = 6;
  for (let x = 0; x < width; x++) {
    const wave = Math.sin((x / width) * Math.PI * 2 * folds);
    const light = 0.62 + 0.38 * wave;
    const red = Math.round(70 + 150 * light);
    const green = Math.round(20 + 56 * light);
    const blue = Math.round(60 + 78 * light);
    context.fillStyle = `rgb(${red}, ${green}, ${blue})`;
    context.fillRect(x, 0, 1, height);
  }
  // Gathered header and a fringe.
  context.fillStyle = "rgba(40, 10, 35, 0.35)";
  context.fillRect(0, 0, width, 18);
  context.fillStyle = "#ffd36e";
  context.fillRect(0, height - 34, width, 10);
  for (let x = 4; x < width; x += 9) {
    context.fillRect(x, height - 26, 4, randInt(rng, 14, 24));
  }
  grain(context, rng, 8);
  return finish(canvas);
}
