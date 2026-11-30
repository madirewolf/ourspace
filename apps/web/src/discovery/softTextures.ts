import * as THREE from "three";
import { createRng, type Rng } from "@ourspace/core";
import { finish, grain, makeCanvas } from "../components/paint";

/**
 * Hand-made surfaces for the discovery sky: torn paper, wound yarn, felt,
 * quilt patches and net. Everything is painted once on a 2D canvas, seeded,
 * and mostly in greys so one texture can be dyed by a material colour.
 */

const INK = "#4a1f2b";
const CREAM = "#fff8ef";

function range(rng: Rng, min: number, max: number) {
  return min + rng() * (max - min);
}

const cache = new Map<string, THREE.CanvasTexture>();
function once(key: string, make: () => THREE.CanvasTexture): THREE.CanvasTexture {
  let texture = cache.get(key);
  if (!texture) {
    texture = make();
    cache.set(key, texture);
  }
  return texture;
}

/** A periodic ragged line: the same height at x = 0 and x = width. */
function tornEdge(rng: Rng, width: number, roll: number, tear: number): Float32Array {
  const waves = Array.from({ length: 5 }, (_, index) => ({
    frequency: index + 1 + Math.floor(rng() * 2),
    phase: rng() * Math.PI * 2,
    height: roll / (index + 1),
  }));
  const edge = new Float32Array(width + 1);
  let jitter = 0;
  for (let x = 0; x <= width; x++) {
    const turn = (x / width) * Math.PI * 2;
    let y = 0;
    for (const wave of waves) y += Math.sin(turn * wave.frequency + wave.phase) * wave.height;
    // A random walk pulled back to zero: fibres pulled out of a tear.
    jitter = jitter * 0.82 + (rng() - 0.5) * tear;
    const close = Math.min(1, Math.min(x, width - x) / 40);
    edge[x] = y + jitter * close;
  }
  return edge;
}

const SKY_SHEETS: Array<{ at: number; color: string; roll: number }> = [
  { at: 0.0, color: "#cdbdff", roll: 0 },
  { at: 0.16, color: "#e2c4f5", roll: 26 },
  { at: 0.28, color: "#ffc2d6", roll: 30 },
  { at: 0.37, color: "#ffd0c2", roll: 22 },
  { at: 0.435, color: "#ffe2b0", roll: 18 },
  { at: 0.487, color: "#fff1d6", roll: 12 },
  // Below the horizon the sheets read as far paper hills.
  { at: 0.522, color: "#bfe8d6", roll: 22 },
  { at: 0.56, color: "#8fd6c0", roll: 30 },
  { at: 0.62, color: "#ffb7a6", roll: 34 },
  { at: 0.72, color: "#f58fa8", roll: 40 },
  { at: 0.85, color: "#b79cf5", roll: 44 },
];

/** Which sheets ride on which sky shell, back to front. */
const SKY_LAYERS: Array<[number, number]> = [
  [0, 4],
  [4, 8],
  [8, SKY_SHEETS.length],
];

const skyLayers: THREE.CanvasTexture[] = [];

/**
 * The whole sky as a paper collage wrapped around the scene: sheets torn along
 * the horizon and laid over one another, each with a white deckle edge and the
 * shadow of the sheet above it. It comes as three shells (far sky, near sky
 * and hills) so the sheets can slide against each other.
 */
