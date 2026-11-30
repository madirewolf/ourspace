import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Avatar } from "@ourspace/avatar";
import type { PhotoItem, PhotosModule, ProfileDoc } from "@ourspace/core";
import { useApp, type Screen } from "../store";
import { ClothPiece } from "../components/ClothPiece";
import { Prewarm } from "../components/Prewarm";
import { glowTexture } from "../components/glowTexture";
import { merge, place, tiledPlane, tint, type Vec3 } from "../components/geometry";
import { Bunting } from "../components/Bunting";
import { occlusionTexture } from "./roomTextures";
import { useNavigate, useTransitionSettled } from "../navigation";
import { useArtPalette } from "../art/useArtPalette";
import { createRng } from "@ourspace/core";
import {
  collageTexture,
  feltRunnerTexture,
  feltTexture,
  fiberTexture,
  galleryColors,
  mix,
  tornBand,
  tornSheet,
  type GalleryColors,
} from "./paperRoom";
import { Canopy, Curtain, Mobiles, Motes, Scraps } from "./Canopy";
import "./gallery.css";

/**
 * The walkable room: the owner's images framed on facing walls, visited in
 * third person. Quiet, warm, the work is the point — the vert-menthe feeling.
 */

const FRAME = "#4a1f2b";
const MATTE = "#f8f4ea";

const ART_SPACING = 3.3;
const ART_Y = 1.92;
const PIECE_W = 1.86;
const PIECE_H = 1.46;
/** How far from the wall a visitor stands to look at a work. */
const STAND_OFF = 1.05;
const ROOM_W = 7.4;
const WALL_H = 4.2;
const ROOM_FRONT = 3.4;
const WALK_SPEED = 3.1;

/** Stop-motion ease: 0..1 in a handful of held steps, never a smooth glide. */
function stepped(value: number, steps = 6): number {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  const eased = 1 - (1 - t) ** 3;
  return Math.round(eased * steps) / steps;
}

/** Seconds since the room was first shown; the entrance is timed off it. */
type Clock = React.MutableRefObject<number>;

function roomLength(count: number): number {
  return Math.ceil(count / 2) * ART_SPACING + 5.4;
}

function artSlot(index: number): { x: number; z: number; rotY: number } {
  const side = index % 2;
  const z = -1.9 - Math.floor(index / 2) * ART_SPACING - (index % 2) * 0.9;
  return side === 0
    ? { x: -ROOM_W / 2 + 0.05, z, rotY: Math.PI / 2 }
    : { x: ROOM_W / 2 - 0.05, z, rotY: -Math.PI / 2 };
}

