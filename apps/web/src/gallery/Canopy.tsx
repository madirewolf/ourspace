import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createRng } from "@ourspace/core";
import { merge, place } from "../components/geometry";
import { moonShape, netTexture, starShape } from "./paperRoom";

const NX = 18;
const NZ = 2;

interface Swag {
  z: number;
  depth: number;
  sag: number;
  phase: number;
  color: string;
}

function buildSwags(swags: Swag[]) {
  const perSwag = (NX + 1) * (NZ + 1);
  const positions = new Float32Array(swags.length * perSwag * 3);
  const colors = new Float32Array(swags.length * perSwag * 3);
  const uvs = new Float32Array(swags.length * perSwag * 2);
  const indices: number[] = [];
  const color = new THREE.Color();
  swags.forEach((swag, k) => {
    color.set(swag.color);
    const base = k * perSwag;
    for (let i = 0; i <= NX; i++) {
      for (let j = 0; j <= NZ; j++) {
        const v = base + i * (NZ + 1) + j;
        colors.set([color.r, color.g, color.b], v * 3);
        uvs.set([(i / NX) * 14, (j / NZ) * 2.2], v * 2);
        if (i < NX && j < NZ) {
          const a = v;
          const b = v + 1;
          const c = v + NZ + 1;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

function poseSwags(
  geometry: THREE.BufferGeometry,
  swags: Swag[],
  width: number,
  top: number,
  t: number,
) {
  const position = geometry.attributes.position;
  if (!position) return;
  const perSwag = (NX + 1) * (NZ + 1);
  swags.forEach((swag, k) => {
    const breathe = 1 + 0.07 * Math.sin(t * 0.8 + swag.phase);
    for (let i = 0; i <= NX; i++) {
      const u = i / NX;
      const belly = 4 * u * (1 - u);
      for (let j = 0; j <= NZ; j++) {
        const w = j / NZ - 0.5;
        const y =
          top -
          swag.sag * breathe * belly -
          0.07 * belly * Math.sin(u * 9 + t * 1.3 + swag.phase * 2 + j * 1.4) -
          Math.abs(w) * 0.12 * belly;
        const z = swag.z + w * swag.depth + 0.06 * belly * Math.sin(u * 5 + t * 0.9 + swag.phase);
        position.setXYZ(k * perSwag + i * (NZ + 1) + j, (u - 0.5) * width, y, z);
      }
    }
  });
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

/**
 * The ceiling is cloth: wide felt swags and see-through net slung from wall to
 * wall, breathing in stop-motion steps (12 a second).
 */
export function Canopy({
  length,
  front,
  width,
  top,
  colors,
}: {
  length: number;
  front: number;
  width: number;
  top: number;
  colors: string[];
}) {
  const { cloth, net } = useMemo(() => {
    const rng = createRng("ourspace:gallery:canopy");
    const cloth: Swag[] = [];
    const net: Swag[] = [];
    let index = 0;
    for (let z = front - 1.2; z > -length + 0.6; z -= 1.75) {
      const swag: Swag = {
        z,
        depth: 1.5 + rng() * 0.5,
        sag: 0.55 + rng() * 0.45,
        phase: rng() * 6,
        color: colors[index % colors.length] ?? "#ffffff",
      };
      (index % 3 === 1 ? net : cloth).push(swag);
      index++;
    }
    return { cloth, net };
  }, [length, front, colors]);
  const geometry = useMemo(() => {
    const built = { cloth: buildSwags(cloth), net: buildSwags(net) };
    poseSwags(built.cloth, cloth, width, top, 0);
    poseSwags(built.net, net, width, top, 0);
    return built;
  }, [cloth, net, width, top]);
  const mesh = useMemo(() => netTexture(), []);
  useEffect(() => () => mesh.dispose(), [mesh]);
  useEffect(
    () => () => {
      geometry.cloth.dispose();
      geometry.net.dispose();
    },
    [geometry],
  );
  const tick = useRef(-1);
  useFrame(({ clock }) => {
    const now = Math.floor(clock.elapsedTime * 12);
    if (now === tick.current) return;
    tick.current = now;
    poseSwags(geometry.cloth, cloth, width, top, now / 12);
    poseSwags(geometry.net, net, width, top, now / 12);
  });
  return (
    <group>
      <mesh geometry={geometry.cloth}>
        <meshStandardMaterial vertexColors roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geometry.net}>
        <meshStandardMaterial
          vertexColors
          map={mesh}
          alphaTest={0.4}
          roughness={1}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/**
 * Paper cut-outs on threads: stars, moons and dots that turn a notch at a
 * time (8 a second), each in a color from the work.
 */
export function Mobiles({
  length,
  top,
  colors,
  intro,
  visitor,
}: {
  length: number;
  top: number;
  colors: string[];
  /** Seconds since the room was shown: the mobiles are let down on their threads. */
  intro: React.MutableRefObject<number>;
  /** The visitor: walking under a mobile sets it spinning. */
  visitor: React.RefObject<THREE.Group | null>;
}) {
  const { shapes, items, threads } = useMemo(() => {
    const rng = createRng("ourspace:gallery:mobiles");
    const shapes = [new THREE.CircleGeometry(0.15, 14), starShape(0.2), moonShape(0.19)];
    const items: Array<{
      x: number;
      y: number;
      z: number;
      shape: number;
      color: string;
      phase: number;
    }> = [];
    const count = Math.min(14, Math.max(5, Math.round(length / 1.3)));
    const strings: THREE.BufferGeometry[] = [];
    for (let index = 0; index < count; index++) {
      const side = index % 2 === 0 ? -1 : 1;
      const x = side * (0.9 + rng() * 2.4);
      const z = 1.2 - ((index + 0.5) / count) * (length - 0.8);
      const y = 2.75 + rng() * 0.55;
      items.push({
        x,
        y,
        z,
        shape: index % 3,
        color: colors[(index * 2 + 1) % colors.length] ?? "#ffffff",
        phase: rng() * 6,
      });
      const run = top - y - 0.15;
      strings.push(
        place(new THREE.CylinderGeometry(0.006, 0.006, run, 3), [x, y + 0.18 + run / 2, z]),
      );
    }
    return { shapes, items, threads: merge(strings) };
  }, [length, top, colors]);
  useEffect(
    () => () => {
      shapes.forEach((shape) => shape.dispose());
      threads.dispose();
    },
    [shapes, threads],
  );
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const whole = useRef<THREE.Group>(null);
  /** Extra spin per mobile, from a flick or from someone walking under it. */
  const spin = useRef<number[]>([]);
  const turned = useRef<number[]>([]);
  const tick = useRef(-1);
  useFrame(({ clock }) => {
    const now = Math.floor(clock.elapsedTime * 10);
    if (now === tick.current) return;
    tick.current = now;
    const t = now / 10;
    if (whole.current) {
      const down = Math.min(1, Math.max(0, (intro.current - 0.9) / 0.7));
      whole.current.position.y = (1 - Math.round((1 - (1 - down) ** 3) * 5) / 5) * 1.6;
    }
    const who = visitor.current?.position;
    items.forEach((item, index) => {
      const mesh = refs.current[index];
      if (!mesh) return;
      if (who && Math.hypot(who.x - item.x, who.z - item.z) < 1.1) {
        spin.current[index] = Math.max(spin.current[index] ?? 0, 0.55);
      }
      const extra = spin.current[index] ?? 0;
      turned.current[index] = (turned.current[index] ?? 0) + extra;
      spin.current[index] = extra * 0.9 < 0.01 ? 0 : extra * 0.9;
      mesh.rotation.y = 1.3 * Math.sin(t * 0.55 + item.phase) + (turned.current[index] ?? 0);
      mesh.rotation.z = 0.12 * Math.sin(t * 0.9 + item.phase * 2) + extra * 0.25;
    });
  });
  return (
    <group ref={whole}>
      <mesh geometry={threads}>
        <meshBasicMaterial color="#fffaf0" />
      </mesh>
      {items.map((item, index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            refs.current[index] = mesh;
          }}
          geometry={shapes[item.shape]}
          position={[item.x, item.y, item.z]}
          onClick={(event) => {
            event.stopPropagation();
            spin.current[index] = 1.4;
          }}
          onPointerOver={() => {
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "";
          }}
        >
          <meshStandardMaterial color={item.color} roughness={1} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

const SCRAPS = 28;

/**
 * Paper scraps kicked up by the visitor's feet. They hop and settle in
 * stop-motion steps (12 a second), then are swept away.
 */
export function Scraps({
  visitor,
  moving,
  colors,
}: {
  visitor: React.RefObject<THREE.Group | null>;
  moving: React.MutableRefObject<boolean>;
  colors: string[];
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => new THREE.PlaneGeometry(0.11, 0.075), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const bits = useMemo(
    () =>
      Array.from({ length: SCRAPS }, () => ({
        age: 99,
        x: 0,
        y: -1,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        turn: 0,
        roll: 0,
      })),
    [],
  );
  const next = useRef(0);
  const tick = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    const target = mesh.current;
    if (!target) return;
    const color = new THREE.Color();
    for (let index = 0; index < SCRAPS; index++) {
      color.set(index % 4 === 3 ? "#fffdf6" : (colors[index % colors.length] ?? "#ffffff"));
      target.setColorAt(index, color);
    }
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
  }, [colors]);
  useFrame(({ clock }) => {
    const now = Math.floor(clock.elapsedTime * 12);
    if (now === tick.current) return;
    tick.current = now;
    const target = mesh.current;
    if (!target) return;
    const step = 1 / 12;
    const who = visitor.current;
    if (who && moving.current && now % 2 === 0) {
      const bit = bits[next.current % SCRAPS];
      next.current++;
      if (bit) {
        // Pseudo-random but repeatable: scraps fly out behind the heels.
        const a = now * 2.399;
        const back = who.rotation.y + Math.PI + Math.sin(a) * 0.9;
        bit.age = 0;
        bit.x = who.position.x + Math.sin(a * 1.7) * 0.12;
        bit.y = 0.06;
        bit.z = who.position.z + Math.cos(a * 1.3) * 0.12;
        bit.vx = Math.sin(back) * (0.5 + 0.4 * Math.abs(Math.sin(a * 3.1)));
        bit.vz = Math.cos(back) * (0.5 + 0.4 * Math.abs(Math.sin(a * 3.1)));
        bit.vy = 1.5 + 0.9 * Math.abs(Math.cos(a * 2.3));
        bit.turn = a;
        bit.roll = Math.sin(a * 5.1) * 6;
      }
    }
    bits.forEach((bit, index) => {
      if (bit.age < 4) {
        bit.age += step;
        if (bit.y > 0.012 || bit.vy > 0) {
          bit.vy -= 5.2 * step;
          bit.x += bit.vx * step;
          bit.y = Math.max(0.012, bit.y + bit.vy * step);
          bit.z += bit.vz * step;
          bit.turn += bit.roll * step;
        }
      }
      const landed = bit.y <= 0.0125;
      const fade = bit.age > 3.2 ? Math.max(0, 1 - (bit.age - 3.2) / 0.8) : 1;
      dummy.position.set(bit.x, bit.age < 4 ? bit.y : -1, bit.z);
      dummy.rotation.set(landed ? -Math.PI / 2 : bit.turn, bit.turn * 0.7, landed ? bit.turn : 0);
      dummy.scale.setScalar(fade);
      dummy.updateMatrix();
      target.setMatrixAt(index, dummy.matrix);
    });
    target.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, SCRAPS]} frustumCulled={false}>
      <meshStandardMaterial roughness={1} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

const MOTES = 46;

/**
 * Flecks of paper adrift in the room's air, so the space between the walls
 * has layers too. They drift and tumble in stop-motion steps (8 a second).
 */
export function Motes({ length, colors }: { length: number; colors: string[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => new THREE.PlaneGeometry(0.06, 0.045), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const motes = useMemo(() => {
    const rng = createRng("ourspace:gallery:motes");
    return Array.from({ length: MOTES }, () => ({
      x: (rng() - 0.5) * 6.4,
      y: 0.5 + rng() * 2.6,
      z: 0.6 - rng() * length,
      phase: rng() * 20,
      speed: 0.4 + rng() * 0.7,
      size: 0.5 + rng() * 0.8,
    }));
  }, [length]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tick = useRef(-1);
  useEffect(() => {
    const target = mesh.current;
    if (!target) return;
    const color = new THREE.Color();
    for (let index = 0; index < MOTES; index++) {
      color.set(index % 3 === 0 ? "#fffdf6" : (colors[index % colors.length] ?? "#ffffff"));
      target.setColorAt(index, color);
    }
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
  }, [colors]);
  useFrame(({ clock }) => {
    const now = Math.floor(clock.elapsedTime * 8);
    if (now === tick.current) return;
    tick.current = now;
    const target = mesh.current;
    if (!target) return;
    const t = now / 8;
    motes.forEach((mote, index) => {
      const drift = t * mote.speed + mote.phase;
      // Slowly sinking, wrapping back to the top like dust in a sunbeam.
      const fall = (((mote.y - t * 0.035 * mote.speed) % 2.8) + 2.8) % 2.8;
      dummy.position.set(
        mote.x + 0.22 * Math.sin(drift * 0.6),
        0.4 + fall,
        mote.z + 0.18 * Math.cos(drift * 0.45),
      );
      dummy.rotation.set(drift * 0.8, drift * 0.5, drift * 0.3);
      dummy.scale.setScalar(mote.size);
      dummy.updateMatrix();
      target.setMatrixAt(index, dummy.matrix);
    });
    target.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, MOTES]} frustumCulled={false}>
      <meshStandardMaterial roughness={1} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}
