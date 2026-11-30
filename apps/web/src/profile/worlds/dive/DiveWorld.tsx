import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { createRng } from "@ourspace/core";
import { clayRoom, type RoomPalette } from "../../../art/palette";
import { merge, place, tint, unindexed } from "../../../components/geometry";
import { weaveTexture } from "../../room/roomArt";
import { PlaceSpot, useDisposable } from "../Landmarks";
import { TourWorld, type TourStop, type Vec3 } from "../TourWorld";
import type { WorldSceneProps } from "../types";
import type { WorldPlace } from "../places";

/**
 * The aquarium dive: you sink through layers of paper water, one shelf of
 * coral and rock per part of the profile. The deeper you go, the darker and
 * more personal it gets: the work comes first, and who they are waits at the
 * bottom. The owner swims down alongside you.
 */

const DEPTH = 7.5;
const LINES = ["down here,", "a little deeper:", "careful, this one is", "nearly at the bottom:"];

/** Work and sounds near the surface, the personal things deepest. */
function divingOrder(places: WorldPlace[]): WorldPlace[] {
  const rank = (entry: WorldPlace) =>
    entry.kind === "about"
      ? 4
      : entry.kind === "song"
        ? 3
        : entry.kind === "text"
          ? 2
          : entry.extra
            ? 1
            : 0;
  return [...places].sort((a, b) => rank(a) - rank(b));
}

function shelfAt(index: number): Vec3 {
  return [Math.sin(index * 1.7) * 2.6, -(index + 1) * DEPTH, -3 - Math.cos(index * 1.3) * 1.2];
}

export default function DiveWorld(props: WorldSceneProps) {
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const places = useMemo(() => divingOrder(props.places), [props.places]);
  const shelves = useMemo(() => places.map((_, index) => shelfAt(index)), [places]);
  const stops = useMemo(() => {
    const list: TourStop[] = [{ eye: [0, 2.2, 7], target: [0, -4, -3], host: [1.6, -0.6, 3.2] }];
    shelves.forEach((shelf, index) => {
      const side = index % 2 === 0 ? 1 : -1;
      list.push({
        eye: [shelf[0] - side * 1.2, shelf[1] + 2.1, shelf[2] + 5.6],
        target: [shelf[0], shelf[1] + 1.1, shelf[2]],
        host: [shelf[0] + side * 2.1, shelf[1] + 0.8, shelf[2] + 1.6],
      });
    });
    return list;
  }, [shelves]);
  const bottom = -(places.length + 1) * DEPTH;

  return (
    <TourWorld
      {...props}
      places={places}
      palette={palette}
      className="dive-scene"
      stops={stops}
      light="under"
      fov={60}
      pace={1.6}
      hostScale={0.7}
      verbs={{
        next: "dive deeper ↓",
        back: "↑ up",
        again: "back to the surface ↺",
        start: "the surface",
        unit: "depth",
      }}
      say={(stop, here, name) =>
        here
          ? `${LINES[(stop - 1) % LINES.length]} ${here.title}`
          : `hi, I'm ${name}. take a breath, we're going under.`
      }
    >
      {() => (
        <>
          <DepthFog palette={palette} bottom={bottom} />
          <Surface palette={palette} />
          <Seafloor palette={palette} bottom={bottom} />
          <Reef shelves={shelves} palette={palette} />
          <Bubbles bottom={bottom} still={props.reducedMotion} />
          <Fish bottom={bottom} palette={palette} still={props.reducedMotion} />
          {shelves.map((shelf, index) => {
            const entry = places[index];
            return (
              <group key={entry.id} position={[shelf[0], shelf[1] + 0.55, shelf[2]]} scale={0.68}>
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
            );
          })}
        </>
      )}
    </TourWorld>
  );
}

/** Water that darkens as you sink: fog and background follow the camera's depth. */
function DepthFog({ palette, bottom }: { palette: RoomPalette; bottom: number }) {
  const scene = useThree((state) => state.scene);
  const colors = useMemo(
    () => ({
      shallow: new THREE.Color("#8fd3dc").lerp(new THREE.Color(palette.accent), 0.08),
      deep: new THREE.Color("#10223f").lerp(new THREE.Color(palette.accent), 0.1),
      now: new THREE.Color(),
    }),
    [palette.accent],
  );
  useEffect(() => {
    scene.fog = new THREE.Fog(colors.shallow, 6, 34);
    scene.background = colors.shallow.clone();
    return () => {
      scene.fog = null;
      scene.background = null;
    };
  }, [scene, colors]);
  useFrame(({ camera }) => {
    const t = THREE.MathUtils.clamp(camera.position.y / Math.min(-1, bottom), 0, 1);
    colors.now.copy(colors.shallow).lerp(colors.deep, Math.pow(t, 0.8));
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(colors.now);
      scene.fog.far = 34 - t * 12;
    }
    if (scene.background instanceof THREE.Color) scene.background.copy(colors.now);
  });
  return null;
}

function Surface({ palette }: { palette: RoomPalette }) {
  return (
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -20]}>
      <planeGeometry args={[160, 160]} />
      <meshBasicMaterial
        color={new THREE.Color("#d9f6f4").lerp(new THREE.Color(palette.wall), 0.2)}
        transparent
        opacity={0.55}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function Seafloor({ palette, bottom }: { palette: RoomPalette; bottom: number }) {
  const felt = useDisposable(() => {
    const made = weaveTexture();
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(30, 30);
    return made;
  }, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, bottom + 2, -10]}>
      <circleGeometry args={[90, 32]} />
      <meshStandardMaterial
        color={new THREE.Color("#d8c39a").lerp(new THREE.Color(palette.wall), 0.2)}
        map={felt}
        roughness={1}
      />
    </mesh>
  );
}

