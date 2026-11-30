import * as THREE from "three";
import { createRng, type Rng } from "@ourspace/core";
import { finish, grain, makeCanvas, wrapped } from "../components/paint";
import type { RoomPalette } from "../art/palette";

/**
 * The gallery as a paper theatre: everything here is paper, felt or net, and
 * every color is lifted from the person's own work.
 */

export interface GalleryColors {
  /** Wall paper: warm cream with a breath of the accent. */
  paper: string;
  /** Felt underfoot. */
  floor: string;
  /** The paper sky above the canopy. */
  ceiling: string;
  /** Fog and page color behind the room. */
  haze: string;
  /** The work's boldest color. */
  accent: string;
  /** A deep tone for lettering and stitches. */
  deep: string;
  /** Five felt colors from the work, bright and soft. */
  felt: string[];
}

const SRGB = THREE.SRGBColorSpace;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function tone(hex: string, sat: [number, number], light: [number, number], turn = 0): string {
  const color = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl, SRGB);
  color.setHSL((hsl.h + turn + 1) % 1, clamp(hsl.s, ...sat), clamp(hsl.l, ...light), SRGB);
  return "#" + color.getHexString();
}

export function mix(a: string, b: string, amount: number): string {
  const from = new THREE.Color(a).convertLinearToSRGB();
  const to = new THREE.Color(b).convertLinearToSRGB();
  from.lerp(to, amount).convertSRGBToLinear();
  return "#" + from.getHexString();
}

function hueOf(hex: string): number {
  const hsl = { h: 0, s: 0, l: 0 };
  new THREE.Color(hex).getHSL(hsl, SRGB);
  return hsl.s < 0.08 ? -1 : hsl.h;
}

export function galleryColors(palette: RoomPalette): GalleryColors {
  const felt: string[] = [];
  const hues: number[] = [];
  const add = (hex: string, turn = 0) => {
    const color = tone(hex, [0.42, 0.74], [0.62, 0.74], turn);
    const hue = hueOf(color);
    if (hues.some((other) => Math.min(Math.abs(other - hue), 1 - Math.abs(other - hue)) < 0.05))
      return;
    hues.push(hue);
    felt.push(color);
  };
  add(palette.accent);
  for (const swatch of palette.swatches) if (hueOf(swatch) >= 0) add(swatch);
  // A narrow body of work still gets a full box of felt: neighbors of the accent.
  for (const turn of [0.08, -0.1, 0.45, 0.58, 0.3, 0.2]) {
    if (felt.length >= 5) break;
    add(palette.accent, turn);
  }
  return {
    paper: mix("#fff6ea", palette.accent, 0.07),
    floor: tone(felt[1] ?? palette.accent, [0.4, 0.6], [0.84, 0.88]),
    ceiling: tone(palette.accent, [0.3, 0.5], [0.8, 0.86]),
    haze: mix("#fbeee2", palette.accent, 0.1),
    accent: tone(palette.accent, [0.5, 0.8], [0.58, 0.68]),
    deep: tone(palette.accent, [0.3, 0.5], [0.24, 0.3]),
    felt: felt.slice(0, 5),
  };
}

/* ------------------------------------------------------------------ */
/* Torn shapes                                                         */
/* ------------------------------------------------------------------ */

/** A sheet of paper torn out by hand: a rectangle whose edges wander. */
export function tornSheet(
  width: number,
  height: number,
  rng: Rng,
  rough = 0.03,
  step = 0.13,
): THREE.ShapeGeometry {
  const points: THREE.Vector2[] = [];
  const edge = (ax: number, ay: number, bx: number, by: number) => {
    const length = Math.hypot(bx - ax, by - ay);
    const count = Math.max(2, Math.round(length / step));
    const nx = (by - ay) / length;
    const ny = -(bx - ax) / length;
    for (let index = 0; index < count; index++) {
      const t = index / count;
      const wobble = (rng() - 0.5) * 2 * rough;
      points.push(
        new THREE.Vector2(ax + (bx - ax) * t + nx * wobble, ay + (by - ay) * t + ny * wobble),
      );
    }
  };
  const w = width / 2;
  const h = height / 2;
  edge(-w, -h, w, -h);
  edge(w, -h, w, h);
  edge(w, h, -w, h);
  edge(-w, h, -w, -h);
  return new THREE.ShapeGeometry(new THREE.Shape(points));
}

/**
 * A long strip torn along its top edge, like a paper hill in a toy theatre.
 * Runs along x, centered, from below the floor up to a rolling torn line.
 */
