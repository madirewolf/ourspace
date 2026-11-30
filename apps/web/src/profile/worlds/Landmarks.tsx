import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type {
  ModuleDoc,
  MoodboardModule,
  MusicModule,
  PhotosModule,
  TextModule,
} from "@ourspace/core";
import type { RoomPalette } from "../../art/palette";
import { ClothPiece } from "../../components/ClothPiece";
import { useImageTextures } from "./useImageTextures";
import type { WorldPlace } from "./places";

/**
 * The landmark that stands for a module out in the open, on an island or a
 * continent: a cloth banner of the work, a clay gramophone, a pinboard on a
 * post, a little lighthouse for writing. About 2 units tall, base at y = 0.
 */
export function Landmark({ place, palette }: { place: WorldPlace; palette: RoomPalette }) {
  if (place.module) return <ModuleLandmark module={place.module} palette={palette} />;
  switch (place.kind) {
    case "about":
      return <Mailbox palette={palette} />;
    case "song":
      return <Record palette={palette} />;
    case "circles":
      return <Circle palette={palette} />;
    default:
      return <Rocket palette={palette} />;
  }
}

/** A place, standing and pickable, with its paper tag. */
export function PlaceSpot({
  place,
  palette,
  lit,
  labelY = 2.9,
  showTag = true,
  reducedMotion,
  onHover,
  onSelect,
}: {
  place: WorldPlace;
  palette: RoomPalette;
  lit: boolean;
  labelY?: number;
  showTag?: boolean;
  reducedMotion: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
}) {
  return (
    <Pickable
      id={place.id}
      title={place.title}
      line={place.line}
      lit={lit}
      labelY={labelY}
      showTag={showTag}
      reducedMotion={reducedMotion}
      onHover={onHover}
      onSelect={onSelect}
    >
      <Landmark place={place} palette={palette} />
    </Pickable>
  );
}

function Mailbox({ palette }: { palette: RoomPalette }) {
  return (
    <group>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 1.2, 6]} />
        <meshStandardMaterial color={WOOD} roughness={1} flatShading />
      </mesh>
      <mesh position={[0, 1.35, 0]}>
        <boxGeometry args={[0.9, 0.55, 0.6]} />
        <meshStandardMaterial color={palette.accent} roughness={1} flatShading />
      </mesh>
      <mesh position={[0, 1.62, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.68]}>
        <cylinderGeometry args={[0.45, 0.45, 0.9, 10, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color={palette.accent} roughness={1} flatShading />
      </mesh>
      <mesh position={[0, 1.35, 0.31]}>
        <planeGeometry args={[0.5, 0.28]} />
        <meshStandardMaterial color="#f6f2ea" roughness={1} />
      </mesh>
      <mesh position={[0.5, 1.75, 0]}>
        <boxGeometry args={[0.05, 0.5, 0.05]} />
        <meshStandardMaterial color="#d84b55" roughness={1} />
      </mesh>
      <mesh position={[0.62, 1.92, 0]}>
        <boxGeometry args={[0.24, 0.16, 0.03]} />
        <meshStandardMaterial color="#d84b55" roughness={1} />
      </mesh>
    </group>
  );
}

function Record({ palette }: { palette: RoomPalette }) {
  const disc = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (disc.current) disc.current.rotation.z -= delta * 0.8;
  });
  return (
    <group>
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[1.4, 0.24, 0.5]} />
        <meshStandardMaterial color={WOOD} roughness={1} flatShading />
      </mesh>
      <group ref={disc} position={[0, 1.05, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.85, 0.85, 0.06, 24]} />
          <meshStandardMaterial color="#221d1f" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.035]}>
          <circleGeometry args={[0.3, 16]} />
          <meshStandardMaterial color={palette.accent} roughness={1} />
        </mesh>
        <mesh position={[0.12, 0.08, 0.04]}>
          <circleGeometry args={[0.06, 8]} />
          <meshStandardMaterial color="#f6f2ea" roughness={1} />
        </mesh>
      </group>
    </group>
  );
}

