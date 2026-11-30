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
/**
 * Textures that "boil" like stop-motion cloth: the worlds nudge each one a
 * hair every few frames (see Boil in worlds/TourWorld.tsx).
 */
export const boilingTextures = new Set<THREE.Texture>();

let weaveCanvas: HTMLCanvasElement | null = null;

/**
 * Hand-woven cloth, in light greys so it multiplies under any colour: plied
 * yarn with shading across each thread, dark gaps between them, slubs, stray
 * fibres and soft dye blotches. Painted once and shared; seamless.
 */
function paintWeave(): HTMLCanvasElement {
  if (weaveCanvas) return weaveCanvas;
  const size = 512;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng("room-weave:v2");
  context.fillStyle = "rgb(178, 174, 176)";
  context.fillRect(0, 0, size, size);
  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const over = (x / cell + y / cell) % 2 === 0;
      const base = randRange(rng, 226, 248) - (over ? 0 : 12);
      // The thread: shaded across its width so it reads as round yarn.
      const gradient = over
        ? context.createLinearGradient(0, y + 2, 0, y + cell - 2)
        : context.createLinearGradient(x + 2, 0, x + cell - 2, 0);
      gradient.addColorStop(0, `rgb(${base - 22}, ${base - 24}, ${base - 22})`);
      gradient.addColorStop(0.45, `rgb(${base}, ${base}, ${base})`);
      gradient.addColorStop(1, `rgb(${base - 30}, ${base - 32}, ${base - 30})`);
      context.fillStyle = gradient;
      context.beginPath();
      if (over) context.roundRect(x - 1, y + 2, cell + 2, cell - 4, 5);
      else context.roundRect(x + 2, y - 1, cell - 4, cell + 2, 5);
      context.fill();
      // The ply: fine diagonal twists along the thread.
      context.strokeStyle = "rgba(90, 80, 84, 0.22)";
      context.lineWidth = 0.8;
      for (let k = 0; k < 4; k++) {
        context.beginPath();
        if (over) {
          const px = x + k * 4 + rng();
          context.moveTo(px, y + 3);
          context.lineTo(px + 3, y + cell - 3);
        } else {
          const py = y + k * 4 + rng();
          context.moveTo(x + 3, py);
          context.lineTo(x + cell - 3, py + 3);
        }
        context.stroke();
      }
      // A slub: a thicker, lighter knot in the yarn now and then.
      if (rng() > 0.86) {
        context.fillStyle = "rgba(255, 255, 255, 0.45)";
        context.beginPath();
        context.ellipse(
          x + cell / 2 + (rng() - 0.5) * 6,
          y + cell / 2 + (rng() - 0.5) * 6,
          over ? 5 : 3,
          over ? 3 : 5,
          0,
          0,
          Math.PI * 2,
        );
        context.fill();
      }
    }
  }
  // Soft dye blotches, wrapped at the edges so the tile stays seamless.
  for (let index = 0; index < 18; index++) {
    const cx = rng() * size;
    const cy = rng() * size;
    const r = 40 + rng() * 90;
    const light = rng() > 0.5;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const blot = context.createRadialGradient(cx + dx, cy + dy, 0, cx + dx, cy + dy, r);
        blot.addColorStop(0, light ? "rgba(255,255,255,0.12)" : "rgba(60,40,50,0.1)");
        blot.addColorStop(1, "rgba(0,0,0,0)");
        context.fillStyle = blot;
        context.fillRect(cx + dx - r, cy + dy - r, r * 2, r * 2);
      }
    }
  }
  // Stray fibres: fuzz lying across the weave.
  context.lineCap = "round";
  for (let index = 0; index < 420; index++) {
    const x = rng() * size;
    const y = rng() * size;
    const angle = rng() * Math.PI * 2;
    const length = 3 + rng() * 9;
    context.strokeStyle = rng() > 0.5 ? "rgba(255,255,255,0.35)" : "rgba(70,60,66,0.2)";
    context.lineWidth = 0.6;
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(
      x + Math.cos(angle + 0.6) * length * 0.5,
      y + Math.sin(angle + 0.6) * length * 0.5,
      x + Math.cos(angle) * length,
      y + Math.sin(angle) * length,
    );
    context.stroke();
  }
  grain(context, rng, 10);
  weaveCanvas = canvas;
  return canvas;
}

export function weaveTexture(): THREE.CanvasTexture {
  const texture = finish(paintWeave());
  texture.center.set(0.5, 0.5);
  boilingTextures.add(texture);
  texture.addEventListener("dispose", () => boilingTextures.delete(texture));
  return texture;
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