export function paperSkyLayers(): THREE.CanvasTexture[] {
  if (skyLayers.length) return skyLayers;
  const width = 2048;
  const height = 1024;
  const rng = createRng("discovery-paper-sky");
  for (const [from, to] of SKY_LAYERS) {
    const { canvas, context } = makeCanvas(width, height);
    let cover: (() => void) | null = null;
    for (const sheet of SKY_SHEETS.slice(from, to)) {
      const top = sheet.at * height;
      const edge = tornEdge(rng, width, sheet.roll, 5);
      const trace = (shift: number) => {
        context.beginPath();
        context.moveTo(0, height);
        if (sheet.at === 0) {
          context.lineTo(0, 0);
          context.lineTo(width, 0);
        } else {
          for (let x = 0; x <= width; x += 2) context.lineTo(x, top + edge[x]! + shift);
        }
        context.lineTo(width, height);
        context.closePath();
      };
      cover ??= () => trace(-3);
      // The sheet behind catches a soft shadow just above this one's edge.
      context.save();
      context.shadowColor = "rgba(74, 31, 43, 0.3)";
      context.shadowBlur = 18;
      context.shadowOffsetY = -7;
      context.fillStyle = CREAM;
      trace(-3);
      context.fill();
      context.restore();
      // Torn paper shows its white core along the tear.
      context.fillStyle = CREAM;
      trace(-3);
      context.fill();
      context.fillStyle = sheet.color;
      trace(0);
      context.fill();
      // Long fibres, a little darker and lighter than the sheet.
      context.save();
      trace(0);
      context.clip();
      for (let fibre = 0; fibre < 260; fibre++) {
        const x = rng() * width;
        const y = top + rng() * (height - top);
        const length = range(rng, 14, 60);
        const lean = range(rng, -0.25, 0.25);
        context.strokeStyle = rng() < 0.5 ? "rgba(255,255,255,0.22)" : "rgba(74,31,43,0.07)";
        context.lineWidth = range(rng, 0.6, 1.6);
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + length, y + length * lean);
        context.stroke();
      }
      context.restore();
    }
    // Grain only where there is paper: it must not fog the cut-away part.
    context.save();
    cover?.();
    context.clip();
    grain(context, rng, 9);
    context.restore();
    const texture = finish(canvas, false);
    texture.wrapS = THREE.RepeatWrapping;
    skyLayers.push(texture);
  }
  return skyLayers;
}