function Circle({ palette }: { palette: RoomPalette }) {
  const flame = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (flame.current) flame.current.scale.y = 1 + Math.sin(clock.elapsedTime * 9) * 0.15;
  });
  const colors = ["#e7a86b", "#8fb46a", palette.accent, "#79a6c9", "#d98a9a"];
  return (
    <group>
      {colors.map((color, index) => {
        const angle = (index / colors.length) * Math.PI * 2;
        return (
          <group key={index} position={[Math.sin(angle) * 0.9, 0, Math.cos(angle) * 0.9]}>
            <mesh position={[0, 0.3, 0]}>
              <capsuleGeometry args={[0.18, 0.3, 3, 8]} />
              <meshStandardMaterial color={color} roughness={1} flatShading />
            </mesh>
            <mesh position={[0, 0.72, 0]}>
              <sphereGeometry args={[0.16, 8, 6]} />
              <meshStandardMaterial color="#e9c6a5" roughness={1} flatShading />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.3, 0.34, 0.14, 7]} />
        <meshStandardMaterial color="#8d8379" roughness={1} flatShading />
      </mesh>
      <mesh ref={flame} position={[0, 0.38, 0]}>
        <coneGeometry args={[0.2, 0.5, 6]} />
        <meshBasicMaterial color="#ffb347" />
      </mesh>
    </group>
  );
}

function Rocket({ palette }: { palette: RoomPalette }) {
  const ship = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ship.current) ship.current.position.y = 0.35 + Math.sin(clock.elapsedTime * 1.6) * 0.06;
  });
  return (
    <group>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.8, 0.9, 0.12, 8]} />
        <meshStandardMaterial color="#b9b1a6" roughness={1} flatShading />
      </mesh>
      <group ref={ship} position={[0, 0.35, 0]}>
        <mesh position={[0, 0.9, 0]}>
          <cylinderGeometry args={[0.32, 0.4, 1.3, 8]} />
          <meshStandardMaterial color="#f3ece0" roughness={1} flatShading />
        </mesh>
        <mesh position={[0, 1.85, 0]}>
          <coneGeometry args={[0.32, 0.6, 8]} />
          <meshStandardMaterial color={palette.accent} roughness={1} flatShading />
        </mesh>
        <mesh position={[0, 1.1, 0.33]}>
          <circleGeometry args={[0.14, 12]} />
          <meshStandardMaterial color="#79a6c9" roughness={0.6} />
        </mesh>
        {[0, 1, 2].map((index) => {
          const angle = (index / 3) * Math.PI * 2;
          return (
            <mesh
              key={index}
              position={[Math.sin(angle) * 0.42, 0.35, Math.cos(angle) * 0.42]}
              rotation={[0, angle, 0]}
            >
              <boxGeometry args={[0.05, 0.5, 0.35]} />
              <meshStandardMaterial color={palette.accent} roughness={1} flatShading />
            </mesh>
          );
        })}
        <mesh position={[0, 0.12, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.22, 0.4, 7]} />
          <meshBasicMaterial color="#ffb347" />
        </mesh>
      </group>
    </group>
  );
}

function ModuleLandmark({ module, palette }: { module: ModuleDoc; palette: RoomPalette }) {
  switch (module.kind) {
    case "photos":
      return <Banner module={module} palette={palette} />;
    case "music":
      return <Gramophone module={module} palette={palette} />;
    case "moodboard":
      return <Signboard module={module} palette={palette} />;
    case "text":
      return <Lighthouse module={module} palette={palette} />;
  }
}

const WOOD = "#8a5a3b";

