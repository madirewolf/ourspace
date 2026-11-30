import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard } from "@react-three/drei";
import * as THREE from "three";
import { createRng } from "@ourspace/core";
import { clayRoom, type RoomPalette } from "../../../art/palette";
import { glowTexture } from "../../../components/glowTexture";
import { weaveTexture } from "../../room/roomArt";
import { PlaceSpot, useDisposable } from "../Landmarks";
import { PaperSky } from "../PaperSky";
import { TourWorld, type TourStop, type Vec3 } from "../TourWorld";
import type { WorldSceneProps } from "../types";

/**
 * The constellation: a night sky where each part of the profile is a star.
 * Reaching a star draws a stitched line to it from the last one and reveals
 * what it holds, so the whole picture appears as you travel. The owner sits
 * on a felt moon, watching with you.
 */

const LINES = ["connect this one:", "another star,", "see the shape yet? this is", "and here,"];
const MOON: Vec3 = [-5.5, 1.2, -1];

function chartStars(count: number, seed: string): Vec3[] {
  const rng = createRng(`ourspace:stars:${seed}`);
  const stars: Vec3[] = [];
  let x = -7;
  let y = 6;
  for (let index = 0; index < count; index++) {
    x += 14 / Math.max(1, count) + (rng() - 0.5) * 0.6;
    y = THREE.MathUtils.clamp(y + (rng() - 0.5) * 4.5, 3.5, 10.5);
    stars.push([x, y, -14 - rng() * 3]);
  }
  return stars;
}

export default function StarsWorld(props: WorldSceneProps) {
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const count = props.places.length;
  const stars = useMemo(
    () => chartStars(count, props.profile.username),
    [count, props.profile.username],
  );
  const stops = useMemo(() => {
    const list: TourStop[] = [
      { eye: [0, 3, 10], target: [0, 6.5, -14], host: [MOON[0], MOON[1] + 1.1, MOON[2]] },
    ];
    stars.forEach((star) => {
      list.push({
        eye: [star[0] * 0.85, star[1] - 1.4, star[2] + 7],
        target: [star[0], star[1] - 0.7, star[2]],
        host: [MOON[0], MOON[1] + 1.1, MOON[2]],
      });
    });
    return list;
  }, [stars]);

  return (
    <TourWorld
      {...props}
      palette={palette}
      className="stars-scene"
      stops={stops}
      light="night"
      fov={58}
      pace={1.6}
      hostScale={0.7}
      verbs={{
        next: "next star →",
        back: "← back",
        again: "see it all ↺",
        start: "the whole sky",
        unit: "star",
      }}
      say={(stop, here, name) =>
        here
          ? `${LINES[(stop - 1) % LINES.length]} ${here.title}`
          : `hi, I'm ${name}. let's join up my stars.`
      }
    >
      {(tour) => (
        <>
          <PaperSky
            palette={palette}
            mood="night"
            seed={`${props.profile.username}:stars`}
            fog={[30, 90]}
          />
          <Hills palette={palette} />
          <Moon palette={palette} />
          <Stitches stars={stars} reached={tour.stop} palette={palette} />
          {stars.map((star, index) => {
            const entry = props.places[index];
            return (
              <group key={entry.id} position={star}>
                <Star lit={tour.stop >= index + 1} palette={palette} still={props.reducedMotion} />
                <Reveal open={tour.stop >= index + 1} still={props.reducedMotion}>
                  <PlaceSpot
                    place={entry}
                    palette={palette}
                    lit={props.hovered === entry.id || props.focused === entry.id}
                    labelY={3}
                    showTag={tour.stop === index + 1}
                    reducedMotion={props.reducedMotion}
                    onHover={props.onHover}
                    onSelect={props.onSelect}
                  />
                </Reveal>
              </group>
            );
          })}
        </>
      )}
    </TourWorld>
  );
}