/** Rock shelves with coral and swaying kelp. */
function Reef({ shelves, palette }: { shelves: Vec3[]; palette: RoomPalette }) {
  const felt = useDisposable(() => {
    const made = weaveTexture();
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(2, 2);
    return made;
  }, []);
  const geometry = useDisposable(() => {
    const rng = createRng(`ourspace:reef:${shelves.length}`);
    const parts: THREE.BufferGeometry[] = [];
    const corals = ["#f28b82", "#f6b26b", palette.accent, "#b4a7d6", "#ffd966"];
    shelves.forEach(([x, y, z]) => {
      const rock = place(new THREE.DodecahedronGeometry(2.2, 0), [x, y - 0.6, z]);
      rock.scale(1.3, 0.5, 1);
      parts.push(tint(unindexed(rock), "#8c8fa3"));
      for (let index = 0; index < 6; index++) {
        const a = rng() * Math.PI * 2;
        const r = 1.6 + rng() * 1.2;
        const color = corals[Math.floor(rng() * corals.length)];
        if (rng() > 0.5) {
          const h = 0.6 + rng() * 0.8;
          parts.push(
            tint(
              unindexed(
                place(new THREE.ConeGeometry(0.22, h, 5), [
                  x + Math.sin(a) * r,
                  y + h / 2 + 0.3,
                  z + Math.cos(a) * r,
                ]),
              ),
              color,
            ),
          );
        } else {
          parts.push(
            tint(
              unindexed(
                place(new THREE.IcosahedronGeometry(0.3 + rng() * 0.2, 0), [
                  x + Math.sin(a) * r,
                  y + 0.45,
                  z + Math.cos(a) * r,
                ]),
              ),
              color,
            ),
          );
        }
      }
      for (let index = 0; index < 4; index++) {
        const kx = x + (rng() - 0.5) * 7;
        const kz = z - 1.5 - rng() * 3;
        const h = 3 + rng() * 4;
        parts.push(
          tint(
            unindexed(
              place(
                new THREE.BoxGeometry(0.12, h, 0.4),
                [kx, y + h / 2 - 0.5, kz],
                [0, rng() * 3, (rng() - 0.5) * 0.3],
              ),
            ),
            "#4f8a5b",
          ),
        );
      }
    });
    return merge(parts);
  }, [shelves, palette.accent]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors map={felt} roughness={1} flatShading />
    </mesh>
  );
}

function Bubbles({ bottom, still }: { bottom: number; still: boolean }) {
  const geometry = useDisposable(() => {
    const rng = createRng("ourspace:dive:bubbles");
    const parts: THREE.BufferGeometry[] = [];
    for (let index = 0; index < 80; index++) {
      parts.push(
        unindexed(
          place(new THREE.IcosahedronGeometry(0.06 + rng() * 0.08, 0), [
            (rng() - 0.5) * 14,
            bottom + rng() * -bottom,
            -1 - rng() * 8,
          ]),
        ),
      );
    }
    return merge(parts);
  }, [bottom]);
  const group = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (still || !group.current) return;
    group.current.position.y += delta * 0.8;
    if (group.current.position.y > -bottom) group.current.position.y = 0;
  });
  return (
    <group ref={group}>
      <mesh geometry={geometry}>
        <meshBasicMaterial color="#e8fbff" transparent opacity={0.7} />
      </mesh>
      <mesh geometry={geometry} position={[0, bottom, 0]}>
        <meshBasicMaterial color="#e8fbff" transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

function Fish({
  bottom,
  palette,
  still,
}: {
  bottom: number;
  palette: RoomPalette;
  still: boolean;
}) {
  const school = useMemo(() => {
    const rng = createRng("ourspace:dive:fish");
    return Array.from({ length: 9 }, (_, index) => ({
      y: bottom * rng() * 0.9 - 2,
      radius: 4 + rng() * 6,
      speed: (0.2 + rng() * 0.3) * (index % 2 === 0 ? 1 : -1),
      phase: rng() * 6,
      color: index % 3 === 0 ? palette.accent : index % 3 === 1 ? "#f6b26b" : "#ffd966",
    }));
  }, [bottom, palette.accent]);
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const node = group.current;
    if (!node) return;
    const t = still ? 0 : clock.elapsedTime;
    node.children.forEach((child, index) => {
      const fish = school[index];
      const a = fish.phase + t * fish.speed;
      child.position.set(
        Math.sin(a) * fish.radius,
        fish.y + Math.sin(t + index) * 0.3,
        -4 + Math.cos(a) * fish.radius,
      );
      child.rotation.y = a + (fish.speed > 0 ? Math.PI / 2 : -Math.PI / 2);
    });
  });
  return (
    <group ref={group}>
      {school.map((fish, index) => (
        <group key={index}>
          <mesh rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.5]}>
            <coneGeometry args={[0.25, 0.8, 6]} />
            <meshStandardMaterial color={fish.color} roughness={1} flatShading />
          </mesh>
          <mesh position={[-0.5, 0, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[1, 1, 0.3]}>
            <coneGeometry args={[0.2, 0.3, 4]} />
            <meshStandardMaterial color={fish.color} roughness={1} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}
