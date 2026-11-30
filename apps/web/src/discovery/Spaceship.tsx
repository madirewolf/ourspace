import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Bunting } from "../components/Bunting";
import { cardTexture, feltTexture, netTexture } from "./softTextures";

// The ship is folded from card and sewn: cream hull, clay-coloured panels.
const CARD = "#fff3e8";
const INK = "#4a1f2b";
const PINK = "#ff8fb0";
const ROSE = "#f7a8b4";
const LILAC = "#b79cf5";
const BUTTER = "#ffd36e";
const MINT = "#7fd6b8";

interface SpaceshipProps {
  rootRef: RefObject<THREE.Group | null>;
  canopyLeftRef: RefObject<THREE.Group | null>;
  canopyRightRef: RefObject<THREE.Group | null>;
}

function Wing({ side }: { side: -1 | 1 }) {
  const shape = useMemo(() => {
    const value = new THREE.Shape();
    value.moveTo(0.55, -1.35);
    value.lineTo(3.45, -0.25);
    value.lineTo(3.05, 1.05);
    value.lineTo(0.45, 0.58);
    value.closePath();
    return value;
  }, []);
  // Running stitch just inside the leading and trailing edges.
  const stitches = useMemo(() => {
    const edges: Array<[[number, number], [number, number]]> = [
      [
        [0.7, -1.16],
        [3.22, -0.2],
      ],
      [
        [3.22, -0.2],
        [2.92, 0.88],
      ],
      [
        [2.92, 0.88],
        [0.62, 0.46],
      ],
    ];
    const list: Array<{ x: number; y: number; angle: number }> = [];
    for (const [from, to] of edges) {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const count = Math.floor(length / 0.26);
      for (let index = 0; index < count; index++) {
        const along = (index + 0.5) / count;
        list.push({
          x: from[0] + (to[0] - from[0]) * along,
          y: from[1] + (to[1] - from[1]) * along,
          angle: Math.atan2(to[1] - from[1], to[0] - from[0]),
        });
      }
    }
    return list;
  }, []);
  const mesh = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!mesh.current) return;
    const pose = new THREE.Object3D();
    stitches.forEach((stitch, index) => {
      pose.position.set(stitch.x, stitch.y, -0.012);
      pose.rotation.set(0, 0, stitch.angle);
      pose.updateMatrix();
      mesh.current?.setMatrixAt(index, pose.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  }, [stitches]);

  return (
    <group position={[0, -0.24, 0.35]} rotation={[Math.PI / 2, 0, 0]} scale={[side, 1, 1]}>
      <mesh>
        <extrudeGeometry args={[shape, { depth: 0.14, bevelEnabled: false, steps: 1 }]} />
        <meshStandardMaterial map={cardTexture()} color={LILAC} roughness={1} flatShading />
      </mesh>
      <instancedMesh ref={mesh} args={[undefined, undefined, stitches.length]}>
        <boxGeometry args={[0.15, 0.035, 0.02]} />
        <meshStandardMaterial color={CARD} roughness={1} />
      </instancedMesh>
    </group>
  );
}

