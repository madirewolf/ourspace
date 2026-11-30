import { readableOn } from "../../art/palette";
import * as THREE from "three";
import { createRng, randRange } from "@ourspace/core";
import { finish, grain, makeCanvas } from "../../components/paint";

/**
 * Procedural surfaces for the profile room. Neutral where the palette tints
 * them (planks, plaster come out pale and get multiplied by the room's colors),
 * colored where the texture is the object (rug, notes, the name sign).
 */

/** Pale boards, eight across, staggered joints: tinted by the floor color. */
export function plankTexture(): THREE.CanvasTexture {
  const size = 512;
  const planks = 8;
  const width = size / planks;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng("room-planks");
  for (let column = 0; column < planks; column++) {
    let y = -randRange(rng, 0, size);
    while (y < size) {
      const length = randRange(rng, 180, 360);
      const tone = Math.round(randRange(rng, 206, 240));
      context.fillStyle = `rgb(${tone}, ${tone}, ${tone})`;
      context.fillRect(column * width, y, width, length);
      // Grain streaks along the board.
      for (let streak = 0; streak < 6; streak++) {
        context.fillStyle = `rgba(0, 0, 0, ${randRange(rng, 0.02, 0.06)})`;
        context.fillRect(
          column * width + randRange(rng, 4, width - 6),
          y,
          randRange(rng, 1, 3),
          length,
        );
      }
      context.fillStyle = "rgba(0, 0, 0, 0.32)";
      context.fillRect(column * width, y + length - 2, width, 2);
      y += length;
    }
    context.fillStyle = "rgba(0, 0, 0, 0.36)";
    context.fillRect(column * width, 0, 2, size);
  }
  grain(context, rng, 10);
  return finish(canvas);
}

/** A round woven rug: rings of the accent and the wall color on a dark ground. */
export function rugTexture(accent: string, wall: string, floor: string): THREE.CanvasTexture {
  const size = 512;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng("room-rug");
  const c = size / 2;
  const ring = (radius: number, color: string) => {
    context.beginPath();
    // Octagonal rings: low-poly, like everything else in the room.
    for (let side = 0; side <= 8; side++) {
      const angle = (side / 8) * Math.PI * 2 + Math.PI / 8;
      const x = c + Math.cos(angle) * radius;
      const y = c + Math.sin(angle) * radius;
      if (side === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.fillStyle = color;
    context.fill();
  };
  ring(250, floor);
  ring(238, accent);
  ring(214, wall);
  ring(200, floor);
  ring(150, accent);
  ring(140, floor);
  ring(70, wall);
  ring(58, accent);
  // Woven texture: fine cross-hatching.
  context.globalAlpha = 0.07;
  context.strokeStyle = "#000";
  for (let line = 0; line < size; line += 4) {
    context.beginPath();
    context.moveTo(0, line + rng());
    context.lineTo(size, line + rng());
    context.stroke();
  }
  context.globalAlpha = 1;
  grain(context, rng, 14);
  // Clear outside the outer ring so the rug is octagonal, not square.
  context.globalCompositeOperation = "destination-in";
  ring(250, "#fff");
  context.globalCompositeOperation = "source-over";
  return finish(canvas, false);
}

/** A handwritten-looking sticky note. */
export function noteTexture(text: string, paper = "#f4e27a"): THREE.CanvasTexture {
  const size = 256;
  const { canvas, context } = makeCanvas(size, size);
  context.fillStyle = paper;
  context.fillRect(0, 0, size, size);
  context.fillStyle = "rgba(0,0,0,0.08)";
  context.fillRect(0, 0, size, 26);
  context.fillStyle = "#2a251d";
  context.font = "italic 600 30px Georgia, 'Times New Roman', serif";
  context.textBaseline = "top";
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > size - 36) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  lines.slice(0, 5).forEach((row, index) => context.fillText(row, 18, 40 + index * 38, size - 36));
  return finish(canvas, false);
}

/** Lined notebook pages, left and right, with a few lines of the writing. */
export function pageTexture(text: string): THREE.CanvasTexture {
  const width = 512;
  const height = 360;
  const { canvas, context } = makeCanvas(width, height);
  context.fillStyle = "#f7f3ea";
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "rgba(90, 120, 180, 0.35)";
  context.lineWidth = 2;
  for (let y = 48; y < height; y += 28) {
    context.beginPath();
    context.moveTo(16, y);
    context.lineTo(width - 16, y);
    context.stroke();
  }
  context.fillStyle = "rgba(0,0,0,0.12)";
  context.fillRect(width / 2 - 3, 0, 6, height);
  context.fillStyle = "#2a2440";
  context.font = "italic 22px Georgia, 'Times New Roman', serif";
  context.textBaseline = "alphabetic";
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  let column = 0;
  let row = 0;
  let line = "";
  const columnWidth = width / 2 - 44;
  const flush = () => {
    context.fillText(line, 24 + column * (width / 2), 44 + row * 28, columnWidth);
    line = "";
    row += 1;
    if (44 + row * 28 > height - 10) {
      row = 0;
      column += 1;
    }
  };
  for (const word of words) {
    if (column > 1) break;
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > columnWidth) {
      flush();
      line = word;
    } else line = next;
  }
  if (line && column <= 1) flush();
  return finish(canvas, false);
}

/** The owner's handle in neon tube lettering, for the back wall. */
export function signTexture(handle: string, accent: string): THREE.CanvasTexture {
  const width = 1024;
  const height = 256;
  const { canvas, context } = makeCanvas(width, height);
  context.clearRect(0, 0, width, height);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";
  context.font = "400 124px 'Bagel Fat One', 'Arial Rounded MT Bold', Arial, sans-serif";
  // Rolled-clay letters: a soft drop, a cream outline, then the color.
  context.fillStyle = "rgba(122, 46, 52, 0.35)";
  context.fillText(handle, width / 2 + 4, height / 2 + 12, width - 80);
  // Pale colors get an ink outline so the name still reads on a pale wall.
  context.strokeStyle = readableOn(accent) === "#fff8ef" ? "#fff6ec" : "#4a1f2b";
  context.lineWidth = 20;
  context.strokeText(handle, width / 2, height / 2, width - 80);
  context.fillStyle = accent;
  context.fillText(handle, width / 2, height / 2, width - 80);
  return finish(canvas, false);
}

/** Pale felt weave for the floor: tinted by the floor color. */
export function weaveTexture(): THREE.CanvasTexture {
  const size = 256;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng("room-weave");
  context.fillStyle = "rgb(236, 236, 236)";
  context.fillRect(0, 0, size, size);
  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const over = (x / cell + y / cell) % 2 === 0;
      const tone = Math.round(randRange(rng, 222, 250)) - (over ? 0 : 14);
      context.fillStyle = `rgb(${tone}, ${tone}, ${tone})`;
      if (over) context.fillRect(x + 1, y + 3, cell - 2, cell - 6);
      else context.fillRect(x + 3, y + 1, cell - 6, cell - 2);
    }
  }
  grain(context, rng, 8);
  return finish(canvas);
}

/** An image cover-fitted into a w×h canvas, for frames and polaroids. */
export async function imageTexture(
  src: string,
  width: number,
  height: number,
): Promise<THREE.CanvasTexture> {
  const img = new Image();
  if (/^https?:/.test(src)) img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
  const { canvas, context } = makeCanvas(width, height);
  const scale = Math.max(width / img.width, height / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  context.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
  return finish(canvas, false);
}
