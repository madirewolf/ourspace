import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createRng } from "@ourspace/core";
import { clayRoom, type RoomPalette } from "../../../art/palette";
import { merge, place, tint, unindexed } from "../../../components/geometry";
import { weaveTexture } from "../../room/roomArt";
import { PlaceSpot, useDisposable } from "../Landmarks";
import { PaperSky } from "../PaperSky";
import { TourWorld, type TourStop } from "../TourWorld";
import type { WorldSceneProps } from "../types";

/**
 * The train ride: a little paper train where each carriage holds one part of
 * the profile, standing in front of its window while the owner's world rolls
 * past outside. You walk carriage to carriage; the owner walks with you.
 */

const LENGTH = 7;
const WIDTH = 4.4;
const HEIGHT = 2.8;
const LINES = ["this carriage is", "next one:", "come through, this is", "and here,"];

export default function TrainWorld(props: WorldSceneProps) {
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const count = props.places.length;
  const stops = useMemo(() => {
    const list: TourStop[] = [];
    for (let k = 0; k <= count; k++) {
      const x = k * LENGTH;
      list.push({
        eye: [x + 0.3, 1.45, 1.0],
        target: [x, 1.1, -2.2],
        heading: Math.PI,
        host: k === 0 ? [x + 0.2, 0.05, -0.6] : [x + 1.7, 0.05, -0.4],
      });
    }
    return list;
  }, [count]);

  return (
    <TourWorld
      {...props}
      palette={palette}
      className="train-scene"
      stops={stops}
      fov={62}
      pace={1.3}
      hostScale={0.82}
      pullback={false}
      verbs={{
        next: "next carriage →",
        back: "← back",
        again: "to the front ↺",
        start: "the front",
        unit: "carriage",
      }}
      say={(stop, here, name) =>
        here
          ? `${LINES[(stop - 1) % LINES.length]} ${here.title}`
          : `hi, I'm ${name}. tickets? no need. come on through.`
      }
    >
      {() => (
        <>
          <PaperSky
            palette={palette}
            mood="day"
            seed={`${props.profile.username}:train`}
            fog={[12, 60]}
            drift={false}
          />
          <Rushing palette={palette} still={props.reducedMotion} length={(count + 1) * LENGTH} />
          {Array.from({ length: count + 1 }, (_, k) => (
            <Carriage key={k} x={k * LENGTH} palette={palette} front={k === 0} />
          ))}
          {props.places.map((entry, index) => (
            <group key={entry.id} position={[(index + 1) * LENGTH, 0.05, -1.3]} scale={0.52}>
              <PlaceSpot
                place={entry}
                palette={palette}
                lit={props.hovered === entry.id || props.focused === entry.id}
                labelY={3.2}
                reducedMotion={props.reducedMotion}
                onHover={props.onHover}
                onSelect={props.onSelect}
              />
            </group>
          ))}
        </>
      )}
    </TourWorld>
  );
}

