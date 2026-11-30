import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Avatar } from "@ourspace/avatar";
import { createRng } from "@ourspace/core";
import { clayRoom, type RoomPalette } from "../../../art/palette";
import { merge, place, tint, unindexed } from "../../../components/geometry";
import { glowTexture } from "../../../components/glowTexture";
import { weaveTexture } from "../../room/roomArt";
import { PlaceSpot, useDisposable } from "../Landmarks";
import { PaperSky } from "../PaperSky";
import { TourWorld, type TourState, type TourStop } from "../TourWorld";
import type { WorldSceneProps } from "../types";
import { chartRiver, RIVER, type IslandStop, type RiverChart } from "./riverLayout";
import { STRETCHES, stretchAt, stretchOf, tone, type Stretch } from "./stretches";

interface Shade {
  sky: THREE.Color;
  fog: THREE.Color;
  water: THREE.Color;
}

/**
 * The river world, from your seat in the boat. The profile's owner rows,
 * facing you; at each island they turn and point ("oh look, over there")
 * and your view turns with them. Everything on the profile is an island.
 */

const LINES = ["oh look, over there!", "see that one?", "and this one is", "almost missed it:"];

export default function RiverWorld(props: WorldSceneProps) {
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const chart = useMemo(() => chartRiver(props.places), [props.places]);
  const stops = useMemo(() => riverStops(chart), [chart]);
  const shade = useMemo(
    () => ({
      current: { sky: new THREE.Color(), fog: new THREE.Color(), water: new THREE.Color() },
    }),
    [],
  );
  return (
    <TourWorld
      {...props}
      palette={palette}
      className="river-scene"
      stops={stops}
      fov={58}
      pace={0.7}
      glide={6.5}
      cruise={0.7}
      linger={7500}
      verbs={{
        next: "row on →",
        back: "← back",
        again: "row back ↺",
        start: "the jetty",
        unit: "island",
      }}
      say={(stop, here, name) =>
        here
          ? `${LINES[(stop - 1) % LINES.length]} ${here.title}`
          : props.places.length > 0
            ? `hi, I'm ${name}. sit back, I'll row you round my world.`
            : `hi, I'm ${name}. the islands are still being made.`
      }
      rider={(tour) => (
        <Boat profile={props.profile} palette={palette} tour={tour} still={props.reducedMotion} />
      )}
    >
      {(tour) => (
        <>
          <Seasons palette={palette} shade={shade.current} />
          <PaperSky
            palette={palette}
            mood="day"
            seed={props.profile.username}
            fog={[14, 58]}
            tint={shade}
          />
          <Water chart={chart} shade={shade.current} still={props.reducedMotion} />
          <Banks chart={chart} palette={palette} />
          {chart.stops.map((entry, index) => (
            <Island
              near={Math.abs(tour.stop - 1 - index) <= 1}
              key={entry.place.id}
              entry={entry}
              chart={chart}
              palette={palette}
              lit={props.hovered === entry.place.id || props.focused === entry.place.id}
              reducedMotion={props.reducedMotion}
              onHover={props.onHover}
              onSelect={props.onSelect}
            />
          ))}
        </>
      )}
    </TourWorld>
  );
}

function riverStops(chart: RiverChart): TourStop[] {
  const curve = new THREE.CatmullRomCurve3(
    chart.course.map((point) => new THREE.Vector3(...point)),
  );
  const tangent = new THREE.Vector3();
  const stops: TourStop[] = [];
  const count = chart.course.length;
  for (let k = 0; k <= chart.stops.length; k++) {
    const point = chart.course[k];
    curve.getTangent(k / (count - 1), tangent);
    const heading = Math.atan2(tangent.x, tangent.z);
    const eye: [number, number, number] = [point[0], 2.05, point[2]];
    const island = k > 0 ? chart.stops[k - 1].island : null;
    stops.push({
      eye,
      heading,
      target: island
        ? [island[0], 1.3, island[2]]
        : [point[0] + tangent.x * 10, 1.0, point[2] + tangent.z * 10],
    });
  }
  return stops;
}