export function tornBand(
  run: number,
  base: number,
  roll: number,
  rng: Rng,
  rough = 0.03,
  lift = 0,
): THREE.ShapeGeometry {
  const points: THREE.Vector2[] = [new THREE.Vector2(-run / 2, -0.2)];
  const f1 = 0.55 + rng() * 0.5;
  const f2 = 1.3 + rng() * 0.9;
  const p1 = rng() * 7;
  const p2 = rng() * 7;
  const count = Math.max(8, Math.round(run / 0.15));
  for (let index = 0; index <= count; index++) {
    const x = -run / 2 + (run * index) / count;
    const y =
      base +
      lift +
      roll * (0.65 * Math.sin(x * f1 + p1) + 0.35 * Math.sin(x * f2 + p2)) +
      (rng() - 0.5) * 2 * rough;
    points.push(new THREE.Vector2(x, y));
  }
  points.push(new THREE.Vector2(run / 2, -0.2));
  return new THREE.ShapeGeometry(new THREE.Shape(points));
}

/** A five point star cut from card. */
export function starShape(radius: number): THREE.ShapeGeometry {
  const points: THREE.Vector2[] = [];
  for (let index = 0; index < 10; index++) {
    const r = index % 2 === 0 ? radius : radius * 0.5;
    const a = (index / 10) * Math.PI * 2 + Math.PI / 2;
    points.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  return new THREE.ShapeGeometry(new THREE.Shape(points));
}

/** A crescent moon cut from card. */
export function moonShape(radius: number): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius, Math.PI * 0.5, Math.PI * 1.5, false);
  shape.absarc(radius * 0.55, 0, radius * 1.12, Math.PI * 1.36, Math.PI * 0.64, true);
  return new THREE.ShapeGeometry(shape, 10);
}

/* ------------------------------------------------------------------ */
/* Painted surfaces                                                    */
/* ------------------------------------------------------------------ */

function tornPath(
  context: CanvasRenderingContext2D,
  rng: Rng,
  x: number,
  y: number,
  w: number,
  h: number,
  turn: number,
  rough: number,
) {
  context.save();
  context.translate(x, y);
  context.rotate(turn);
  context.beginPath();
  const corners: Array<[number, number]> = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ];
  let first = true;
  for (let side = 0; side < 4; side++) {
    const [ax, ay] = corners[side] ?? [0, 0];
    const [bx, by] = corners[(side + 1) % 4] ?? [0, 0];
    const length = Math.hypot(bx - ax, by - ay);
    const count = Math.max(3, Math.round(length / 16));
    for (let index = 0; index < count; index++) {
      const t = index / count;
      const px = ax + (bx - ax) * t + (rng() - 0.5) * rough;
      const py = ay + (by - ay) * t + (rng() - 0.5) * rough;
      if (first) context.moveTo(px, py);
      else context.lineTo(px, py);
      first = false;
    }
  }
  context.closePath();
  context.restore();
}

/**
 * The wall: sheets of torn paper pasted over each other, a few patches of
 * net, a line or two of stitching. One tile is 6.3 m wide and one wall high.
 */
