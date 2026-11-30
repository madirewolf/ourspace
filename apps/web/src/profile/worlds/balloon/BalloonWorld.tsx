import { useMemo } from "react";
import { Avatar } from "@ourspace/avatar";
import * as THREE from "three";
import { createRng } from "@ourspace/core";
import { clayRoom, type RoomPalette } from "../../../art/palette";
import { merge, place, tint, unindexed } from "../../../components/geometry";
import { PlaceSpot, useDisposable } from "../Landmarks";
import { PaperSky } from "../PaperSky";
import { TourWorld, type TourState, type TourStop, type Vec3 } from "../TourWorld";
import type { WorldSceneProps } from "../types";

/**
 * The hot air balloon: you and the owner in a wicker basket, drifting over a
 * patchwork quilt. Each part of the profile is a field sewn into the quilt;
 * the balloon dips down to each one and rises again between them.
 */

const LINES = [
  "look down there!",
  "we're dipping into",
  "that patch is",
  "hold on, coming down to",
];

function fieldAt(index: number): Vec3 {
  return [Math.sin(index * 1.1) * 7, 0, -(index + 1) * 13];
}

export default function BalloonWorld(props: WorldSceneProps) {
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const count = props.places.length;
  const fields = useMemo(
    () => Array.from({ length: count }, (_, index) => fieldAt(index)),
    [count],
  );
  const stops = useMemo(() => {
    const list: TourStop[] = [{ eye: [0, 11, 12], target: [0, 2, -12], heading: Math.PI }];
    fields.forEach((field, index) => {
      const side = index % 2 === 0 ? 1 : -1;
      list.push({
        eye: [field[0] + side * 3.5, 5.2, field[2] + 6.5],
        target: [field[0], 1, field[2]],
        heading: Math.PI,
      });
    });
    return list;
  }, [fields]);

  return (
    <TourWorld
      {...props}
      palette={palette}
      className="balloon-scene"
      stops={stops}
      fov={60}
      pace={1.4}
      verbs={{
        next: "drift on →",
        back: "← back",
        again: "float home ↺",
        start: "lift off",
        unit: "field",
      }}
      say={(stop, here, name) =>
        here
          ? `${LINES[(stop - 1) % LINES.length]} ${here.title}`
          : `hi, I'm ${name}. hop in the basket, we're going up.`
      }
      rider={(tour) => <Basket profile={props.profile} palette={palette} tour={tour} />}
    >
      {() => (
        <>
          <PaperSky
            palette={palette}
            mood="day"
            seed={`${props.profile.username}:balloon`}
            fog={[26, 80]}
          />
          <Quilt palette={palette} seed={props.profile.username} />
          {fields.map((field, index) => {
            const entry = props.places[index];
            return (
              <group key={entry.id} position={field}>
                <mesh position={[0, 0.06, 0]}>
                  <boxGeometry args={[5.2, 0.12, 5.2]} />
                  <meshStandardMaterial
                    color={index % 2 === 0 ? palette.accent : palette.trim}
                    roughness={1}
                  />
                </mesh>
                <group position={[0, 0.12, 0]} rotation={[0, Math.PI * 0.08, 0]} scale={0.8}>
                  <PlaceSpot
                    place={entry}
                    palette={palette}
                    lit={props.hovered === entry.id || props.focused === entry.id}
                    reducedMotion={props.reducedMotion}
                    onHover={props.onHover}
                    onSelect={props.onSelect}
                  />
                </group>
              </group>
            );
          })}
        </>
      )}
    </TourWorld>
  );
}

