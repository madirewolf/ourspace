import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AvatarDoc } from "@ourspace/core";

/**
 * Sculpts a clay person from an AvatarDoc. Every piece is a rolled ball, coil
 * or sausage of clay, pressed slightly out of true so nothing looks machined.
 * Pieces that share a clay colour and a rig bone are merged into one geometry,
 * so a whole avatar stays near 25 draw calls however elaborate the hair.
 */

export type Clay =
  | "skin"
  | "hair"
  | "top"
  | "bottom"
  | "shoes"
  | "sole"
  | "white"
  | "iris"
  | "dark"
  | "accent"
  | "mouth"
  | "blush"
  | "gold"
  | "leaf"
  | "ink";

export type Bone = "head" | "lids" | "torso" | "arm" | "held" | "thigh" | "shin" | "foot";

export type Sculpture = Record<Bone, Partial<Record<Clay, THREE.BufferGeometry>>>;

type V3 = [number, number, number];

interface Placement {
  at?: V3;
  rot?: V3;
  scale?: number | V3;
  /** Sit the piece on a sphere: [yaw, pitch, radius]. Its +z then faces out. */
  on?: V3;
  /** How far the surface is pressed out of true, in metres. */
  lump?: number;
}

/** A cheap, smooth, repeatable wobble field in the range -1..1. */
function wobble(x: number, y: number, z: number, seed: number): number {
  return (
    (Math.sin(x + seed * 1.7 + Math.sin(y * 1.3 + seed)) +
      Math.sin(y * 1.1 + seed * 2.3 + Math.sin(z * 1.7 + seed)) +
      Math.sin(z * 0.9 + seed * 3.1 + Math.sin(x * 1.9 - seed))) /
    3
  );
}

/**
 * Press a surface out of true along its normals, then re-light it. Vertices
 * that share a position (the seam of a sphere) are given one shared normal so
 * no crease shows.
 */
function lump(geometry: THREE.BufferGeometry, amount: number, seed: number, freq = 11) {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const push = wobble(x * freq, y * freq, z * freq, seed) * amount;
    position.setXYZ(
      i,
      x + normal.getX(i) * push,
      y + normal.getY(i) * push,
      z + normal.getZ(i) * push,
    );
  }
  geometry.computeVertexNormals();
  const shared = new Map<string, V3>();
  const keys: string[] = [];
  for (let i = 0; i < position.count; i++) {
    const key = `${Math.round(position.getX(i) * 2e4)},${Math.round(position.getY(i) * 2e4)},${Math.round(position.getZ(i) * 2e4)}`;
    keys.push(key);
    const sum = shared.get(key);
    if (sum) {
      sum[0] += normal.getX(i);
      sum[1] += normal.getY(i);
      sum[2] += normal.getZ(i);
    } else {
      shared.set(key, [normal.getX(i), normal.getY(i), normal.getZ(i)]);
    }
  }
  for (let i = 0; i < position.count; i++) {
    const sum = shared.get(keys[i] ?? "");
    if (!sum) continue;
    const length = Math.hypot(sum[0], sum[1], sum[2]) || 1;
    normal.setXYZ(i, sum[0] / length, sum[1] / length, sum[2] / length);
  }
}

const HALF = Math.PI / 2;

/** A rolled ball. Small ones get fewer facets: nobody can count them. */
const ball = (r: number, detail = 1) => {
  const size = r < 0.03 ? 0.55 : r < 0.085 ? 0.75 : 1;
  return new THREE.SphereGeometry(
    r,
    Math.round(18 * detail * size),
    Math.round(12 * detail * size),
  );
};
const sausage = (r: number, length: number) => new THREE.CapsuleGeometry(r, length, 6, 14);
const coil = (r: number, tube: number, arc = Math.PI * 2) =>
  new THREE.TorusGeometry(r, tube, 8, Math.max(8, Math.round(28 * (arc / (Math.PI * 2)))), arc);
const dome = (r: number, theta: number) =>
  new THREE.SphereGeometry(r, 26, 14, 0, Math.PI * 2, 0, theta);
const cone = (r: number, height: number) => new THREE.ConeGeometry(r, height, 12, 3);
/** A pinched point of clay: fat at the base, drawn up to a soft tip. */
const teardrop = (r: number, height: number) =>
  new THREE.LatheGeometry(
    new THREE.SplineCurve([
      new THREE.Vector2(0.001, -height / 2),
      new THREE.Vector2(r * 0.86, -height / 2 + r * 0.3),
      new THREE.Vector2(r, -height / 2 + r),
      new THREE.Vector2(r * 0.6, height * 0.1),
      new THREE.Vector2(r * 0.24, height * 0.4),
      new THREE.Vector2(0.001, height / 2),
    ]).getPoints(14),
    14,
  );
/** A box with its corners thumbed round, the way a clay brick really looks. */
function softBox(width: number, height: number, depth: number, round = 0.4) {
  const geometry = new THREE.BoxGeometry(width, height, depth, 6, 6, 6);
  const position = geometry.getAttribute("position");
  const half = [width / 2, height / 2, depth / 2] as const;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / half[0];
    const y = position.getY(i) / half[1];
    const z = position.getZ(i) / half[2];
    const length = Math.hypot(x, y, z) || 1;
    const mix = (value: number) => value + (value / length - value) * round;
    position.setXYZ(i, mix(x) * half[0], mix(y) * half[1], mix(z) * half[2]);
  }
  geometry.computeVertexNormals();
  return geometry;
}
const puck = (r: number, height: number) => new THREE.CylinderGeometry(r, r, height, 18);

class Sculptor {
  private parts = new Map<Clay, THREE.BufferGeometry[]>();
  private count = 0;