export function collageTexture(colors: GalleryColors): THREE.CanvasTexture {
  const W = 1536;
  const H = 1024;
  const { canvas, context } = makeCanvas(W, H);
  const rng = createRng("ourspace:gallery:collage");
  context.fillStyle = colors.paper;
  context.fillRect(0, 0, W, H);

  const sheets = 22;
  for (let index = 0; index < sheets; index++) {
    const w = 220 + rng() * 420;
    const h = 170 + rng() * 330;
    const x = rng() * W;
    const y = rng() * H;
    const turn = (rng() - 0.5) * 0.22;
    const felt = colors.felt[index % colors.felt.length] ?? colors.accent;
    const kind = rng();
    const fill =
      kind < 0.45
        ? mix(colors.paper, felt, 0.12 + rng() * 0.16)
        : kind < 0.8
          ? mix(colors.paper, "#ffffff", 0.3 + rng() * 0.5)
          : mix(colors.paper, colors.deep, 0.05 + rng() * 0.05);
    const seed = Math.floor(rng() * 1e6);
    wrapped(context, x, y, Math.max(w, h), (px, py) => {
      const local = createRng(`sheet:${seed}`);
      // The white torn fiber first, a touch larger, casting the shadow.
      context.save();
      context.shadowColor = "rgba(96, 52, 40, 0.24)";
      context.shadowBlur = 16;
      context.shadowOffsetY = 7;
      tornPath(context, local, px, py, w + 10, h + 10, turn, 9);
      context.fillStyle = "#fffdf8";
      context.fill();
      context.restore();
      tornPath(context, createRng(`sheet:${seed}:b`), px, py, w, h, turn, 7);
      context.fillStyle = fill;
      context.fill();
      // Now and then a row of stitches holds a sheet down.
      if (seed % 4 === 0) {
        context.save();
        context.translate(px, py);
        context.rotate(turn);
        context.setLineDash([12, 10]);
        context.lineWidth = 3;
        context.lineCap = "round";
        context.strokeStyle = mix(felt, colors.deep, 0.25);
        context.globalAlpha = 0.7;
        context.beginPath();
        context.moveTo(-w / 2 + 22, -h / 2 + 20);
        context.lineTo(w / 2 - 22, -h / 2 + 20);
        context.stroke();
        context.restore();
      }
    });
  }

  // Patches of net laid over the paper.
  for (let index = 0; index < 5; index++) {
    const w = 180 + rng() * 240;
    const h = 140 + rng() * 200;
    const x = rng() * W;
    const y = rng() * H;
    const turn = (rng() - 0.5) * 0.5;
    const felt = colors.felt[(index + 2) % colors.felt.length] ?? colors.accent;
    wrapped(context, x, y, Math.max(w, h), (px, py) => {
      context.save();
      context.translate(px, py);
      context.rotate(turn);
      context.beginPath();
      context.rect(-w / 2, -h / 2, w, h);
      context.clip();
      context.strokeStyle = mix(felt, colors.deep, 0.2);
      context.globalAlpha = 0.42;
      context.lineWidth = 2;
      context.beginPath();
      for (let gx = -w; gx <= w; gx += 13) {
        context.moveTo(gx, -h);
        context.lineTo(gx + h, h);
        context.moveTo(gx, h);
        context.lineTo(gx + h, -h);
      }
      context.stroke();
      context.restore();
    });
  }
  grain(context, rng, 9);
  return finish(canvas);
}

/** Patchwork felt: four patches a tile, two tints, stitched where they meet. */
export function feltTexture(color: string, other: string, stitch: string): THREE.CanvasTexture {
  const S = 512;
  const { canvas, context } = makeCanvas(S, S);
  const rng = createRng("ourspace:gallery:felt");
  const half = S / 2;
  for (let cell = 0; cell < 4; cell++) {
    const cx = cell % 2;
    const cy = Math.floor(cell / 2);
    context.fillStyle = (cx + cy) % 2 === 0 ? color : other;
    context.fillRect(cx * half, cy * half, half, half);
  }
  context.lineCap = "round";
  for (let index = 0; index < 1700; index++) {
    const x = rng() * S;
    const y = rng() * S;
    const a = rng() * Math.PI;
    const l = 5 + rng() * 12;
    context.strokeStyle = rng() < 0.5 ? "rgba(255,255,255,0.16)" : "rgba(110,60,50,0.07)";
    context.lineWidth = 1 + rng();
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    context.stroke();
  }
  // Seams: a soft dent, then a running stitch either side.
  const seam = (x0: number, y0: number, x1: number, y1: number) => {
    context.setLineDash([]);
    context.lineWidth = 10;
    context.strokeStyle = "rgba(110, 60, 50, 0.08)";
    context.beginPath();
    context.moveTo(x0, y0);
    context.lineTo(x1, y1);
    context.stroke();
    context.setLineDash([13, 11]);
    context.lineWidth = 3.5;
    context.strokeStyle = stitch;
    const nx = y1 === y0 ? 0 : 9;
    const ny = y1 === y0 ? 9 : 0;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(x0 + nx * side, y0 + ny * side);
      context.lineTo(x1 + nx * side, y1 + ny * side);
      context.stroke();
    }
  };
  for (const at of [0, half, S]) {
    seam(at, 0, at, S);
    seam(0, at, S, at);
  }
  context.setLineDash([]);
  grain(context, rng, 12);
  return finish(canvas);
}

/**
 * The runner: a long strip of felt with pinked edges, two rows of running
 * stitch, and felt shapes sewn down its middle. One tile is 2.2 m by 4.4 m.
 */