/** Creased white paper: flat facets between fold lines. Dye it with a colour. */
export function crumpleTexture(): THREE.CanvasTexture {
  return once("crumple", () => {
    const size = 256;
    const { canvas, context } = makeCanvas(size, size);
    const rng = createRng("discovery-crumple");
    context.fillStyle = "#f4f0ea";
    context.fillRect(0, 0, size, size);
    for (let facet = 0; facet < 70; facet++) {
      const x = rng() * size;
      const y = rng() * size;
      const reach = range(rng, 22, 64);
      context.beginPath();
      for (let corner = 0; corner < 3; corner++) {
        const angle = rng() * Math.PI * 2;
        const px = x + Math.cos(angle) * reach;
        const py = y + Math.sin(angle) * reach;
        if (corner === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fillStyle = rng() < 0.5 ? "rgba(255,255,255,0.35)" : "rgba(74,31,43,0.07)";
      context.fill();
      context.strokeStyle = "rgba(74,31,43,0.12)";
      context.lineWidth = 0.8;
      context.stroke();
    }
    grain(context, rng, 10);
    return finish(canvas);
  });
}

/** Wound yarn: strands laid over one another at every angle. */
export function yarnTexture(): THREE.CanvasTexture {
  return once("yarn", () => {
    const size = 512;
    const { canvas, context } = makeCanvas(size, size);
    const rng = createRng("discovery-yarn");
    context.fillStyle = "#d9d2cc";
    context.fillRect(0, 0, size, size);
    context.lineCap = "round";
    for (let band = 0; band < 26; band++) {
      const angle = rng() * Math.PI;
      const cx = rng() * size;
      const cy = rng() * size;
      const strands = 5 + Math.floor(rng() * 6);
      const gap = 11;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      for (let strand = 0; strand < strands; strand++) {
        const offset = (strand - strands / 2) * gap;
        const ox = cx - dy * offset;
        const oy = cy + dx * offset;
        for (const [wide, color] of [
          [11, "rgba(74,31,43,0.3)"],
          [8.5, "#f1ece6"],
          [3, "#ffffff"],
        ] as const) {
          context.strokeStyle = color;
          context.lineWidth = wide;
          context.beginPath();
          context.moveTo(ox - dx * size, oy - dy * size);
          context.lineTo(ox + dx * size, oy + dy * size);
          context.stroke();
        }
        // The twist of the ply: short slanted ticks along the strand.
        context.strokeStyle = "rgba(74,31,43,0.16)";
        context.lineWidth = 1.2;
        for (let tick = -size; tick < size; tick += 7) {
          const tx = ox + dx * tick;
          const ty = oy + dy * tick;
          context.beginPath();
          context.moveTo(tx - dy * 3.5 - dx * 2, ty + dx * 3.5 - dy * 2);
          context.lineTo(tx + dy * 3.5 + dx * 2, ty - dx * 3.5 + dy * 2);
          context.stroke();
        }
      }
    }
    return finish(canvas);
  });
}

/** Felt: matted fibres, no weave. */
export function feltTexture(): THREE.CanvasTexture {
  return once("felt", () => {
    const size = 256;
    const { canvas, context } = makeCanvas(size, size);
    const rng = createRng("discovery-felt");
    context.fillStyle = "#ece6e0";
    context.fillRect(0, 0, size, size);
    for (let fibre = 0; fibre < 2600; fibre++) {
      const x = rng() * size;
      const y = rng() * size;
      const angle = rng() * Math.PI * 2;
      const length = range(rng, 3, 11);
      context.strokeStyle = rng() < 0.55 ? "rgba(255,255,255,0.5)" : "rgba(74,31,43,0.1)";
      context.lineWidth = range(rng, 0.5, 1.3);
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
    grain(context, rng, 12);
    return finish(canvas);
  });
}

/** Kraft card with faint flutes, for the folded ship. */
export function cardTexture(): THREE.CanvasTexture {
  return once("card", () => {
    const size = 256;
    const { canvas, context } = makeCanvas(size, size);
    const rng = createRng("discovery-card");
    context.fillStyle = "#f3eee8";
    context.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 8) {
      context.fillStyle = "rgba(74,31,43,0.035)";
      context.fillRect(x, 0, 3, size);
    }
    for (let fleck = 0; fleck < 500; fleck++) {
      context.fillStyle = rng() < 0.5 ? "rgba(74,31,43,0.12)" : "rgba(255,255,255,0.5)";
      context.fillRect(rng() * size, rng() * size, range(rng, 1, 4), 1);
    }
    grain(context, rng, 10);
    return finish(canvas);
  });
}

/** Open net (tulle): cream threads on nothing. Draw it double-sided. */
export function netTexture(): THREE.CanvasTexture {
  return once("net", () => {
    const size = 128;
    const { canvas, context } = makeCanvas(size, size);
    context.clearRect(0, 0, size, size);
    context.strokeStyle = CREAM;
    context.lineWidth = 3.2;
    const step = size / 4;
    for (let line = -4; line <= 8; line++) {
      context.beginPath();
      context.moveTo(line * step, 0);
      context.lineTo(line * step + size, size);
      context.moveTo(line * step, 0);
      context.lineTo(line * step - size, size);
      context.stroke();
    }
    // Knots where the threads cross.
    context.fillStyle = CREAM;
    for (let row = 0; row <= 8; row++) {
      for (let column = 0; column <= 8; column++) {
        if ((row + column) % 2) continue;
        context.beginPath();
        context.arc((column * step) / 2, (row * step) / 2, 3.4, 0, Math.PI * 2);
        context.fill();
      }
    }
    return finish(canvas);
  });
}

/** Quilt: square patches in the person's colours, sewn with running stitch. */
export function patchTexture(colors: readonly string[], seed: string): THREE.CanvasTexture {
  const size = 256;
  const cells = 4;
  const cell = size / cells;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng(`discovery-patch:${seed}`);
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      const color = colors[(row * 3 + column * 2 + Math.floor(rng() * 2)) % colors.length]!;
      context.fillStyle = color;
      context.fillRect(column * cell, row * cell, cell, cell);
      const pattern = Math.floor(rng() * 4);
      context.fillStyle = "rgba(255,255,255,0.3)";
      if (pattern === 0) {
        for (let dot = 0; dot < 9; dot++) {
          context.beginPath();
          context.arc(
            column * cell + 12 + (dot % 3) * 20,
            row * cell + 12 + Math.floor(dot / 3) * 20,
            4,
            0,
            Math.PI * 2,
          );
          context.fill();
        }
      } else if (pattern === 1) {
        for (let stripe = 6; stripe < cell; stripe += 14) {
          context.fillRect(column * cell + stripe, row * cell, 5, cell);
        }
      } else if (pattern === 2) {
        for (let stripe = 6; stripe < cell; stripe += 14) {
          context.fillRect(column * cell, row * cell + stripe, cell, 5);
        }
      }
    }
  }
  context.strokeStyle = CREAM;
  context.lineWidth = 3;
  context.setLineDash([9, 7]);
  for (let line = 0; line <= cells; line++) {
    for (const shift of [-5, 5]) {
      context.beginPath();
      context.moveTo(line * cell + shift, 0);
      context.lineTo(line * cell + shift, size);
      context.moveTo(0, line * cell + shift);
      context.lineTo(size, line * cell + shift);
      context.stroke();
    }
  }
  context.setLineDash([]);
  grain(context, rng, 12);
  return finish(canvas);
}

