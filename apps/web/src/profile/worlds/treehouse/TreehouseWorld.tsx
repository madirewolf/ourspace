import { useMemo } from "react";
import * as THREE from "three";
import { createRng } from "@ourspace/core";
import { clayRoom, type RoomPalette } from "../../../art/palette";
import { merge, place, tint, unindexed } from "../../../components/geometry";
import { weaveTexture } from "../../room/roomArt";
import { PlaceSpot, useDisposable } from "../Landmarks";
import { PaperSky } from "../PaperSky";
import { TourWorld, type TourStop, type Vec3 } from "../TourWorld";
import type { WorldSceneProps } from "../types";

/**
 * The treehouse: one great felt tree with a floor for each part of the
 * profile, spiralling up the trunk, joined by sagging rope bridges. You climb
 * floor by floor; the owner is already up there waiting.
 */

const RISE = 2.6;
const REACH = 3.3;
const TURN = 1.85;
const LINES = ["up here!", "one more floor:", "mind the bridge, this is", "nearly at the top:"];

function floorAt(index: number): Vec3 {
  const angle = index * TURN + 0.6;
  return [Math.sin(angle) * REACH, 2.2 + index * RISE, Math.cos(angle) * REACH];
}

export default function TreehouseWorld(props: WorldSceneProps) {
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const count = props.places.length;
  const floors = useMemo(
    () => Array.from({ length: count }, (_, index) => floorAt(index)),
    [count],
  );
  const top = 2.2 + Math.max(0, count - 1) * RISE;
  const stops = useMemo(() => {
    const list: TourStop[] = [
      { eye: [0, 2.4, 16], target: [0, top * 0.55, 0], host: [1.6, 0, 3.6] },
    ];
    floors.forEach((floor) => {
      const out = new THREE.Vector3(floor[0], 0, floor[2]).normalize();
      // Stand a little off the floor's edge, a touch above, looking in.
      const side = new THREE.Vector3(-out.z, 0, out.x);
      list.push({
        eye: [
          floor[0] + out.x * 5 + side.x * 1.2,
          floor[1] + 2.3,
          floor[2] + out.z * 5 + side.z * 1.2,
        ],
        target: [floor[0], floor[1] + 0.9, floor[2]],
        host: [
          floor[0] + side.x * 1.1 + out.x * 0.4,
          floor[1] + 0.15,
          floor[2] + side.z * 1.1 + out.z * 0.4,
        ],
      });
    });
    return list;
  }, [floors, top]);

  return (
    <TourWorld
      {...props}
      palette={palette}
      className="treehouse-scene"
      stops={stops}
      fov={55}
      pace={2.2}
      orbit={[0, 0]}
      cruise={0}
      hostScale={0.7}
      verbs={{
        next: "climb up ↑",
        back: "↓ down",
        again: "back down ↺",
        start: "the roots",
        unit: "floor",
      }}
      say={(stop, here, name) =>
        here
          ? `${LINES[(stop - 1) % LINES.length]} ${here.title}`
          : `hi, I'm ${name}. come climb up my tree.`
      }
    >
      {() => (
        <>
          <PaperSky
            palette={palette}
            mood="day"
            seed={`${props.profile.username}:tree`}
            fog={[22, 70]}
          />
          <Ground palette={palette} />
          <Tree palette={palette} floors={floors} top={top} />
          {floors.map((floor, index) => {
            const entry = props.places[index];
            const facing = Math.atan2(floor[0], floor[2]);
            return (
              <group
                key={entry.id}
                position={[floor[0], floor[1] + 0.12, floor[2]]}
                rotation={[0, facing, 0]}
                scale={0.62}
              >
                <PlaceSpot
                  place={entry}
                  palette={palette}
                  lit={props.hovered === entry.id || props.focused === entry.id}
                  labelY={3.3}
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

function Ground({ palette }: { palette: RoomPalette }) {
  const felt = useDisposable(() => {
    const made = weaveTexture();
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(40, 40);
    return made;
  }, []);
  const grass = useMemo(
    () => new THREE.Color("#8fb46a").lerp(new THREE.Color(palette.floor), 0.2),
    [palette.floor],
  );
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[120, 40]} />
      <meshStandardMaterial color={grass} map={felt} roughness={1} />
    </mesh>
  );
}

function Tree({ palette, floors, top }: { palette: RoomPalette; floors: Vec3[]; top: number }) {
  const bark = useDisposable(() => {
    const made = weaveTexture();
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(2, 8);
    return made;
  }, []);
  const parts = useDisposable(() => {
    const rng = createRng(`ourspace:tree:${floors.length}`);
    const height = top + 4;
    const trunk = merge(
      [
        place(new THREE.CylinderGeometry(0.9, 1.5, height, 9), [0, height / 2, 0]),
        // Roots splaying out at the bottom.
        ...[0, 1, 2, 3, 4].map((index) => {
          const angle = (index / 5) * Math.PI * 2;
          return place(
            new THREE.ConeGeometry(0.5, 2.4, 5),
            [Math.sin(angle) * 1.4, 0.4, Math.cos(angle) * 1.4],
            [Math.PI / 2.4, angle, 0],
          );
        }),
      ].map(unindexed),
    );
    const wood: THREE.BufferGeometry[] = [];
    const rope: THREE.BufferGeometry[] = [];
    floors.forEach((floor, index) => {
      const [x, y, z] = floor;
      wood.push(place(new THREE.CylinderGeometry(1.7, 1.7, 0.18, 10), [x, y, z]));
      // A branch holding the floor up from the trunk.
      const angle = Math.atan2(x, z);
      wood.push(
        place(
          new THREE.CylinderGeometry(0.22, 0.32, REACH, 6),
          [x / 2, y - 0.3, z / 2],
          [Math.PI / 2, angle, 0],
        ),
      );
      // Railing posts round the far half.
      for (let post = 0; post < 7; post++) {
        const a = angle + Math.PI / 2 + (post / 6) * Math.PI;
        wood.push(
          place(new THREE.BoxGeometry(0.08, 0.7, 0.08), [
            x + Math.sin(a) * 1.55,
            y + 0.4,
            z + Math.cos(a) * 1.55,
          ]),
        );
      }
      const next = floors[index + 1];
      if (next) {
        // A sagging rope bridge: planks hung along a curve.
        const from = new THREE.Vector3(x, y, z);
        const to = new THREE.Vector3(...next);
        const planks = 9;
        for (let plank = 1; plank < planks; plank++) {
          const t = plank / planks;
          const point = from.clone().lerp(to, t);
          point.y -= Math.sin(t * Math.PI) * 0.6;
          const heading = Math.atan2(to.x - from.x, to.z - from.z);
          wood.push(
            place(new THREE.BoxGeometry(0.8, 0.06, 0.22), point.toArray() as Vec3, [
              0,
              heading + Math.PI / 2,
              0,
            ]),
          );
          rope.push(place(new THREE.SphereGeometry(0.05, 4, 3), [point.x, point.y + 0.6, point.z]));
        }
      }
    });
    const leaves: THREE.BufferGeometry[] = [];
    const greens = ["#7fae5f", "#6a9a55", "#94bf6f"].map((c) =>
      new THREE.Color(c).lerp(new THREE.Color(palette.floor), 0.15),
    );
    for (let index = 0; index < 16; index++) {
      const a = rng() * Math.PI * 2;
      const r = rng() * 4.2;
      const size = 2 + rng() * 1.8;
      leaves.push(
        tint(
          unindexed(
            place(new THREE.IcosahedronGeometry(size, 0), [
              Math.sin(a) * r,
              height - 0.5 + rng() * 3,
              Math.cos(a) * r,
            ]),
          ),
          greens[index % 3],
        ),
      );
    }
    const merged = {
      trunk,
      wood: merge(wood.map(unindexed)),
      rope: rope.length ? merge(rope.map(unindexed)) : new THREE.BufferGeometry(),
      leaves: merge(leaves),
    };
    return {
      ...merged,
      dispose() {
        Object.values(merged).forEach((item) => item.dispose());
      },
    };
  }, [floors, top, palette.floor]);
  return (
    <group>
      <mesh geometry={parts.trunk}>
        <meshStandardMaterial color="#8a5a3b" map={bark} roughness={1} flatShading />
      </mesh>
      <mesh geometry={parts.wood}>
        <meshStandardMaterial color="#c08b5c" map={bark} roughness={1} flatShading />
      </mesh>
      <mesh geometry={parts.rope}>
        <meshStandardMaterial color={palette.accent} roughness={1} />
      </mesh>
      <mesh geometry={parts.leaves}>
        <meshStandardMaterial vertexColors roughness={1} flatShading />
      </mesh>
    </group>
  );
}
