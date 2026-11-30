import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createRng } from "@ourspace/core";
import { Avatar } from "@ourspace/avatar";
import { ClothPiece } from "../components/ClothPiece";
import { imageTexture } from "../profile/room/roomArt";
import type { DiscoveryCreator } from "./catalog";
import { hash, worldKind, type WorldKind } from "./worlds";
import {
  charmTexture,
  cloudTexture,
  crossTexture,
  crumpleTexture,
  feltTexture,
  marbleTexture,
  netTexture,
  paperSkyLayers,
  patchTexture,
  scrapTexture,
  tagTexture,
  yarnTexture,
} from "./softTextures";

/**
 * The discovery sky as a hanging mobile of hand-made things. Every person is a
 * small world on a thread (a ball of yarn, a crumpled page, a quilted ball, a
 * clay marble) flying one of their own works as a cloth flag, with their
 * handle on a paper tag. Everything moves in stop-motion steps.
 */

const CREAM = "#fff8ef";
const INK = "#4a1f2b";
const CLAY = ["#ff5c8a", "#ffd36e", "#7fd6b8", "#b79cf5", "#ff8a5c", "#8fb8f0"];
/** Stop-motion: the scene is posed this many times a second. */
const STEPS = 12;

const REDUCED =
  typeof window !== "undefined" &&
  (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

/** Time snapped to the stop-motion beat. Held still for reduced motion. */
function stepped(time: number, steps = STEPS): number {
  return REDUCED ? 0 : Math.floor(time * steps) / steps;
}

/** Any colour pulled into the clay range: same hue, soft and bright. */
export function clay(hex: string, lightness: [number, number] = [0.62, 0.74]): string {
  const color = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  color.setHSL(
    hsl.h,
    THREE.MathUtils.clamp(hsl.s, 0.5, 0.82),
    THREE.MathUtils.clamp(hsl.l, lightness[0], lightness[1]),
  );
  return `#${color.getHexString()}`;
}

// ---------------------------------------------------------------- sky

/** How fast each shell of sky turns (radians a second): far, near, hills. */
const SKY_DRIFT = [0.004, -0.007, 0.011];

/**
 * The paper collage, wrapped around the camera so it always sits at infinity.
 * Its three shells creep past each other in stop-motion steps, and every few
 * seconds one of them slips sideways for a beat and settles back, like the
 * living backdrop behind the flat pages.
 */
export function PaperSky() {
  const sky = useRef<THREE.Group>(null);
  const layers = useMemo(() => paperSkyLayers(), []);
  useFrame((state) => {
    if (!sky.current) return;
    sky.current.position.copy(state.camera.position);
    const time = stepped(state.clock.elapsedTime, 8);
    const beat = Math.floor(time / 5.5);
    const slipping = time - beat * 5.5 < 0.25 ? beat % 3 : -1;
    sky.current.children.forEach((shell, index) => {
      const slip = slipping === index ? (beat % 2 ? 0.02 : -0.02) : 0;
      shell.rotation.y = 1.1 + time * (SKY_DRIFT[index] ?? 0) + slip;
    });
  });
  return (
    <group ref={sky}>
      {layers.map((map, index) => (
        <mesh key={index} renderOrder={-3 + index} frustumCulled={false}>
          <sphereGeometry args={[60 - index, 48, 24]} />
          <meshBasicMaterial
            map={map}
            side={THREE.BackSide}
            transparent={index > 0}
            fog={false}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

const CLOUD_COUNT = 13;

/**
 * One cloud in one draw call: a tinted back sheet, the cream front sheet and
 * the thread it hangs from, told apart by vertex colour. The thread samples a
 * solid spot in the middle of the cloud picture.
 */
function cloudGeometry(width: number, tint: string): THREE.BufferGeometry {
  const height = width / 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const quad = (
    cx: number,
    cy: number,
    z: number,
    w: number,
    h: number,
    color: THREE.Color,
    solid: boolean,
  ) => {
    const start = positions.length / 3;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      positions.push(cx + (sx * w) / 2, cy + (sy * h) / 2, z);
      if (solid) uvs.push(0.5, 0.25);
      else uvs.push((sx + 1) / 2, (sy + 1) / 2);
      colors.push(color.r, color.g, color.b);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const cream = new THREE.Color(CREAM);
  quad(0.16, -0.14, -0.12, width * 1.07, height * 1.07, new THREE.Color(tint), false);
  quad(0, 0, 0, width, height, cream, false);
  quad(0, 7 + height * 0.3, -0.05, 0.028, 14, cream, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Card clouds on threads, two sheets deep. They hang all along the fall as
 * well as behind the worlds, so the leap passes real things on the way down.
 */
export function PaperClouds() {
  const group = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const rng = createRng("discovery-clouds");
    return Array.from({ length: CLOUD_COUNT }, (_, index) => {
      const far = index < 6;
      const width = far ? 5 + rng() * 4 : 3 + rng() * 3;
      const position: [number, number, number] = far
        ? [-13 + index * 5.2 + rng() * 2, -3.5 + rng() * 8.5, -17 - rng() * 8]
        : [-17 + rng() * 26, 1 + rng() * 15, -7 - rng() * 9];
      // Nothing may hang between the cockpit and the worlds.
      if (!far && Math.abs(position[0]) < 7 && position[1] < 6.5) position[1] += 7;
      return {
        // The first few sit behind the worlds; the rest line the way down.
        position,
        geometry: cloudGeometry(width, CLAY[index % CLAY.length]!),
        width,
        variant: index % 4,
        tint: CLAY[index % CLAY.length]!,
        phase: rng() * Math.PI * 2,
      };
    });
  }, []);
  useEffect(() => () => clouds.forEach((cloud) => cloud.geometry.dispose()), [clouds]);
  const tick = useRef(-1);
  useFrame(({ clock }) => {
    const now = REDUCED ? 0 : Math.floor(clock.elapsedTime * 6);
    if (now === tick.current || !group.current) return;
    tick.current = now;
    const time = now / 6;
    group.current.children.forEach((child, index) => {
      const cloud = clouds[index];
      if (!cloud) return;
      child.position.x = cloud.position[0] + Math.sin(time * 0.21 + cloud.phase) * 0.5;
      child.rotation.z = Math.sin(time * 0.5 + cloud.phase) * 0.035;
    });
  });
  return (
    <group ref={group}>
      {clouds.map((cloud, index) => (
        <mesh key={index} position={cloud.position} geometry={cloud.geometry}>
          <meshStandardMaterial
            map={cloudTexture(cloud.variant)}
            vertexColors
            alphaTest={0.5}
            roughness={1}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

/** A sheet of net hung far behind everything: the mesh layer of the collage. */
export function NetVeil() {
  const veil = useRef<THREE.Mesh>(null);
  const map = useMemo(() => {
    const texture = netTexture().clone();
    texture.repeat.set(7, 6);
    texture.needsUpdate = true;
    return texture;
  }, []);
  useEffect(() => () => map.dispose(), [map]);
  useFrame(({ clock }) => {
    if (!veil.current) return;
    const time = stepped(clock.elapsedTime, 6);
    veil.current.rotation.z = -0.08 + Math.sin(time * 0.3) * 0.02;
    veil.current.position.x = -13 + Math.sin(time * 0.17) * 0.6;
  });
  return (
    <mesh ref={veil} position={[-13, 3, -27]} rotation={[0, 0, -0.08]}>
      <planeGeometry args={[16, 14]} />
      <meshBasicMaterial
        map={map}
        color={CREAM}
        transparent
        opacity={0.26}
        depthWrite={false}
        toneMapped={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

const CONFETTI_COUNT = 520;

/**
 * Paper scraps hanging in the air around the fall. They are the nearest
 * things to the camera between the ledge and the ship, so they carry the
 * sense of speed.
 */
export function Confetti() {
  const geometry = useMemo(() => {
    const rng = createRng("orbit-space-dust");
    const positions = new Float32Array(CONFETTI_COUNT * 3);
    const colors = new Float32Array(CONFETTI_COUNT * 3);
    const color = new THREE.Color();
    let filled = 0;
    while (filled < CONFETTI_COUNT) {
      const x = -20 + rng() * 34;
      const y = -6 + rng() * 28;
      const z = -16 + rng() * 28;
      // Keep the cockpit view clear; scraps belong to the journey.
      if (x * x + y * y + z * z < 36) continue;
      positions[filled * 3] = x;
      positions[filled * 3 + 1] = y;
      positions[filled * 3 + 2] = z;
      color.set(rng() < 0.3 ? CREAM : CLAY[Math.floor(rng() * CLAY.length)]!);
      colors[filled * 3] = color.r;
      colors[filled * 3 + 1] = color.g;
      colors[filled * 3 + 2] = color.b;
      filled++;
    }
    const value = new THREE.BufferGeometry();
    value.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    value.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return value;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const map = useMemo(() => scrapTexture(), []);
  return (
    <points frustumCulled={false} geometry={geometry}>
      <pointsMaterial
        map={map}
        vertexColors
        size={0.2}
        sizeAttenuation
        alphaTest={0.5}
        toneMapped={false}
      />
    </points>
  );
}

/**
 * Far stitches embroidered on the sky. The flight moves them at a tenth of
 * the camera's speed, so they read as distant while the camera drops.
 */
export function CrossStitches({ fieldRef }: { fieldRef: React.RefObject<THREE.Points | null> }) {
  const points = useMemo(() => {
    const values = new Float32Array(220 * 3);
    for (let index = 0; index < 220; index++) {
      const a = Math.sin(index * 12.9898) * 43758.5453;
      const b = Math.sin(index * 78.233 + 4.1) * 24634.6345;
      const c = Math.sin(index * 39.425 + 9.7) * 13579.2468;
      values[index * 3] = (a - Math.floor(a) - 0.5) * 34;
      values[index * 3 + 1] = (b - Math.floor(b) - 0.5) * 20;
      values[index * 3 + 2] = -4 - (c - Math.floor(c)) * 28;
    }
    return values;
  }, []);
  const map = useMemo(() => crossTexture(), []);
  useFrame((state) => {
    if (!fieldRef.current) return;
    fieldRef.current.rotation.y = Math.sin(stepped(state.clock.elapsedTime, 6) * 0.07) * 0.018;
  });
  return (
    <points ref={fieldRef} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[points, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={map}
        color={CREAM}
        size={0.16}
        sizeAttenuation
        transparent
        opacity={0.85}
        alphaTest={0.3}
        depthWrite={false}
        toneMapped={false}
      />
    </points>
  );
}

// ---------------------------------------------------------------- worlds

const RADIUS = 0.9;

function crumpledGeometry(seed: string): THREE.BufferGeometry {
  const rng = createRng(`discovery-crumple:${seed}`);
  const base = new THREE.IcosahedronGeometry(RADIUS, 2);
  const position = base.getAttribute("position");
  // Icosahedron detail geometry is not indexed: move matching corners together.
  const moved = new Map<string, number>();
  const point = new THREE.Vector3();
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index);
    const key = `${point.x.toFixed(3)},${point.y.toFixed(3)},${point.z.toFixed(3)}`;
    let scale = moved.get(key);
    if (scale === undefined) {
      scale = 0.82 + rng() * 0.3;
      moved.set(key, scale);
    }
    point.multiplyScalar(scale);
    position.setXYZ(index, point.x, point.y, point.z);
  }
  base.computeVertexNormals();
  return base;
}

function thumbedGeometry(seed: string): THREE.BufferGeometry {
  const rng = createRng(`discovery-thumbs:${seed}`);
  const base = new THREE.SphereGeometry(RADIUS, 28, 20);
  const dents = Array.from({ length: 5 }, () =>
    new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
  );
  const position = base.getAttribute("position");
  const point = new THREE.Vector3();
  const direction = new THREE.Vector3();
  for (let index = 0; index < position.count; index++) {
    point.fromBufferAttribute(position, index);
    direction.copy(point).normalize();
    let press = 0;
    for (const dent of dents) {
      const near = Math.max(0, direction.dot(dent) - 0.86) / 0.14;
      press = Math.max(press, near * near * (3 - 2 * near));
    }
    point.multiplyScalar(1 - press * 0.1);
    point.y *= 0.94;
    position.setXYZ(index, point.x, point.y, point.z);
  }
  base.computeVertexNormals();
  return base;
}

function looseStrand(): THREE.BufferGeometry {
  const points = [
    new THREE.Vector3(0.55, -0.62, 0.3),
    new THREE.Vector3(0.95, -0.95, 0.42),
    new THREE.Vector3(0.75, -1.35, 0.3),
    new THREE.Vector3(1.05, -1.62, 0.36),
    new THREE.Vector3(0.9, -1.95, 0.25),
  ];
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 20, 0.035, 5);
}

function useOwned<T extends { dispose(): void }>(make: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller lists what the value is made from
  const value = useMemo(make, deps);
  useEffect(() => () => value.dispose(), [value]);
  return value;
}

function WorldBody({
  kind,
  id,
  base,
  accent,
}: {
  kind: WorldKind;
  id: string;
  base: string;
  accent: string;
}) {
  const crumple = useOwned(
    () => (kind === "crumple" ? crumpledGeometry(id) : new THREE.BufferGeometry()),
    [kind, id],
  );
  const thumbed = useOwned(
    () => (kind === "marble" ? thumbedGeometry(id) : new THREE.BufferGeometry()),
    [kind, id],
  );
  const strand = useOwned(
    () => (kind === "yarn" ? looseStrand() : new THREE.BufferGeometry()),
    [kind],
  );
  const dyed = useOwned(() => {
    if (kind === "quilt") {
      const texture = patchTexture([base, accent, CREAM, clay(accent, [0.78, 0.84])], id);
      texture.repeat.set(3, 2);
      return texture;
    }
    if (kind === "marble") return marbleTexture(base, accent, id);
    if (kind === "yarn") {
      const texture = yarnTexture().clone();
      texture.repeat.set(2.2, 1.2);
      texture.needsUpdate = true;
      return texture;
    }
    if (kind === "net") {
      const texture = netTexture().clone();
      texture.repeat.set(9, 5);
      texture.needsUpdate = true;
      return texture;
    }
    return new THREE.Texture();
  }, [kind, id, base, accent]);
  const spots = useMemo(() => {
    const rng = createRng(`discovery-spots:${id}`);
    return Array.from({ length: 7 }, () => {
      const normal = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
      return {
        position: normal
          .clone()
          .multiplyScalar(RADIUS * 0.985)
          .toArray(),
        quaternion: new THREE.Quaternion()
          .setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
          .toArray(),
        size: 0.14 + rng() * 0.14,
      };
    });
  }, [id]);

  if (kind === "yarn") {
    return (
      <>
        <mesh>
          <sphereGeometry args={[RADIUS, 28, 20]} />
          <meshStandardMaterial map={dyed} color={base} roughness={1} />
        </mesh>
        <mesh geometry={strand}>
          <meshStandardMaterial color={base} roughness={1} />
        </mesh>
        {([-1, 1] as const).map((side) => (
          <group key={side} rotation={[0.25 * side, 0, 0.55 * side + 0.2]}>
            <mesh>
              <cylinderGeometry args={[0.028, 0.02, 2.9, 6]} />
              <meshStandardMaterial color="#e9c79a" roughness={0.6} />
            </mesh>
            <mesh position={[0, 1.47, 0]}>
              <sphereGeometry args={[0.075, 8, 6]} />
              <meshStandardMaterial color={accent} roughness={0.5} flatShading />
            </mesh>
          </group>
        ))}
      </>
    );
  }
  if (kind === "crumple") {
    return (
      <mesh geometry={crumple}>
        <meshStandardMaterial
          map={crumpleTexture()}
          color={clay(base, [0.8, 0.88])}
          roughness={1}
          flatShading
        />
      </mesh>
    );
  }
  if (kind === "quilt") {
    return (
      <mesh>
        <sphereGeometry args={[RADIUS, 28, 20]} />
        <meshStandardMaterial map={dyed} roughness={1} />
      </mesh>
    );
  }
  if (kind === "net") {
    return (
      <>
        <mesh>
          <icosahedronGeometry args={[RADIUS * 0.56, 1]} />
          <meshStandardMaterial color={base} roughness={0.7} flatShading />
        </mesh>
        <mesh position={[0.3, 0.34, 0.2]}>
          <icosahedronGeometry args={[0.2, 0]} />
          <meshStandardMaterial color={accent} roughness={0.7} flatShading />
        </mesh>
        <mesh>
          <sphereGeometry args={[RADIUS, 24, 16]} />
          <meshStandardMaterial
            map={dyed}
            color={CREAM}
            alphaTest={0.45}
            roughness={1}
            side={THREE.DoubleSide}
          />
        </mesh>
      </>
    );
  }
  if (kind === "felt") {
    return (
      <>
        <mesh>
          <sphereGeometry args={[RADIUS, 28, 20]} />
          <meshStandardMaterial map={feltTexture()} color={base} roughness={1} />
        </mesh>
        <FeltSpots spots={spots} accent={accent} />
      </>
    );
  }
  return (
    <mesh geometry={thumbed}>
      <meshStandardMaterial map={dyed} roughness={0.55} />
    </mesh>
  );
}

interface Spot {
  position: number[];
  quaternion: number[];
  size: number;
}

/** Felt dots sewn onto a felt ball: one draw call for all of them. */
function FeltSpots({ spots, accent }: { spots: Spot[]; accent: string }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const target = mesh.current;
    if (!target) return;
    const pose = new THREE.Object3D();
    const color = new THREE.Color();
    spots.forEach((spot, index) => {
      pose.position.fromArray(spot.position);
      pose.quaternion.fromArray(spot.quaternion);
      pose.scale.setScalar(spot.size);
      pose.updateMatrix();
      target.setMatrixAt(index, pose.matrix);
      target.setColorAt(index, color.set(index % 3 === 0 ? CREAM : accent));
    });
    target.instanceMatrix.needsUpdate = true;
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
  }, [spots, accent]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, spots.length]}>
      <circleGeometry args={[1, 10]} />
      <meshStandardMaterial
        map={feltTexture()}
        roughness={1}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </instancedMesh>
  );
}

const STITCH_COUNT = 30;
const RING_RADIUS = 1.3;

/** A loop of running stitch around the world, with a button sliding along it. */
function StitchedRing({ accent, selected }: { accent: string; selected: boolean }) {
  const stitches = useRef<THREE.InstancedMesh>(null);
  const loop = useRef<THREE.Group>(null);
  useEffect(() => {
    const mesh = stitches.current;
    if (!mesh) return;
    const pose = new THREE.Object3D();
    for (let index = 0; index < STITCH_COUNT; index++) {
      const angle = (index / STITCH_COUNT) * Math.PI * 2;
      pose.position.set(Math.cos(angle) * RING_RADIUS, 0, Math.sin(angle) * RING_RADIUS);
      pose.rotation.set(0, -angle + Math.PI / 2, 0);
      pose.updateMatrix();
      mesh.setMatrixAt(index, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);
  useFrame(({ clock }) => {
    if (loop.current) loop.current.rotation.y = stepped(clock.elapsedTime) * (selected ? 0.9 : 0.3);
  });
  return (
    <group rotation={[0.42, 0.25, 0.12]}>
      <group ref={loop}>
        <instancedMesh ref={stitches} args={[undefined, undefined, STITCH_COUNT]}>
          <boxGeometry args={[0.15, 0.034, 0.034]} />
          <meshStandardMaterial color={selected ? INK : CREAM} roughness={1} />
        </instancedMesh>
        <group position={[RING_RADIUS, 0, 0]} rotation={[Math.PI / 2, 0, 0.4]}>
          <mesh>
            <cylinderGeometry args={[0.17, 0.17, 0.05, 12]} />
            <meshStandardMaterial color={accent} roughness={0.5} flatShading />
          </mesh>
          <mesh>
            <torusGeometry args={[0.13, 0.03, 5, 12]} />
            <meshStandardMaterial color={accent} roughness={0.5} />
          </mesh>
          {[-0.05, 0.05].map((x) => (
            <mesh key={x} position={[x, 0.027, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.026, 6]} />
              <meshBasicMaterial color={INK} toneMapped={false} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

/**
 * What a person makes, as felt charms dangling off the side of their world:
 * a note for music, a camera for photography. Up to three.
 */
function CraftCharms({ crafts, phase }: { crafts: readonly string[]; phase: number }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const time = stepped(clock.elapsedTime);
    group.current?.children.forEach((charm, index) => {
      charm.rotation.z = Math.sin(time * 1.6 + phase + index * 1.9) * 0.16;
      charm.rotation.y = Math.sin(time * 0.8 + phase * 2 + index) * 0.5;
    });
  });
  return (
    <group ref={group}>
      {crafts.slice(0, 3).map((craft, index) => {
        const x = -0.4 - index * 0.4;
        const top = -Math.sqrt(Math.max(0, RADIUS * RADIUS - x * x)) + 0.06;
        return (
          <group key={craft} position={[x, top, 0.14]}>
            {/* The picture is twice as tall as wide: thread above, charm below. */}
            <mesh position={[0, -0.46 - (index % 2) * 0.06, 0]}>
              <planeGeometry args={[0.46, 0.92]} />
              <meshBasicMaterial
                map={charmTexture(craft)}
                transparent
                alphaTest={0.4}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** The first picture a person has put up: it flies from their world. */
function firstWork(creator: DiscoveryCreator): string | null {
  for (const module of creator.profile.modules) {
    if (module.kind === "photos") {
      const src = module.items[0]?.src;
      if (src) return src;
    }
  }
  for (const module of creator.profile.modules) {
    if (module.kind !== "moodboard") continue;
    for (const item of module.items) {
      if (item.kind === "image" && item.src) return item.src;
    }
  }
  return null;
}

function useWorkTexture(src: string | null): THREE.Texture | null {
  const [loaded, setLoaded] = useState<{ src: string; texture: THREE.Texture } | null>(null);
  useEffect(() => {
    if (!src) return;
    let alive = true;
    let made: THREE.Texture | null = null;
    imageTexture(src, 256, 200)
      .then((texture) => {
        made = texture;
        if (alive) setLoaded({ src, texture });
        else texture.dispose();
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      made?.dispose();
    };
  }, [src]);
  return loaded && loaded.src === src ? loaded.texture : null;
}

export function SoftWorld({
  creator,
  position,
  size = 1,
  selected,
  onSelect,
}: {
  creator: DiscoveryCreator;
  position: [number, number, number];
  /** Smaller on a phone, where the gap between the panels is narrow. */
  size?: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const tag = useRef<THREE.Group>(null);
  const greeter = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const kind = worldKind(creator.id);
  const base = useMemo(() => clay(creator.planetColor), [creator.planetColor]);
  const accent = useMemo(() => clay(creator.planetAccent, [0.56, 0.7]), [creator.planetAccent]);
  const phase = useMemo(() => (hash(creator.id) % 628) / 100, [creator.id]);
  const work = useWorkTexture(useMemo(() => firstWork(creator), [creator]));
  const label = useOwned(
    () => tagTexture(`@${creator.profile.username}`, CREAM),
    [creator.profile.username],
  );
  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  useFrame((state, delta) => {
    const time = stepped(state.clock.elapsedTime);
    if (body.current) {
      body.current.rotation.y = time * 0.22 + phase;
      body.current.rotation.z = Math.sin(time * 0.5 + phase) * 0.06;
    }
    if (group.current) {
      const target = size * (selected ? 1.26 : hovered ? 1.1 : 1);
      const scale = THREE.MathUtils.lerp(group.current.scale.x, target, 1 - Math.exp(-8 * delta));
      group.current.scale.setScalar(scale);
      // A slow pendulum: the world swings from a thread far above.
      const swing = Math.sin(time * (hovered ? 2.4 : 0.8) + phase) * (hovered ? 0.07 : 0.035);
      group.current.position.x = position[0] + swing * 3;
      group.current.position.y = position[1] + Math.sin(time * 0.8 + position[0]) * 0.1;
      group.current.rotation.z = swing;
    }
    if (greeter.current) {
      // Pops up in a few stop-motion steps.
      greeter.current.scale.setScalar(
        REDUCED ? 0.46 : Math.min(0.46, greeter.current.scale.x + delta * 2.4),
      );
    }
    if (tag.current) {
      tag.current.rotation.z = -0.1 + Math.sin(time * 1.3 + phase * 2) * 0.09;
      tag.current.rotation.y = Math.sin(time * 0.9 + phase) * 0.22;
    }
  });

  return (
    <group
      ref={group}
      position={position}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* The thread everything hangs from. */}
      <mesh position={[0, 8 + RADIUS, 0]}>
        <cylinderGeometry args={[0.013, 0.013, 16, 4]} />
        <meshBasicMaterial color={CREAM} toneMapped={false} />
      </mesh>
      <group ref={body}>
        <WorldBody kind={kind} id={creator.id} base={base} accent={accent} />
      </group>
      <StitchedRing accent={accent} selected={selected} />

      {/* The picked person comes out to stand on their world. */}
      {selected ? (
        <group
          ref={greeter}
          position={[-0.36, RADIUS * 0.86, 0.3]}
          rotation={[0.1, 0.25, 0.3]}
          scale={0.01}
        >
          <Avatar doc={creator.profile.avatar} motion="perform" />
        </group>
      ) : null}

      {/* Their work, flown as a flag from a little wooden crossbar. */}
      <group position={[0.2, RADIUS - 0.08, 0.1]} rotation={[0, 0, -0.1]}>
        <mesh position={[0, 0.5, 0]}>
          <cylinderGeometry args={[0.022, 0.026, 1.0, 5]} />
          <meshStandardMaterial color="#e9c79a" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.98, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.02, 0.02, 0.84, 5]} />
          <meshStandardMaterial color="#e9c79a" roughness={0.7} />
        </mesh>
        <group position={[0, 0.66, 0.02]}>
          <ClothPiece w={0.76} h={0.6} texture={work} phase={phase} blank={accent} sway={1.4} />
        </group>
      </group>

      <CraftCharms crafts={creator.profile.crafts} phase={phase} />

      {/* Their handle on a paper tag, tied on underneath. */}
      {/* On a phone the tags crowd each other, so only the chosen world wears one. */}
      <group position={[0.12, -RADIUS + 0.04, 0.2]} visible={size >= 1 || selected || hovered}>
        <mesh position={[0, -0.16, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.34, 4]} />
          <meshBasicMaterial color={CREAM} toneMapped={false} />
        </mesh>
        <group ref={tag} position={[0, -0.33, 0]}>
          <mesh position={[0.52, -0.02, 0]}>
            <planeGeometry args={[1.2, 0.45]} />
            <meshBasicMaterial
              map={label}
              transparent
              alphaTest={0.4}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}