  add(clay: Clay, geometry: THREE.BufferGeometry, placement: Placement = {}): this {
    const { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, on, lump: amount } = placement;
    this.count += 1;
    if (amount) lump(geometry, amount, this.count * 1.37);
    const s: V3 = typeof scale === "number" ? [scale, scale, scale] : scale;
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...s),
    );
    if (on) {
      const [yaw, pitch, r] = on;
      const out = new THREE.Matrix4().compose(
        new THREE.Vector3(
          r * Math.sin(yaw) * Math.cos(pitch),
          r * Math.sin(pitch),
          r * Math.cos(yaw) * Math.cos(pitch),
        ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, yaw, 0, "YXZ")),
        new THREE.Vector3(1, 1, 1),
      );
      matrix.premultiply(out);
    }
    geometry.applyMatrix4(matrix);
    const list = this.parts.get(clay);
    if (list) list.push(geometry);
    else this.parts.set(clay, [geometry]);
    return this;
  }

  /** Both sides at once: the same piece mirrored across the body's middle. */
  pair(clay: Clay, make: () => THREE.BufferGeometry, placement: (side: 1 | -1) => Placement) {
    this.add(clay, make(), placement(1));
    this.add(clay, make(), placement(-1));
    return this;
  }

  finish(): Partial<Record<Clay, THREE.BufferGeometry>> {
    const result: Partial<Record<Clay, THREE.BufferGeometry>> = {};
    for (const [clay, list] of this.parts) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list);
      if (list.length > 1) for (const part of list) part.dispose();
      if (merged) result[clay] = merged;
    }
    return result;
  }
}

/* ------------------------------------------------------------------ body */

export interface Build {
  /** Whole-figure height multiplier. */
  height: number;
  /** Head size multiplier, so a short figure keeps a big friendly head. */
  head: number;
  /** Torso width at the belly and at the chest. */
  belly: number;
  chest: number;
  /** Arm and leg thickness. */
  limb: number;
  shoulder: number;
}

const BUILDS: Record<string, Build> = {
  classic: { height: 1, head: 1.1, belly: 1, chest: 1, limb: 1, shoulder: 0.27 },
  round: { height: 0.97, head: 1.12, belly: 1.24, chest: 1.08, limb: 1.14, shoulder: 0.3 },
  slim: { height: 1.02, head: 1.05, belly: 0.84, chest: 0.88, limb: 0.84, shoulder: 0.24 },
  broad: { height: 1.02, head: 1.06, belly: 1.02, chest: 1.24, limb: 1.16, shoulder: 0.325 },
  small: { height: 0.86, head: 1.24, belly: 1.04, chest: 0.98, limb: 1.04, shoulder: 0.27 },
  tall: { height: 1.08, head: 1.0, belly: 0.94, chest: 0.98, limb: 0.94, shoulder: 0.262 },
};

export function buildOf(doc: AvatarDoc): Build {
  return BUILDS[doc.build ?? "classic"] ?? (BUILDS.classic as Build);
}

const TORSO_DEPTH = 0.8;

/** Outfits whose sleeves stop above the elbow. */
const SHORT_SLEEVES = new Set(["tee", "dress", "overalls"]);

/** Torso radius at a height, before depth squash: a soft pear. */
function torsoProfile(build: Build): THREE.Vector2[] {
  const b = build.belly;
  const c = build.chest;
  const spline = new THREE.SplineCurve([
    new THREE.Vector2(0.001, 0.66),
    new THREE.Vector2(0.15 * b, 0.675),
    new THREE.Vector2(0.238 * b, 0.76),
    new THREE.Vector2(0.252 * b, 0.9),
    new THREE.Vector2(0.238 * (b * 0.4 + c * 0.6), 1.08),
    new THREE.Vector2(0.212 * c, 1.24),
    new THREE.Vector2(0.125 * c, 1.355),
    new THREE.Vector2(0.001, 1.39),
  ]);
  return spline.getPoints(26);
}

function radiusAt(profile: THREE.Vector2[], y: number): number {
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1];
    const b = profile[i];
    if (a && b && y >= a.y && y <= b.y) {
      const t = (y - a.y) / (b.y - a.y || 1);
      return Math.max(a.x, a.x + (b.x - a.x) * t);
    }
  }
  return 0.2;
}

