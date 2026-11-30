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
}: {
  length: number;
  top: number;
  colors: string[];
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
      const z = 1.2 - ((index + 0.5) / count) * (length + 0.4);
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
  const tick = useRef(-1);
  useFrame(({ clock }) => {
    const now = Math.floor(clock.elapsedTime * 8);
    if (now === tick.current) return;
    tick.current = now;
    const t = now / 8;
    items.forEach((item, index) => {
      const mesh = refs.current[index];
      if (!mesh) return;
      mesh.rotation.y = 1.3 * Math.sin(t * 0.55 + item.phase);
      mesh.rotation.z = 0.12 * Math.sin(t * 0.9 + item.phase * 2);
    });
  });
  return (
    <group>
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
        >
          <meshStandardMaterial color={item.color} roughness={1} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}