/** A quilt of felt patches with running stitches, and little trees and sheep. */
function Quilt({ palette, seed }: { palette: RoomPalette; seed: string }) {
  const texture = useDisposable(() => {
    const size = 1024;
    const cell = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    const rng = createRng(`ourspace:quilt:${seed}`);
    const tones = ["#9cc27a", "#c9d68f", "#e8cf8a", "#b7d0a2", "#d9a98b", "#8fb07a"].map(
      (tone) =>
        `#${new THREE.Color(tone).lerp(new THREE.Color(palette.wall), 0.15).getHexString()}`,
    );
    if (context) {
      for (let y = 0; y < size; y += cell) {
        for (let x = 0; x < size; x += cell) {
          context.fillStyle = tones[Math.floor(rng() * tones.length)];
          context.fillRect(x, y, cell, cell);
          // Furrows on some patches.
          if (rng() > 0.6) {
            context.strokeStyle = "rgba(90, 70, 40, 0.18)";
            context.lineWidth = 2;
            for (let line = 6; line < cell; line += 9) {
              context.beginPath();
              context.moveTo(x, y + line);
              context.lineTo(x + cell, y + line);
              context.stroke();
            }
          }
        }
      }
      context.setLineDash([5, 5]);
      context.strokeStyle = "rgba(255, 250, 240, 0.8)";
      context.lineWidth = 2;
      for (let line = 0; line <= size; line += cell) {
        context.beginPath();
        context.moveTo(line + 3, 0);
        context.lineTo(line + 3, size);
        context.moveTo(0, line + 3);
        context.lineTo(size, line + 3);
        context.stroke();
      }
    }
    const made = new THREE.CanvasTexture(canvas);
    made.colorSpace = THREE.SRGBColorSpace;
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(10, 10);
    made.anisotropy = 4;
    return made;
  }, [palette.wall, seed]);
  const dots = useDisposable(() => {
    const rng = createRng(`ourspace:quilt:dots:${seed}`);
    const parts: THREE.BufferGeometry[] = [];
    for (let index = 0; index < 90; index++) {
      const x = (rng() - 0.5) * 90;
      const z = 20 - rng() * 150;
      if (rng() > 0.35) {
        const h = 1 + rng() * 1.4;
        parts.push(
          tint(unindexed(place(new THREE.ConeGeometry(0.5, h, 6), [x, h / 2, z])), "#5f8a52"),
        );
      } else {
        parts.push(
          tint(unindexed(place(new THREE.IcosahedronGeometry(0.35, 0), [x, 0.3, z])), "#f6f2ea"),
        );
      }
    }
    return merge(parts);
  }, [seed]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -60]}>
        <planeGeometry args={[320, 320]} />
        <meshStandardMaterial map={texture} roughness={1} />
      </mesh>
      <mesh geometry={dots}>
        <meshStandardMaterial vertexColors roughness={1} flatShading />
      </mesh>
    </group>
  );
}

/** The basket you stand in, its ropes and the striped envelope overhead. */
function Basket({
  profile,
  palette,
  tour,
}: {
  profile: WorldSceneProps["profile"];
  palette: RoomPalette;
  tour: TourState;
}) {
  const wicker = useDisposable(() => {
    const parts = [0, 1, 2, 3].map((side) => {
      const angle = (side / 4) * Math.PI * 2;
      return place(
        new THREE.BoxGeometry(2.2, 0.7, 0.1),
        [Math.sin(angle) * 1.05, -1.75, Math.cos(angle) * 1.05 - 0.3],
        [0, angle, 0],
      );
    });
    const ropes = [-1, 1].flatMap((x) =>
      [-1.35, 0.75].map((z) =>
        place(
          new THREE.CylinderGeometry(0.015, 0.015, 4.4, 4),
          [x * 1.05, 0.6, z],
          [0, 0, x * -0.12],
        ),
      ),
    );
    const made = { rim: merge(parts.map(unindexed)), ropes: merge(ropes.map(unindexed)) };
    return { ...made, dispose: () => Object.values(made).forEach((item) => item.dispose()) };
  }, []);
  const envelope = useDisposable(() => {
    const made = new THREE.SphereGeometry(3.4, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.72);
    const colors: number[] = [];
    const a = new THREE.Color(palette.accent);
    const b = new THREE.Color("#f6efe3");
    const position = made.getAttribute("position");
    for (let index = 0; index < position.count; index++) {
      const angle = Math.atan2(position.getX(index), position.getZ(index));
      const stripe = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 12) % 2 === 0 ? a : b;
      colors.push(stripe.r, stripe.g, stripe.b);
    }
    made.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    made.scale(1, 1.15, 1);
    return made;
  }, [palette.accent]);
  const facing = tour.arrived && tour.place ? tour.lookYaw : Math.PI;
  return (
    <group>
      <mesh geometry={wicker.rim}>
        <meshStandardMaterial color="#b98b55" roughness={1} flatShading />
      </mesh>
      <mesh geometry={wicker.ropes}>
        <meshStandardMaterial color="#6d5a44" roughness={1} />
      </mesh>
      <mesh geometry={envelope} position={[0, 5.6, -0.3]}>
        <meshStandardMaterial vertexColors roughness={1} flatShading side={THREE.DoubleSide} />
      </mesh>
      <group position={[1.15, -2.05, 0.5]} rotation={[0, facing, 0]} scale={0.55}>
        <Avatar doc={profile.avatar} />
      </group>
    </group>
  );
}