function sculptTorso(doc: AvatarDoc, build: Build) {
  const s = new Sculptor();
  const profile = torsoProfile(build);
  s.add("top", new THREE.LatheGeometry(profile, 28), { scale: [1, 1, TORSO_DEPTH], lump: 0.009 });
  s.add("bottom", ball(1, 1.2), {
    at: [0, 0.725, 0],
    scale: [0.236 * build.belly, 0.135, 0.236 * build.belly * TORSO_DEPTH],
  });
  const outfit = doc.outfit ?? "jumper";
  // Rolled hem and collar: the jumper is a sheet of clay with its edges rolled.
  const hem = radiusAt(profile, 0.8);
  if (outfit !== "dress" && outfit !== "overalls") {
    s.add("top", coil(hem, 0.03), {
      at: [0, 0.8, 0],
      rot: [HALF, 0, 0],
      scale: [1, TORSO_DEPTH, 1],
    });
  }
  s.add("top", coil(0.1, 0.034), { at: [0, 1.372, 0], rot: [HALF, 0, 0] });
  s.add("skin", puck(0.076, 0.14), { at: [0, 1.41, 0] });

  /** A point on the jumper's front surface, facing outward. */
  const onChest = (yaw: number, y: number, lift = 0): Placement => {
    const r = radiusAt(profile, y) + lift;
    return {
      at: [r * Math.sin(yaw), y, r * Math.cos(yaw) * TORSO_DEPTH],
      rot: [0, yaw, 0],
    };
  };

  switch (doc.pattern ?? "buttons") {
    case "buttons":
      for (const y of [1.14, 0.98]) {
        s.add("sole", ball(0.026), { ...onChest(0, y), scale: [1, 1, 0.5] });
      }
      break;
    case "stripes":
      for (const y of [0.92, 1.04, 1.16]) {
        s.add("accent", coil(radiusAt(profile, y) + 0.004, 0.02), {
          at: [0, y, 0],
          rot: [HALF, 0, 0],
          scale: [1, TORSO_DEPTH, 1],
        });
      }
      break;
    case "dots": {
      const rows: Array<[number, number[]]> = [
        [1.2, [-0.5, 0.5]],
        [1.08, [-1.0, 0, 1.0]],
        [0.95, [-0.55, 0.55]],
        [0.86, [-1.05, 0, 1.05]],
      ];
      for (const [y, yaws] of rows) {
        for (const yaw of yaws) {
          s.add("accent", ball(0.034), { ...onChest(yaw, y), scale: [1, 1, 0.35] });
        }
      }
      break;
    }
    case "heart": {
      const place = onChest(0.38, 1.1, 0.004);
      for (const side of [1, -1]) {
        s.add("accent", ball(0.034), {
          at: [(place.at?.[0] ?? 0) + side * 0.024, 1.115, place.at?.[2] ?? 0],
          rot: place.rot,
          scale: [1, 1, 0.4],
        });
      }
      s.add("accent", cone(0.05, 0.07), {
        at: [place.at?.[0] ?? 0, 1.075, place.at?.[2] ?? 0],
        rot: [Math.PI, 0.38, 0],
        scale: [1, 1, 0.4],
      });
      break;
    }
    case "pocket":
      s.add("accent", ball(0.07), { ...onChest(0, 0.93, -0.012), scale: [1.5, 0.9, 0.4] });
      s.add("accent", sausage(0.012, 0.19), {
        ...onChest(0, 0.985, 0.012),
        rot: [0, 0, HALF],
      });
      break;
    case "star": {
      const place = onChest(0, 1.06, 0.002);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        s.add("accent", cone(0.03, 0.075), {
          at: [Math.sin(angle) * 0.04, 1.06 + Math.cos(angle) * 0.04, place.at?.[2] ?? 0],
          rot: [0, 0, -angle],
          scale: [1, 1, 0.4],
        });
      }
      s.add("accent", ball(0.036), { at: [0, 1.06, place.at?.[2] ?? 0], scale: [1, 1, 0.4] });
      break;
    }
    default:
      break;
  }

  if (outfit === "dress") {
    // A skirt flared from the waist, its hem rolled.
    const waist = radiusAt(profile, 0.92) + 0.006;
    const flare = 0.33 * (0.6 + build.belly * 0.4);
    const skirt = new THREE.SplineCurve([
      new THREE.Vector2(flare, 0.47),
      new THREE.Vector2(flare * 0.86, 0.62),
      new THREE.Vector2(waist + 0.03, 0.82),
      new THREE.Vector2(waist, 0.94),
    ]).getPoints(12);
    s.add("top", new THREE.LatheGeometry(skirt, 28), { scale: [1, 1, 0.9], lump: 0.008 });
    s.add("top", coil(flare, 0.026), { at: [0, 0.47, 0], rot: [HALF, 0, 0], scale: [1, 0.9, 1] });
  } else if (outfit === "overalls") {
    // Dungarees in the trouser colour: a bib, two straps and two buttons.
    const bib = new THREE.SplineCurve([
      new THREE.Vector2(0.001, 0.65),
      new THREE.Vector2(0.16 * build.belly, 0.665),
      new THREE.Vector2(radiusAt(profile, 0.76) + 0.014, 0.76),
      new THREE.Vector2(radiusAt(profile, 0.9) + 0.014, 0.9),
      new THREE.Vector2(radiusAt(profile, 0.98) + 0.012, 0.98),
    ]).getPoints(12);
    s.add("bottom", new THREE.LatheGeometry(bib, 28), { scale: [1, 1, TORSO_DEPTH] });
    s.add("bottom", coil(radiusAt(profile, 0.98) + 0.012, 0.022), {
      at: [0, 0.98, 0],
      rot: [HALF, 0, 0],
      scale: [1, TORSO_DEPTH, 1],
    });
    s.add("bottom", ball(0.12), { ...onChest(0, 1.06, -0.035), scale: [1.2, 1.1, 0.5] });
    for (const side of [1, -1]) {
      const depth = radiusAt(profile, 1.16) * TORSO_DEPTH + 0.012;
      s.add("bottom", coil(1, 0.024 / 0.19), {
        at: [side * 0.105, 1.17, 0],
        rot: [0, HALF, 0],
        scale: [depth, 0.2, 0.42],
      });
      s.add("gold", ball(0.024), { ...onChest(side * 0.5, 1.13, 0.012), scale: [1, 1, 0.5] });
    }
  } else if (outfit === "hoodie") {
    s.add("top", ball(0.19), {
      at: [0, 1.35, -0.14],
      scale: [1.2, 0.8, 0.75],
      lump: 0.012,
    });
    s.add("top", ball(0.09), { ...onChest(0, 0.9, -0.03), scale: [1.6, 0.9, 0.5] });
    for (const side of [1, -1]) {
      s.add("sole", sausage(0.009, 0.1), { at: [side * 0.05, 1.27, 0.165], rot: [0.16, 0, 0] });
      s.add("sole", ball(0.016), { at: [side * 0.05, 1.205, 0.176] });
    }
  }

  if (doc.accessory === "scarf") {
    s.add("accent", coil(0.125, 0.062), { at: [0, 1.4, 0.005], rot: [HALF, 0, 0], lump: 0.006 });
    s.add("accent", sausage(0.055, 0.2), { at: [0.1, 1.24, 0.19], rot: [0.12, 0, -0.14] });
    for (const x of [0.085, 0.125, 0.165]) {
      s.add("sole", ball(0.016), { at: [x, 1.085, 0.2] });
    }
  }
  return s.finish();
}

