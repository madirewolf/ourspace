import * as THREE from "three";
import { createRng, pick, randRange, type Rng } from "@ourspace/core";
import { finish, grain, makeCanvas } from "../components/paint";

/**
 * Painted surfaces for the soft sound room: felt, linen, cardboard, paper and
 * tulle. Colors come in from the person's own art, so each room is theirs.
 */

const DISPLAY = `"Bagel Fat One", "Arial Rounded MT Bold", system-ui, sans-serif`;
const HAND = `"Gochi Hand", "Comic Sans MS", cursive`;

/** Pull any color into the range felt comes in: clear, mid-light, never muddy. */
export function feltTone(color: string, lightness = 0.64): string {
  const hsl = { h: 0, s: 0, l: 0 };
  const value = new THREE.Color(color);
  value.getHSL(hsl, THREE.SRGBColorSpace);
  value.setHSL(
    hsl.h,
    Math.min(0.78, Math.max(0.42, hsl.s)),
    Math.min(lightness + 0.06, Math.max(lightness - 0.08, hsl.l)),
    THREE.SRGBColorSpace,
  );
  return `#${value.getHexString(THREE.SRGBColorSpace)}`;
}

/** A deep, clear version of a color: for letters that must read on pale cloth. */
export function inkTone(color: string): string {
  const hsl = { h: 0, s: 0, l: 0 };
  const value = new THREE.Color(color);
  value.getHSL(hsl, THREE.SRGBColorSpace);
  value.setHSL(hsl.h, Math.max(0.55, hsl.s), 0.4, THREE.SRGBColorSpace);
  return `#${value.getHexString(THREE.SRGBColorSpace)}`;
}

export function mix(a: string, b: string, t: number): string {
  const value = new THREE.Color(a).lerp(new THREE.Color(b), t);
  return `#${value.getHexString(THREE.SRGBColorSpace)}`;
}

function fibres(
  context: CanvasRenderingContext2D,
  rng: Rng,
  count: number,
  light = "255, 248, 240",
  dark = "70, 30, 50",
) {
  const { width, height } = context.canvas;
  context.lineWidth = 1;
  for (let index = 0; index < count; index++) {
    const x = rng() * width;
    const y = rng() * height;
    const angle = rng() * Math.PI * 2;
    const length = randRange(rng, 3, 10);
    context.strokeStyle =
      rng() > 0.5
        ? `rgba(${light}, ${randRange(rng, 0.04, 0.1)})`
        : `rgba(${dark}, ${randRange(rng, 0.03, 0.07)})`;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    context.stroke();
  }
}

/** Quilted felt walls in the person's colors, joined with running stitches. */
export function patchworkTexture(colors: string[], thread: string): THREE.CanvasTexture {
  const size = 512;
  const cells = 4;
  const cell = size / cells;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng(`sound-patchwork-${colors.join("")}`);
  let last = "";
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      let tone = pick(rng, colors);
      if (tone === last) tone = pick(rng, colors);
      last = tone;
      context.fillStyle = tone;
      context.fillRect(column * cell, row * cell, cell, cell);
      const cx = column * cell + cell / 2;
      const cy = row * cell + cell / 2;
      const puff = context.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.72);
      puff.addColorStop(0, "rgba(255, 250, 244, 0.2)");
      puff.addColorStop(1, "rgba(90, 40, 60, 0.12)");
      context.fillStyle = puff;
      context.fillRect(column * cell, row * cell, cell, cell);
    }
  }
  fibres(context, rng, 2600);
  context.strokeStyle = thread;
  context.globalAlpha = 0.85;
  context.lineWidth = 3;
  context.lineCap = "round";
  context.setLineDash([12, 12]);
  for (let line = 0; line < cells; line++) {
    const at = line * cell + 2;
    context.beginPath();
    context.moveTo(0, at);
    context.lineTo(size, at);
    context.moveTo(at, 0);
    context.lineTo(at, size);
    context.stroke();
  }
  context.setLineDash([]);
  context.globalAlpha = 1;
  return finish(canvas);
}

