import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createRng } from "@ourspace/core";
import { clayRoom, type RoomPalette } from "../../../art/palette";
import { merge, place, tint, unindexed } from "../../../components/geometry";
import { glowTexture } from "../../../components/glowTexture";
import { weaveTexture } from "../../room/roomArt";
import { PlaceSpot, useDisposable } from "../Landmarks";
import { PaperSky } from "../PaperSky";
import { TourWorld, type TourStop } from "../TourWorld";
import type { WorldSceneProps } from "../types";

/**
 * The night market: a lantern-lit lane of felt stalls, each one "selling" a
 * piece of the profile. You stroll stall to stall; the owner is behind each
 * counter by the time you arrive.
 */

const STEP = 6.5;
const SIDE = 3.3;
const LINES = ["fresh tonight:", "have a look,", "this one's not for sale:", "my favourite stall,"];

export default function MarketWorld(props: WorldSceneProps) {
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const count = props.places.length;
  const stops = useMemo(() => {
    const list: TourStop[] = [{ eye: [0, 1.8, 6], target: [0, 1.5, -10], host: [0.9, 0, 2.6] }];
    for (let index = 0; index < count; index++) {
      const side = index % 2 === 0 ? -1 : 1;
      const z = -(index + 1) * STEP;
      list.push({
        eye: [-side * 0.6, 1.75, z + 3.6],
        target: [side * SIDE, 1.35, z],
        heading: Math.PI,
        host: [side * (SIDE + 1.1), 0, z - 0.6],
      });
    }
    return list;
  }, [count]);

  return (
    <TourWorld
      {...props}
      palette={palette}
      className="market-scene"
      stops={stops}
      light="night"
      fov={58}
      pace={1.8}
      hostScale={0.8}
      verbs={{
        next: "next stall →",
        back: "← back",
        again: "back to the gate ↺",
        start: "the gate",
        unit: "stall",
      }}
      say={(stop, here, name) =>
        here
          ? `${LINES[(stop - 1) % LINES.length]} ${here.title}`
          : `hi, I'm ${name}. welcome to my market. everything's free tonight.`
      }
    >
      {() => (
        <>
          <PaperSky
            palette={palette}
            mood="night"
            seed={`${props.profile.username}:market`}
            fog={[10, 46]}
          />
          <Lane palette={palette} length={(count + 2) * STEP} />
          {props.places.map((entry, index) => {
            const side = index % 2 === 0 ? -1 : 1;
            const z = -(index + 1) * STEP;
            return (
              <group
                key={entry.id}
                position={[side * SIDE, 0, z]}
                rotation={[0, (-side * Math.PI) / 2, 0]}
              >
                <Stall palette={palette} seed={index} />
                <group position={[0, 0.95, 0.2]} scale={0.48}>
                  <PlaceSpot
                    place={entry}
                    palette={palette}
                    lit={props.hovered === entry.id || props.focused === entry.id}
                    labelY={3.8}
                    reducedMotion={props.reducedMotion}
                    onHover={props.onHover}
                    onSelect={props.onSelect}
                  />
                </group>
              </group>
            );
          })}
          <Lanterns length={(count + 2) * STEP} palette={palette} still={props.reducedMotion} />
        </>
      )}
    </TourWorld>
  );
}

function Lane({ palette, length }: { palette: RoomPalette; length: number }) {
  const cobbles = useDisposable(() => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    const rng = createRng("ourspace:market:cobbles");
    if (context) {
      context.fillStyle = "#4a4258";
      context.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 32) {
        for (let x = (y / 32) % 2 === 0 ? 0 : -16; x < size; x += 32) {
          const tone = 92 + Math.round(rng() * 30);
          context.fillStyle = `rgb(${tone}, ${tone - 8}, ${tone + 14})`;
          context.beginPath();
          context.roundRect(x + 2, y + 2, 28, 28, 9);
          context.fill();
        }
      }
    }
    const made = new THREE.CanvasTexture(canvas);
    made.colorSpace = THREE.SRGBColorSpace;
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(4, length / 3);
    return made;
  }, [length]);
  const felt = useDisposable(() => {
    const made = weaveTexture();
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(60, 60);
    return made;
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -length / 2 + 6]}>
        <planeGeometry args={[12, length + 20]} />
        <meshStandardMaterial map={cobbles} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -length / 2]}>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial
          color={new THREE.Color("#3d3a5c").lerp(new THREE.Color(palette.floor), 0.15)}
          map={felt}
          roughness={1}
        />
      </mesh>
    </group>
  );
}