function sculptArm(doc: AvatarDoc, build: Build) {
  const r = 0.078 * build.limb;
  const s = new Sculptor().add("top", ball(r * 1.08), { at: [0, -0.03, 0] });
  if (SHORT_SLEEVES.has(doc.outfit ?? "jumper")) {
    s.add("top", sausage(r, 0.07), { at: [0, -0.1, 0] })
      .add("top", coil(r * 0.9, 0.025), { at: [0, -0.175, 0], rot: [HALF, 0, 0] })
      .add("skin", sausage(r * 0.84, 0.24), { at: [0, -0.3, 0], lump: 0.004 });
  } else {
    s.add("top", sausage(r, 0.27), { at: [0, -0.2, 0], lump: 0.004 }).add(
      "top",
      coil(r * 0.9, 0.027),
      { at: [0, -0.395, 0], rot: [HALF, 0, 0] },
    );
  }
  return s
    .add("skin", ball(0.086), { at: [0, -0.5, 0], scale: [0.95, 1.06, 1], lump: 0.004 })
    .add("skin", ball(0.035), { at: [0, -0.49, 0.078] })
    .finish();
}

/**
 * Something to carry, in the right hand. Pieces are placed in the arm's own
 * space, where the hand is half a metre below the shoulder, thumb forward.
 */
function sculptHeld(id: string) {
  const s = new Sculptor();
  const grip: V3 = [0, -0.5, 0.02];
  /** A point `along` metres up a stick held tilted forward by `tilt`. */
  const stick = (tilt: number, along: number): Placement => ({
    at: [grip[0], grip[1] + Math.cos(tilt) * along, grip[2] + Math.sin(tilt) * along],
    rot: [tilt, 0, 0],
  });
  switch (id) {
    case "brush":
      s.add("sole", sausage(0.014, 0.26), stick(1.0, 0.1));
      s.add("gold", puck(0.021, 0.045), stick(1.0, 0.255));
      s.add("accent", teardrop(0.034, 0.11), stick(1.0, 0.33));
      break;
    case "pencil":
      s.add("gold", sausage(0.017, 0.24), stick(1.0, 0.09));
      s.add("blush", ball(0.02), stick(1.0, -0.05));
      s.add("sole", cone(0.019, 0.05), stick(1.0, 0.25));
      s.add("dark", cone(0.008, 0.022), stick(1.0, 0.268));
      break;
    case "mic":
      s.add("dark", sausage(0.02, 0.13), stick(0.5, 0.04));
      s.add("sole", ball(0.05), { ...stick(0.5, 0.17), lump: 0.004 });
      s.add("accent", coil(0.03, 0.01), { ...stick(0.5, 0.125), rot: [0.5 + HALF, 0, 0] });
      break;
    case "camera":
      s.add("ink", softBox(0.21, 0.15, 0.12), { at: [0, -0.5, 0.12], lump: 0.002 });
      s.add("sole", coil(0.042, 0.014), { at: [0, -0.5, 0.175] });
      s.add("iris", ball(0.032), { at: [0, -0.5, 0.172], scale: [1, 1, 0.5] });
      s.add("accent", puck(0.02, 0.025), { at: [0.06, -0.428, 0.12] });
      break;
    case "book":
      s.add("accent", softBox(0.17, 0.23, 0.06, 0.2), {
        at: [0, -0.47, 0.085],
        rot: [0.18, 0, 0.1],
        lump: 0.002,
      });
      s.add("sole", softBox(0.182, 0.2, 0.036, 0.15), {
        at: [0, -0.47, 0.085],
        rot: [0.18, 0, 0.1],
        lump: 0.001,
      });
      break;
    case "mug":
      s.add("sole", puck(0.052, 0.095), { at: [0, -0.51, 0.115] });
      s.add("dark", puck(0.043, 0.01), { at: [0, -0.461, 0.115] });
      s.add("accent", coil(0.032, 0.013), { at: [0, -0.51, 0.175], rot: [0, HALF, 0] });
      break;
    case "flower": {
      s.add("leaf", sausage(0.009, 0.26), stick(0.45, 0.1));
      s.add("leaf", ball(0.03), { ...stick(0.45, 0.12), scale: [1.6, 0.5, 1] });
      const top = stick(0.45, 0.27).at ?? [0, 0, 0];
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        s.add("accent", ball(0.036), {
          at: [top[0] + Math.cos(angle) * 0.045, top[1] + Math.sin(angle) * 0.045, top[2]],
          scale: [1, 1, 0.6],
        });
      }
      s.add("gold", ball(0.03), { at: [top[0], top[1], top[2] + 0.012] });
      break;
    }
    case "balloon":
      s.add("sole", sausage(0.005, 0.94), { at: [-0.14, -0.04, 0.02], rot: [0, 0, 0.296] });
      s.add("accent", ball(0.17, 1.4), {
        at: [-0.3, 0.58, 0.02],
        rot: [0, 0, 0.296],
        scale: [1, 1.16, 1],
        lump: 0.004,
      });
      s.add("accent", cone(0.03, 0.04), { at: [-0.245, 0.39, 0.02], rot: [0, 0, 0.296] });
      break;
    default:
      break;
  }
  const held = s.finish();
  if (id !== "balloon") {
    // Props are sculpted life-size, then enlarged about the grip so they read
    // from across a room, the way a clay animator would cheat them.
    for (const geometry of Object.values(held)) {
      geometry.translate(-grip[0], -grip[1], -grip[2]);
      geometry.scale(1.5, 1.5, 1.5);
      geometry.translate(grip[0], grip[1], grip[2] + 0.03);
    }
  }
  return held;
}

