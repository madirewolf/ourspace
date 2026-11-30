import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/**
 * A work printed on cloth and pinned by its top edge. It sways in stop-motion
 * steps (12 a second), more at the hem than at the pins.
 */
export function ClothPiece({
  w,
  h,
  texture,
  phase,
  blank = "#f6f2ea",
  sway: amount = 1,
}: {
  w: number;
  h: number;
  texture: THREE.Texture | null;
  phase: number;
  /** Color shown until the work has loaded. */
  blank?: string;
  /** 1 is a light indoor draught. */
  sway?: number;
}) {
  const geometry = useMemo(() => new THREE.PlaneGeometry(w, h, 10, 8), [w, h]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const rest = useMemo(
    () => Float32Array.from(geometry.attributes.position?.array ?? []),
    [geometry],
  );
  const tick = useRef(-1);
  useFrame(({ clock }) => {
    const now = Math.floor(clock.elapsedTime * 12);
    if (now === tick.current) return;
    tick.current = now;
    const t = now / 12;
    const position = geometry.attributes.position;
    if (!position) return;
    for (let i = 0; i < position.count; i++) {
      const x = rest[i * 3] ?? 0;
      const y = rest[i * 3 + 1] ?? 0;
      const hang = (h / 2 - y) / h; // 0 at the pins, 1 at the hem
      const sway =
        0.06 * Math.sin(x * 3.1 + t * 1.7 + phase) +
        0.035 * Math.sin(y * 4.3 - t * 1.1 + phase * 2);
      position.setZ(i, 0.05 + hang * (0.04 + sway * amount));
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  });
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial
        map={texture}
        color={texture ? "#ffffff" : blank}
        roughness={1}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