/** Plain felt in one color. Painted white-ish when it will be tinted per piece. */
export function feltTexture(color = "#f4efe9", seed = "felt"): THREE.CanvasTexture {
  const size = 256;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng(`sound-${seed}-${color}`);
  context.fillStyle = color;
  context.fillRect(0, 0, size, size);
  fibres(context, rng, 1500);
  return finish(canvas);
}

/** Loose-woven linen for the back of the loom. */
export function linenTexture(color: string): THREE.CanvasTexture {
  const size = 256;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng("sound-linen");
  context.fillStyle = color;
  context.fillRect(0, 0, size, size);
  for (let line = 0; line < size; line += 4) {
    context.fillStyle = `rgba(120, 80, 70, ${randRange(rng, 0.04, 0.11)})`;
    context.fillRect(0, line, size, 1);
    context.fillStyle = `rgba(255, 255, 255, ${randRange(rng, 0.05, 0.14)})`;
    context.fillRect(line, 0, 1, size);
  }
  grain(context, rng, 8);
  return finish(canvas);
}

function fit(context: CanvasRenderingContext2D, text: string, font: string, max: number) {
  let size = 200;
  do {
    size -= 4;
    context.font = `${size}px ${font}`;
  } while (size > 24 && context.measureText(text).width > max);
  return size;
}

/** The room's name, cut from felt letters and stitched to a cloth banner. */
export function bannerTexture(title: string, colors: string[], ink: string): THREE.CanvasTexture {
  const width = 1536;
  const height = 288;
  const { canvas, context } = makeCanvas(width, height);
  const rng = createRng(`sound-banner-${title}`);
  context.fillStyle = "#fbf3e6";
  context.fillRect(0, 0, width, height);
  fibres(context, rng, 1800, "255, 255, 255", "120, 90, 70");
  // Hem stitches.
  context.strokeStyle = ink;
  context.globalAlpha = 0.55;
  context.lineWidth = 5;
  context.lineCap = "round";
  context.setLineDash([18, 16]);
  context.strokeRect(16, 16, width - 32, height - 32);
  context.setLineDash([]);
  context.globalAlpha = 1;

  const text = title.trim() || "sounds";
  fit(context, text, DISPLAY, width - 150);
  context.textBaseline = "middle";
  let x = (width - context.measureText(text).width) / 2;
  let index = 0;
  for (const letter of text) {
    const advance = context.measureText(letter).width;
    if (letter.trim()) {
      context.save();
      context.translate(x + advance / 2, height / 2 + randRange(rng, -9, 9));
      context.rotate(randRange(rng, -0.07, 0.07));
      context.textAlign = "center";
      // A soft drop so each letter sits on top of the cloth.
      context.fillStyle = "rgba(80, 40, 50, 0.22)";
      context.fillText(letter, 4, 8);
      context.fillStyle = colors[index % colors.length] ?? ink;
      context.fillText(letter, 0, 0);
      context.restore();
      index++;
    }
    x += advance;
  }
  return finish(canvas, false);
}