function Banner({ module, palette }: { module: PhotosModule; palette: RoomPalette }) {
  const items = module.items.slice(0, 2);
  const textures = useImageTextures(
    items.map((item) => item.src),
    384,
    300,
  );
  return (
    <group>
      {[-0.95, 0.95].map((x) => (
        <mesh key={x} position={[x, 1.1, 0]}>
          <cylinderGeometry args={[0.06, 0.08, 2.2, 6]} />
          <meshStandardMaterial color={WOOD} roughness={1} flatShading />
        </mesh>
      ))}
      <mesh position={[0, 2.16, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.045, 0.045, 2.1, 6]} />
        <meshStandardMaterial color={WOOD} roughness={1} flatShading />
      </mesh>
      <group position={[0, 1.42, 0.02]}>
        <ClothPiece w={1.7} h={1.3} texture={textures[0] ?? null} phase={1.3} blank="#f6f2ea" />
      </group>
      {items.length > 1 && (
        <group position={[0.75, 0.55, 0.45]} rotation={[-0.2, -0.3, 0.08]}>
          <ClothPiece w={0.7} h={0.55} texture={textures[1] ?? null} phase={3.1} />
        </group>
      )}
      {[-0.95, 0.95].map((x) => (
        <mesh key={`knob-${x}`} position={[x, 2.25, 0]}>
          <sphereGeometry args={[0.1, 8, 6]} />
          <meshStandardMaterial color={palette.accent} roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

function Gramophone({ module, palette }: { module: MusicModule; palette: RoomPalette }) {
  const horn = useRef<THREE.Group>(null);
  const playing = module.tracks.some((track) => track.src);
  useFrame(({ clock }) => {
    if (horn.current) horn.current.rotation.z = Math.sin(clock.elapsedTime * 2.2) * 0.05;
  });
  return (
    <group>
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[1, 0.6, 1]} />
        <meshStandardMaterial color={WOOD} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, 0.63, 0]} rotation={[0, 0, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.05, 14]} />
        <meshStandardMaterial color="#26211f" roughness={0.6} />
      </mesh>
      <group ref={horn} position={[0.2, 0.68, -0.1]}>
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.9, 6]} />
          <meshStandardMaterial color="#c9a253" roughness={0.5} metalness={0.3} />
        </mesh>
        <mesh position={[0, 1.08, 0.22]} rotation={[0.9, 0, 0]}>
          <coneGeometry args={[0.62, 0.95, 9, 1, true]} />
          <meshStandardMaterial
            color={palette.accent}
            roughness={0.8}
            side={THREE.DoubleSide}
            flatShading
          />
        </mesh>
      </group>
      {playing && <Notes palette={palette} />}
    </group>
  );
}

function Notes({ palette }: { palette: RoomPalette }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const node = group.current;
    if (!node) return;
    node.children.forEach((child, index) => {
      const t = (clock.elapsedTime * 0.4 + index / 3) % 1;
      child.position.set(Math.sin(t * 6 + index) * 0.3, 1.6 + t * 1.2, 0.5);
      child.scale.setScalar(Math.sin(t * Math.PI) * 0.9 + 0.01);
    });
  });
  return (
    <group ref={group}>
      {[0, 1, 2].map((index) => (
        <mesh key={index}>
          <sphereGeometry args={[0.08, 6, 5]} />
          <meshBasicMaterial color={palette.accent} />
        </mesh>
      ))}
    </group>
  );
}

function Signboard({ module, palette }: { module: MoodboardModule; palette: RoomPalette }) {
  const items = module.items.slice(0, 4);
  const imageSrcs = items.flatMap((item) => (item.kind === "image" ? [item.src] : []));
  const textures = useImageTextures(imageSrcs, 192, 192);
  let image = 0;
  const cells = [
    [-0.42, 0.25],
    [0.4, 0.28],
    [-0.38, -0.3],
    [0.42, -0.27],
  ] as const;
  return (
    <group>
      <mesh position={[0, 0.7, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 1.4, 6]} />
        <meshStandardMaterial color={WOOD} roughness={1} flatShading />
      </mesh>
      <group position={[0, 1.65, 0]} rotation={[0, 0, -0.04]}>
        <mesh>
          <boxGeometry args={[1.9, 1.3, 0.08]} />
          <meshStandardMaterial color="#c99b68" roughness={1} flatShading />
        </mesh>
        {items.map((item, index) => {
          const [x, y] = cells[index];
          const tilt = (index % 2 === 0 ? 1 : -1) * 0.07;
          if (item.kind === "image") {
            const texture = textures[image++] ?? null;
            return (
              <mesh key={item.id} position={[x, y, 0.05]} rotation={[0, 0, tilt]}>
                <planeGeometry args={[0.7, 0.5]} />
                <meshStandardMaterial map={texture} color={texture ? "#fff" : "#eee"} />
              </mesh>
            );
          }
          const color = item.kind === "color" ? item.value : "#f4e27a";
          return (
            <mesh key={item.id} position={[x, y, 0.05]} rotation={[0, 0, tilt]}>
              <planeGeometry args={[0.6, 0.48]} />
              <meshStandardMaterial color={color} roughness={1} />
            </mesh>
          );
        })}
        <mesh position={[0, 0.6, 0.07]}>
          <sphereGeometry args={[0.06, 8, 6]} />
          <meshStandardMaterial color={palette.accent} roughness={1} />
        </mesh>
      </group>
    </group>
  );
}

