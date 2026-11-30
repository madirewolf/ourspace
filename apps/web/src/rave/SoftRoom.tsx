import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { Avatar } from "@ourspace/avatar";
import { createRng, type MusicModule, type ProfileDoc } from "@ourspace/core";
import { distinct, type RoomPalette } from "../art/palette";
import { paletteSources } from "../art/useArtPalette";
import { Bunting } from "../components/Bunting";
import { ClothPiece } from "../components/ClothPiece";
import { glowTexture } from "../components/glowTexture";
import {
  atlasPlane,
  box,
  merge,
  place,
  tiledPlane,
  tint,
  unindexed,
  type Vec3,
} from "../components/geometry";
import { curtainTexture, posterAtlas, recordTexture } from "./raveTextures";
import {
  bannerTexture,
  boothTexture,
  coneTexture,
  feltTexture,
  feltTone,
  linenTexture,
  mix,
  patchworkTexture,
  skirtTexture,
  tulleTexture,
} from "./softTextures";
import { BANDS, hear, hearing, pluck } from "./sound";

/**
 * The sound room, made by hand: quilted felt walls in the person's own colors,
 * a loom on the back wall that weaves the music in felt blocks, a cardboard
 * booth, clay speakers with felt cones, paper lamps, and a patchwork floor
 * you can play like a xylophone. Everything moves in stop-motion steps.
 */
export const HALF_W = 7.5;
export const BACK_Z = -4.2;
export const FRONT_Z = 7.6;
export const CEIL = 5.6;
const DEPTH = FRONT_Z - BACK_Z;
const MID_Z = (FRONT_Z + BACK_Z) / 2;
const STAGE_H = 0.45;
const STAGE_FRONT = -1.5;
const STAGE_HALF_W = 4.2;
const CONSOLE_Z = -2.3;
const CONSOLE_TOP = 1.25;
const DJ_Z = -3.12;
const LOOM_W = 6.4;
const LOOM_H = 2.9;
const LOOM_Y = 2.8;
const RAIL_Z = -0.55;
const RAIL_Y = 5.25;
const BALL: Vec3 = [1.7, 4.3, 0.9];
const BALL_RADIUS = 0.36;

const CREAM = "#fbf1e2";
const INK = "#4a1f2b";
const FALLBACK_FELT = ["#ff5c8a", "#ffd36e", "#7fd6b8", "#b79cf5", "#ff8a5c"];

interface Look {
  /** Five felt colors, the person's own first. */
  felt: string[];
  /** Quiet wall patches. */
  patches: string[];
  floor: string;
  stage: string;
  cabinet: string;
  wood: string;
  clay: string;
  clayDark: string;
  light: string;
}

function lookOf(palette: RoomPalette): Look {
  const own = [palette.accent, ...palette.swatches].map((color) => feltTone(color));
  const felt = distinct([...own, ...FALLBACK_FELT], 5);
  return {
    felt,
    patches: felt.map((color) => mix(color, "#f3dccf", 0.42)),
    floor: mix(feltTone(palette.floor, 0.46), INK, 0.3),
    stage: mix(felt[3] ?? CREAM, "#e9cdbd", 0.45),
    cabinet: mix(felt[4] ?? CREAM, "#d9a98c", 0.4),
    wood: "#b98a62",
    clay: feltTone(palette.trim, 0.58),
    clayDark: mix(feltTone(palette.trim, 0.5), INK, 0.3),
    light: palette.light,
  };
}

function disposeAll(record: Record<string, { dispose: () => void }>) {
  for (const value of Object.values(record)) value.dispose();
}