function stripeTexture(a: string, b: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 16;
  const context = canvas.getContext("2d");
  if (context) {
    for (let index = 0; index < 8; index++) {
      context.fillStyle = index % 2 === 0 ? a : b;
      context.fillRect(index * 16, 0, 16, 16);
    }
  }
  const made = new THREE.CanvasTexture(canvas);
  made.colorSpace = THREE.SRGBColorSpace;
  return made;
}

function Stall({ palette, seed }: { palette: RoomPalette; seed: number }) {
  const awning = useDisposable(
    () => stripeTexture(seed % 2 === 0 ? palette.accent : "#e8a05c", "#f6efe3"),
    [palette.accent, seed],
  );
  const glow = useMemo(() => glowTexture(), []);
  const frame = useDisposable(() => {
    const parts = [
      place(new THREE.BoxGeometry(2.8, 0.9, 1.1), [0, 0.45, 0]),
      place(new THREE.BoxGeometry(3.0, 0.08, 1.3), [0, 0.92, 0]),
      ...[-1.35, 1.35].flatMap((x) => [
        place(new THREE.BoxGeometry(0.1, 2.6, 0.1), [x, 1.3, -0.5]),
        place(new THREE.BoxGeometry(0.1, 2.3, 0.1), [x, 1.15, 0.5]),
      ]),
    ];
    return merge(parts.map(unindexed));
  }, []);
  return (
    <group>
      <mesh geometry={frame}>
        <meshStandardMaterial color="#9a6a46" roughness={1} flatShading />
      </mesh>
      <mesh position={[0, 2.45, 0.15]} rotation={[-0.45, 0, 0]}>
        <planeGeometry args={[3.2, 1.6]} />
        <meshStandardMaterial map={awning} roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.4, 0.3]}>
        <planeGeometry args={[4.5, 3.2]} />
        <meshBasicMaterial
          map={glow}
          color="#ffcf87"
          transparent
          opacity={0.28}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/** Strings of paper lanterns zig-zagging over the lane. */
function Lanterns({
  length,
  palette,
  still,
}: {
  length: number;
  palette: RoomPalette;
  still: boolean;
}) {
  const colors = useMemo(() => ["#ffcf6e", "#ff9e7a", palette.accent, "#fff2c8"], [palette.accent]);
  const lanterns = useMemo(() => {
    const rng = createRng("ourspace:market:lanterns");
    const list: { position: [number, number, number]; color: string }[] = [];
    for (let z = 4; z > -length; z -= 3.2) {
      for (let index = 0; index < 5; index++) {
        const t = index / 4;
        const x = -3.4 + t * 6.8;
        const y = 3.7 - Math.sin(t * Math.PI) * 0.5;
        list.push({
          position: [x, y, z + t * 1.4],
          color: colors[Math.floor(rng() * colors.length)],
        });
      }
    }
    return list;
  }, [length, colors]);
  // One merged mesh for every lantern and its wire: a whole lane in two draw calls.
  const strung = useDisposable(() => {
    const wire: THREE.BufferGeometry[] = [];
    const lamps: THREE.BufferGeometry[] = [];
    for (const lantern of lanterns) {
      const [x, y, z] = lantern.position;
      wire.push(
        tint(unindexed(place(new THREE.BoxGeometry(0.02, 0.25, 0.02), [x, y + 0.3, z])), "#2c2633"),
      );
      lamps.push(
        tint(unindexed(place(new THREE.IcosahedronGeometry(0.2, 1), [x, y, z])), lantern.color),
      );
    }
    const made = { wire: merge(wire), lamps: merge(lamps) };
    return { ...made, dispose: () => Object.values(made).forEach((item) => item.dispose()) };
  }, [lanterns]);
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (still || !group.current) return;
    group.current.position.y = Math.sin(clock.elapsedTime * 1.1) * 0.03;
  });
  return (
    <group ref={group}>
      <mesh geometry={strung.wire}>
        <meshBasicMaterial color="#2c2633" />
      </mesh>
      <mesh geometry={strung.lamps}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
    </group>
  );
}