/** Follows the boat downstream and blends the sky, fog and water between stretches. */
function Seasons({ palette, shade }: { palette: RoomPalette; shade: Shade }) {
  const colors = useMemo(
    () =>
      STRETCHES.map((stretch) => ({
        sky: new THREE.Color(stretch.sky),
        fog: tone(stretch.fog, palette, 0.08),
        water: tone(stretch.water, palette, 0.1),
      })),
    [palette],
  );
  useFrame(({ camera }) => {
    const { a, b, t } = stretchAt(camera.position.z);
    shade.sky.copy(colors[a].sky).lerp(colors[b].sky, t);
    shade.fog.copy(colors[a].fog).lerp(colors[b].fog, t);
    shade.water.copy(colors[a].water).lerp(colors[b].water, t);
  });
  return null;
}

function mix(a: string, b: string, t: number): THREE.Color {
  return new THREE.Color(a).lerp(new THREE.Color(b), t);
}

/* ------------------------------------------------------------------ */
/* Water: two layers of cut-paper ripples drifting against each other   */
/* ------------------------------------------------------------------ */

function rippleTexture(water: THREE.Color, lines: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  const rng = createRng(`ourspace:river:ripples:${lines}`);
  if (context) {
    if (!lines) {
      context.fillStyle = `#${water.getHexString()}`;
      context.fillRect(0, 0, size, size);
      // Torn patches of slightly different paper.
      for (let index = 0; index < 26; index++) {
        const tone = water.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.06);
        context.fillStyle = `#${tone.getHexString()}`;
        context.beginPath();
        const x = rng() * size;
        const y = rng() * size;
        for (let a = 0; a < Math.PI * 2; a += 0.5) {
          const r = 30 + rng() * 40;
          context.lineTo(x + Math.cos(a) * r * 1.8, y + Math.sin(a) * r * 0.6);
        }
        context.fill();
      }
      const grain = context.getImageData(0, 0, size, size);
      for (let index = 0; index < grain.data.length; index += 4) {
        const n = (rng() - 0.5) * 14;
        grain.data[index] += n;
        grain.data[index + 1] += n;
        grain.data[index + 2] += n;
      }
      context.putImageData(grain, 0, 0);
    } else {
      context.clearRect(0, 0, size, size);
      context.strokeStyle = "rgba(255, 255, 255, 0.75)";
      context.lineCap = "round";
      for (let index = 0; index < 40; index++) {
        const x = rng() * size;
        const y = rng() * size;
        const w = 24 + rng() * 50;
        context.lineWidth = 2 + rng() * 2.5;
        context.setLineDash(rng() > 0.5 ? [8, 7] : []);
        context.beginPath();
        context.moveTo(x, y);
        context.quadraticCurveTo(x + w / 2, y - 7, x + w, y);
        context.stroke();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function Water({ chart, shade, still }: { chart: RiverChart; shade: Shade; still: boolean }) {
  const middle = -((chart.course.length - 1) * RIVER.spacing) / 2;
  // Pale paper, coloured live by the stretch you're in.
  const water = useMemo(() => new THREE.Color("#f4f8f9"), []);
  const surface = useRef<THREE.MeshStandardMaterial>(null);
  const base = useDisposable(() => {
    const made = rippleTexture(water, false);
    made.repeat.set(26, 26);
    return made;
  }, [water]);
  const lines = useDisposable(() => {
    const made = rippleTexture(water, true);
    made.repeat.set(40, 40);
    return made;
  }, [water]);
  useFrame((_, delta) => {
    surface.current?.color.copy(shade.water);
    if (still) return;
    base.offset.y += delta * 0.004;
    lines.offset.y -= delta * 0.012;
    lines.offset.x += delta * 0.003;
  });
  return (
    <group position={[0, 0, middle]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial ref={surface} map={base} roughness={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial map={lines} transparent opacity={0.55} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Felt-covered hills, trees and reeds along both banks, in each stretch's own style. */
function Banks({ chart, palette }: { chart: RiverChart; palette: RoomPalette }) {
  const felt = useDisposable(() => {
    const made = weaveTexture();
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(3, 3);
    return made;
  }, []);
  const geometry = useDisposable(() => {
    const curve = new THREE.CatmullRomCurve3(
      chart.course.map((point) => new THREE.Vector3(...point)),
    );
    const rng = createRng(`ourspace:river:banks:${chart.course.length}`);
    const colors = new Map<
      Stretch,
      { hills: THREE.Color[]; leaves: THREE.Color[]; trunk: THREE.Color }
    >();
    const paint = (stretch: Stretch) => {
      let made = colors.get(stretch);
      if (!made) {
        made = {
          hills: stretch.hills.map((color) => tone(color, palette, 0.1)),
          leaves: stretch.leaves.map((color) => tone(color, palette, 0.08)),
          trunk: new THREE.Color(stretch.trunk),
        };
        colors.set(stretch, made);
      }
      return made;
    };
    const parts: THREE.BufferGeometry[] = [];
    const point = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const steps = chart.course.length * 5 + 8;
    const reach = (chart.course.length - 1) * RIVER.spacing;
    for (let index = -10; index < steps + 10; index++) {
      const t = index / steps;
      curve.getPoint(Math.max(0, Math.min(1, t)), point);
      curve.getTangent(Math.max(0, Math.min(1, t)), tangent);
      if (t < 0) point.z += -t * reach;
      if (t > 1) point.z -= (t - 1) * reach;
      // Mix the two neighbouring stretches like scattered seeds at the seams.
      const blend = stretchAt(point.z);
      for (const side of [-1, 1]) {
        const stretch = STRETCHES[rng() < blend.t ? blend.b : blend.a];
        const look = paint(stretch);
        const off = 11 + rng() * 3;
        const x = point.x + -tangent.z * side * off;
        const z = point.z + tangent.x * side * off;
        const size = 2.4 + rng() * 2.6;
        const hill = place(
          new THREE.IcosahedronGeometry(size, 1),
          [x, size * 0.12, z],
          [0, rng() * 6, 0],
        );
        hill.scale(1, stretch.trees === "pine" ? 0.62 : 0.5, 1);
        parts.push(tint(unindexed(hill), look.hills[rng() > 0.5 ? 0 : 1]));
        const inner = side * (off - size * 0.9);
        // Reeds, or snowy stones in the cold reach.
        for (let reed = 0; reed < 3; reed++) {
          const rx = point.x + -tangent.z * inner + (rng() - 0.5) * 1.5;
          const rz = point.z + tangent.x * inner + (rng() - 0.5) * 1.5;
          if (stretch.trees === "pine") {
            parts.push(
              tint(
                unindexed(
                  place(new THREE.DodecahedronGeometry(0.2 + rng() * 0.2, 0), [rx, 0.1, rz]),
                ),
                look.hills[1],
              ),
            );
          } else {
            const h = 0.6 + rng() * 0.7;
            parts.push(
              tint(
                unindexed(place(new THREE.ConeGeometry(0.05, h, 3), [rx, h / 2, rz])),
                stretch.trees === "willow" || stretch.trees === "round"
                  ? look.leaves[2]
                  : look.leaves[0],
              ),
            );
          }
        }
        // Lavender rows and meadow flowers along the hill tops.
        if (stretch.trees === "poplar" || stretch.trees === "blossom") {
          for (let tuft = 0; tuft < 4; tuft++) {
            const fx = x + (rng() - 0.5) * size;
            const fz = z + (rng() - 0.5) * size;
            parts.push(
              tint(
                unindexed(
                  place(new THREE.IcosahedronGeometry(0.16 + rng() * 0.12, 0), [
                    fx,
                    size * 0.32,
                    fz,
                  ]),
                ),
                look.leaves[1],
              ),
            );
          }
        }
        if (rng() > 0.35) {
          const tx = x - -tangent.z * side * (size * 0.5);
          const tz = z - tangent.x * side * (size * 0.5);
          parts.push(...tree(stretch.trees, tx, tz, rng, look));
        }
      }
    }
    return merge(parts);
  }, [chart, palette]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors map={felt} roughness={1} flatShading />
    </mesh>
  );
}

/** One tree in a stretch's style. */
function tree(
  style: Stretch["trees"],
  x: number,
  z: number,
  rng: () => number,
  look: { leaves: THREE.Color[]; trunk: THREE.Color },
): THREE.BufferGeometry[] {
  const h = 1.4 + rng() * 1.4;
  const trunk = (height: number, width = 0.1) =>
    tint(
      unindexed(
        place(new THREE.CylinderGeometry(width * 0.7, width, height, 5), [x, height / 2 + 0.5, z]),
      ),
      look.trunk,
    );
  const leaf = look.leaves[Math.floor(rng() * 2)];
  switch (style) {
    case "blossom":
      return [
        trunk(h * 0.6),
        tint(
          unindexed(place(new THREE.IcosahedronGeometry(h * 0.45, 0), [x, h + 0.6, z])),
          rng() > 0.5 ? look.leaves[1] : look.leaves[2],
        ),
      ];
    case "round":
      return [
        trunk(h * 0.6, 0.13),
        tint(unindexed(place(new THREE.IcosahedronGeometry(h * 0.5, 1), [x, h + 0.5, z])), leaf),
        tint(
          unindexed(
            place(new THREE.IcosahedronGeometry(h * 0.3, 0), [x + h * 0.3, h + 0.2, z + 0.1]),
          ),
          look.leaves[2],
        ),
      ];
    case "poplar": {
      const tall = h * 1.6;
      const shape = new THREE.IcosahedronGeometry(1, 0);
      shape.scale(0.45, tall * 0.5, 0.45);
      return [trunk(0.6), tint(unindexed(place(shape, [x, tall * 0.55 + 0.6, z])), look.leaves[0])];
    }
    case "pine":
      return [
        trunk(0.5),
        ...[0, 1, 2].map((tier) =>
          tint(
            unindexed(
              place(new THREE.ConeGeometry(0.9 - tier * 0.25, h * 0.55, 7), [
                x,
                0.9 + tier * h * 0.32,
                z,
              ]),
            ),
            tier === 2 ? look.leaves[2] : leaf,
          ),
        ),
      ];
    case "willow": {
      const crown = new THREE.SphereGeometry(h * 0.55, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62);
      return [
        trunk(h * 0.9, 0.14),
        tint(unindexed(place(crown, [x, h * 0.6 + 0.9, z])), leaf),
        tint(
          unindexed(place(new THREE.IcosahedronGeometry(0.12, 0), [x + 0.4, h * 0.5 + 0.5, z])),
          look.leaves[2],
        ),
      ];
    }
  }
}

function Island({
  entry,
  chart,
  palette,
  lit,
  near,
  reducedMotion,
  onHover,
  onSelect,
}: {
  near: boolean;
  entry: IslandStop;
  chart: RiverChart;
  palette: RoomPalette;
  lit: boolean;
  reducedMotion: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
}) {
  const [x, , z] = entry.island;
  const course = chart.course[Math.round(entry.t * (chart.course.length - 1))];
  const facing = Math.atan2(course[0] - x, course[2] - z);
  const r = entry.radius;
  const shadow = useMemo(() => glowTexture(), []);
  const felt = useDisposable(() => {
    const made = weaveTexture();
    made.repeat.set(2, 1);
    return made;
  }, []);
  const stretch = stretchOf(z);
  const sand = useMemo(
    () => mix(stretch.trees === "pine" ? "#dfe4ea" : "#e7cf9b", palette.wall, 0.15),
    [palette.wall, stretch],
  );
  const grass = useMemo(() => tone(stretch.island, palette, 0.1), [palette, stretch]);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[r * 3.4, r * 3.4]} />
        <meshBasicMaterial
          map={shadow}
          color="#ffffff"
          transparent
          opacity={0.4}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[r, r * 1.12, 0.5, 9]} />
        <meshStandardMaterial color={sand} map={felt} roughness={1} flatShading />
      </mesh>
      <mesh position={[0.1, 0.42, -0.05]}>
        <cylinderGeometry args={[r * 0.8, r * 0.92, 0.22, 8]} />
        <meshStandardMaterial color={grass} map={felt} roughness={1} flatShading />
      </mesh>
      <mesh position={[r * 0.75, 0.35, r * 0.4]} rotation={[0.3, 1, 0.2]}>
        <dodecahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial color="#a39a8f" roughness={1} flatShading />
      </mesh>
      <group position={[0, 0.52, 0]} rotation={[0, facing, 0]}>
        <PlaceSpot
          place={entry.place}
          palette={palette}
          lit={lit}
          showTag={near || lit}
          reducedMotion={reducedMotion}
          onHover={onHover}
          onSelect={onSelect}
        />
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* The boat you sit in, and the person rowing it                        */
/* ------------------------------------------------------------------ */

function Boat({
  profile,
  palette,
  tour,
  still,
}: {
  profile: WorldSceneProps["profile"];
  palette: RoomPalette;
  tour: TourState;
  still: boolean;
}) {
  const hull = useDisposable(() => boatGeometry(), []);
  const rower = useRef<THREE.Group>(null);
  const oars = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const stroke = useRef(0);
  const pointing = tour.arrived && tour.place !== null;

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const rowing = !tour.arrived && !still;
    stroke.current += dt * (rowing ? 3.2 : 0.6);
    const pull = rowing ? 1 : 0.15;
    if (oars.current) {
      oars.current.children.forEach((child, index) => {
        const side = index === 0 ? 1 : -1;
        child.rotation.y = side * (0.2 + Math.sin(stroke.current) * 0.5 * pull);
        child.rotation.z = -side * (0.3 + Math.cos(stroke.current) * 0.12 * pull);
      });
    }
    if (body.current && !still) {
      body.current.rotation.z = Math.sin(clock.elapsedTime * 1.2) * 0.015;
      body.current.rotation.x = Math.sin(clock.elapsedTime * 0.9) * 0.012;
    }
    if (rower.current) {
      const want = pointing ? tour.lookYaw : Math.PI;
      let diff = want - rower.current.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rower.current.rotation.y += diff * (1 - Math.exp(-4 * dt));
      rower.current.position.z = 2.7 + (rowing ? Math.sin(stroke.current) * 0.08 : 0);
    }
  });

  return (
    <group ref={body} position={[0, -2.05, 0]}>
      <group position={[0, 0, 1.2]}>
        <mesh geometry={hull.hull}>
          <meshStandardMaterial
            color="#b4643e"
            roughness={0.9}
            flatShading
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh geometry={hull.trim}>
          <meshStandardMaterial color={palette.accent} roughness={1} flatShading />
        </mesh>
      </group>
      <group ref={oars} position={[0, 0.55, 2.5]}>
        {[1, -1].map((side) => (
          <group key={side} position={[side * 0.6, 0, 0]}>
            <mesh position={[side * 0.9, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.035, 0.035, 1.9, 5]} />
              <meshStandardMaterial color="#d9b98a" roughness={1} flatShading />
            </mesh>
            <mesh position={[side * 1.8, 0, 0]}>
              <boxGeometry args={[0.36, 0.04, 0.2]} />
              <meshStandardMaterial color="#d9b98a" roughness={1} flatShading />
            </mesh>
          </group>
        ))}
      </group>
      <group ref={rower} position={[0, -0.05, 2.7]} rotation={[0, Math.PI, 0]} scale={0.72}>
        <Avatar doc={profile.avatar} />
      </group>
    </group>
  );
}

/** A little clay rowing boat, open on top, pointing down +z. */
function boatGeometry() {
  const trough = new THREE.CylinderGeometry(0.85, 0.85, 3.4, 8, 1, true, Math.PI / 2, Math.PI);
  trough.rotateX(Math.PI / 2);
  trough.rotateZ(Math.PI);
  trough.scale(1, 0.62, 1);
  trough.translate(0, 0.55, 0);
  const position = trough.getAttribute("position");
  for (let index = 0; index < position.count; index++) {
    const z = position.getZ(index);
    const end = Math.abs(z) / 1.7;
    position.setX(index, position.getX(index) * (1 - end * (z > 0 ? 0.75 : 0.35)));
  }
  trough.computeVertexNormals();
  const caps = merge([
    place(new THREE.BoxGeometry(1.4, 0.06, 0.32), [0, 0.42, 0.7]),
    place(new THREE.BoxGeometry(1.2, 0.06, 0.3), [0, 0.42, -1.0]),
  ]);
  return {
    hull: trough,
    trim: caps,
    dispose() {
      trough.dispose();
      caps.dispose();
    },
  };
}