function sculptThigh(build: Build) {
  return new Sculptor()
    .add("bottom", sausage(0.1 * build.limb, 0.2), { at: [0, -0.19, 0], lump: 0.004 })
    .finish();
}

function sculptShin(build: Build) {
  return new Sculptor()
    .add("bottom", sausage(0.086 * build.limb, 0.13), { at: [0, -0.145, 0] })
    .add("bottom", coil(0.08 * build.limb, 0.024), { at: [0, -0.255, 0], rot: [HALF, 0, 0] })
    .finish();
}

function sculptFoot() {
  return new Sculptor()
    .add("sole", puck(1, 0.04), { at: [0, 0.02, 0.012], scale: [0.115, 1, 0.19] })
    .add("shoes", dome(1, HALF), {
      at: [0, 0.035, 0.012],
      scale: [0.106, 0.13, 0.178],
      lump: 0.02,
    })
    .add("sole", ball(0.02), { at: [0, 0.13, 0.085], scale: [1.5, 0.6, 1] })
    .finish();
}

/* ------------------------------------------------------------------ head */

/** Head radius. Everything on the head is placed around a sphere this size. */
const R = 0.29;

/** A sheet of hair laid over the skull, its hairline tilted up off the brow. */
function hairCap(s: Sculptor, r: number, theta: number, tilt: number, rim = 0.02, lumpy = 0.008) {
  s.add("hair", dome(r, theta), { rot: [-tilt, 0, 0], lump: lumpy });
  if (rim > 0) {
    const y = r * Math.cos(theta);
    s.add("hair", coil(r * Math.sin(theta), rim), {
      at: [0, y * Math.cos(tilt), -y * Math.sin(tilt)],
      rot: [HALF - tilt, 0, 0],
    });
  }
}

/** Points spread evenly over a sphere, top first (a sunflower spiral). */
function spiral(count: number, total: number): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - (i + 0.5) / total;
    points.push([i * 2.399963, Math.asin(Math.max(-1, Math.min(1, y * 2 - 1)))]);
  }
  return points;
}

/** True where hair may sit without covering the face. */
function offFace(yaw: number, pitch: number): boolean {
  const front = Math.cos(yaw) * Math.cos(pitch);
  return pitch > 0.72 || front < 0.42;
}