function Lighthouse({ module, palette }: { module: TextModule; palette: RoomPalette }) {
  const lamp = useRef<THREE.MeshBasicMaterial>(null);
  const hasWords = module.body.trim().length > 0;
  useFrame(({ clock }) => {
    if (lamp.current) lamp.current.opacity = 0.55 + Math.sin(clock.elapsedTime * 2) * 0.35;
  });
  const bands = [0, 1, 2, 3];
  return (
    <group>
      {bands.map((index) => (
        <mesh key={index} position={[0, 0.25 + index * 0.45, 0]}>
          <cylinderGeometry args={[0.42 - index * 0.06 - 0.06, 0.42 - index * 0.06, 0.45, 8]} />
          <meshStandardMaterial
            color={index % 2 === 0 ? "#f3ece0" : palette.accent}
            roughness={1}
            flatShading
          />
        </mesh>
      ))}
      <mesh position={[0, 2.08, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.32, 8]} />
        <meshBasicMaterial
          ref={lamp}
          color={hasWords ? "#ffe9a8" : "#d8d2c6"}
          transparent
          opacity={0.8}
        />
      </mesh>
      <mesh position={[0, 2.38, 0]}>
        <coneGeometry args={[0.3, 0.3, 8]} />
        <meshStandardMaterial color={palette.trim} roughness={1} flatShading />
      </mesh>
    </group>
  );
}

/** Hover glow, click to focus, and a paper tag, for any landmark. */
export function Pickable({
  id,
  title,
  line,
  lit,
  labelY,
  reducedMotion,
  showTag = true,
  onHover,
  onSelect,
  children,
}: {
  id: string;
  title: string;
  line: string;
  lit: boolean;
  labelY: number;
  reducedMotion: boolean;
  showTag?: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
  children: ReactNode;
}) {
  const inner = useRef<THREE.Group>(null);
  const level = useRef(0);
  useFrame((_, delta) => {
    const goal = lit ? 1 : 0;
    level.current = reducedMotion
      ? goal
      : level.current + (goal - level.current) * (1 - Math.exp(-9 * delta));
    if (inner.current) inner.current.scale.setScalar(1 + level.current * 0.06);
  });
  const over = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    onHover(id);
    document.body.style.cursor = "pointer";
  };
  const out = () => {
    onHover(null);
    document.body.style.cursor = "";
  };
  useEffect(() => () => void (document.body.style.cursor = ""), []);
  return (
    <group>
      <group
        ref={inner}
        onPointerOver={over}
        onPointerOut={out}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(id);
        }}
      >
        {children}
      </group>
      {showTag && (
        <Html
          position={[0, labelY, 0]}
          center
          zIndexRange={[20, 0]}
          style={{ pointerEvents: "none" }}
        >
          <div className={`room-tag${lit ? " lit" : ""}`}>
            <b>{title}</b>
            <span>{line}</span>
          </div>
        </Html>
      )}
    </group>
  );
}

/** A three.js resource made from deps, disposed when replaced or unmounted. */
export function useDisposable<T extends { dispose: () => void }>(
  make: () => T,
  deps: unknown[],
): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(make, deps);
  useEffect(() => () => value.dispose(), [value]);
  return value;
}