/** The image on a cut mat, letterboxed so nothing is cropped. */
async function artTexture(src: string): Promise<THREE.CanvasTexture> {
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
  // The cloth takes the work's own shape: wide works hang wide, tall ones tall.
  const shape = THREE.MathUtils.clamp(img.width / img.height, 0.62, 1.6);
  const imageH = Math.min(PIECE_H - 0.28, (PIECE_W - 0.32) / shape);
  const clothW = imageH * shape + 0.32;
  const clothH = imageH + 0.28;
  const W = Math.round(clothW * 550);
  const H = Math.round(clothH * 550);
  const margin = 80;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.fillStyle = MATTE;
  ctx.fillRect(0, 0, W, H);
  const scale = Math.min((W - margin * 2) / img.width, (H - margin * 2) / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  // The mat's bevelled cut: lit on the top/left, shaded on the bottom/right.
  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(x - 7, y - 7, w + 14, h + 14);
  ctx.fillStyle = "rgba(120, 104, 80, 0.32)";
  ctx.fillRect(x - 7, y + h, w + 14, 7);
  ctx.fillRect(x + w, y - 7, 7, h + 14);
  ctx.drawImage(img, x, y, w, h);
  ctx.strokeStyle = "rgba(42, 37, 29, 0.3)";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  // A breath of shadow from the frame lip onto the mat.
  const lip = ctx.createLinearGradient(0, 0, 0, 40);
  lip.addColorStop(0, "rgba(60, 46, 30, 0.22)");
  lip.addColorStop(1, "rgba(60, 46, 30, 0)");
  ctx.fillStyle = lip;
  ctx.fillRect(0, 0, W, 40);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.userData = { w: clothW, h: clothH };
  return texture;
}

/** The hung size of work `index`, in metres (the full size until it has loaded). */
function clothSize(texture: THREE.Texture | null | undefined): { w: number; h: number } {
  const size = texture?.userData as { w?: number; h?: number } | undefined;
  return { w: size?.w ?? PIECE_W, h: size?.h ?? PIECE_H };
}

/** Drag on the room (finger or mouse) to walk: a joystick with no chrome. */
function useDragWalk(): React.MutableRefObject<{ x: number; z: number }> {
  const walk = useRef({ x: 0, z: 0 });
  useEffect(() => {
    let origin: { x: number; y: number; id: number } | null = null;
    const down = (e: PointerEvent) => {
      if (!(e.target instanceof HTMLCanvasElement)) return;
      origin = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const move = (e: PointerEvent) => {
      if (!origin || e.pointerId !== origin.id) return;
      const dx = (e.clientX - origin.x) / 70;
      const dz = (e.clientY - origin.y) / 70;
      const size = Math.hypot(dx, dz);
      // A small dead zone, so a tap never nudges the avatar.
      if (size < 0.15) walk.current = { x: 0, z: 0 };
      else walk.current = { x: dx / Math.max(1, size), z: dz / Math.max(1, size) };
    };
    const up = (e: PointerEvent) => {
      if (origin && e.pointerId !== origin.id) return;
      origin = null;
      walk.current = { x: 0, z: 0 };
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);
  return walk;
}

function useKeys(): React.MutableRefObject<Set<string>> {
  const keys = useRef(new Set<string>());
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keys.current.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.key.toLowerCase());
    };
    // Keyup never arrives for keys held across a focus loss (Alt-Tab, Win
    // key) — clear everything or the avatar walks forever on refocus.
    const clear = () => keys.current.clear();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") clear();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return keys;
}

/** The module's name and its owner, lettered on the end wall like a show title. */
function TitlePlaque({
  title,
  owner,
  count,
  z,
}: {
  title: string;
  owner: string;
  count: number;
  z: number;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext("2d") as
      (CanvasRenderingContext2D & { letterSpacing?: string }) | null;
    if (ctx) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = FRAME;
      ctx.font = "400 118px 'Bagel Fat One', 'Arial Rounded MT Bold', sans-serif";
      ctx.fillText(title, 512, 150, 960);
      ctx.fillStyle = "rgba(42, 37, 29, 0.5)";
      ctx.fillRect(462, 246, 100, 3);
      ctx.letterSpacing = "9px";
      ctx.font = "800 30px 'Nunito Variable', Nunito, sans-serif";
      ctx.fillStyle = "rgba(42, 37, 29, 0.78)";
      const works = count === 0 ? "nothing hung yet" : `${count} ${count === 1 ? "work" : "works"}`;
      ctx.fillText(`${owner} · ${works}`.toUpperCase(), 512, 300, 960);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [title, owner, count]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={[0, 2.34, z]}>
      <planeGeometry args={[4.6, 1.725]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/**
 * The room shell, as a paper theatre: collage walls, three torn paper hills
 * standing off each wall at different depths, quilted felt underfoot. Each
 * surface family is one merged mesh.
 */
function RoomShell({
  length,
  colors,
  intro,
}: {
  length: number;
  colors: GalleryColors;
  intro: Clock;
}) {
  const surfaces = useMemo(
    () => ({
      collage: collageTexture(colors),
      felt: feltTexture(
        colors.floor,
        mix(colors.floor, colors.felt[2] ?? colors.accent, 0.3),
        mix(colors.floor, colors.deep, 0.4),
      ),
      fiber: fiberTexture(),
      occlusion: occlusionTexture(),
      runner: feltRunnerTexture(colors),
    }),
    [colors],
  );
  useEffect(
    () => () => Object.values(surfaces).forEach((texture) => texture.dispose()),
    [surfaces],
  );

  const geometry = useMemo(() => {
    const span = length + ROOM_FRONT;
    const cz = (ROOM_FRONT - length) / 2;
    const halfW = ROOM_W / 2;
    const back = -length;
    const walls: Array<{
      run: number;
      at: (offset: number, y: number) => Vec3;
      rot: Vec3;
      shown: boolean;
    }> = [
      { run: span, at: (o, y) => [-halfW + o, y, cz], rot: [0, Math.PI / 2, 0], shown: true },
      { run: span, at: (o, y) => [halfW - o, y, cz], rot: [0, -Math.PI / 2, 0], shown: true },
      { run: ROOM_W, at: (o, y) => [0, y, back + o], rot: [0, 0, 0], shown: true },
      // The camera looks in through the front wall, so it stays bare.
      { run: ROOM_W, at: (o, y) => [0, y, ROOM_FRONT - o], rot: [0, Math.PI, 0], shown: false },
    ];
    const paper = merge(
      walls.map((w) => tiledPlane(w.run, WALL_H, 6.3, WALL_H, w.at(0, WALL_H / 2), w.rot)),
    );

    // Paper hills: back to front they get lower, bolder and further off the wall.
    const rng = createRng("ourspace:gallery:hills");
    const felt = colors.felt;
    const tones = [
      mix(colors.paper, felt[2] ?? colors.accent, 0.78),
      mix(colors.paper, felt[1] ?? colors.accent, 0.85),
      mix(colors.paper, felt[0] ?? colors.accent, 0.8),
    ];
    const hills = [0, 1, 2].map((layer) => {
      const base = [0.98, 0.68, 0.4][layer] ?? 0.5;
      const roll = [0.2, 0.19, 0.17][layer] ?? 0.1;
      const off = [0.05, 0.13, 0.22][layer] ?? 0.1;
      const parts: THREE.BufferGeometry[] = [];
      for (const wall of walls) {
        if (!wall.shown) continue;
        const seed = Math.floor(rng() * 1e6);
        // The white torn fiber shows above the colored face.
        parts.push(
          tint(
            place(
              tornBand(wall.run, base, roll, createRng(`hill:${seed}`), 0.035, 0.05),
              wall.at(off - 0.008, 0),
              wall.rot,
            ),
            "#fffdf6",
          ),
          tint(
            place(
              tornBand(wall.run, base, roll, createRng(`hill:${seed}`), 0.02),
              wall.at(off, 0),
              wall.rot,
            ),
            tones[layer] ?? colors.accent,
          ),
        );
      }
      return merge(parts);
    });
    const flat = (run: number, position: Vec3, turn: number) =>
      tiledPlane(run, 0.75, run, 0.75, position, [-Math.PI / 2, 0, turn]);
    const occlusion = merge([
      flat(span, [-halfW + 0.6, 0.006, cz], Math.PI / 2),
      flat(span, [halfW - 0.6, 0.006, cz], -Math.PI / 2),
      flat(ROOM_W, [0, 0.006, back + 0.6], 0),
    ]);
    return {
      paper,
      hills,
      occlusion,
      floor: tiledPlane(ROOM_W, span + 6, 1.85, 1.85, [0, 0, cz + 3], [-Math.PI / 2, 0, 0]),
      runner: tiledPlane(2.2, span - 1.6, 2.2, 4.4, [0, 0.012, cz], [-Math.PI / 2, 0, 0]),
      ceiling: tiledPlane(ROOM_W, span, 6.3, 6.3, [0, WALL_H, cz], [Math.PI / 2, 0, 0]),
    };
  }, [length, colors]);
  useEffect(
    () => () =>
      Object.values(geometry).forEach((value) =>
        Array.isArray(value) ? value.forEach((part) => part.dispose()) : value.dispose(),
      ),
    [geometry],
  );

  // The hills breathe: each layer shifts a notch now and then, never smoothly.
  const layers = useRef<(THREE.Mesh | null)[]>([]);
  const tick = useRef(-1);
  useFrame(({ clock }) => {
    const rising = intro.current < 2;
    const now = Math.floor(clock.elapsedTime * (rising ? 12 : 6));
    if (now === tick.current) return;
    tick.current = now;
    // Now and then the whole wall collage jumps a hair for one frame and settles back.
    const jolt = !rising && now % 71 === 0;
    surfaces.collage.offset.set(jolt ? 0.006 : 0, jolt ? -0.004 : 0);
    layers.current.forEach((mesh, index) => {
      if (!mesh) return;
      const beat = rising ? now / 2 : now;
      const slow = Math.round(Math.sin(beat * 0.11 + index * 2.1) * 2) / 2;
      // Every so often a layer slips for a single frame, like a bad splice.
      const slip = !rising && (now + index * 17) % 53 === 0 ? 0.035 : 0;
      // On the way in, each hill is pushed up from under the floor, back one first.
      const up = stepped((intro.current - 0.1 - index * 0.22) / 0.7, 5);
      mesh.position.y = slow * 0.028 + slip - (1 - up) * 1.35;
    });
  });

  return (
    <group>
      <mesh geometry={geometry.paper}>
        <meshStandardMaterial map={surfaces.collage} roughness={1} />
      </mesh>
      {geometry.hills.map((hill, index) => (
        <mesh
          key={index}
          geometry={hill}
          ref={(mesh) => {
            layers.current[index] = mesh;
          }}
        >
          <meshStandardMaterial vertexColors map={surfaces.fiber} roughness={1} />
        </mesh>
      ))}
      <mesh geometry={geometry.floor}>
        <meshStandardMaterial map={surfaces.felt} roughness={1} />
      </mesh>
      <mesh geometry={geometry.runner}>
        <meshStandardMaterial map={surfaces.runner} roughness={1} alphaTest={0.5} />
      </mesh>
      <mesh geometry={geometry.ceiling}>
        <meshBasicMaterial color={colors.ceiling} />
      </mesh>
      <mesh geometry={geometry.occlusion} renderOrder={1}>
        <meshBasicMaterial
          color={colors.deep}
          map={surfaces.occlusion}
          transparent
          opacity={0.16}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/** A paper cut plant: flat card leaves fanned out of a clay pot. */
function Plant({
  position,
  seed,
  colors,
}: {
  position: Vec3;
  seed: number;
  colors: GalleryColors;
}) {
  const geometry = useMemo(() => {
    const rng = createRng(`ourspace:gallery:plant:${seed}`);
    const pot = merge([
      place(new THREE.CylinderGeometry(0.27, 0.2, 0.5, 12), [0, 0.25, 0]),
      place(new THREE.TorusGeometry(0.28, 0.045, 6, 14), [0, 0.5, 0], [Math.PI / 2, 0, 0]),
    ]);
    const leaf = () => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.quadraticCurveTo(0.24, 0.5, 0, 1.25);
      shape.quadraticCurveTo(-0.24, 0.5, 0, 0);
      return new THREE.ShapeGeometry(shape, 6);
    };
    const leaves: THREE.BufferGeometry[] = [];
    const greens = ["#6fbf9a", "#8fd6b4", "#4f9f84"];
    for (let index = 0; index < 9; index++) {
      const turn = (index / 9) * Math.PI * 2 + rng();
      const lean = 0.25 + rng() * 0.55;
      const scale = 0.75 + rng() * 0.55;
      const blade = leaf();
      blade.scale(scale, scale, scale);
      const matrix = new THREE.Matrix4().makeRotationY(turn);
      leaves.push(
        tint(place(blade, [0, 0.5, 0], [lean, 0, 0], matrix), greens[index % 3] ?? "#6fbf9a"),
      );
    }
    return { pot, leaves: merge(leaves) };
  }, [seed]);
  useEffect(() => () => Object.values(geometry).forEach((value) => value.dispose()), [geometry]);
  return (
    <group position={position}>
      <mesh geometry={geometry.pot}>
        <meshStandardMaterial color={colors.felt[3] ?? "#ff9f6b"} roughness={1} />
      </mesh>
      <mesh geometry={geometry.leaves}>
        <meshStandardMaterial vertexColors roughness={1} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Small cream wall labels — every caption in one atlas texture, one draw. */
function labelAtlas(items: PhotoItem[]): THREE.CanvasTexture {
  const cellW = 512;
  const cellH = 256;
  const rows = Math.max(1, Math.ceil(items.length / 2));
  const canvas = document.createElement("canvas");
  canvas.width = cellW * 2;
  canvas.height = cellH * rows;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    items.forEach((item, index) => {
      const x = (index % 2) * cellW;
      const y = Math.floor(index / 2) * cellH;
      ctx.fillStyle = "#f6f1e6";
      ctx.fillRect(x, y, cellW, cellH);
      ctx.fillStyle = "rgba(42, 37, 29, 0.14)";
      ctx.fillRect(x, y + cellH - 8, cellW, 8);
      ctx.fillStyle = FRAME;
      ctx.textBaseline = "top";
      ctx.font = "800 26px 'Nunito Variable', Nunito, sans-serif";
      ctx.fillText(`No. ${String(index + 1).padStart(2, "0")}`, x + 34, y + 30);
      ctx.font = "400 40px 'Gochi Hand', cursive";
      const caption = item.caption?.trim() || `Untitled ${index + 1}`;
      const lines: string[] = [];
      let line = "";
      for (const word of caption.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > cellW - 68) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      if (line) lines.push(line);
      lines
        .slice(0, 3)
        .forEach((text, row) => ctx.fillText(text, x + 34, y + 80 + row * 48, cellW - 68));
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Where a visitor stands to take in work `index`: off the wall, a step to the side. */
function viewSpot(index: number): { x: number; z: number; face: number } {
  const slot = artSlot(index);
  const side = Math.sign(slot.x);
  return {
    x: slot.x - side * STAND_OFF,
    z: slot.z + 1.6,
    // Turned to look straight at the work from where they stand.
    face: Math.atan2(side * STAND_OFF, -1.6),
  };
}

/**
 * Every hung work: a cloth print on a clay rod, backed by two torn sheets of
 * colored paper, with a taped paper label beside it. Merged per material.
 */
function Hang({
  items,
  textures,
  colors,
  near,
  intro,
  onPick,
}: {
  items: PhotoItem[];
  textures: (THREE.CanvasTexture | null)[];
  colors: GalleryColors;
  near: number | null;
  intro: Clock;
  onPick: (index: number) => void;
}) {
  // Each cloth unrolls from its rod as the room opens, nearest work first.
  const [hovered, setHovered] = useState<number | null>(null);
  const rolls = useRef<(THREE.Group | null)[]>([]);
  const unrolled = useRef(false);
  useFrame(() => {
    if (unrolled.current) return;
    let done = true;
    rolls.current.forEach((group, index) => {
      if (!group) return;
      const open = Math.max(0.04, stepped((intro.current - 0.55 - index * 0.14) / 0.55, 5));
      if (open < 1) done = false;
      const { h } = clothSize(textures[index]);
      group.scale.y = open;
      group.position.y = (PIECE_H - h) / 2 + (h / 2) * (1 - open);
    });
    unrolled.current = done && intro.current > 0.6;
  });
  // Same material program as a loaded work, so swapping in the image never recompiles.
  const placeholder = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = MATTE;
      ctx.fillRect(0, 0, 4, 4);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);
  const fiber = useMemo(() => fiberTexture(), []);
  const shadow = useMemo(() => glowTexture(), []);
  const labels = useMemo(() => labelAtlas(items), [items]);
  useEffect(() => () => placeholder.dispose(), [placeholder]);
  useEffect(() => () => fiber.dispose(), [fiber]);
  useEffect(() => () => labels.dispose(), [labels]);

  const geometry = useMemo(() => {
    if (items.length === 0) return null;
    const knobs: THREE.BufferGeometry[] = [];
    const rods: THREE.BufferGeometry[] = [];
    const sheets: THREE.BufferGeometry[] = [];
    const shades: THREE.BufferGeometry[] = [];
    const cards: THREE.BufferGeometry[] = [];
    const tape: THREE.BufferGeometry[] = [];
    const rows = Math.max(1, Math.ceil(items.length / 2));
    const rng = createRng("ourspace:gallery:hang");
    items.forEach((_, index) => {
      const slot = artSlot(index);
      const parent = new THREE.Matrix4()
        .makeRotationY(slot.rotY)
        .setPosition(slot.x, ART_Y, slot.z);
      const { w: pw, h: ph } = clothSize(textures[index]);
      // Every rod sits at the same height; shorter works simply end higher.
      const top = PIECE_H / 2 + 0.03;
      const cy = (PIECE_H - ph) / 2;
      // Two clay knobs on the wall carry a rod; the work hangs from it as cloth.
      for (const side of [-1, 1]) {
        knobs.push(
          place(
            new THREE.SphereGeometry(0.085, 12, 9),
            [side * (pw / 2 + 0.12), top, 0.08],
            [0, 0, 0],
            parent,
          ),
        );
      }
      rods.push(
        place(
          new THREE.CylinderGeometry(0.032, 0.032, pw + 0.24, 8),
          [0, top, 0.08],
          [0, 0, Math.PI / 2],
          parent,
        ),
      );
      // Behind the cloth: a wide sheet in one felt color, a smaller one in
      // another, both torn by hand and pasted a little crooked.
      const first = colors.felt[index % colors.felt.length] ?? colors.accent;
      const second = colors.felt[(index + 2) % colors.felt.length] ?? colors.accent;
      const lean = (rng() - 0.5) * 0.12;
      const drift: Vec3 = [(rng() - 0.5) * 0.3, -0.12 + (rng() - 0.5) * 0.16, 0];
      const big = (extra: number, z: number, color: string) =>
        tint(
          place(
            tornSheet(pw + 0.75 + extra, ph + 0.7 + extra, createRng(`big:${index}`), 0.04),
            [drift[0], drift[1] + cy, z],
            [0, 0, lean],
            parent,
          ),
          color,
        );
      const small = (extra: number, z: number, color: string) =>
        tint(
          place(
            tornSheet(pw * 0.7 + extra, ph * 0.62 + extra, createRng(`small:${index}`), 0.035),
            [-drift[0] * 1.6 + (index % 2 ? 0.55 : -0.55), cy - ph * 0.42, z],
            [0, 0, -lean * 2.2],
            parent,
          ),
          color,
        );
      sheets.push(
        big(0.07, -0.04, "#fffdf6"),
        big(0, -0.036, mix(colors.paper, first, 0.55)),
        small(0.06, -0.03, "#fffdf6"),
        small(0, -0.026, mix(colors.paper, second, 0.8)),
      );
      shades.push(
        place(
          new THREE.PlaneGeometry(pw + 1.9, ph + 1.8),
          [drift[0], drift[1] + cy - 0.12, -0.045],
          [0, 0, lean],
          parent,
        ),
      );
      const card = new THREE.PlaneGeometry(0.5, 0.25);
      const uv = card.getAttribute("uv");
      const u0 = (index % 2) * 0.5;
      const v0 = 1 - (Math.floor(index / 2) + 1) / rows;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, u0 + uv.getX(i) * 0.5, v0 + uv.getY(i) / rows);
      }
      const cardX = pw / 2 + 0.52;
      const cardTurn = (rng() - 0.5) * 0.16;
      cards.push(place(card, [cardX, cy - 0.3, -0.018], [0, 0, cardTurn], parent));
      tape.push(
        place(
          new THREE.PlaneGeometry(0.2, 0.065),
          [cardX, cy - 0.3 + 0.125, -0.014],
          [0, 0, cardTurn + 0.2],
          parent,
        ),
      );
    });
    return {
      knobs: merge(knobs),
      rods: merge(rods),
      sheets: merge(sheets),
      shades: merge(shades),
      cards: merge(cards),
      tape: merge(tape),
    };
  }, [items, colors, textures]);
  useEffect(
    () => () => {
      if (geometry) Object.values(geometry).forEach((value) => value.dispose());
    },
    [geometry],
  );

  return (
    <group>
      {geometry && (
        <>
          <mesh geometry={geometry.shades} renderOrder={1}>
            <meshBasicMaterial
              color={colors.deep}
              map={shadow}
              transparent
              opacity={0.3}
              depthWrite={false}
            />
          </mesh>
          <mesh geometry={geometry.sheets}>
            <meshStandardMaterial vertexColors map={fiber} roughness={1} />
          </mesh>
          <mesh geometry={geometry.knobs}>
            <meshStandardMaterial color={colors.felt[1] ?? "#7fd1b9"} roughness={1} />
          </mesh>
          <mesh geometry={geometry.rods}>
            <meshStandardMaterial color={colors.felt[3] ?? "#ff9f6b"} roughness={1} />
          </mesh>
          <mesh geometry={geometry.cards}>
            <meshBasicMaterial map={labels} toneMapped={false} />
          </mesh>
          <mesh geometry={geometry.tape}>
            <meshBasicMaterial
              color={colors.felt[0] ?? colors.accent}
              transparent
              opacity={0.75}
              toneMapped={false}
            />
          </mesh>
        </>
      )}
      {items.map((item, index) => {
        const slot = artSlot(index);
        return (
          <group
            key={item.id}
            position={[slot.x, ART_Y, slot.z]}
            rotation={[0, slot.rotY, 0]}
            onClick={(event) => {
              event.stopPropagation();
              onPick(index);
            }}
            onPointerOver={() => {
              document.body.style.cursor = "pointer";
              setHovered(index);
            }}
            onPointerOut={() => {
              document.body.style.cursor = "";
              setHovered((current) => (current === index ? null : current));
            }}
          >
            <group
              position={[0, 0, 0.03]}
              ref={(group) => {
                rolls.current[index] = group;
              }}
            >
              {/* The work you stand by stirs, as if it felt you come close. */}
              <ClothPiece
                w={clothSize(textures[index]).w}
                h={clothSize(textures[index]).h}
                texture={textures[index] ?? placeholder}
                phase={index * 1.7}
                sway={hovered === index ? 2.2 : near === index ? 1.5 : 0.6}
              />
            </group>
          </group>
        );
      })}
    </group>
  );
}

interface SceneProps {
  items: PhotoItem[];
  textures: (THREE.CanvasTexture | null)[];
  title: string;
  owner: string;
  colors: GalleryColors;
  held: number | null;
  /** Bumped by the page to send the visitor to a work (prev / next). */
  goTo: { index: number; stamp: number } | null;
  /** True once the first frame is on screen: the entrance starts here. */
  shown: boolean;
  onNear: (index: number | null) => void;
  onHold: (index: number) => void;
}

const START_Z = 1.6;

function Scene({
  items,
  textures,
  title,
  owner,
  colors,
  held,
  goTo,
  shown,
  onNear,
  onHold,
}: SceneProps) {
  const profile = useApp((s) => s.profile);
  const camera = useThree((s) => s.camera);
  const keys = useKeys();
  const drag = useDragWalk();
  const player = useRef<THREE.Group>(null);
  const heading = useRef(Math.PI);
  const nearRef = useRef<number | null>(null);
  const [nearState, setNearState] = useState<number | null>(null);
  const desired = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(0, 1.3, START_Z - 0.6), []);
  const lookWanted = useMemo(() => new THREE.Vector3(), []);
  const shadow = useMemo(() => glowTexture(), []);
  const [moving, setMoving] = useState(false);
  /** Where a tap sent the visitor, and the work to hold up on arrival. */
  const target = useRef<{ x: number; z: number; face?: number; hold?: number } | null>(null);
  const stillFor = useRef(0);
  const heldRef = useRef(held);
  const movingRef = useRef(false);
  const intro = useRef(
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 9
      : 0,
  );
  useEffect(() => {
    heldRef.current = held;
  }, [held]);

  const length = roomLength(items.length);
  const canopy = useMemo(
    () => colors.felt.map((color, index) => mix(colors.paper, color, index % 2 ? 0.45 : 0.7)),
    [colors],
  );

  // Start exactly where the follow camera settles, so the first frame never snaps.
  useLayoutEffect(() => {
    camera.position.set(0, 2.75, START_Z + 5.0);
    camera.lookAt(0, 1.3, START_Z - 0.6);
  }, [camera]);

  useEffect(() => {
    if (!goTo) return;
    const spot = viewSpot(goTo.index);
    target.current = { ...spot };
  }, [goTo]);

  const pick = useCallback(
    (index: number) => {
      // Already standing by it: hold it up. Otherwise walk over first.
      if (nearRef.current === index && !target.current) onHold(index);
      else target.current = { ...viewSpot(index), hold: index };
    },
    [onHold],
  );

  useFrame((state, delta) => {
    const k = keys.current;
    const dt = Math.min(delta, 0.1);
    if (shown) intro.current += dt;
    let vx = 0;
    let vz = 0;
    if (heldRef.current === null) {
      if (k.has("w") || k.has("arrowup")) vz -= 1;
      if (k.has("s") || k.has("arrowdown")) vz += 1;
      if (k.has("a") || k.has("arrowleft")) vx -= 1;
      if (k.has("d") || k.has("arrowright")) vx += 1;
      if (vx === 0 && vz === 0) {
        vx = drag.current.x;
        vz = drag.current.z;
      }
    }
    const group = player.current;
    if (!group) return;

    if (vx !== 0 || vz !== 0) target.current = null;
    else if (target.current) {
      const dx = target.current.x - group.position.x;
      const dz = target.current.z - group.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.09) {
        const done = target.current;
        target.current = null;
        if (done.face !== undefined) {
          heading.current = done.face;
          group.rotation.y = done.face;
        }
        if (done.hold !== undefined) onHold(done.hold);
      } else {
        vx = dx / distance;
        vz = dz / distance;
      }
    }
    const isMoving = vx !== 0 || vz !== 0;
    if (isMoving !== moving) setMoving(isMoving);
    movingRef.current = isMoving;
    stillFor.current = isMoving ? 0 : stillFor.current + dt;

    if (isMoving) {
      const inv = 1 / Math.hypot(vx, vz);
      const stride = target.current
        ? Math.min(
            WALK_SPEED * dt,
            Math.hypot(target.current.x - group.position.x, target.current.z - group.position.z),
          )
        : WALK_SPEED * dt;
      group.position.x += vx * inv * stride;
      group.position.z += vz * inv * stride;
      group.position.x = THREE.MathUtils.clamp(
        group.position.x,
        -ROOM_W / 2 + 0.95,
        ROOM_W / 2 - 0.95,
      );
      group.position.z = THREE.MathUtils.clamp(group.position.z, -length + 1.4, 2.6);
      // The two plants in the far corners are solid: slide round them.
      for (const side of [-1, 1]) {
        const px = side * (ROOM_W / 2 - 1.0);
        const pz = -length + 1.0;
        const away = Math.hypot(group.position.x - px, group.position.z - pz);
        if (away < 0.85 && away > 0.001) {
          group.position.x = px + ((group.position.x - px) / away) * 0.85;
          group.position.z = pz + ((group.position.z - pz) / away) * 0.85;
        }
      }

      const wanted = Math.atan2(vx, vz);
      let diff = wanted - heading.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      heading.current += diff * Math.min(1, dt * 12);
      group.rotation.y = heading.current;
    }

    // Nearest artwork within reach → caption overlay.
    let nearest: number | null = null;
    let best = 4.0;
    for (let i = 0; i < items.length; i++) {
      const slot = artSlot(i);
      const d = Math.hypot(slot.x - group.position.x, slot.z - group.position.z);
      // Only a work you are roughly level with counts, never one seen edge-on.
      if (Math.abs(slot.z - group.position.z) > 2.1) continue;
      if (d < best) {
        best = d;
        nearest = i;
      }
    }
    if (nearest !== nearRef.current) {
      nearRef.current = nearest;
      setNearState(nearest);
      onNear(nearest);
    }

    // Camera: trails behind while walking; once the visitor stops by a work it
    // swings round to face that work square on.
    const cam = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / state.size.height;
    const tall = aspect < 0.8;
    const wantedFov = tall ? 60 : 48;
    if (cam.fov !== wantedFov) {
      cam.fov = wantedFov;
      cam.updateProjectionMatrix();
    }
    const facing = nearest !== null && !target.current && stillFor.current > 0.4;
    if (facing && nearest !== null) {
      const slot = artSlot(nearest);
      const side = Math.sign(slot.x);
      const half = Math.tan(THREE.MathUtils.degToRad(wantedFov / 2));
      const fit = Math.max(
        (PIECE_H + 1.1) / 2 / half,
        (PIECE_W + (tall ? 0.5 : 1.7)) / 2 / (half * aspect),
      );
      // On a wide screen the camera stands back a little further and a step to
      // the side, so the visitor is in the picture too, looking at the work.
      const wide = aspect > 1.3;
      const back = Math.min(fit * (wide ? 1.32 : 1), ROOM_W - 0.6);
      desired.set(slot.x - side * back, ART_Y + 0.05, slot.z + (wide ? 0.6 : 0));
      lookWanted.set(slot.x, ART_Y - 0.08, slot.z + (wide ? 0.4 : 0));
    } else {
      desired.set(
        group.position.x * 0.72,
        group.position.y + (tall ? 3.0 : 2.75),
        group.position.z + (tall ? 5.8 : 5.0),
      );
      lookWanted.set(group.position.x, group.position.y + 1.3, group.position.z - 0.6);
    }
    const ease = 1 - Math.exp(-(facing ? 3.2 : 5) * dt);
    cam.position.lerp(desired, ease);
    look.lerp(lookWanted, ease);
    cam.lookAt(look);
    // Never look out from inside the visitor: step them out of shot if the
    // camera has ended up on top of them.
    group.visible =
      Math.hypot(cam.position.x - group.position.x, cam.position.z - group.position.z) > 1.0;
  });

  return (
    <>
      <color attach="background" args={[colors.haze]} />
      <fog attach="fog" args={[colors.haze, 14, 40]} />
      <hemisphereLight args={["#fff6e8", "#f3c9b8", 1.75]} />
      <directionalLight position={[5, 9, 3]} intensity={0.85} color="#fff0da" />
      <directionalLight position={[-5, 9, 3]} intensity={0.85} color="#fff0da" />
      <directionalLight position={[0, 3, 8]} intensity={0.3} color="#dfe6ff" />

      <RoomShell length={length} colors={colors} intro={intro} />
      <Canopy
        length={length}
        front={ROOM_FRONT + 3.6}
        width={ROOM_W}
        top={WALL_H}
        colors={canopy}
      />
      <Mobiles
        length={length}
        top={WALL_H - 0.5}
        colors={colors.felt}
        intro={intro}
        visitor={player}
      />
      <Scraps visitor={player} moving={movingRef} colors={colors.felt} />
      <Motes length={length} colors={colors.felt} />
      <Curtain
        z={ROOM_FRONT + 0.1}
        height={WALL_H + 0.1}
        color={mix(colors.felt[0] ?? colors.accent, colors.deep, 0.22)}
        trim={colors.felt[1] ?? colors.accent}
        intro={intro}
      />
      <TitleSheet colors={colors} z={-length + 0.26} />
      <TitlePlaque title={title} owner={owner} count={items.length} z={-length + 0.3} />
      <group position={[0, WALL_H - 0.38, -length + 0.34]}>
        <Bunting length={ROOM_W - 1.0} count={13} sag={0.3} />
      </group>
      <Plant position={[-ROOM_W / 2 + 1.0, 0, -length + 1.0]} seed={1} colors={colors} />
      <Plant position={[ROOM_W / 2 - 1.0, 0, -length + 1.0]} seed={2} colors={colors} />
      <Hang
        items={items}
        textures={textures}
        colors={colors}
        near={nearState}
        intro={intro}
        onPick={pick}
      />

      {/* Tap or click the felt to walk there. */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.001, (ROOM_FRONT - length) / 2]}
        onClick={(event) => {
          if (heldRef.current !== null) return;
          target.current = {
            x: THREE.MathUtils.clamp(event.point.x, -ROOM_W / 2 + 0.95, ROOM_W / 2 - 0.95),
            z: THREE.MathUtils.clamp(event.point.z, -length + 1.4, 2.6),
          };
        }}
      >
        <planeGeometry args={[ROOM_W, length + ROOM_FRONT]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* the visitor */}
      {profile && (
        <group ref={player} position={[0, 0, START_Z]} rotation={[0, Math.PI, 0]}>
          <Avatar doc={profile.avatar} moving={moving} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} renderOrder={1}>
            <planeGeometry args={[1.25, 1.25]} />
            <meshBasicMaterial
              color={colors.deep}
              map={shadow}
              transparent
              opacity={0.45}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}
    </>
  );
}

/** Two torn sheets behind the show title, so it reads as pasted up, not printed on. */
function TitleSheet({ colors, z }: { colors: GalleryColors; z: number }) {
  const fiber = useMemo(() => fiberTexture(), []);
  const geometry = useMemo(() => {
    const sheet = (w: number, h: number, seed: string, at: Vec3, turn: number, color: string) =>
      tint(place(tornSheet(w, h, createRng(seed), 0.045), at, [0, 0, turn]), color);
    return merge([
      sheet(5.5, 2.25, "title:a", [0.12, 2.28, 0], 0.035, "#fffdf6"),
      sheet(
        5.4,
        2.15,
        "title:a",
        [0.12, 2.28, 0.004],
        0.035,
        mix(colors.paper, colors.felt[2] ?? colors.accent, 0.5),
      ),
      sheet(4.95, 1.85, "title:b", [-0.05, 2.34, 0.012], -0.02, "#fffdf6"),
      sheet(4.85, 1.75, "title:b", [-0.05, 2.34, 0.016], -0.02, "#fff8ec"),
    ]);
  }, [colors]);
  useEffect(() => () => fiber.dispose(), [fiber]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={[0, 0, z]}>
      <meshStandardMaterial vertexColors map={fiber} roughness={1} />
    </mesh>
  );
}

export function GalleryPage({
  moduleId,
  profileOverride,
  returnScreen,
}: {
  moduleId: string;
  profileOverride?: ProfileDoc;
  returnScreen?: Screen;
}) {
  const localProfile = useApp((s) => s.profile);
  const setScreen = useNavigate();
  const settled = useTransitionSettled();
  const profile = profileOverride ?? localProfile;
  const goBack = useCallback(
    () => setScreen(returnScreen ?? { name: "profile" }),
    [returnScreen, setScreen],
  );
  const module = profile?.modules.find(
    (m): m is PhotosModule => m.id === moduleId && m.kind === "photos",
  );
  const palette = useArtPalette(profile ?? null);
  const colors = useMemo(() => galleryColors(palette), [palette]);

  const items = useMemo(() => module?.items.slice(0, 16) ?? [], [module]);
  // null until every image is decoded and matted, so the room opens complete.
  const [textures, setTextures] = useState<(THREE.CanvasTexture | null)[] | null>(null);
  // `warm`: shaders compiled, frames running. `shown`: first frame drawn, fade in.
  const [warm, setWarm] = useState(false);
  const [shown, setShownFrame] = useState(false);
  const handleWarm = useCallback(() => setWarm(true), []);
  const handleShown = useCallback(() => setShownFrame(true), []);
  const [near, setNear] = useState<number | null>(null);
  // The label keeps its last text while it fades out.
  const [labelled, setLabelled] = useState(0);
  const handleNear = useCallback((index: number | null) => {
    setNear(index);
    if (index !== null) setLabelled(index);
  }, []);
  // The work held up close, off the wall.
  const [held, setHeld] = useState<number | null>(null);
  const [goTo, setGoTo] = useState<{ index: number; stamp: number } | null>(null);
  const hold = useCallback((index: number) => setHeld(index), []);
  const step = useCallback(
    (by: number) => {
      setHeld((current) => {
        if (current === null || items.length === 0) return current;
        const next = (current + by + items.length) % items.length;
        setGoTo({ index: next, stamp: Date.now() });
        return next;
      });
    },
    [items.length],
  );
  // The tour: walk the visitor to the next (or first) work.
  const tour = useCallback(
    (by: number) => {
      if (items.length === 0) return;
      const next = near === null ? 0 : (near + by + items.length) % items.length;
      setGoTo({ index: next, stamp: Date.now() });
    },
    [items.length, near],
  );
  const touch = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
    [],
  );

  useEffect(() => {
    let cancelled = false;
    let loaded: (THREE.CanvasTexture | null)[] = [];
    Promise.all(items.map((item) => artTexture(item.src).catch(() => null))).then((result) => {
      loaded = result;
      if (cancelled) result.forEach((t) => t?.dispose());
      else setTextures(result);
    });
    return () => {
      cancelled = true;
      loaded.forEach((t) => t?.dispose());
      setTextures(null);
    };
  }, [items]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (held !== null) setHeld(null);
        else goBack();
      } else if (held !== null) {
        if (e.key === "ArrowRight") step(1);
        else if (e.key === "ArrowLeft") step(-1);
        else if (e.key === "Enter" || e.key === " ") setHeld(null);
      } else if ((e.key === "Enter" || e.key === " ") && near !== null) {
        if (document.activeElement instanceof HTMLButtonElement) return;
        e.preventDefault();
        setHeld(near);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goBack, held, near, step]);
  useEffect(
    () => () => {
      document.body.style.cursor = "";
    },
    [],
  );

  const missing = !profile || !module;
  useEffect(() => {
    if (missing) goBack();
  }, [goBack, missing]);
  if (missing) return null;

  const caption = items[labelled]?.caption?.trim() || `Untitled ${labelled + 1}`;
  const total = module.items.length;
  const pad = (n: number) => String(n).padStart(2, "0");
  const heldItem = held !== null ? items[held] : undefined;

  return (
    <div
      className={`gallery paper-gallery${shown ? " warm" : ""}`}
      style={
        {
          "--gallery-haze": colors.haze,
          "--gallery-accent": colors.accent,
          "--gallery-deep": colors.deep,
          "--gallery-felt-a": colors.felt[0],
          "--gallery-felt-b": colors.felt[1],
          "--gallery-felt-c": colors.felt[2],
        } as React.CSSProperties
      }
    >
      {settled && (
        <Canvas
          className="room-canvas"
          role="img"
          aria-label={`${module.title}: a walk-in room with ${items.length} ${items.length === 1 ? "work" : "works"} by ${profile.name}. Use the tour buttons to move between works.`}
          frameloop={warm ? "always" : "never"}
          camera={{ fov: 48, position: [0, 2.75, START_Z + 5.0] }}
          dpr={[1, 1.75]}
        >
          <Scene
            items={items}
            textures={textures ?? []}
            title={module.title}
            owner={profile.name}
            colors={colors}
            held={held}
            goTo={goTo}
            shown={shown}
            onNear={handleNear}
            onHold={hold}
          />
          {textures && <Prewarm onReady={handleWarm} onShown={handleShown} />}
        </Canvas>
      )}
      <div className="room-loading" aria-hidden={shown}>
        hanging the work…
      </div>
      <div className="gallery-ui">
        <button type="button" className="btn small gallery-back" onClick={goBack}>
          ← Back to page
        </button>
        <div className="gallery-hint">
          {touch
            ? "tap or drag to walk · tap a work to hold it"
            : "walk with arrow keys, a click or a drag · click a work to hold it"}
          {total > items.length ? ` · showing first ${items.length} of ${total}` : ""}
        </div>
        <div
          className={`gallery-caption tour${shown && held === null ? " visible" : ""}`}
          aria-live="polite"
        >
          {near !== null && items.length > 1 && (
            <button
              type="button"
              className="gallery-tour-step"
              aria-label="Walk to the previous work"
              onClick={() => tour(-1)}
            >
              ←
            </button>
          )}
          {near !== null ? (
            <div className="gallery-caption-text">
              <span className="gallery-caption-index">
                No. {pad(labelled + 1)} <span aria-hidden="true">/</span> {pad(items.length)}
              </span>
              <span className="gallery-caption-title">{caption}</span>
              <span className="gallery-caption-owner">{profile.name}</span>
            </div>
          ) : (
            <div className="gallery-caption-text">
              <span className="gallery-caption-index">
                {items.length === 0
                  ? `Nothing hung here yet · ${profile.name}`
                  : `${items.length} ${items.length === 1 ? "work" : "works"} by ${profile.name}`}
              </span>
              <span className="gallery-caption-title">{module.title}</span>
            </div>
          )}
          {items.length > 0 && (near === null || items.length > 1) && (
            <button
              type="button"
              className={`gallery-tour-step${near === null ? " start" : ""}`}
              aria-label={near === null ? "Walk to the first work" : "Walk to the next work"}
              onClick={() => tour(1)}
            >
              {near === null ? "Take the tour →" : "→"}
            </button>
          )}
        </div>
      </div>
      {heldItem && held !== null && (
        <div
          className="gallery-held"
          role="dialog"
          aria-modal="true"
          aria-label={heldItem.caption?.trim() || `Untitled ${held + 1}`}
          onClick={() => setHeld(null)}
        >
          <figure
            key={heldItem.id}
            className="gallery-held-sheet"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="gallery-held-tape" aria-hidden="true" />
            <img src={heldItem.src} alt={heldItem.caption?.trim() || `Untitled ${held + 1}`} />
            <figcaption>
              <span className="gallery-held-index">
                No. {pad(held + 1)} / {pad(items.length)}
              </span>
              <span className="gallery-held-title">
                {heldItem.caption?.trim() || `Untitled ${held + 1}`}
              </span>
              <span className="gallery-held-owner">{profile.name}</span>
            </figcaption>
          </figure>
          <div className="gallery-held-actions" onClick={(event) => event.stopPropagation()}>
            {items.length > 1 && (
              <button type="button" className="btn small" onClick={() => step(-1)}>
                ← Previous
              </button>
            )}
            <button type="button" className="btn small" onClick={() => setHeld(null)} autoFocus>
              Put it back
            </button>
            {items.length > 1 && (
              <button type="button" className="btn small" onClick={() => step(1)}>
                Next →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