export function feltRunnerTexture(colors: GalleryColors): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const { canvas, context } = makeCanvas(W, H);
  const rng = createRng("ourspace:gallery:runner");
  const base = mix(colors.paper, colors.accent, 0.62);
  context.clearRect(0, 0, W, H);
  // Pinked (zigzag) long edges, cut with pinking shears.
  context.fillStyle = base;
  context.beginPath();
  const tooth = 16;
  context.moveTo(14, 0);
  for (let y = 0; y <= H; y += tooth) context.lineTo(y % (tooth * 2) === 0 ? 14 : 2, y);
  context.lineTo(W - 14, H);
  for (let y = H; y >= 0; y -= tooth) context.lineTo(y % (tooth * 2) === 0 ? W - 14 : W - 2, y);
  context.closePath();
  context.fill();
  context.save();
  context.clip();
  context.lineCap = "round";
  for (let index = 0; index < 2600; index++) {
    const x = rng() * W;
    const y = rng() * H;
    const a = rng() * Math.PI;
    const l = 5 + rng() * 12;
    context.strokeStyle = rng() < 0.5 ? "rgba(255,255,255,0.13)" : "rgba(60,20,50,0.07)";
    context.lineWidth = 1 + rng();
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    context.stroke();
  }
  // Sewn-on felt shapes, repeating every half tile so the strip reads as a pattern.
  const shapes = colors.felt.slice(1).concat("#fffaf0");
  for (let row = 0; row < 4; row++) {
    const cy = (row + 0.5) * (H / 4);
    const color = shapes[row % shapes.length] ?? "#fffaf0";
    const big = row % 2 === 0;
    for (const [cx, r] of big
      ? [[W / 2, 78]]
      : [
          [W / 2 - 92, 44],
          [W / 2 + 92, 44],
        ]) {
      context.save();
      context.shadowColor = "rgba(60, 20, 50, 0.25)";
      context.shadowBlur = 6;
      context.shadowOffsetY = 3;
      context.fillStyle = color;
      context.beginPath();
      if (big) {
        // A wobbly hand-cut circle.
        for (let step = 0; step <= 24; step++) {
          const a = (step / 24) * Math.PI * 2;
          const rr = (r ?? 60) * (1 + 0.05 * Math.sin(a * 5 + row));
          context.lineTo((cx ?? 0) + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        }
      } else {
        context.moveTo(cx ?? 0, cy - (r ?? 40));
        context.lineTo((cx ?? 0) + (r ?? 40), cy);
        context.lineTo(cx ?? 0, cy + (r ?? 40));
        context.lineTo((cx ?? 0) - (r ?? 40), cy);
      }
      context.closePath();
      context.fill();
      context.restore();
      // Stitched down just inside its edge.
      context.setLineDash([9, 8]);
      context.lineWidth = 3;
      context.strokeStyle = mix(color, colors.deep, 0.45);
      context.beginPath();
      if (big) context.arc(cx ?? 0, cy, (r ?? 60) - 13, 0, Math.PI * 2);
      else {
        const q = (r ?? 40) - 13;
        context.moveTo(cx ?? 0, cy - q);
        context.lineTo((cx ?? 0) + q, cy);
        context.lineTo(cx ?? 0, cy + q);
        context.lineTo((cx ?? 0) - q, cy);
        context.closePath();
      }
      context.stroke();
      context.setLineDash([]);
    }
  }
  // Two rows of running stitch down each long edge.
  context.setLineDash([14, 12]);
  context.lineWidth = 4;
  for (const [x, color] of [
    [40, "#fffaf0"],
    [58, mix(base, colors.deep, 0.5)],
    [W - 40, "#fffaf0"],
    [W - 58, mix(base, colors.deep, 0.5)],
  ] as const) {
    context.strokeStyle = color;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, H);
    context.stroke();
  }
  context.setLineDash([]);
  // Grain stays inside the clip, so the cut-away edge remains see-through.
  grain(context, rng, 10);
  context.restore();
  return finish(canvas);
}

/** Bare paper fiber, near white, to be tinted by vertex color. */
export function fiberTexture(): THREE.CanvasTexture {
  const S = 256;
  const { canvas, context } = makeCanvas(S, S);
  const rng = createRng("ourspace:gallery:fiber");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, S, S);
  for (let index = 0; index < 260; index++) {
    const x = rng() * S;
    const y = rng() * S;
    const a = rng() * Math.PI;
    const l = 4 + rng() * 14;
    context.strokeStyle = rng() < 0.5 ? "rgba(120,80,60,0.08)" : "rgba(255,255,255,0.5)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    context.stroke();
  }
  grain(context, rng, 14);
  return finish(canvas);
}

/** Open net: threads on nothing, for see-through drapes. */
export function netTexture(): THREE.CanvasTexture {
  const S = 128;
  const { canvas, context } = makeCanvas(S, S);
  context.clearRect(0, 0, S, S);
  context.strokeStyle = "#ffffff";
  context.lineWidth = 5;
  context.beginPath();
  for (let offset = -S; offset <= S * 2; offset += 32) {
    context.moveTo(offset, 0);
    context.lineTo(offset + S, S);
    context.moveTo(offset, S);
    context.lineTo(offset + S, 0);
  }
  context.stroke();
  return finish(canvas);
}