function Hills({ palette }: { palette: RoomPalette }) {
  const felt = useDisposable(() => {
    const made = weaveTexture();
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(40, 40);
    return made;
  }, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, 0]}>
      <circleGeometry args={[120, 40]} />
      <meshStandardMaterial
        color={new THREE.Color("#262446").lerp(new THREE.Color(palette.floor), 0.1)}
        map={felt}
        roughness={1}
      />
    </mesh>
  );
}

function Moon({ palette }: { palette: RoomPalette }) {
  return (
    <group position={MOON}>
      <mesh rotation={[0, 0, Math.PI * 1.15]}>
        <torusGeometry args={[1.2, 0.42, 8, 24, Math.PI * 1.1]} />
        <meshStandardMaterial color="#f5e6b8" emissive="#6b5a2a" roughness={1} flatShading />
      </mesh>
      <mesh position={[0, -1.6, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 2.2, 4]} />
        <meshBasicMaterial color={palette.trim} />
      </mesh>
    </group>
  );
}

function Star({ lit, palette, still }: { lit: boolean; palette: RoomPalette; still: boolean }) {
  const glow = useMemo(() => glowTexture(), []);
  const halo = useRef<THREE.MeshBasicMaterial>(null);
  const level = useRef(lit ? 1 : 0);
  useFrame(({ clock }, delta) => {
    level.current += ((lit ? 1 : 0) - level.current) * (1 - Math.exp(-4 * Math.min(delta, 0.05)));
    if (halo.current) {
      const twinkle = still ? 0 : Math.sin(clock.elapsedTime * 3 + level.current) * 0.08;
      halo.current.opacity = 0.25 + level.current * 0.55 + twinkle;
    }
  });
  return (
    <Billboard>
      <mesh>
        <circleGeometry args={[0.34, 5]} />
        <meshBasicMaterial color={lit ? "#fff6d0" : "#b9bfe8"} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, -0.01]}>
        <planeGeometry args={[3.4, 3.4]} />
        <meshBasicMaterial
          ref={halo}
          map={glow}
          color={lit ? "#ffe9a0" : palette.accent}
          transparent
          opacity={0.3}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </Billboard>
  );
}

/** Dashed thread drawn star to star, as far as you've travelled. */
function Stitches({
  stars,
  reached,
  palette,
}: {
  stars: Vec3[];
  reached: number;
  palette: RoomPalette;
}) {
  const geometry = useDisposable(() => {
    const points: number[] = [];
    for (let index = 1; index < stars.length; index++) {
      points.push(...stars[index - 1], ...stars[index]);
    }
    const made = new THREE.BufferGeometry();
    made.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    return made;
  }, [stars]);
  const line = useMemo(() => {
    const made = new THREE.LineSegments(
      geometry,
      new THREE.LineDashedMaterial({
        color: new THREE.Color("#fff3c4").lerp(new THREE.Color(palette.accent), 0.2),
        dashSize: 0.35,
        gapSize: 0.2,
      }),
    );
    made.computeLineDistances();
    return made;
  }, [geometry, palette.accent]);
  // Segment k joins star k to star k + 1: show the ones already reached.
  const segments = Math.max(0, reached - 1);
  useEffect(() => {
    line.geometry.setDrawRange(0, segments * 2);
  }, [line, segments]);
  useEffect(() => () => (line.material as THREE.Material).dispose(), [line]);
  return <primitive object={line} />;
}

function Reveal({ open, still, children }: { open: boolean; still: boolean; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const level = useRef(open ? 1 : 0);
  useFrame((_, delta) => {
    const node = group.current;
    if (!node) return;
    const goal = open ? 1 : 0;
    level.current = still
      ? goal
      : level.current + (goal - level.current) * (1 - Math.exp(-4 * Math.min(delta, 0.05)));
    node.visible = level.current > 0.02;
    node.scale.setScalar(0.5 * level.current);
  });
  return (
    <group ref={group} position={[0, -1.6, 0.4]}>
      {children}
    </group>
  );
}