function sculptHair(s: Sculptor, style: string) {
  switch (style) {
    case "buzz":
      hairCap(s, R + 0.008, 1.42, 0.48, 0, 0.003);
      break;
    case "bowl":
      hairCap(s, R + 0.026, 1.5, 0.5, 0.036);
      break;
    case "spiky": {
      hairCap(s, R + 0.012, 1.42, 0.48, 0.014);
      const spikes: Array<[number, number, number]> = [
        [0, 1.45, 0.3],
        [0.5, 0.95, 0.24],
        [-0.6, 1.0, 0.25],
        [1.5, 0.75, 0.24],
        [-1.5, 0.8, 0.23],
        [2.6, 0.75, 0.25],
        [-2.5, 0.7, 0.24],
        [3.14, 1.1, 0.26],
        [0.1, 0.95, 0.2],
        [1.9, 0.3, 0.2],
        [-2.0, 0.3, 0.2],
        [3.14, 0.25, 0.22],
      ];
      for (const [yaw, pitch, height] of spikes) {
        s.add("hair", teardrop(0.1, height * 1.25), {
          on: [yaw, pitch, R + height * 0.42],
          rot: [HALF, 0, 0],
          lump: 0.006,
        });
      }
      break;
    }
    case "ponytail":
      hairCap(s, R + 0.016, 1.52, 0.55);
      s.add("accent", coil(0.05, 0.022), { on: [Math.PI, 0.5, R + 0.03] });
      for (let i = 0; i < 5; i++) {
        s.add("hair", ball(0.105 - i * 0.014), {
          at: [0, 0.16 - i * 0.115, -0.37 - Math.sin(i * 0.9) * 0.03],
          lump: 0.006,
        });
      }
      break;
    case "buns":
      hairCap(s, R + 0.016, 1.5, 0.52);
      s.pair(
        "hair",
        () => ball(0.125),
        (side) => ({ at: [side * 0.21, 0.29, -0.04], lump: 0.01 }),
      );
      break;
    case "afro": {
      s.add("hair", ball(0.375, 1.5), { at: [0, 0.2, -0.13], lump: 0.022 });
      for (const [yaw, pitch] of spiral(26, 34)) {
        if (!offFace(yaw, pitch + 0.25)) continue;
        s.add("hair", ball(0.12), {
          at: [
            0.34 * Math.sin(yaw) * Math.cos(pitch),
            0.2 + 0.34 * Math.sin(pitch),
            -0.13 + 0.34 * Math.cos(yaw) * Math.cos(pitch),
          ],
          lump: 0.008,
        });
      }
      break;
    }
    case "long":
      hairCap(s, R + 0.02, 1.5, 0.55, 0.026);
      s.add("hair", ball(0.3, 1.3), {
        at: [0, -0.16, -0.14],
        scale: [1.04, 1.5, 0.72],
        lump: 0.012,
      });
      s.pair(
        "hair",
        () => sausage(0.066, 0.36),
        (side) => ({ at: [side * 0.275, -0.2, 0.07], rot: [0.05, 0, side * 0.06], lump: 0.006 }),
      );
      break;
    case "bob":
      hairCap(s, R + 0.022, 1.5, 0.55, 0.03);
      s.pair(
        "hair",
        () => ball(0.17),
        (side) => ({ at: [side * 0.25, -0.07, -0.02], scale: [0.62, 1.25, 1.05], lump: 0.008 }),
      );
      s.add("hair", ball(0.22), { at: [0, -0.07, -0.19], scale: [1.3, 1.1, 0.62], lump: 0.008 });
      break;
    case "curls":
      hairCap(s, R + 0.008, 1.45, 0.5, 0);
      for (const [yaw, pitch] of spiral(46, 64)) {
        if (!offFace(yaw, pitch)) continue;
        s.add("hair", ball(0.078), { on: [yaw, pitch, R + 0.03], lump: 0.006 });
      }
      break;
    case "mohawk":
      hairCap(s, R + 0.006, 1.4, 0.48, 0, 0.003);
      for (let i = 0; i < 7; i++) {
        const angle = -0.75 + i * 0.4;
        s.add("hair", ball(0.1), {
          at: [0, Math.cos(angle) * (R + 0.05), -Math.sin(angle) * (R + 0.05)],
          rot: [-angle, 0, 0],
          scale: [0.5, 1.5 - Math.abs(i - 2.5) * 0.12, 1],
          lump: 0.008,
        });
      }
      break;
    case "braids":
      hairCap(s, R + 0.018, 1.52, 0.55, 0.026);
      for (const side of [1, -1]) {
        for (let i = 0; i < 5; i++) {
          s.add("hair", ball(0.075 - i * 0.004), {
            at: [side * (0.285 + Math.sin(i * 1.4) * 0.012), -0.04 - i * 0.1, 0.04],
            scale: [1, 0.86, 1],
            lump: 0.005,
          });
        }
        s.add("accent", coil(0.04, 0.02), { at: [side * 0.285, -0.49, 0.04], rot: [HALF, 0, 0] });
        s.add("hair", ball(0.05), { at: [side * 0.285, -0.545, 0.04], scale: [1, 1.2, 1] });
      }
      break;
    case "topknot":
      hairCap(s, R + 0.014, 1.48, 0.52);
      s.add("accent", coil(0.07, 0.022), { at: [0, R + 0.03, -0.03], rot: [HALF, 0, 0] });
      s.add("hair", ball(0.115), { at: [0, R + 0.115, -0.03], lump: 0.01 });
      break;
    case "locs":
      hairCap(s, R + 0.016, 1.3, 0.45, 0);
      // Rolled ropes of clay hung round the sides and back, each its own length.
      for (let i = 0; i < 11; i++) {
        const yaw = 1.3 + (i / 10) * (Math.PI * 2 - 2.6);
        const length = 0.2 + ((i * 7) % 5) * 0.035;
        s.add("hair", sausage(0.05, length), {
          at: [Math.sin(yaw) * (R + 0.02), 0.02 - length / 2, Math.cos(yaw) * (R + 0.02)],
          rot: [Math.cos(yaw) * 0.12, 0, -Math.sin(yaw) * 0.12],
          lump: 0.006,
        });
      }
      for (const [yaw, pitch] of spiral(16, 44)) {
        if (!offFace(yaw, pitch)) continue;
        s.add("hair", ball(0.07), { on: [yaw, pitch, R + 0.03], lump: 0.004 });
      }
      break;
    case "swoop":
      hairCap(s, R + 0.014, 1.46, 0.5);
      s.add("hair", ball(0.15), {
        at: [0.05, 0.27, 0.16],
        rot: [0.2, 0, -0.35],
        scale: [1.55, 0.72, 1],
        lump: 0.012,
      });
      s.add("hair", ball(0.09), { at: [0.2, 0.26, 0.1], lump: 0.008 });
      break;
    case "pigtails":
      hairCap(s, R + 0.016, 1.5, 0.52);
      for (const side of [1, -1]) {
        s.add("accent", coil(0.045, 0.02), { at: [side * 0.3, 0.02, -0.05], rot: [0, HALF, 0] });
        s.add("hair", ball(0.12), {
          at: [side * 0.39, -0.03, -0.05],
          scale: [1, 1.15, 0.9],
          lump: 0.01,
        });
        s.add("hair", ball(0.07), { at: [side * 0.42, -0.16, -0.05], lump: 0.006 });
      }
      break;
    default:
      break;
  }
}

function sculptFacialHair(s: Sculptor, style: string) {
  switch (style) {
    case "mustache":
      s.pair(
        "hair",
        () => sausage(0.02, 0.05),
        (side) => ({
          on: [side * 0.12, -0.25, R + 0.004],
          rot: [0, 0, HALF + side * 0.35],
        }),
      );
      break;
    case "beard":
      s.add("hair", dome(R + 0.012, 1.0), { rot: [Math.PI - 0.72, 0, 0], lump: 0.012 });
      s.pair(
        "hair",
        () => sausage(0.02, 0.05),
        (side) => ({
          on: [side * 0.12, -0.25, R + 0.004],
          rot: [0, 0, HALF + side * 0.35],
        }),
      );
      break;
    case "goatee":
      s.add("hair", ball(0.04), { on: [0, -0.62, R + 0.002], scale: [0.9, 1.25, 0.5] });
      break;
    default:
      break;
  }
}