function Carriage({ x, palette, front }: { x: number; palette: RoomPalette; front: boolean }) {
  const felt = useDisposable(() => {
    const made = weaveTexture();
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(4, 2);
    return made;
  }, []);
  const geometry = useDisposable(() => {
    const h = LENGTH / 2;
    const w = WIDTH / 2;
    const t = 0.12;
    const wall = (z: number) => [
      // Below and above the window band, and the pillars between windows.
      place(new THREE.BoxGeometry(LENGTH, 0.5, t), [0, 0.25, z]),
      place(new THREE.BoxGeometry(LENGTH, 0.45, t), [0, HEIGHT - 0.225, z]),
      place(new THREE.BoxGeometry(0.5, 1.85, t), [-h + 0.25, 1.425, z]),
      place(new THREE.BoxGeometry(0.5, 1.85, t), [h - 0.25, 1.425, z]),
    ];
    const ends = [-h, h].flatMap((end) => [
      // End walls leave a wide doorway so you can walk straight through.
      place(new THREE.BoxGeometry(t, HEIGHT, 0.7), [end, HEIGHT / 2, -w + 0.35]),
      place(new THREE.BoxGeometry(t, HEIGHT, 0.7), [end, HEIGHT / 2, w - 0.35]),
      place(new THREE.BoxGeometry(t, 0.5, WIDTH), [end, HEIGHT - 0.25, 0]),
    ]);
    const shell = merge([...wall(-w), ...wall(w), ...ends].map(unindexed));
    const floor = place(new THREE.BoxGeometry(LENGTH, 0.1, WIDTH), [0, 0, 0]);
    const roof = place(
      new THREE.CylinderGeometry(
        w + 0.25,
        w + 0.25,
        LENGTH + 0.1,
        10,
        1,
        true,
        -Math.PI / 2,
        Math.PI,
      ),
      [0, HEIGHT - 0.2, 0],
      [0, 0, Math.PI / 2],
    );
    roof.scale(1, 0.35, 1);
    const seats = merge(
      [-1.8, 1.8].flatMap((sx) => [
        place(new THREE.BoxGeometry(1.4, 0.45, 0.8), [sx, 0.3, w - 0.5]),
        place(new THREE.BoxGeometry(1.4, 0.8, 0.18), [sx, 0.75, w - 0.15]),
      ]),
    );
    const wheels = merge(
      [-h + 1, -h + 1.9, h - 1.9, h - 1].flatMap((wx) =>
        [-w + 0.1, w - 0.1].map((wz) =>
          place(
            new THREE.CylinderGeometry(0.42, 0.42, 0.14, 10),
            [wx, -0.45, wz],
            [Math.PI / 2, 0, 0],
          ),
        ),
      ),
    );
    return {
      shell,
      floor,
      roof,
      seats,
      wheels,
      dispose() {
        [shell, floor, roof, seats, wheels].forEach((item) => item.dispose());
      },
    };
  }, []);
  const lamp = useRef<THREE.MeshBasicMaterial>(null);
  return (
    <group position={[x, 0, 0]}>
      <mesh geometry={geometry.shell}>
        <meshStandardMaterial
          color={front ? palette.accent : palette.wall}
          map={felt}
          roughness={1}
        />
      </mesh>
      <mesh geometry={geometry.floor}>
        <meshStandardMaterial color={palette.floor} map={felt} roughness={1} />
      </mesh>
      <mesh geometry={geometry.roof}>
        <meshStandardMaterial
          color={palette.trim}
          roughness={1}
          side={THREE.DoubleSide}
          flatShading
        />
      </mesh>
      <mesh geometry={geometry.seats}>
        <meshStandardMaterial color={palette.accent} map={felt} roughness={1} flatShading />
      </mesh>
      <mesh geometry={geometry.wheels}>
        <meshStandardMaterial color="#3b3236" roughness={0.8} flatShading />
      </mesh>
      <mesh position={[0, HEIGHT - 0.45, 0]}>
        <sphereGeometry args={[0.16, 10, 8]} />
        <meshBasicMaterial ref={lamp} color="#ffe6a8" />
      </mesh>
    </group>
  );
}

/** The world outside, rushing past: felt ground, poles and trees on a loop. */
function Rushing({
  palette,
  still,
  length,
}: {
  palette: RoomPalette;
  still: boolean;
  length: number;
}) {
  const ground = useDisposable(() => {
    const made = weaveTexture();
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(60, 20);
    return made;
  }, []);
  const span = length + 80;
  const scenery = useDisposable(() => {
    const rng = createRng("ourspace:train:scenery");
    const parts: THREE.BufferGeometry[] = [];
    const grass = new THREE.Color("#7ea862").lerp(new THREE.Color(palette.floor), 0.2);
    for (let index = 0; index < 70; index++) {
      const side = index % 2 === 0 ? -1 : 1;
      const x = rng() * span - 40;
      const z = side * (6 + rng() * 26);
      const kind = rng();
      if (kind < 0.25) {
        parts.push(
          tint(
            unindexed(place(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 5), [x, 1.6, side * 4.5])),
            "#7a5236",
          ),
        );
      } else if (kind < 0.7) {
        const h = 1.5 + rng() * 2.5;
        parts.push(
          tint(
            unindexed(place(new THREE.ConeGeometry(0.8, h, 6), [x, h / 2 + 0.3, z])),
            grass.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.12),
          ),
        );
      } else {
        const r = 1.6 + rng() * 2.5;
        const hill = place(new THREE.IcosahedronGeometry(r, 1), [x, 0, z]);
        hill.scale(1.4, 0.45, 1);
        parts.push(tint(unindexed(hill), grass));
      }
    }
    return merge(parts);
  }, [span, palette.floor]);
  const strip = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (still) return;
    ground.offset.x += delta * 0.35;
    if (strip.current) {
      strip.current.position.x -= delta * 9;
      if (strip.current.position.x < -span) strip.current.position.x += span;
    }
  });
  return (
    <group>
      <mesh position={[length / 2, -0.9, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[span * 2, 120]} />
        <meshStandardMaterial color={palette.floor} map={ground} roughness={1} />
      </mesh>
      <group ref={strip}>
        <mesh geometry={scenery}>
          <meshStandardMaterial vertexColors roughness={1} flatShading />
        </mesh>
        <mesh geometry={scenery} position={[span, 0, 0]}>
          <meshStandardMaterial vertexColors roughness={1} flatShading />
        </mesh>
      </group>
      {/* Rails */}
      <mesh position={[length / 2, -0.85, 0]}>
        <boxGeometry args={[span * 2, 0.08, 2.6]} />
        <meshStandardMaterial color="#8a7b70" roughness={1} />
      </mesh>
    </group>
  );
}