/** Sewing buttons where a ship would have switches: two draw calls for all ten. */
function ConsoleButtons() {
  const buttons = useRef<THREE.InstancedMesh>(null);
  const holes = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const colors = [MINT, PINK, BUTTER, LILAC, CARD];
    const pose = new THREE.Object3D();
    const hole = new THREE.Object3D();
    const color = new THREE.Color();
    for (let index = 0; index < 10; index++) {
      const row = Math.floor(index / 5);
      const column = index % 5;
      pose.position.set(-1.04 + column * 0.52, 0.94 - row * 0.11, 1.14 + row * 0.13);
      pose.rotation.set(-0.28, 0, 0);
      pose.updateMatrix();
      buttons.current?.setMatrixAt(index, pose.matrix);
      buttons.current?.setColorAt(index, color.set(colors[(index * 3) % colors.length]!));
      for (const side of [0, 1]) {
        hole.position.set(side ? 0.028 : -0.028, 0.019, 0).applyMatrix4(pose.matrix);
        hole.rotation.set(-0.28 - Math.PI / 2, 0, 0);
        hole.updateMatrix();
        holes.current?.setMatrixAt(index * 2 + side, hole.matrix);
      }
    }
    for (const mesh of [buttons.current, holes.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, []);
  return (
    <>
      <instancedMesh ref={buttons} args={[undefined, undefined, 10]}>
        <cylinderGeometry args={[0.085, 0.085, 0.035, 10]} />
        <meshStandardMaterial roughness={0.5} flatShading />
      </instancedMesh>
      <instancedMesh ref={holes} args={[undefined, undefined, 20]}>
        <circleGeometry args={[0.014, 5]} />
        <meshBasicMaterial color={INK} toneMapped={false} />
      </instancedMesh>
    </>
  );
}

const RIBBON_LENGTH = 2.6;
const STILL =
  typeof window !== "undefined" &&
  (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

/**
 * No flame: each engine trails cloth ribbons. They ripple in stop-motion
 * steps, harder toward the loose end.
 */
function Ribbon({
  color,
  offset,
  phase,
}: {
  color: string;
  offset: [number, number];
  phase: number;
}) {
  const geometry = useMemo(() => {
    const value = new THREE.PlaneGeometry(0.2, RIBBON_LENGTH, 1, 14);
    value.rotateX(Math.PI / 2);
    value.translate(0, 0, RIBBON_LENGTH / 2);
    return value;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const tick = useRef(-1);
  useFrame(({ clock }) => {
    const now = STILL ? 0 : Math.floor(clock.elapsedTime * 12);
    if (now === tick.current) return;
    tick.current = now;
    const position = geometry.getAttribute("position");
    for (let index = 0; index < position.count; index++) {
      const along = position.getZ(index) / RIBBON_LENGTH;
      const wave = Math.sin(along * 7 - now * 0.9 + phase) * 0.22 * along;
      const twist = Math.sin(along * 4 - now * 0.5 + phase) * 0.5 * along;
      const side = index % 2 === 0 ? -1 : 1;
      position.setX(index, side * 0.1 * Math.cos(twist) + Math.cos(phase) * wave * 0.5);
      position.setY(index, wave + side * 0.1 * Math.sin(twist));
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  });
  return (
    <mesh geometry={geometry} position={[offset[0], offset[1], 0.05]} frustumCulled={false}>
      <meshStandardMaterial
        map={feltTexture()}
        color={color}
        roughness={1}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function EngineExhaust({ color }: { color: string }) {
  return (
    <group position={[0, 0, 1.92]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.47, 0.47, 0.2, 8, 1, true]} />
        <meshStandardMaterial
          map={cardTexture()}
          color={LILAC}
          roughness={1}
          flatShading
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <circleGeometry args={[0.4, 8]} />
        <meshStandardMaterial map={feltTexture()} color={color} roughness={1} />
      </mesh>
      <Ribbon color={color} offset={[0, 0.12]} phase={0.3} />
      <Ribbon color={BUTTER} offset={[-0.16, -0.08]} phase={2.1} />
      <Ribbon color={CARD} offset={[0.16, -0.08]} phase={4.4} />
    </group>
  );
}

/** Twin canted tail fins: the entry camera glides between them, never through. */
function TailFin({ side }: { side: -1 | 1 }) {
  return (
    <group position={[side * 1.0, 0.5, 3.45]} rotation={[-0.24, 0, -side * 0.38]}>
      <mesh position={[0, 0.62, 0]}>
        <boxGeometry args={[0.12, 1.3, 1.15]} />
        <meshStandardMaterial map={cardTexture()} color={CARD} roughness={1} flatShading />
      </mesh>
      <mesh position={[0, 0.62, 0.6]}>
        <boxGeometry args={[0.14, 1.18, 0.1]} />
        <meshStandardMaterial map={feltTexture()} color={side === -1 ? MINT : PINK} roughness={1} />
      </mesh>
      <mesh position={[0, 1.36, -0.3]}>
        <icosahedronGeometry args={[0.11, 0]} />
        <meshStandardMaterial color={BUTTER} roughness={0.5} flatShading />
      </mesh>
    </group>
  );
}

/**
 * Gull-wing roof panel hinged at the top of the cockpit pillar. Open, it lifts
 * clear of the entry path; closed, it becomes a glass roof above the pilot, so
 * nothing frames across the planets.
 */
function CanopyPanel({ side }: { side: -1 | 1 }) {
  const inward = -side;
  const tulle = useMemo(() => {
    const texture = netTexture().clone();
    texture.repeat.set(1.6, 2.9);
    texture.needsUpdate = true;
    return texture;
  }, []);
  useEffect(() => () => tulle.dispose(), [tulle]);
  return (
    <>
      <mesh position={[inward * 0.8, 0, 0.55]}>
        <boxGeometry args={[1.6, 0.045, 2.85]} />
        <meshStandardMaterial
          map={tulle}
          color={CARD}
          alphaTest={0.45}
          roughness={1}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[inward * 0.8, 0.06, -0.86]}>
        <boxGeometry args={[1.6, 0.07, 0.1]} />
        <meshStandardMaterial map={cardTexture()} color={CARD} roughness={1} />
      </mesh>
      <mesh position={[inward * 0.8, 0.06, 1.96]}>
        <boxGeometry args={[1.6, 0.07, 0.1]} />
        <meshStandardMaterial map={cardTexture()} color={CARD} roughness={1} />
      </mesh>
    </>
  );
}

/**
 * Runtime-built courier craft, folded from card: broad silhouette outside,
 * readable cockpit framing inside. The camera enters between the twin fins and
 * under the raised gull-wing canopy, so no hull mesh needs to pop out of
 * existence during the POV handoff. The scene's own lamp lights it; it carries
 * no lights of its own.
 */
export function Spaceship({ rootRef, canopyLeftRef, canopyRightRef }: SpaceshipProps) {
  const card = cardTexture();
  const felt = feltTexture();
  return (
    <group ref={rootRef}>
      <group name="exterior-hull">
        <mesh position={[0, -0.08, 0.25]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[1.16, 0.52, 6.6, 8, 2, true]} />
          <meshStandardMaterial map={card} color={CARD} roughness={1} flatShading />
        </mesh>
        <mesh position={[0, -0.72, 0.35]}>
          <boxGeometry args={[1.35, 0.34, 5.25]} />
          <meshStandardMaterial map={card} color={ROSE} roughness={1} flatShading />
        </mesh>
        <mesh position={[0, -0.05, -3.2]} scale={[0.62, 0.48, 1.05]}>
          <icosahedronGeometry args={[0.78, 1]} />
          <meshStandardMaterial map={felt} color={PINK} roughness={1} flatShading />
        </mesh>
        <Wing side={-1} />
        <Wing side={1} />

        {([-1, 1] as const).map((side) => (
          <group key={side} position={[side * 1.52, -0.42, 1.05]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.43, 0.52, 3.7, 8, 1]} />
              <meshStandardMaterial map={card} color={BUTTER} roughness={1} flatShading />
            </mesh>
            <EngineExhaust color={side === -1 ? MINT : PINK} />
          </group>
        ))}

        {([-1, 1] as const).map((side) => (
          <TailFin key={side} side={side} />
        ))}
      </group>

      <group name="cockpit-interior">
        {/* Dashboard: a felt pad on a card shelf. */}
        <mesh position={[0, 0.66, 1.02]} rotation={[-0.28, 0, 0]}>
          <boxGeometry args={[3.35, 0.24, 1.42]} />
          <meshStandardMaterial map={card} color={ROSE} roughness={1} flatShading />
        </mesh>
        <mesh position={[0, 0.8, 0.78]} rotation={[-0.28, 0, 0]}>
          <boxGeometry args={[2.7, 0.045, 0.86]} />
          <meshStandardMaterial map={felt} color={LILAC} roughness={1} />
        </mesh>
        <ConsoleButtons />

        {([-1, 1] as const).map((side) => (
          <group key={side}>
            <mesh position={[side * 1.67, 0.68, 1.75]} rotation={[-0.12, 0, side * 0.08]}>
              <boxGeometry args={[0.48, 0.38, 2.8]} />
              <meshStandardMaterial map={card} color={ROSE} roughness={1} flatShading />
            </mesh>
            <mesh position={[side * 1.64, 1.75, -0.18]} rotation={[0.08, 0, side * -0.19]}>
              <boxGeometry args={[0.14, 2.25, 0.16]} />
              <meshStandardMaterial map={card} color={CARD} roughness={1} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 2.72, -0.42]}>
          <boxGeometry args={[3.15, 0.14, 0.18]} />
          <meshStandardMaterial map={card} color={CARD} roughness={1} />
        </mesh>
        {/* Felt flags strung under the roof beam. */}
        <group position={[0, 2.62, -0.3]}>
          <Bunting length={3} count={13} sag={0.16} still={STILL} />
        </group>

        {/* The wheel: a wooden ring on a clay column. */}
        <group position={[0, 1.2, 1.63]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh>
            <torusGeometry args={[0.32, 0.05, 6, 12]} />
            <meshStandardMaterial map={card} color={CARD} roughness={1} flatShading />
          </mesh>
          <mesh position={[0, 0, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.06, 0.42, 6]} />
            <meshStandardMaterial color={MINT} roughness={0.6} flatShading />
          </mesh>
        </group>

        {/* The seat: a cushion. */}
        <group position={[0, 0.3, 3.45]}>
          <mesh position={[0, 0.5, 0.18]} rotation={[-0.1, 0, 0]}>
            <boxGeometry args={[0.86, 0.95, 0.3]} />
            <meshStandardMaterial map={felt} color={PINK} roughness={1} />
          </mesh>
          <mesh position={[0, 1.1, 0.26]} rotation={[-0.1, 0, 0]}>
            <boxGeometry args={[0.52, 0.24, 0.24]} />
            <meshStandardMaterial map={felt} color={LILAC} roughness={1} />
          </mesh>
          <mesh position={[0, 0.06, -0.12]}>
            <boxGeometry args={[0.82, 0.14, 0.62]} />
            <meshStandardMaterial map={felt} color={PINK} roughness={1} />
          </mesh>
        </group>

        <group ref={canopyLeftRef} position={[-1.58, 2.72, 0.45]}>
          <CanopyPanel side={-1} />
        </group>
        <group ref={canopyRightRef} position={[1.58, 2.72, 0.45]}>
          <CanopyPanel side={1} />
        </group>

        {/* The sight: one loop of thread, so nothing sits across the view. */}
        <mesh position={[0, 1.18, 0.18]}>
          <torusGeometry args={[0.47, 0.007, 4, 28]} />
          <meshBasicMaterial color={CARD} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