function sculptMouth(s: Sculptor, style: string, facialHair: string) {
  // A beard covers the chin, so the mouth sits proud of it.
  const lift = facialHair === "beard" ? 0.016 : 0;
  const on: V3 = [0, -0.4, R - 0.002 + lift];
  const arc = (radius: number, sweep: number, up: boolean, tube = 0.012): THREE.BufferGeometry =>
    coil(radius, tube, sweep).rotateZ((up ? HALF : -HALF) - sweep / 2);
  switch (style) {
    case "grin":
      s.add("mouth", new THREE.SphereGeometry(0.062, 16, 8, 0, Math.PI * 2, HALF, HALF), {
        on: [0, -0.33, R - 0.004 + lift],
        scale: [1.15, 1, 0.22],
      });
      s.add("white", sausage(0.011, 0.085), {
        on: [0, -0.345, R + 0.006 + lift],
        rot: [0, 0, HALF],
      });
      break;
    case "flat":
      s.add("mouth", sausage(0.011, 0.07), { on, rot: [0, 0, HALF] });
      break;
    case "o":
      s.add("mouth", ball(0.026), { on, scale: [1, 1.15, 0.4] });
      break;
    case "smirk":
      s.add("mouth", arc(0.06, 1.3, false), {
        on: [0.05, -0.36, R - 0.004 + lift],
        rot: [0, 0, 0.42],
      });
      break;
    case "pout":
      s.add("mouth", arc(0.05, 1.5, true), { on: [0, -0.5, R - 0.008 + lift] });
      break;
    case "cat":
      s.pair(
        "mouth",
        () => arc(0.028, 2.6, false, 0.01),
        (side) => ({ on: [side * 0.092, -0.34, R - 0.003 + lift] }),
      );
      break;
    case "smile":
    default:
      s.add("mouth", arc(0.066, 2.1, false), {
        on: [0, -0.2, R - 0.012 + lift],
        at: [0, -0.03, 0],
      });
      break;
  }
}

function sculptEyes(s: Sculptor, lids: Sculptor, style: string) {
  const yaw = 0.4;
  const pitch = 0.13;
  for (const side of [1, -1] as const) {
    const on: V3 = [side * yaw, pitch, R - 0.016];
    const lid = style === "wide" ? 1.2 : style === "dot" ? 0.7 : 1;
    if (style === "dot") {
      s.add("iris", ball(0.04), { on: [side * yaw, pitch, R - 0.004], scale: [1, 1.12, 0.6] });
      s.add("white", ball(0.01), { on, at: [0.012, 0.016, 0.036] });
    } else {
      const big = style === "wide" ? 1.2 : 1;
      s.add("white", ball(0.066 * big), { on, scale: [1, 1.08, 0.5] });
      s.add("iris", ball(0.04 * (style === "sparkle" ? 1.2 : 1)), {
        on,
        at: [0, 0, 0.02 * big],
        scale: [1, 1, 0.42],
      });
      s.add("dark", ball(0.021), { on, at: [0, 0, 0.033 * big], scale: [1, 1, 0.4] });
      s.add("white", ball(0.009), { on, at: [0.013, 0.016, 0.042 * big] });
      if (style === "sparkle") s.add("white", ball(0.006), { on, at: [-0.014, -0.012, 0.042] });
      if (style === "sleepy") {
        s.add("skin", new THREE.SphereGeometry(0.071, 16, 8, 0, Math.PI * 2, 0, 1.25), {
          on,
          rot: [-0.25, 0, 0],
          scale: [1, 1.08, 0.56],
        });
      }
      if (style === "lash") {
        for (const k of [0, 1, 2]) {
          s.add("dark", sausage(0.006, 0.03), {
            on,
            at: [side * (0.04 + k * 0.012), 0.045 - k * 0.018, 0.012],
            rot: [0, 0, -side * (0.7 + k * 0.3)],
          });
        }
      }
    }
    // The blink: a lid of skin that is only shown for a frame or two.
    lids.add("skin", ball(0.072 * lid), { on, scale: [1, 1.1, 0.56] });
    lids.add("dark", sausage(0.006, 0.07 * lid), {
      on,
      at: [0, -0.012, 0.041 * lid],
      rot: [0, 0, HALF],
    });
  }
}