/** The booth front: corrugated cardboard with the person's name on a taped paper label. */
export function boothTexture(handle: string, tape: string, ink: string): THREE.CanvasTexture {
  const width = 1024;
  const height = 256;
  const { canvas, context } = makeCanvas(width, height);
  const rng = createRng(`sound-booth-${handle}`);
  context.fillStyle = "#cfa67c";
  context.fillRect(0, 0, width, height);
  for (let x = 0; x < width; x += 7) {
    context.fillStyle = `rgba(110, 70, 40, ${randRange(rng, 0.05, 0.16)})`;
    context.fillRect(x, 0, 2, height);
    context.fillStyle = "rgba(255, 235, 205, 0.12)";
    context.fillRect(x + 3, 0, 2, height);
  }
  grain(context, rng, 10);
  // Torn paper label.
  const labelW = 560;
  const labelH = 150;
  context.save();
  context.translate(width / 2, height / 2 + 4);
  context.rotate(-0.025);
  context.fillStyle = "rgba(70, 40, 30, 0.25)";
  context.fillRect(-labelW / 2 + 6, -labelH / 2 + 9, labelW, labelH);
  context.fillStyle = "#fdf7ec";
  context.beginPath();
  context.moveTo(-labelW / 2, -labelH / 2);
  for (let step = 1; step <= 28; step++) {
    context.lineTo(-labelW / 2 + (labelW * step) / 28, -labelH / 2 + randRange(rng, -4, 4));
  }
  context.lineTo(labelW / 2, labelH / 2);
  for (let step = 27; step >= 0; step--) {
    context.lineTo(-labelW / 2 + (labelW * step) / 28, labelH / 2 + randRange(rng, -4, 4));
  }
  context.closePath();
  context.fill();
  const text = `@${handle}`;
  const size = Math.min(104, fit(context, text, HAND, labelW - 70));
  context.font = `${size}px ${HAND}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = ink;
  context.fillText(text, 0, 6);
  // Tape at two corners.
  context.globalAlpha = 0.82;
  context.fillStyle = tape;
  for (const side of [-1, 1]) {
    context.save();
    context.translate((side * labelW) / 2, -labelH / 2);
    context.rotate(side * 0.7);
    context.fillRect(-52, -17, 104, 34);
    context.restore();
  }
  context.restore();
  return finish(canvas, false);
}

/** A speaker cone cut from felt: rings of running stitch around a middle. */
export function coneTexture(): THREE.CanvasTexture {
  const size = 256;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng("sound-cone");
  context.fillStyle = "#f6f1ea";
  context.fillRect(0, 0, size, size);
  fibres(context, rng, 1100);
  const shade = context.createRadialGradient(128, 128, 10, 128, 128, 128);
  shade.addColorStop(0, "rgba(60, 30, 50, 0.3)");
  shade.addColorStop(0.55, "rgba(60, 30, 50, 0.06)");
  shade.addColorStop(1, "rgba(255, 255, 255, 0.1)");
  context.fillStyle = shade;
  context.fillRect(0, 0, size, size);
  context.strokeStyle = "rgba(255, 252, 245, 0.95)";
  context.lineWidth = 4;
  context.lineCap = "round";
  context.setLineDash([11, 10]);
  for (const radius of [112, 80, 48]) {
    context.beginPath();
    context.arc(128, 128, radius, 0, Math.PI * 2);
    context.stroke();
  }
  return finish(canvas, false);
}

/** Tulle: a fine open net, for the light that falls from the lamps. */
export function tulleTexture(): THREE.CanvasTexture {
  const size = 256;
  const { canvas, context } = makeCanvas(size, size);
  context.clearRect(0, 0, size, size);
  const fade = context.createLinearGradient(0, 0, 0, size);
  fade.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  fade.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.strokeStyle = fade;
  context.lineWidth = 1.4;
  for (let line = -size; line < size * 2; line += 9) {
    context.beginPath();
    context.moveTo(line, 0);
    context.lineTo(line + size * 0.5, size);
    context.moveTo(line, 0);
    context.lineTo(line - size * 0.5, size);
    context.stroke();
  }
  context.globalCompositeOperation = "source-over";
  const veil = context.createLinearGradient(0, 0, 0, size);
  veil.addColorStop(0, "rgba(255, 255, 255, 0.34)");
  veil.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.fillStyle = veil;
  context.fillRect(0, 0, size, size);
  const texture = finish(canvas);
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** The stage front: a felt skirt with a zigzag of yarn and a line of running stitch. */
export function skirtTexture(color: string, thread: string): THREE.CanvasTexture {
  const width = 2048;
  const height = 112;
  const { canvas, context } = makeCanvas(width, height);
  const rng = createRng(`sound-skirt-${color}`);
  context.fillStyle = color;
  context.fillRect(0, 0, width, height);
  fibres(context, rng, 2200);
  context.strokeStyle = thread;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = 5;
  context.globalAlpha = 0.9;
  context.beginPath();
  for (let x = 0, up = true; x <= width; x += 32, up = !up) {
    const y = up ? 34 : 78;
    if (x === 0) context.moveTo(x, y);
    else context.lineTo(x, y + randRange(rng, -3, 3));
  }
  context.stroke();
  context.lineWidth = 4;
  context.setLineDash([14, 13]);
  context.beginPath();
  context.moveTo(0, 98);
  context.lineTo(width, 98);
  context.stroke();
  context.setLineDash([]);
  context.globalAlpha = 1;
  return finish(canvas, false);
}