/** Repaint lettered textures once the display fonts are in. */
function useFontsReady(): number {
  const [ready, setReady] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      document.fonts.load('64px "Bagel Fat One"'),
      document.fonts.load('64px "Gochi Hand"'),
    ]).then(() => {
      if (!cancelled) setReady(1);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return ready;
}

/** Runs first each frame, so everything else reads the same stop-motion frame. */
function Ear() {
  useFrame((state) => {
    hear(state.clock.elapsedTime);
  }, -1);
  return null;
}

/** Calls `draw` once per stop-motion frame. */
function useStep(draw: () => void) {
  const last = useRef(-1);
  useFrame(() => {
    if (hearing.step === last.current) return;
    last.current = hearing.step;
    draw();
  });
}

/** Soft shadows that sit things on the floor: the stage and both speaker stacks. */
const SHADOWS: Array<[number, number, number, number]> = [
  [0, STAGE_FRONT + 0.1, STAGE_HALF_W * 2 + 1.6, 1.5],
  [-5.25, -2.9, 2.6, 2.6],
  [5.25, -2.9, 2.6, 2.6],
];

/** Quilted walls, felt floor, clay stage, yarn piping, dowel rail, posters. */
function Shell({
  look,
  title,
  handle,
  posters,
}: {
  look: Look;
  title: string;
  handle: string;
  /** Gig posters fill the side walls only when the person has no works to hang. */
  posters: boolean;
}) {
  const key = look.patches.join("") + look.floor;
  const surfaces = useMemo(
    () => ({
      quilt: patchworkTexture(look.patches, CREAM),
      floor: feltTexture(look.floor, "floor"),
      posters: posterAtlas(title, handle),
      skirt: skirtTexture(look.stage, CREAM),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, title, handle],
  );
  useEffect(() => () => disposeAll(surfaces), [surfaces]);

  const geometry = useMemo(() => {
    const walls = merge([
      tiledPlane(HALF_W * 2, CEIL, 1.6, 1.6, [0, CEIL / 2, BACK_Z]),
      tiledPlane(DEPTH, CEIL, 1.6, 1.6, [-HALF_W, CEIL / 2, MID_Z], [0, Math.PI / 2, 0]),
      tiledPlane(DEPTH, CEIL, 1.6, 1.6, [HALF_W, CEIL / 2, MID_Z], [0, -Math.PI / 2, 0]),
    ]);
    const floor = tiledPlane(HALF_W * 2, DEPTH, 2, 2, [0, 0, MID_Z], [-Math.PI / 2, 0, 0]);
    const ceiling = place(
      new THREE.PlaneGeometry(HALF_W * 2, DEPTH),
      [0, CEIL, MID_Z],
      [Math.PI / 2, 0, 0],
    );

    // Clay: skirting, the dowel rail the lamps hang from, curtain rods, mat edge.
    const clay: THREE.BufferGeometry[] = [
      box([HALF_W * 2, 0.16, 0.05], [0, 0.08, BACK_Z + 0.025]),
      box([0.05, 0.16, DEPTH], [-HALF_W + 0.025, 0.08, MID_Z]),
      box([0.05, 0.16, DEPTH], [HALF_W - 0.025, 0.08, MID_Z]),
      place(
        new THREE.CylinderGeometry(0.06, 0.06, 13, 10),
        [0, RAIL_Y, RAIL_Z],
        [0, 0, Math.PI / 2],
      ),
    ];
    for (const x of [-5, -1.6, 1.6, 5]) {
      clay.push(box([0.03, CEIL - RAIL_Y, 0.03], [x, (CEIL + RAIL_Y) / 2, RAIL_Z]));
    }
    for (const x of [-5.4, 5.4]) {
      clay.push(
        place(
          new THREE.CylinderGeometry(0.045, 0.045, 3.6, 8),
          [x, 4.66, BACK_Z + 0.14],
          [0, 0, Math.PI / 2],
        ),
      );
    }
    const drop = CEIL - BALL[1] - BALL_RADIUS;
    clay.push(box([0.02, drop, 0.02], [BALL[0], CEIL - drop / 2, BALL[2]]));

    // Yarn piping where the walls meet the ceiling, and along the stage lip.
    const yarn = merge([
      box([0.07, 0.07, DEPTH - 0.2], [-HALF_W + 0.06, CEIL - 0.3, MID_Z]),
      box([0.07, 0.07, DEPTH - 0.2], [HALF_W - 0.06, CEIL - 0.3, MID_Z]),
      box([HALF_W * 2 - 0.2, 0.07, 0.07], [0, CEIL - 0.3, BACK_Z + 0.06]),
      box([STAGE_HALF_W * 2 + 0.04, 0.07, 0.07], [0, STAGE_H + 0.01, STAGE_FRONT + 0.02]),
    ]);

    const rng = createRng(`rave-poster-wall-${handle}`);
    const posterParts: THREE.BufferGeometry[] = [];
    const sides: Array<{ x: number; rot: number; designs: [number, number] }> = [
      { x: -HALF_W + 0.012, rot: Math.PI / 2, designs: [0, 1] },
      { x: HALF_W - 0.012, rot: -Math.PI / 2, designs: [2, 3] },
    ];
    for (const side of sides) {
      side.designs.forEach((design, row) => {
        for (let slot = 0; slot < 3; slot++) {
          const z = -2.7 + slot * 0.7 + row * 0.35 + (rng() - 0.5) * 0.05;
          const y = 1.95 + row * 0.96 + (rng() - 0.5) * 0.05;
          const lift = (row * 3 + slot) * 0.0015;
          const x = side.x + Math.sign(-side.x) * lift;
          posterParts.push(
            atlasPlane(
              0.64,
              0.9,
              [design / 4, 0, (design + 1) / 4, 1],
              [x, y, z],
              [0, side.rot, (rng() - 0.5) * 0.09],
            ),
          );
        }
      });
    }

    return {
      walls,
      floor,
      ceiling,
      clay: merge(clay.map(unindexed)),
      yarn,
      posters: merge(posterParts),
      stage: box(
        [STAGE_HALF_W * 2, STAGE_H, BACK_Z * -1 + STAGE_FRONT],
        [0, STAGE_H / 2, (BACK_Z + STAGE_FRONT) / 2],
      ),
    };
  }, [handle]);
  useEffect(() => () => disposeAll(geometry), [geometry]);

  return (
    <>
      <mesh geometry={geometry.walls}>
        <meshLambertMaterial map={surfaces.quilt} />
      </mesh>
      <mesh geometry={geometry.floor}>
        <meshLambertMaterial map={surfaces.floor} />
      </mesh>
      <mesh geometry={geometry.ceiling}>
        <meshBasicMaterial color={mix("#f6e6d8", look.felt[0] ?? CREAM, 0.12)} toneMapped={false} />
      </mesh>
      <mesh geometry={geometry.clay}>
        <meshStandardMaterial color={look.clay} roughness={0.9} />
      </mesh>
      <mesh geometry={geometry.yarn}>
        <meshLambertMaterial color={CREAM} />
      </mesh>
      <mesh geometry={geometry.stage}>
        <meshStandardMaterial color={look.stage} roughness={0.95} />
      </mesh>
      <mesh position={[0, STAGE_H / 2, STAGE_FRONT + 0.004]}>
        <planeGeometry args={[STAGE_HALF_W * 2, STAGE_H]} />
        <meshLambertMaterial map={surfaces.skirt} />
      </mesh>
      {SHADOWS.map(([x, z, w, d], index) => (
        <mesh key={index} position={[x, 0.012 + index * 0.001, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial
            map={glowTexture()}
            color="#2a0f1e"
            transparent
            opacity={0.34}
            depthWrite={false}
          />
        </mesh>
      ))}
      {posters && (
        <mesh geometry={geometry.posters}>
          <meshLambertMaterial map={surfaces.posters} />
        </mesh>
      )}
    </>
  );
}

const WORK_SLOTS: Array<{ side: -1 | 1; z: number; y: number }> = [
  { side: -1, z: -2.3, y: 2.75 },
  { side: 1, z: -2.3, y: 2.75 },
  { side: -1, z: -0.2, y: 2.55 },
  { side: 1, z: -0.2, y: 2.55 },
  { side: -1, z: 1.9, y: 2.75 },
  { side: 1, z: 1.9, y: 2.75 },
];

/** The person's own works, printed on cloth and hung along the side walls. */
function WallWorks({ srcs, look }: { srcs: string[]; look: Look }) {
  const key = srcs.join("|");
  const blank = useMemo(() => feltTexture("#f6efe4", "blank-work"), []);
  useEffect(() => () => blank.dispose(), [blank]);
  const [works, setWorks] = useState<{
    key: string;
    list: Array<{ texture: THREE.Texture; aspect: number } | null>;
  }>({ key: "", list: [] });
  useEffect(() => {
    let alive = true;
    const made: THREE.Texture[] = [];
    const loader = new THREE.TextureLoader();
    void Promise.all(
      (key ? key.split("|") : []).map((src) =>
        loader.loadAsync(src).then(
          (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            made.push(texture);
            const image = texture.image as { width?: number; height?: number } | undefined;
            return { texture, aspect: (image?.width ?? 1) / (image?.height ?? 1) };
          },
          () => null,
        ),
      ),
    ).then((list) => {
      if (alive) setWorks({ key, list });
      else made.forEach((texture) => texture.dispose());
    });
    return () => {
      alive = false;
      made.forEach((texture) => texture.dispose());
    };
  }, [key]);
  const rod = useMemo(
    () => new THREE.CylinderGeometry(0.035, 0.035, 1, 8).rotateZ(Math.PI / 2),
    [],
  );
  useEffect(() => () => rod.dispose(), [rod]);
  const loaded = works.key === key ? works.list : [];

  return (
    <>
      {srcs.map((src, index) => {
        const slot = WORK_SLOTS[index];
        if (!slot) return null;
        const work = loaded[index];
        const aspect = Math.min(1.45, Math.max(0.7, work?.aspect ?? 1.2));
        const h = aspect > 1 ? 1.15 : 1.45;
        const w = h * aspect;
        return (
          <group
            key={src}
            position={[slot.side * (HALF_W - 0.06), slot.y, slot.z]}
            rotation={[0, -slot.side * (Math.PI / 2), (index % 2 ? 1 : -1) * 0.025]}
          >
            <mesh geometry={rod} position={[0, h / 2 + 0.02, 0.05]} scale={[w + 0.3, 1, 1]}>
              <meshStandardMaterial color={look.wood} roughness={0.9} />
            </mesh>
            <ClothPiece
              w={w}
              h={h}
              texture={work?.texture ?? blank}
              phase={index * 2.1}
              sway={0.55}
            />
          </group>
        );
      })}
    </>
  );
}

/** Four velvet curtains that sway on their rods. */
function Curtains() {
  const texture = useMemo(() => curtainTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <>
      {[-6.25, -4.55, 4.55, 6.25].map((x, index) => (
        <group key={x} position={[x, 2.9, BACK_Z + 0.1]}>
          <ClothPiece w={1.6} h={3.5} texture={texture} phase={index * 1.9} sway={0.8} />
        </group>
      ))}
    </>
  );
}

const LOOM_ROWS = 10;

/** A loom on the back wall: felt blocks are stacked on its threads as the music plays. */
function Loom({ look, title, fonts }: { look: Look; title: string; fonts: number }) {
  const feltKey = look.felt.join("");
  const surfaces = useMemo(
    () => ({
      linen: linenTexture("#f6ead9"),
      banner: bannerTexture(
        title,
        look.felt.map((color) => mix(feltTone(color, 0.52), INK, 0.12)),
        INK,
      ),
      felt: feltTexture(),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [title, feltKey, fonts],
  );
  useEffect(() => () => disposeAll(surfaces), [surfaces]);

  const bannerH = 0.95;
  const inner = LOOM_W - 0.5;
  const pitchX = inner / BANDS;
  const bottom = LOOM_Y - LOOM_H / 2 + 0.2;
  const top = LOOM_Y + LOOM_H / 2 - bannerH - 0.22;
  const pitchY = (top - bottom) / LOOM_ROWS;

  const geometry = useMemo(() => {
    const frame = merge([
      box([LOOM_W + 0.3, 0.16, 0.2], [0, LOOM_Y + LOOM_H / 2 + 0.02, BACK_Z + 0.1]),
      box([LOOM_W + 0.3, 0.16, 0.2], [0, LOOM_Y - LOOM_H / 2 - 0.02, BACK_Z + 0.1]),
      box([0.16, LOOM_H + 0.2, 0.2], [-LOOM_W / 2 - 0.07, LOOM_Y, BACK_Z + 0.1]),
      box([0.16, LOOM_H + 0.2, 0.2], [LOOM_W / 2 + 0.07, LOOM_Y, BACK_Z + 0.1]),
    ]);
    const threads: number[] = [];
    for (let band = 0; band < BANDS; band++) {
      const x = -inner / 2 + pitchX * (band + 0.5);
      threads.push(x, bottom - 0.12, BACK_Z + 0.1, x, top + 0.12, BACK_Z + 0.1);
    }
    const warp = new THREE.BufferGeometry();
    warp.setAttribute("position", new THREE.Float32BufferAttribute(threads, 3));
    return {
      frame,
      warp,
      back: tiledPlane(LOOM_W, LOOM_H, 0.8, 0.8, [0, LOOM_Y, BACK_Z + 0.03]),
      block: new THREE.BoxGeometry(pitchX * 0.78, pitchY * 0.74, 0.09),
      bead: new THREE.IcosahedronGeometry(0.062, 1),
    };
  }, [bottom, inner, pitchX, pitchY, top]);
  useEffect(() => () => disposeAll(geometry), [geometry]);

  const rowColors = useMemo(() => {
    const stops = [look.felt[0], look.felt[3], look.felt[2]].map(
      (color) => new THREE.Color(color ?? CREAM),
    );
    return Array.from({ length: LOOM_ROWS }, (_, row) => {
      const t = (row / (LOOM_ROWS - 1)) * (stops.length - 1);
      const from = stops[Math.floor(t)] ?? stops[0];
      const to = stops[Math.min(stops.length - 1, Math.floor(t) + 1)] ?? from;
      return new THREE.Color().copy(from ?? new THREE.Color()).lerp(to ?? new THREE.Color(), t % 1);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feltKey]);

  const blocks = useRef<THREE.InstancedMesh>(null);
  const beads = useRef<THREE.InstancedMesh>(null);
  const peaks = useRef(new Float32Array(BANDS));
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const hidden = useMemo(() => new THREE.Matrix4().makeScale(0, 0, 0), []);

  useLayoutEffect(() => {
    const mesh = blocks.current;
    if (!mesh) return;
    for (let band = 0; band < BANDS; band++) {
      for (let row = 0; row < LOOM_ROWS; row++) {
        mesh.setColorAt(band * LOOM_ROWS + row, rowColors[row] ?? new THREE.Color());
        mesh.setMatrixAt(band * LOOM_ROWS + row, hidden);
      }
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
  }, [hidden, rowColors]);

  useStep(() => {
    const mesh = blocks.current;
    const beadMesh = beads.current;
    if (!mesh || !beadMesh) return;
    const rng = createRng(`loom-${hearing.step}`);
    for (let band = 0; band < BANDS; band++) {
      const level = Math.min(1, (hearing.bands[band] ?? 0) * 1.15);
      const lit = Math.max(1, Math.round(level * LOOM_ROWS));
      const x = -inner / 2 + pitchX * (band + 0.5);
      for (let row = 0; row < LOOM_ROWS; row++) {
        if (row < lit) {
          // Each block is set down by hand: a hair off-square, never twice the same.
          matrix.makeRotationZ((rng() - 0.5) * 0.14);
          matrix.setPosition(
            x + (rng() - 0.5) * 0.02,
            bottom + pitchY * (row + 0.5),
            BACK_Z + 0.16,
          );
          mesh.setMatrixAt(band * LOOM_ROWS + row, matrix);
        } else {
          mesh.setMatrixAt(band * LOOM_ROWS + row, hidden);
        }
      }
      const peak = Math.max(lit, (peaks.current[band] ?? 0) - 0.34);
      peaks.current[band] = peak;
      matrix.makeTranslation(x, bottom + pitchY * peak + 0.05, BACK_Z + 0.16);
      beadMesh.setMatrixAt(band, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    beadMesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <mesh geometry={geometry.back}>
        <meshLambertMaterial map={surfaces.linen} />
      </mesh>
      <mesh geometry={geometry.frame}>
        <meshStandardMaterial color={look.wood} roughness={0.9} />
      </mesh>
      <lineSegments geometry={geometry.warp}>
        <lineBasicMaterial color="#b89a8c" />
      </lineSegments>
      <instancedMesh ref={blocks} args={[geometry.block, undefined, BANDS * LOOM_ROWS]}>
        <meshLambertMaterial map={surfaces.felt} />
      </instancedMesh>
      <instancedMesh ref={beads} args={[geometry.bead, undefined, BANDS]}>
        <meshStandardMaterial color={CREAM} roughness={0.6} flatShading />
      </instancedMesh>
      <group position={[0, LOOM_Y + LOOM_H / 2 - bannerH / 2 - 0.12, BACK_Z + 0.16]}>
        <ClothPiece w={LOOM_W - 0.5} h={bannerH} texture={surfaces.banner} phase={0.6} sway={0.5} />
      </group>
    </>
  );
}

/** A cardboard booth with a taped paper label, clay decks, paper records and the person. */
function Booth({ profile, look, fonts }: { profile: ProfileDoc; look: Look; fonts: number }) {
  const feltKey = look.felt.join("");
  const surfaces = useMemo(
    () => ({
      face: boothTexture(profile.username, look.felt[1] ?? "#ffd36e", INK),
      recordA: recordTexture(look.felt[0] ?? profile.avatar.top, "a"),
      recordB: recordTexture(look.felt[2] ?? profile.avatar.bottom, "b"),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile.username, profile.avatar.top, profile.avatar.bottom, feltKey, fonts],
  );
  useEffect(() => () => disposeAll(surfaces), [surfaces]);

  const geometry = useMemo(() => {
    const body = box(
      [3.4, CONSOLE_TOP - STAGE_H, 0.9],
      [0, (CONSOLE_TOP + STAGE_H) / 2, CONSOLE_Z],
    );
    const top: THREE.BufferGeometry[] = [
      box([3.56, 0.07, 1.04], [0, CONSOLE_TOP + 0.035, CONSOLE_Z]),
      box([0.66, 0.08, 0.66], [0, CONSOLE_TOP + 0.1, CONSOLE_Z]),
    ];
    for (const x of [-0.95, 0.95]) {
      top.push(
        place(new THREE.CylinderGeometry(0.36, 0.38, 0.06, 20), [x, CONSOLE_TOP + 0.09, CONSOLE_Z]),
        box([0.04, 0.04, 0.42], [x + 0.38, CONSOLE_TOP + 0.14, CONSOLE_Z + 0.04], [0, 0.35, 0]),
      );
    }
    // Knobs and faders are little clay buttons in the felt colors.
    const knobs: THREE.BufferGeometry[] = [];
    for (let column = 0; column < 3; column++) {
      for (let row = 0; row < 3; row++) {
        knobs.push(
          tint(
            unindexed(
              place(new THREE.CylinderGeometry(0.038, 0.045, 0.05, 8), [
                -0.17 + column * 0.17,
                CONSOLE_TOP + 0.16,
                CONSOLE_Z - 0.2 + row * 0.13,
              ]),
            ),
            look.felt[(column + row) % look.felt.length] ?? CREAM,
          ),
        );
      }
    }
    for (const [index, x] of [-0.17, 0, 0.17].entries()) {
      knobs.push(
        tint(
          unindexed(box([0.06, 0.045, 0.08], [x, CONSOLE_TOP + 0.16, CONSOLE_Z + 0.2])),
          look.felt[(index + 3) % look.felt.length] ?? CREAM,
        ),
      );
    }
    return {
      body,
      top: merge(top.map(unindexed)),
      knobs: merge(knobs),
      face: new THREE.PlaneGeometry(3.4, CONSOLE_TOP - STAGE_H),
      record: new THREE.CircleGeometry(0.31, 28),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feltKey]);
  useEffect(() => () => disposeAll(geometry), [geometry]);

  const records = useRef<Array<THREE.Group | null>>([]);
  const body = useRef<THREE.Group>(null);
  useStep(() => {
    // Records turn in steps; faster the louder it gets.
    const turn = 0.16 + hearing.level * 0.5;
    for (const record of records.current) if (record) record.rotation.y -= turn;
    if (body.current) body.current.scale.y = 1 + hearing.kick * 0.025;
  });

  return (
    <>
      <group ref={body}>
        <mesh geometry={geometry.body}>
          <meshStandardMaterial color="#c79c72" roughness={1} />
        </mesh>
        <mesh
          geometry={geometry.face}
          position={[0, (CONSOLE_TOP + STAGE_H) / 2, CONSOLE_Z + 0.452]}
        >
          <meshLambertMaterial map={surfaces.face} />
        </mesh>
        <mesh geometry={geometry.top}>
          <meshStandardMaterial color={look.clayDark} roughness={0.85} flatShading />
        </mesh>
        <mesh geometry={geometry.knobs}>
          <meshStandardMaterial vertexColors roughness={0.8} flatShading />
        </mesh>
        {[surfaces.recordA, surfaces.recordB].map((texture, index) => (
          <group
            key={index}
            position={[index ? 0.95 : -0.95, CONSOLE_TOP + 0.125, CONSOLE_Z]}
            ref={(node) => {
              records.current[index] = node;
            }}
          >
            <mesh geometry={geometry.record} rotation={[-Math.PI / 2, 0, 0]}>
              <meshStandardMaterial map={texture} roughness={0.7} />
            </mesh>
          </group>
        ))}
      </group>
      <group position={[0, STAGE_H, DJ_Z]}>
        <Avatar doc={profile.avatar} performing />
      </group>
      <mesh position={[0, STAGE_H + 0.004, DJ_Z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.3, 1.3]} />
        <meshBasicMaterial
          map={glowTexture()}
          color="#3a1626"
          transparent
          opacity={0.35}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}

const CONES: Array<{ y: number; x: number; z: number; r: number; tone: number }> = [
  { y: 0.6, x: 0, z: 0.51, r: 0.46, tone: 0 },
  { y: 1.72, x: -0.23, z: 0.485, r: 0.2, tone: 2 },
  { y: 1.72, x: 0.23, z: 0.485, r: 0.2, tone: 1 },
];

const RINGS = 3;

/** Clay speaker stacks; their felt cones push out on every thump. */
function Speakers({ look }: { look: Look }) {
  const texture = useMemo(() => coneTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const geometry = useMemo(() => {
    const cabinets: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const parent = new THREE.Matrix4()
        .makeRotationY(-side * 0.22)
        .setPosition(side * 5.25, 0, -3.2);
      cabinets.push(
        box([1.2, 1.2, 1.0], [0, 0.6, 0], [0, 0, 0.012 * side], parent),
        box([1.0, 1.0, 0.85], [0, 1.7, 0.05], [0, 0.05 * side, -0.02 * side], parent),
      );
    }
    return {
      cabinets: merge(cabinets),
      cone: new THREE.CircleGeometry(1, 24),
      ring: new THREE.RingGeometry(0.9, 1, 14),
      rim: new THREE.TorusGeometry(1, 0.08, 6, 24),
      cap: new THREE.SphereGeometry(0.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(
        Math.PI / 2,
      ),
    };
  }, []);
  useEffect(() => () => disposeAll(geometry), [geometry]);
  const cones = useRef<Array<THREE.Group | null>>([]);
  // Paper rings leave the big cones on each thump and drift out into the room.
  const rings = useRef<Array<THREE.Mesh | null>>([]);
  const ringAge = useRef<number[]>(Array.from({ length: RINGS * 2 }, () => 99));
  const lastBeat = useRef(0);
  const nextRing = useRef(0);
  useStep(() => {
    if (hearing.beat !== lastBeat.current && hearing.kick > 0.5) {
      lastBeat.current = hearing.beat;
      for (const side of [0, 1]) ringAge.current[side * RINGS + nextRing.current] = 0;
      nextRing.current = (nextRing.current + 1) % RINGS;
    }
    rings.current.forEach((ring, index) => {
      if (!ring) return;
      const age = ringAge.current[index] ?? 99;
      ringAge.current[index] = age + 1;
      ring.visible = age < 7;
      if (!ring.visible) return;
      ring.scale.setScalar(0.42 + age * 0.045);
      ring.position.z = 0.62 + age * 0.22;
      ring.rotation.z = age * 0.35 + index;
    });
    cones.current.forEach((cone, index) => {
      if (!cone) return;
      const spec = CONES[index % CONES.length];
      if (!spec) return;
      const big = spec.r > 0.3;
      const push = big ? hearing.kick : (hearing.bands[BANDS - 5] ?? 0) * 0.8;
      cone.scale.setScalar(spec.r * (1 + push * 0.16));
      cone.position.z = spec.z + push * 0.07;
    });
  });
  return (
    <>
      <mesh geometry={geometry.cabinets}>
        <meshStandardMaterial color={look.cabinet} roughness={0.95} flatShading />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 5.25, 0, -3.2]} rotation={[0, -side * 0.22, 0]}>
          {Array.from({ length: RINGS }, (_, index) => (
            <mesh
              key={`ring-${index}`}
              geometry={geometry.ring}
              position={[0, 0.6, 0.62]}
              visible={false}
              ref={(node) => {
                rings.current[(side < 0 ? 0 : RINGS) + index] = node;
              }}
            >
              <meshLambertMaterial color={CREAM} side={THREE.DoubleSide} />
            </mesh>
          ))}
          {CONES.map((spec, index) => (
            <group
              key={index}
              position={[spec.x, spec.y, spec.z]}
              scale={spec.r}
              ref={(node) => {
                cones.current[(side < 0 ? 0 : CONES.length) + index] = node;
              }}
            >
              <mesh geometry={geometry.cone}>
                <meshLambertMaterial map={texture} color={look.felt[spec.tone] ?? CREAM} />
              </mesh>
              <mesh geometry={geometry.rim}>
                <meshLambertMaterial color={CREAM} />
              </mesh>
              <mesh geometry={geometry.cap}>
                <meshStandardMaterial color={look.clayDark} roughness={0.9} flatShading />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </>
  );
}

const FLOOR_COLUMNS = 9;
const FLOOR_ROWS = 6;
const TILES = FLOOR_COLUMNS * FLOOR_ROWS;

/**
 * A patchwork dance mat. The patches hop with the music, and each one is a
 * key: tap it and it plays a note that ripples out across the floor.
 */
function PatchFloor({ look }: { look: Look }) {
  const feltKey = look.felt.join("");
  const texture = useMemo(() => feltTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const tile = useMemo(() => new THREE.BoxGeometry(0.9, 0.1, 0.9), []);
  useEffect(() => () => tile.dispose(), [tile]);
  const tiles = useRef<THREE.InstancedMesh>(null);
  const base = useMemo(() => {
    const rng = createRng(`patch-floor-${feltKey}`);
    return Array.from({ length: TILES }, (_, index) => {
      const column = index % FLOOR_COLUMNS;
      const row = Math.floor(index / FLOOR_COLUMNS);
      const tone = look.felt[(column + row * 2 + Math.floor(rng() * 2)) % look.felt.length];
      return {
        color: new THREE.Color(mix(tone ?? CREAM, "#fbeee4", 0.18 + rng() * 0.2)),
        turn: (rng() - 0.5) * 0.09,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feltKey]);
  const ripples = useRef<Array<{ column: number; row: number; step: number }>>([]);
  const hovered = useRef(-1);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const white = useMemo(() => new THREE.Color("#fffaf2"), []);

  const draw = () => {
    const mesh = tiles.current;
    if (!mesh) return;
    const { step, beat, kick, level, time } = hearing;
    ripples.current = ripples.current.filter((ripple) => step - ripple.step < 22);
    const mode = Math.floor(beat / 8) % 3;
    for (let index = 0; index < TILES; index++) {
      const column = index % FLOOR_COLUMNS;
      const row = Math.floor(index / FLOOR_COLUMNS);
      let shape: number;
      if (mode === 0) {
        const distance = Math.hypot(column - 4, row - 2.5);
        shape = 0.5 + 0.5 * Math.sin(distance * 1.35 - time * 3.2);
      } else if (mode === 1) {
        shape = (column + row + beat) % 2 === 0 ? 1 : 0.1;
      } else {
        shape = 0.5 + 0.5 * Math.sin(column * 0.9 - time * 4);
      }
      let hop = shape * (0.02 + kick * 0.11 + level * 0.05);
      let flash = shape * kick * 0.3;
      for (const ripple of ripples.current) {
        const distance = Math.hypot(column - ripple.column, row - ripple.row);
        const age = (step - ripple.step) * 0.45;
        const ring = Math.max(0, 1 - Math.abs(distance - age) / 1.1) * Math.max(0, 1 - age / 8);
        hop += ring * 0.3;
        flash += ring * 0.6;
      }
      if (index === hovered.current) {
        hop += 0.06;
        flash += 0.3;
      }
      const spec = base[index];
      matrix.makeRotationY(spec?.turn ?? 0);
      matrix.setPosition(column - 4, hop, 1.9 + (row - 2.5));
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color.copy(spec?.color ?? white).lerp(white, Math.min(0.7, flash)));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  useStep(draw);
  // First paint, so the mat is laid before the first frame.
  useLayoutEffect(draw);

  const play = (event: ThreeEvent<MouseEvent>) => {
    if (event.instanceId === undefined) return;
    event.stopPropagation();
    const column = event.instanceId % FLOOR_COLUMNS;
    const row = Math.floor(event.instanceId / FLOOR_COLUMNS);
    // Low notes at the left, higher to the right; rows nearer the booth sit higher.
    pluck(column + (FLOOR_ROWS - 1 - row) * 2);
    ripples.current.push({ column, row, step: hearing.step });
  };

  return (
    <instancedMesh
      ref={tiles}
      args={[tile, undefined, TILES]}
      onClick={play}
      onPointerMove={(event) => {
        hovered.current = event.instanceId ?? -1;
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        hovered.current = -1;
        document.body.style.cursor = "";
      }}
    >
      <meshLambertMaterial map={texture} />
    </instancedMesh>
  );
}

const LAMP_DROP = 0.75;
const LIGHT_LENGTH = 4.6;

/** Four paper lamps on the rail. They swing with the music and spill light through tulle. */
function Lamps({ look }: { look: Look }) {
  const tulle = useMemo(() => tulleTexture(), []);
  useEffect(() => () => tulle.dispose(), [tulle]);
  const geometry = useMemo(
    () => ({
      shade: new THREE.ConeGeometry(0.34, 0.4, 9, 1, true),
      cord: box([0.02, LAMP_DROP, 0.02], [0, -LAMP_DROP / 2, 0]),
      bulb: new THREE.IcosahedronGeometry(0.09, 0),
      light: new THREE.CylinderGeometry(0.26, 1.25, LIGHT_LENGTH, 18, 1, true),
    }),
    [],
  );
  useEffect(() => () => disposeAll(geometry), [geometry]);
  const targets = useMemo(() => [0, 1, 2, 3].map(() => new THREE.Object3D()), []);
  const swings = useRef<Array<THREE.Group | null>>([]);
  const lights = useRef<Array<THREE.SpotLight | null>>([]);
  const veils = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  useStep(() => {
    const { time, level, kick } = hearing;
    for (let index = 0; index < 4; index++) {
      const swing = swings.current[index];
      if (swing) {
        swing.rotation.z = Math.min(0.26, 0.06 + level * 0.3) * Math.sin(time * 1.5 + index * 1.7);
        swing.rotation.x =
          0.16 + Math.min(0.12, 0.04 + level * 0.14) * Math.sin(time * 1.1 + index * 2.3);
      }
      const light = lights.current[index];
      if (light) light.intensity = 12 + kick * 16;
      const veil = veils.current[index];
      if (veil) veil.opacity = 0.15 + kick * 0.13;
    }
  });

  return (
    <>
      {[0, 1, 2, 3].map((index) => {
        const tone = look.felt[(index + 1) % look.felt.length] ?? CREAM;
        return (
          <group key={index} position={[-3.6 + index * 2.4, RAIL_Y, RAIL_Z]}>
            <group
              ref={(node) => {
                swings.current[index] = node;
              }}
            >
              <mesh geometry={geometry.cord}>
                <meshLambertMaterial color={CREAM} />
              </mesh>
              <mesh geometry={geometry.shade} position={[0, -LAMP_DROP - 0.12, 0]}>
                <meshLambertMaterial
                  color={tone}
                  emissive={tone}
                  emissiveIntensity={0.35}
                  side={THREE.DoubleSide}
                  flatShading
                />
              </mesh>
              <mesh geometry={geometry.bulb} position={[0, -LAMP_DROP - 0.26, 0]}>
                <meshBasicMaterial color="#fff3cf" toneMapped={false} />
              </mesh>
              <spotLight
                ref={(node) => {
                  lights.current[index] = node;
                }}
                position={[0, -LAMP_DROP - 0.2, 0]}
                target={targets[index]}
                color={mix(tone, "#fff1dc", 0.45)}
                intensity={12}
                angle={0.34}
                penumbra={0.8}
                distance={12}
              />
              <primitive object={targets[index] ?? new THREE.Object3D()} position={[0, -8, 0]} />
              <mesh
                geometry={geometry.light}
                position={[0, -LAMP_DROP - 0.3 - LIGHT_LENGTH / 2, 0]}
                renderOrder={3}
              >
                <meshBasicMaterial
                  ref={(node) => {
                    veils.current[index] = node;
                  }}
                  map={tulle}
                  color={mix(tone, "#fff6e6", 0.6)}
                  transparent
                  opacity={0.15}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                  toneMapped={false}
                />
              </mesh>
            </group>
          </group>
        );
      })}
    </>
  );
}

const CONFETTI = 150;

/** A folded paper ball, and the paper scraps it shakes loose when the music lifts. */
function PaperBall({ look }: { look: Look }) {
  const feltKey = look.felt.join("");
  const ball = useMemo(() => {
    const geometry = unindexed(new THREE.IcosahedronGeometry(BALL_RADIUS, 1));
    const rng = createRng("sound-paper-ball");
    const position = geometry.getAttribute("position");
    const faces = position.count / 3;
    const colors = new Float32Array(faces * 9);
    const tones = [CREAM, CREAM, ...look.felt].map((color) => new THREE.Color(color));
    const centre = new THREE.Vector3();
    for (let face = 0; face < faces; face++) {
      // Push every other fold outward so it reads as a paper star-ball.
      centre.set(0, 0, 0);
      for (let corner = 0; corner < 3; corner++) {
        centre.x += position.getX(face * 3 + corner) / 3;
        centre.y += position.getY(face * 3 + corner) / 3;
        centre.z += position.getZ(face * 3 + corner) / 3;
      }
      const tone = tones[Math.floor(rng() * tones.length)] ?? tones[0];
      const shade = 0.9 + rng() * 0.2;
      for (let corner = 0; corner < 3; corner++) {
        colors[(face * 3 + corner) * 3] = (tone?.r ?? 1) * shade;
        colors[(face * 3 + corner) * 3 + 1] = (tone?.g ?? 1) * shade;
        colors[(face * 3 + corner) * 3 + 2] = (tone?.b ?? 1) * shade;
      }
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feltKey]);
  useEffect(() => () => ball.dispose(), [ball]);

  const scrap = useMemo(() => new THREE.PlaneGeometry(0.09, 0.13), []);
  useEffect(() => () => scrap.dispose(), [scrap]);
  const scraps = useMemo(() => {
    const rng = createRng("sound-confetti");
    return Array.from({ length: CONFETTI }, () => ({
      x: (rng() * 2 - 1) * (HALF_W - 0.6),
      z: STAGE_FRONT + 0.3 + rng() * 4.6,
      offset: rng() * 6,
      speed: 0.35 + rng() * 0.45,
      spin: rng() * Math.PI * 2,
      drift: 0.15 + rng() * 0.35,
    }));
  }, []);
  const camera = useThree((state) => state.camera);
  const ballMesh = useRef<THREE.Mesh>(null);
  const scrapMesh = useRef<THREE.InstancedMesh>(null);
  const shown = useRef(0.3);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const euler = useMemo(() => new THREE.Euler(), []);
  const hidden = useMemo(() => new THREE.Matrix4().makeScale(0, 0, 0), []);

  useLayoutEffect(() => {
    const mesh = scrapMesh.current;
    if (!mesh) return;
    const tones = [CREAM, ...look.felt].map((color) => new THREE.Color(color));
    for (let index = 0; index < CONFETTI; index++) {
      mesh.setColorAt(index, tones[index % tones.length] ?? new THREE.Color());
      mesh.setMatrixAt(index, hidden);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feltKey, hidden]);

  useStep(() => {
    const { time, level, kick, step } = hearing;
    if (ballMesh.current) {
      ballMesh.current.rotation.y = step * 0.07;
      ballMesh.current.rotation.x = 0.2 * Math.sin(time * 0.8);
      ballMesh.current.scale.setScalar(1 + kick * 0.1);
    }
    const mesh = scrapMesh.current;
    if (!mesh) return;
    // More music, more paper in the air.
    const want = Math.min(1, 0.12 + level * 1.7 + kick * 0.3);
    shown.current += (want - shown.current) * 0.08;
    const count = Math.round(shown.current * CONFETTI);
    for (let index = 0; index < CONFETTI; index++) {
      const scrapSpec = scraps[index];
      if (!scrapSpec || index >= count) {
        mesh.setMatrixAt(index, hidden);
        continue;
      }
      const fall = (time * scrapSpec.speed + scrapSpec.offset) % 6;
      const y = CEIL - 0.3 - fall * ((CEIL - 0.3) / 6);
      euler.set(
        scrapSpec.spin + step * 0.5 * scrapSpec.speed,
        scrapSpec.spin * 2 + step * 0.33,
        scrapSpec.spin,
      );
      const x = scrapSpec.x + Math.sin(time * 1.3 + scrapSpec.spin) * scrapSpec.drift;
      const z = scrapSpec.z + Math.cos(time * 0.9 + scrapSpec.spin) * scrapSpec.drift * 0.5;
      // A scrap right in front of the lens would blot out the room.
      const { position } = camera;
      if ((x - position.x) ** 2 + (y - position.y) ** 2 + (z - position.z) ** 2 < 6.5) {
        mesh.setMatrixAt(index, hidden);
        continue;
      }
      matrix.makeRotationFromEuler(euler);
      matrix.setPosition(x, y, z);
      mesh.setMatrixAt(index, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <mesh ref={ballMesh} geometry={ball} position={BALL}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <instancedMesh ref={scrapMesh} args={[scrap, undefined, CONFETTI]} frustumCulled={false}>
        <meshLambertMaterial side={THREE.DoubleSide} />
      </instancedMesh>
    </>
  );
}

/** Scalloped paper borders hung in layers across the ceiling, like a toy theatre. */
function Valances({ look }: { look: Look }) {
  const feltKey = look.felt.join("");
  const layers = useMemo(() => {
    const cut = (scallops: number, drop: number, shift: number) => {
      const width = HALF_W * 2 + 2;
      const step = width / scallops;
      const shape = new THREE.Shape();
      shape.moveTo(-width / 2, 0.5);
      shape.lineTo(-width / 2, -drop * 0.35);
      for (let index = 0; index < scallops; index++) {
        const x0 = -width / 2 + step * (index + shift);
        shape.quadraticCurveTo(x0 + step / 2, -drop * 1.65, x0 + step, -drop * 0.35);
      }
      shape.lineTo(width / 2 + step, 0.5);
      shape.closePath();
      return new THREE.ShapeGeometry(shape, 5);
    };
    return [
      { geometry: cut(9, 0.62, 0), z: 4.3, color: mix(look.felt[0] ?? CREAM, CREAM, 0.25) },
      { geometry: cut(11, 0.5, -0.5), z: 3.1, color: mix(look.felt[3] ?? CREAM, CREAM, 0.35) },
      { geometry: cut(13, 0.4, 0), z: 1.6, color: CREAM },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feltKey]);
  useEffect(() => () => layers.forEach((layer) => layer.geometry.dispose()), [layers]);
  const groups = useRef<Array<THREE.Mesh | null>>([]);
  useStep(() => {
    groups.current.forEach((mesh, index) => {
      // Each sheet shivers a little on the beat, the nearest one most.
      if (!mesh) return;
      mesh.position.y = CEIL - 0.02 - hearing.kick * 0.03 * (3 - index);
      // Now and then a sheet slips sideways for two frames, like a bumped stop-motion set.
      const slip = (hearing.step + index * 37) % 140 < 2;
      mesh.position.x = slip ? (index % 2 ? 0.22 : -0.22) : 0;
    });
  });
  return (
    <>
      {layers.map((layer, index) => (
        <mesh
          key={index}
          geometry={layer.geometry}
          position={[0, CEIL - 0.02, layer.z]}
          ref={(node) => {
            groups.current[index] = node;
          }}
        >
          <meshLambertMaterial color={layer.color} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </>
  );
}

/** Paper lanterns on two strings across the room. */
function Lanterns({ look }: { look: Look }) {
  const built = useMemo(() => {
    const bulbs: THREE.Vector3[] = [];
    const wire: number[] = [];
    for (const z of [0.25, 2.2]) {
      const sag = (x: number) => 5.2 - 0.66 * (1 - (x / HALF_W) ** 2);
      for (let step = 0; step < 48; step++) {
        const x0 = -HALF_W + (step / 48) * HALF_W * 2;
        const x1 = -HALF_W + ((step + 1) / 48) * HALF_W * 2;
        wire.push(x0, sag(x0), z, x1, sag(x1), z);
      }
      for (let bulb = 0; bulb < 15; bulb++) {
        const x = -HALF_W + 0.9 + bulb * 0.94;
        bulbs.push(new THREE.Vector3(x, sag(x) - 0.12, z));
      }
    }
    const wireGeometry = new THREE.BufferGeometry();
    wireGeometry.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
    return {
      bulbs,
      wire: wireGeometry,
      bulb: new THREE.IcosahedronGeometry(0.105, 0),
    };
  }, []);
  useEffect(
    () => () => {
      built.wire.dispose();
      built.bulb.dispose();
    },
    [built],
  );
  const bulbMesh = useRef<THREE.InstancedMesh>(null);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const paper = useMemo(() => new THREE.Color("#fff6e2"), []);
  const scale = useMemo(() => new THREE.Vector3(), []);
  useStep(() => {
    const mesh = bulbMesh.current;
    if (!mesh) return;
    built.bulbs.forEach((position, index) => {
      // The loudness runs along the string, lantern to lantern.
      const band = hearing.bands[index % BANDS] ?? 0;
      // Each lantern swells a little with its own slice of the sound.
      const swell = 1 + band * 0.35;
      matrix.makeRotationY(index * 1.3 + hearing.step * 0.05);
      matrix.scale(scale.set(swell, 1.3 * swell, swell));
      matrix.setPosition(position.x, position.y, position.z);
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(
        index,
        color.set(look.felt[index % look.felt.length] ?? CREAM).lerp(paper, 0.62 + band * 0.3),
      );
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <lineSegments geometry={built.wire}>
        <lineBasicMaterial color="#a8867c" />
      </lineSegments>
      <instancedMesh ref={bulbMesh} args={[built.bulb, undefined, built.bulbs.length]}>
        <meshLambertMaterial emissive="#ffb86b" emissiveIntensity={0.42} flatShading />
      </instancedMesh>
    </>
  );
}

/** You, in someone else's sound room: your own avatar on the floor, bouncing to their music. */
function Guest({ profile }: { profile: ProfileDoc }) {
  const group = useRef<THREE.Group>(null);
  useStep(() => {
    if (!group.current) return;
    group.current.position.y = 0.1 + hearing.kick * 0.09;
    group.current.rotation.y = Math.PI + 0.25 + 0.12 * Math.sin(hearing.time * 0.9);
  });
  return (
    <>
      <group ref={group} position={[-1.9, 0.1, 1.5]} rotation={[0, Math.PI + 0.25, 0]}>
        <Avatar doc={profile.avatar} performing />
      </group>
      <mesh position={[-1.9, 0.115, 1.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.1, 1.1]} />
        <meshBasicMaterial
          map={glowTexture()}
          color="#3a1626"
          transparent
          opacity={0.3}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}

function KeyLight({ color }: { color: string }) {
  const target = useMemo(() => new THREE.Object3D(), []);
  return (
    <>
      <spotLight
        position={[0, 5.2, 0.8]}
        target={target}
        color={color}
        intensity={30}
        angle={0.3}
        penumbra={0.75}
        distance={14}
      />
      <primitive object={target} position={[0, 1.6, DJ_Z]} />
    </>
  );
}

export function SoftSoundScene({
  module,
  profile,
  palette,
  guest,
}: {
  module: MusicModule;
  profile: ProfileDoc;
  palette: RoomPalette;
  /** The person visiting, when this is someone else's room. */
  guest?: ProfileDoc | null;
}) {
  const look = useMemo(() => lookOf(palette), [palette]);
  const fonts = useFontsReady();
  const works = useMemo(
    () => paletteSources(profile).images.slice(0, WORK_SLOTS.length),
    [profile],
  );
  const backdrop = mix(look.patches[0] ?? CREAM, "#f6e9df", 0.6);
  return (
    <>
      <Ear />
      <color attach="background" args={[backdrop]} />
      <fog attach="fog" args={[backdrop, 14, 30]} />
      <hemisphereLight args={["#fff1e2", look.floor, 1.35]} />
      <directionalLight position={[3, 7, 8]} color={look.light} intensity={0.9} />
      <KeyLight color={look.light} />
      <Shell
        look={look}
        title={module.title}
        handle={profile.username}
        posters={works.length === 0}
      />
      <WallWorks srcs={works} look={look} />
      <Curtains />
      <Loom look={look} title={module.title} fonts={fonts} />
      <Booth profile={profile} look={look} fonts={fonts} />
      <Speakers look={look} />
      <PatchFloor look={look} />
      <Lamps look={look} />
      <PaperBall look={look} />
      <Lanterns look={look} />
      {guest && <Guest profile={guest} />}
      <Valances look={look} />
      <group position={[0, CEIL - 0.25, BACK_Z + 0.5]}>
        <Bunting length={HALF_W * 2 - 0.4} count={23} sag={0.3} phase={1.3} />
      </group>
    </>
  );
}