function sculptAccessory(s: Sculptor, id: string) {
  switch (id) {
    case "glasses":
      s.pair(
        "dark",
        () => coil(0.082, 0.012),
        (side) => ({ on: [side * 0.4, 0.13, R + 0.022] }),
      );
      s.add("dark", sausage(0.01, 0.05), { on: [0, 0.14, R + 0.03], rot: [0, 0, HALF] });
      s.pair(
        "dark",
        () => sausage(0.009, 0.2),
        (side) => ({ at: [side * 0.287, 0.05, 0.11], rot: [HALF, 0, 0] }),
      );
      break;
    case "shades":
      s.pair(
        "dark",
        () => ball(0.088),
        (side) => ({ on: [side * 0.4, 0.13, R + 0.006], scale: [1.1, 0.9, 0.3] }),
      );
      s.add("dark", sausage(0.012, 0.06), { on: [0, 0.15, R + 0.022], rot: [0, 0, HALF] });
      s.pair(
        "dark",
        () => sausage(0.009, 0.2),
        (side) => ({ at: [side * 0.287, 0.05, 0.11], rot: [HALF, 0, 0] }),
      );
      break;
    case "beret":
      s.add("accent", ball(0.27, 1.2), {
        at: [0.05, R + 0.015, -0.02],
        rot: [0.1, 0, -0.22],
        scale: [1.08, 0.34, 1.05],
        lump: 0.012,
      });
      s.add("accent", sausage(0.014, 0.03), { at: [0.07, R + 0.11, -0.02], rot: [0, 0, -0.22] });
      break;
    case "headphones":
      s.add("dark", coil(R + 0.045, 0.026, Math.PI), {});
      s.pair(
        "accent",
        () => ball(0.1),
        (side) => ({ at: [side * (R + 0.03), -0.02, 0], scale: [0.5, 1, 1], lump: 0.004 }),
      );
      s.pair(
        "dark",
        () => ball(0.05),
        (side) => ({ at: [side * (R + 0.062), -0.02, 0], scale: [0.5, 1, 1] }),
      );
      break;
    case "beanie":
      s.add("accent", dome(R + 0.04, 1.3), { rot: [-0.42, 0, 0], lump: 0.008 });
      {
        const r = R + 0.04;
        const y = r * Math.cos(1.3);
        s.add("accent", coil(r * Math.sin(1.3), 0.042), {
          at: [0, y * Math.cos(0.42), -y * Math.sin(0.42)],
          rot: [HALF - 0.42, 0, 0],
          lump: 0.006,
        });
      }
      s.add("sole", ball(0.075), { at: [0, R + 0.06, -0.15], lump: 0.012 });
      break;
    case "cap":
      s.add("accent", dome(R + 0.03, 1.25), { rot: [-0.4, 0, 0], lump: 0.005 });
      s.add("accent", ball(0.17), {
        at: [0, 0.2, 0.3],
        rot: [0.22, 0, 0],
        scale: [1.05, 0.14, 1.1],
      });
      s.add("sole", ball(0.026), { at: [0, R + 0.03, -0.13], scale: [1, 0.6, 1] });
      break;
    case "flower":
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        s.add("accent", ball(0.042), {
          on: [0.95, 0.72, R + 0.03],
          at: [Math.cos(angle) * 0.048, Math.sin(angle) * 0.048, 0],
          scale: [1, 1, 0.5],
        });
      }
      s.add("gold", ball(0.032), { on: [0.95, 0.72, R + 0.042] });
      break;
    case "bow":
      s.pair(
        "accent",
        () => ball(0.085),
        (side) => ({
          at: [side * 0.085, R + 0.05, 0.04],
          rot: [0, 0, side * 0.35],
          scale: [1, 0.7, 0.5],
          lump: 0.006,
        }),
      );
      s.add("accent", ball(0.04), { at: [0, R + 0.04, 0.045] });
      break;
    case "hoops":
      s.pair(
        "gold",
        () => coil(0.05, 0.011),
        (side) => ({ at: [side * (R + 0.008), -0.13, -0.01], rot: [0, HALF + side * 0.5, 0] }),
      );
      break;
    case "cat-ears":
      for (const side of [1, -1]) {
        s.add("hair", cone(0.1, 0.19), {
          on: [side * 0.62, 0.95, R + 0.1],
          rot: [HALF, 0, 0],
          scale: [1, 1, 0.7],
          lump: 0.006,
        });
        s.add("blush", cone(0.055, 0.11), {
          on: [side * 0.62, 0.95, R + 0.092],
          at: [0, -0.012, 0.03],
          rot: [HALF, 0, 0],
          scale: [1, 1, 0.5],
        });
      }
      break;
    case "headscarf":
      // A draped sheet with an opening for the face, gathered under the chin.
      s.add(
        "accent",
        new THREE.SphereGeometry(R + 0.034, 30, 18, 0, Math.PI * 2, 0.88, Math.PI - 0.88),
        { rot: [HALF, 0, 0], lump: 0.008 },
      );
      s.add("accent", coil((R + 0.034) * Math.sin(0.88), 0.03), {
        at: [0, 0, (R + 0.034) * Math.cos(0.88)],
        lump: 0.004,
      });
      s.add("accent", ball(0.2), { at: [0, -0.3, -0.02], scale: [1.15, 0.5, 1], lump: 0.012 });
      break;
    case "halo":
      s.add("gold", coil(0.17, 0.022), { at: [0, R + 0.2, -0.02], rot: [HALF - 0.42, 0, 0] });
      break;
    default:
      break;
  }
}

function sculptHead(doc: AvatarDoc) {
  const s = new Sculptor();
  const lids = new Sculptor();
  s.add("skin", ball(R, 2), { lump: 0.007 });
  s.pair(
    "skin",
    () => ball(0.062),
    (side) => ({ at: [side * (R - 0.004), -0.03, -0.01], scale: [0.55, 1, 0.8] }),
  );
  s.add("skin", ball(0.042), { on: [0, -0.1, R + 0.004], scale: [1, 0.92, 1] });

  sculptEyes(s, lids, doc.eyeStyle ?? "round");
  s.pair(
    "hair",
    () => sausage(0.014, 0.07),
    (side) => ({
      on: [side * 0.4, 0.5, R + 0.002],
      rot: [0, 0, HALF - side * 0.14],
    }),
  );
  sculptMouth(s, doc.mouth ?? "smile", doc.facialHair ?? "none");

  switch (doc.cheeks ?? "blush") {
    case "blush":
      s.pair(
        "blush",
        () => ball(0.052),
        (side) => ({ on: [side * 0.78, -0.2, R - 0.004], scale: [1, 0.72, 0.2] }),
      );
      break;
    case "freckles":
      for (const side of [1, -1]) {
        for (const [dx, dy] of [
          [0, 0],
          [0.07, 0.03],
          [-0.06, 0.04],
          [0.02, -0.06],
        ] as const) {
          s.add("mouth", ball(0.008), {
            on: [side * (0.7 + dx), -0.15 + dy, R + 0.001],
            scale: [1, 1, 0.5],
          });
        }
      }
      break;
    default:
      break;
  }

  // A headscarf covers the hair entirely.
  if (doc.accessory !== "headscarf") sculptHair(s, doc.hairStyle);
  sculptFacialHair(s, doc.facialHair ?? "none");
  sculptAccessory(s, doc.accessory);
  return { head: s.finish(), lids: lids.finish() };
}

/** Head centre above the neck joint, and the gentle squash of the skull. */
export const HEAD_CENTRE: V3 = [0, 0.25, 0];
export const HEAD_SQUASH: V3 = [1, 0.94, 0.96];

export function sculpt(doc: AvatarDoc): Sculpture {
  const build = buildOf(doc);
  const { head, lids } = sculptHead(doc);
  return {
    head,
    lids,
    torso: sculptTorso(doc, build),
    arm: sculptArm(doc, build),
    held: sculptHeld(doc.held ?? "none"),
    thigh: sculptThigh(build),
    shin: sculptShin(build),
    foot: sculptFoot(),
  };
}

export function disposeSculpture(sculpture: Sculpture) {
  for (const bone of Object.values(sculpture)) {
    for (const geometry of Object.values(bone)) geometry.dispose();
  }
}
