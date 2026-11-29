import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const FELT = ["#ff5c8a", "#ffd36e", "#7fd6b8", "#b79cf5", "#ff8a5c"];

/**
 * A string of felt flags hung in a sagging line along local x, facing +z.
 * The tips flutter in stop-motion steps (8 a second).
 */
export function Bunting({
  length,
  count = 9,
  sag = 0.35,
  phase = 0,
  still = false,
}: {
  length: number;
  count?: number;
  sag?: number;
  phase?: number;
  still?: boolean;
}) {
  const { flags, cord } = useMemo(() => {
    const positions: number[] = [];
    const colors: number[] = [];
    const color = new THREE.Color();
    const drop = (x: number) => -sag * (1 - ((2 * x) / length) ** 2);
    const step = length / count;
    const w = step * 0.62;
    for (let i = 0; i < count; i++) {
      const x = -length / 2 + step * (i + 0.5);
      const y = drop(x);
      positions.push(
        x - w / 2,
        drop(x - w / 2),
        0,
        x + w / 2,
        drop(x + w / 2),
        0,
        x,
        y - w * 1.15,
        0,
      );
      color.set(FELT[i % FELT.length] ?? "#ff5c8a");
      for (let v = 0; v < 3; v++) colors.push(color.r, color.g, color.b);
    }
    const flags = new THREE.BufferGeometry();
    flags.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    flags.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    flags.computeVertexNormals();
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const x = -length / 2 + (length * i) / 24;
      points.push(new THREE.Vector3(x, drop(x), 0));
    }
    const cord = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.012, 4);
    return { flags, cord };
  }, [length, count, sag]);
  useEffect(
    () => () => {
      flags.dispose();
      cord.dispose();
    },
    [flags, cord],
  );

  const tick = useRef(-1);
  useFrame(({ clock }) => {
    if (still) return;
    const now = Math.floor(clock.elapsedTime * 8);
    if (now === tick.current) return;
    tick.current = now;
    const position = flags.attributes.position;
    if (!position) return;
    for (let i = 0; i < count; i++) {
      // Only the tip (third vertex of each flag) moves.
      position.setZ(i * 3 + 2, 0.02 + 0.07 * Math.sin(now * 0.55 + i * 1.3 + phase));
    }
    position.needsUpdate = true;
    flags.computeVertexNormals();
  });

  return (
    <group>
      <mesh geometry={cord}>
        <meshStandardMaterial color="#fff8ef" roughness={1} />
      </mesh>
      <mesh geometry={flags}>
        <meshStandardMaterial vertexColors roughness={1} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