/** Two clays rolled together into one marble. */
export function marbleTexture(a: string, b: string, seed: string): THREE.CanvasTexture {
  const size = 256;
  const { canvas, context } = makeCanvas(size, size);
  const rng = createRng(`discovery-marble:${seed}`);
  context.fillStyle = a;
  context.fillRect(0, 0, size, size);
  const phase = rng() * Math.PI * 2;
  for (const [color, lift, wide] of [
    [b, 0, 26],
    [CREAM, 44, 9],
    [b, 96, 16],
    [CREAM, 150, 5],
    [b, 190, 22],
  ] as const) {
    context.strokeStyle = color;
    context.lineWidth = wide;
    context.lineCap = "round";
    // Wraps left to right, so the band meets itself around the ball.
    for (const shift of [-size, 0, size]) {
      context.beginPath();
      for (let x = 0; x <= size; x += 4) {
        const turn = (x / size) * Math.PI * 2;
        const y =
          lift + shift + 34 + Math.sin(turn + phase) * 26 + Math.sin(turn * 2 + phase * 1.7) * 12;
        if (x === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }
  }
  grain(context, rng, 8);
  return finish(canvas);
}

/**
 * A paper luggage tag with the person's handle written on it. The handwriting
 * font may still be loading, so the tag redraws itself once it arrives.
 */
export function tagTexture(text: string, paper: string): THREE.CanvasTexture {
  const width = 384;
  const height = 144;
  const { canvas, context } = makeCanvas(width, height);
  const texture = finish(canvas, false);
  const draw = () => {
    context.clearRect(0, 0, width, height);
    const body = new Path2D();
    body.moveTo(44, 8);
    body.lineTo(width - 18, 8);
    body.quadraticCurveTo(width - 6, 8, width - 6, 20);
    body.lineTo(width - 6, height - 20);
    body.quadraticCurveTo(width - 6, height - 8, width - 18, height - 8);
    body.lineTo(44, height - 8);
    body.lineTo(6, height / 2);
    body.closePath();
    context.fillStyle = paper;
    context.fill(body);
    context.save();
    context.clip(body);
    context.strokeStyle = "rgba(74,31,43,0.3)";
    context.lineWidth = 3;
    context.setLineDash([11, 8]);
    context.strokeRect(52, 20, width - 72, height - 40);
    context.restore();
    // The eyelet the string goes through.
    context.globalCompositeOperation = "destination-out";
    context.beginPath();
    context.arc(34, height / 2, 9, 0, Math.PI * 2);
    context.fill();
    context.globalCompositeOperation = "source-over";
    context.strokeStyle = "rgba(74,31,43,0.45)";
    context.lineWidth = 4;
    context.beginPath();
    context.arc(34, height / 2, 11, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = INK;
    context.textAlign = "center";
    context.textBaseline = "middle";
    let size = 62;
    do {
      context.font = `${size}px "Gochi Hand", "Comic Sans MS", cursive`;
      size -= 3;
    } while (context.measureText(text).width > width - 96 && size > 22);
    context.fillText(text, (width + 44) / 2, height / 2 + 4);
    texture.needsUpdate = true;
  };
  draw();
  if (typeof document !== "undefined" && document.fonts?.load) {
    void document.fonts
      .load('62px "Gochi Hand"')
      .then(draw)
      .catch(() => undefined);
  }
  return texture;
}

/** A scrap torn from a sheet: the shape of every mote in the air. */
export function scrapTexture(): THREE.CanvasTexture {
  return once("scrap", () => {
    const size = 64;
    const { canvas, context } = makeCanvas(size, size);
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.moveTo(9, 14);
    context.lineTo(30, 6);
    context.lineTo(56, 16);
    context.lineTo(50, 42);
    context.lineTo(34, 58);
    context.lineTo(12, 46);
    context.closePath();
    context.fill();
    return finish(canvas, false);
  });
}

/** One cross stitch. */
export function crossTexture(): THREE.CanvasTexture {
  return once("cross", () => {
    const size = 64;
    const { canvas, context } = makeCanvas(size, size);
    context.strokeStyle = "#ffffff";
    context.lineWidth = 9;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(14, 14);
    context.lineTo(50, 50);
    context.moveTo(50, 14);
    context.lineTo(14, 50);
    context.stroke();
    return finish(canvas, false);
  });
}

/**
 * A cloud cut from card with scissors: bumps along the top, flat underneath,
 * a pencil line of running stitch just inside the cut.
 */
export function cloudTexture(variant: number): THREE.CanvasTexture {
  return once(`cloud:${variant}`, () => {
    const width = 512;
    const height = 256;
    const { canvas, context } = makeCanvas(width, height);
    const rng = createRng(`discovery-cloud:${variant}`);
    const bumps = 4 + (variant % 3);
    const circles: Array<[number, number, number]> = [];
    for (let bump = 0; bump < bumps; bump++) {
      const along = (bump + 0.5) / bumps;
      const radius = range(rng, 52, 84) * (1 - Math.abs(along - 0.5) * 0.7);
      circles.push([60 + along * (width - 120), 176 - radius * 0.55, radius]);
    }
    const shape = (shrink: number) => {
      const path = new Path2D();
      for (const [x, y, radius] of circles) {
        path.moveTo(x + radius - shrink, y);
        path.arc(x, y, Math.max(4, radius - shrink), 0, Math.PI * 2);
      }
      path.roundRect(30 + shrink, 150, width - 60 - shrink * 2, 74 - shrink, 36);
      return path;
    };
    context.fillStyle = "#ffffff";
    context.fill(shape(0));
    context.save();
    context.clip(shape(0));
    for (let fleck = 0; fleck < 240; fleck++) {
      context.fillStyle = "rgba(74,31,43,0.05)";
      context.fillRect(rng() * width, rng() * height, range(rng, 2, 9), 1);
    }
    context.restore();
    context.strokeStyle = "rgba(74,31,43,0.2)";
    context.lineWidth = 3;
    context.setLineDash([12, 9]);
    context.save();
    context.clip(shape(0));
    context.stroke(shape(13));
    context.restore();
    return finish(canvas, false);
  });
}

const CHARM_COLORS: Record<string, string> = {
  music: "#ff5c8a",
  photography: "#8fb8f0",
  visual: "#ffd36e",
  writing: "#7fd6b8",
  film: "#b79cf5",
  maker: "#ff8a5c",
};

/**
 * A felt charm for one craft (a note for music, a camera for photography and
 * so on), so a world says what its person makes before you read a word.
 * Unknown crafts get a plain felt heart.
 */
export function charmTexture(craft: string): THREE.CanvasTexture {
  return once(`charm:${craft}`, () => {
    const size = 128;
    // Twice as tall as the charm: the top half is the thread it hangs by.
    const { canvas, context } = makeCanvas(size, size * 2);
    context.strokeStyle = CREAM;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(size / 2, 0);
    context.lineTo(size / 2, size + 30);
    context.stroke();
    context.translate(0, size);
    const felt = CHARM_COLORS[craft] ?? "#f58fa8";
    const shape = new Path2D();
    const detail = new Path2D();
    if (craft === "music") {
      shape.ellipse(44, 94, 22, 16, -0.35, 0, Math.PI * 2);
      shape.rect(56, 24, 11, 72);
      shape.moveTo(60, 20);
      shape.quadraticCurveTo(104, 30, 100, 70);
      shape.quadraticCurveTo(92, 50, 60, 46);
      shape.closePath();
    } else if (craft === "photography") {
      shape.roundRect(14, 42, 100, 64, 12);
      shape.roundRect(44, 26, 34, 22, 6);
      detail.arc(64, 74, 20, 0, Math.PI * 2);
      detail.moveTo(102, 56);
      detail.arc(98, 56, 4, 0, Math.PI * 2);
    } else if (craft === "visual") {
      shape.ellipse(64, 68, 50, 40, -0.2, 0, Math.PI * 2);
      for (const [x, y] of [
        [40, 52],
        [64, 42],
        [88, 54],
        [94, 80],
      ] as const) {
        detail.moveTo(x + 8, y);
        detail.arc(x, y, 8, 0, Math.PI * 2);
      }
    } else if (craft === "writing") {
      shape.moveTo(86, 12);
      shape.lineTo(114, 40);
      shape.lineTo(46, 108);
      shape.lineTo(12, 116);
      shape.lineTo(20, 82);
      shape.closePath();
      detail.moveTo(22, 84);
      detail.lineTo(44, 106);
      detail.moveTo(74, 24);
      detail.lineTo(102, 52);
    } else if (craft === "film") {
      shape.roundRect(16, 54, 96, 56, 8);
      shape.moveTo(14, 34);
      shape.lineTo(108, 16);
      shape.lineTo(112, 36);
      shape.lineTo(18, 54);
      shape.closePath();
      for (let stripe = 0; stripe < 4; stripe++) {
        const x = 30 + stripe * 22;
        detail.moveTo(x, 34 - stripe * 4.2);
        detail.lineTo(x + 8, 48 - stripe * 4.2);
      }
    } else if (craft === "maker") {
      shape.roundRect(28, 16, 72, 18, 6);
      shape.roundRect(28, 94, 72, 18, 6);
      shape.rect(40, 32, 48, 64);
      for (let line = 0; line < 5; line++) {
        detail.moveTo(42, 42 + line * 11);
        detail.lineTo(86, 46 + line * 11);
      }
    } else {
      shape.moveTo(64, 108);
      shape.bezierCurveTo(8, 70, 22, 22, 64, 46);
      shape.bezierCurveTo(106, 22, 120, 70, 64, 108);
    }
    context.fillStyle = felt;
    context.fill(shape);
    context.save();
    context.clip(shape);
    const rng = createRng(`discovery-charm:${craft}`);
    for (let fibre = 0; fibre < 260; fibre++) {
      context.fillStyle = rng() < 0.5 ? "rgba(255,255,255,0.28)" : "rgba(74,31,43,0.1)";
      context.fillRect(rng() * size, rng() * size, range(rng, 2, 7), 1);
    }
    context.restore();
    context.strokeStyle = CREAM;
    context.lineWidth = 5;
    context.lineCap = "round";
    context.stroke(detail);
    return finish(canvas, false);
  });
}
