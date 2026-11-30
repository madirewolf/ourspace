import { createRng, randRange, type Rng } from "@ourspace/core";

/**
 * Paper-collage planets: cut-out discs on a night-blue sheet, stitched orbits,
 * pinprick stars. Seeded like sampleArt, so the same seed always paints the
 * same planet. Made for one profile (a universe where every planet is a
 * discipline and every moon a project), but any profile can use it.
 */

export type PlanetKind = "sun" | "ocean" | "lava" | "gas" | "ringed" | "ice" | "hole" | "nebula";

const NIGHT = "#0c1a1f";
const TEAL = "#4dd0c8";
const CREAM = "#f3ecdf";

const LOOKS: Record<PlanetKind, { base: string; shade: string; detail: string }> = {
  sun: { base: "#f2a04a", shade: "#d9622f", detail: "#ffe1a1" },
  ocean: { base: "#2f8f8a", shade: "#1d5a63", detail: TEAL },
  lava: { base: "#8c2a2a", shade: "#4a1414", detail: "#f2703a" },
  gas: { base: "#c9a6e8", shade: "#7a5aa8", detail: "#f0d9ff" },
  ringed: { base: "#e7c27a", shade: "#a8783a", detail: "#fff0c8" },
  ice: { base: "#a9d8f0", shade: "#5a8fc0", detail: "#ffffff" },
  hole: { base: "#050808", shade: "#000000", detail: "#f28a3a" },
  nebula: { base: "#d96fa8", shade: "#6b3f8a", detail: TEAL },
};

/** A torn-edged disc: a circle whose rim wobbles like hand-cut paper. */
function tornDisc(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number, r: number) {
  ctx.beginPath();
  const steps = 72;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r * (1 + randRange(rng, -0.018, 0.018));
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function stars(ctx: CanvasRenderingContext2D, rng: Rng, count: number) {
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = randRange(rng, 0.25, 0.95);
    ctx.fillStyle = rng() < 0.15 ? TEAL : CREAM;
    const s = randRange(rng, 1, 3.2);
    ctx.fillRect(randRange(rng, 0, 800), randRange(rng, 0, 600), s, s);
  }
  ctx.globalAlpha = 1;
}

/** Dashed thread orbit, like a running stitch on felt. */
function orbit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  tilt: number,
) {
  ctx.save();
  ctx.strokeStyle = TEAL;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function planet(
  ctx: CanvasRenderingContext2D,
  rng: Rng,
  kind: PlanetKind,
  x: number,
  y: number,
  r: number,
) {
  const look = LOOKS[kind];

  if (kind === "sun" || kind === "hole" || kind === "nebula") {
    const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.6);
    glow.addColorStop(0, kind === "hole" ? "rgba(242,138,58,0.35)" : `${look.base}aa`);
    glow.addColorStop(1, "rgba(12,26,31,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 800, 600);
  }

  if (kind === "ringed" || kind === "hole") {
    ctx.save();
    ctx.strokeStyle = look.detail;
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.75, r * 0.42, -0.3, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Paper shadow, then the cut-out body.
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  tornDisc(ctx, rng, x + r * 0.06, y + r * 0.08, r);
  ctx.fill();
  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  body.addColorStop(0, look.base);
  body.addColorStop(1, look.shade);
  ctx.fillStyle = body;
  tornDisc(ctx, rng, x, y, r);
  ctx.fill();

  ctx.save();
  tornDisc(ctx, rng, x, y, r);
  ctx.clip();
  ctx.fillStyle = look.detail;
  if (kind === "gas" || kind === "ringed") {
    for (let i = 0; i < 6; i++) {
      ctx.globalAlpha = randRange(rng, 0.2, 0.5);
      ctx.fillRect(
        x - r,
        y - r + (i + randRange(rng, 0, 0.6)) * (r / 3),
        r * 2,
        randRange(rng, 4, r / 5),
      );
    }
  } else if (kind === "lava" || kind === "ocean" || kind === "ice") {
    for (let i = 0; i < 7; i++) {
      ctx.globalAlpha = randRange(rng, 0.25, 0.6);
      ctx.beginPath();
      ctx.ellipse(
        x + randRange(rng, -r, r) * 0.7,
        y + randRange(rng, -r, r) * 0.7,
        randRange(rng, r * 0.08, r * 0.3),
        randRange(rng, r * 0.05, r * 0.18),
        randRange(rng, 0, Math.PI),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  } else if (kind === "nebula") {
    for (let i = 0; i < 5; i++) {
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = randRange(rng, 6, 16);
      ctx.strokeStyle = i % 2 ? look.detail : CREAM;
      ctx.beginPath();
      ctx.arc(x, y, r * randRange(rng, 0.2, 0.9), randRange(rng, 0, 6), randRange(rng, 1, 4));
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  if (kind === "ringed" || kind === "hole") {
    ctx.save();
    ctx.strokeStyle = look.detail;
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.75, r * 0.42, -0.3, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }
}

/** One planet with a moon or two, on a starry sheet. Returns a JPEG data URL. */
export function planetArt(seed: string, kind: PlanetKind): string {
  const rng = createRng(`ourspace:cosmos:v1:${seed}`);
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 600;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");

  const sky = ctx.createLinearGradient(0, 0, 800, 600);
  sky.addColorStop(0, "#10262b");
  sky.addColorStop(1, NIGHT);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 800, 600);
  stars(ctx, rng, 160);

  const x = randRange(rng, 330, 470);
  const y = randRange(rng, 260, 340);
  const r = randRange(rng, 120, 165);
  const orbitRx = r * randRange(rng, 1.7, 2.1);
  const orbitRy = r * randRange(rng, 0.6, 0.9);
  const tilt = randRange(rng, -0.35, 0.35);
  orbit(ctx, x, y, orbitRx, orbitRy, tilt);
  planet(ctx, rng, kind, x, y, r);

  // A moon (the project) on the stitched orbit.
  const a = randRange(rng, 0, Math.PI * 2);
  const mx = x + Math.cos(a) * orbitRx * Math.cos(tilt) - Math.sin(a) * orbitRy * Math.sin(tilt);
  const my = y + Math.cos(a) * orbitRx * Math.sin(tilt) + Math.sin(a) * orbitRy * Math.cos(tilt);
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  tornDisc(ctx, rng, mx + 3, my + 4, r * 0.2);
  ctx.fill();
  ctx.fillStyle = CREAM;
  tornDisc(ctx, rng, mx, my, r * 0.2);
  ctx.fill();

  // Paper grain.
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = CREAM;
  for (let i = 0; i < 1200; i++) ctx.fillRect(randRange(rng, 0, 800), randRange(rng, 0, 600), 2, 2);
  ctx.globalAlpha = 1;

  return canvas.toDataURL("image/jpeg", 0.85);
}
