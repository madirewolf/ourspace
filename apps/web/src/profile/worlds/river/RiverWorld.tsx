import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { Avatar } from "@ourspace/avatar";
import { createRng } from "@ourspace/core";
import { clayRoom, type RoomPalette } from "../../../art/palette";
import { merge, place, tint, unindexed } from "../../../components/geometry";
import { glowTexture } from "../../../components/glowTexture";
import { Prewarm } from "../../../components/Prewarm";
import { Landmark, Pickable, moduleLine, useDisposable } from "../Landmarks";
import type { WorldSceneProps } from "../types";
import { chartRiver, RIVER, type IslandStop, type RiverChart } from "./riverLayout";

/**
 * The river world: the profile's owner rows the visitor downstream in a clay
 * boat, stopping at one island per module. At each stop they point ("oh
 * look, over there") and the camera turns to the island. Visitors can row
 * on or back themselves, or tap an island or chip to go straight there.
 */

const LINES = ["oh look, over there!", "see that one?", "and this one is", "almost missed it:"];

export default function RiverWorld(props: WorldSceneProps) {
  const { profile, modules, focused, active, reducedMotion } = props;
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const chart = useMemo(() => chartRiver(modules), [modules]);
  const [warm, setWarm] = useState(false);
  const [shown, setShown] = useState(false);
  const handleWarm = useCallback(() => setWarm(true), []);
  const onShown = props.onShown;
  const handleShown = useCallback(() => {
    setShown(true);
    onShown?.();
  }, [onShown]);

  // 0 is the jetty; stop k is island k - 1.
  const [stop, setStop] = useState(0);
  const [arrived, setArrived] = useState(0);
  const [touched, setTouched] = useState(false);
  const last = chart.stops.length;
  const focusIndex = chart.stops.findIndex((entry) => entry.module.id === focused);

  // Tapping an island or chip rows straight to it.
  useEffect(() => {
    if (focusIndex >= 0) setStop(focusIndex + 1);
  }, [focusIndex]);

  // Keep the stop valid when modules are removed.
  useEffect(() => {
    if (stop > last) setStop(last);
  }, [stop, last]);

  // The guided trip: linger at each stop, then row on by itself, until the
  // visitor takes the oars.
  const docked = arrived === stop;
  useEffect(() => {
    if (!shown || !active || reducedMotion || touched || focused || !docked || stop >= last) return;
    const timer = window.setTimeout(
      () => setStop((current) => Math.min(last, current + 1)),
      stop === 0 ? 2800 : 6000,
    );
    return () => window.clearTimeout(timer);
  }, [shown, active, reducedMotion, touched, focused, docked, stop, last]);

  const row = (step: 1 | -1 | 0) => {
    setTouched(true);
    props.onSelect(null);
    setStop((current) => (step === 0 ? 0 : Math.max(0, Math.min(last, current + step))));
  };

  const firstName = profile.name.split(/\s+/)[0] || profile.username;
  const here = stop > 0 ? chart.stops[stop - 1] : null;
  const speech =
    arrived !== stop
      ? null
      : here
        ? `${LINES[(stop - 1) % LINES.length]} ${here.module.title || here.module.kind}`
        : last > 0
          ? `hi, I'm ${firstName}. hop in, I'll row you round my world.`
          : `hi, I'm ${firstName}. the islands are still being made.`;

  return (
    <div className="world-scene river-scene">
      <Canvas
        camera={{ fov: 42, position: [0, 4, 9] }}
        dpr={[1, 1.6]}
        frameloop={warm && active ? "always" : "never"}
        gl={{ antialias: true }}
        onPointerMissed={() => props.onSelect(null)}
      >
        <Sky palette={palette} />
        <hemisphereLight args={[palette.light, "#5d7f6a", 1.5]} />
        <directionalLight position={[6, 10, 4]} intensity={1.6} color={palette.light} />
        <directionalLight position={[-6, 4, -6]} intensity={0.4} color={palette.accent} />

        <Water chart={chart} palette={palette} still={reducedMotion} />
        <Banks chart={chart} palette={palette} />
        {chart.stops.map((entry, index) => (
          <Island
            key={entry.module.id}
            entry={entry}
            chart={chart}
            palette={palette}
            lit={props.hovered === entry.module.id || props.focused === entry.module.id}
            near={Math.abs(stop - 1 - index) <= 1}
            reducedMotion={reducedMotion}
            onHover={props.onHover}
            onSelect={props.onSelect}
          />
        ))}
        <Boat
          chart={chart}
          stop={stop}
          profile={profile}
          palette={palette}
          speech={speech}
          looking={Boolean(here && arrived === stop)}
          focusedStop={focusIndex >= 0 ? chart.stops[focusIndex] : null}
          reducedMotion={reducedMotion}
          onArrive={setArrived}
        />
        <Prewarm onReady={handleWarm} onShown={handleShown} />
      </Canvas>

      {last > 0 && !focused && (
        <div className="world-oars" role="group" aria-label="Row the boat">
          <button
            type="button"
            className="btn tiny ghost"
            disabled={stop === 0}
            onClick={() => row(-1)}
          >
            ← back
          </button>
          <span>{stop === 0 ? "the jetty" : `island ${stop} of ${last}`}</span>
          {stop < last ? (
            <button type="button" className="btn tiny primary" onClick={() => row(1)}>
              row on →
            </button>
          ) : (
            <button type="button" className="btn tiny primary" onClick={() => row(0)}>
              row back ↺
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function mix(a: string, b: string, t: number): THREE.Color {
  return new THREE.Color(a).lerp(new THREE.Color(b), t);
}

function Sky({ palette }: { palette: RoomPalette }) {
  const scene = useThree((state) => state.scene);
  const colors = useMemo(() => {
    const top = mix("#a9cbe0", palette.accent, 0.12);
    const horizon = mix("#f6e8d8", palette.wall, 0.3);
    return { top, horizon };
  }, [palette.accent, palette.wall]);
  const texture = useDisposable(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (context) {
      const gradient = context.createLinearGradient(0, 0, 0, 256);
      gradient.addColorStop(0, `#${colors.top.getHexString()}`);
      gradient.addColorStop(0.75, `#${colors.horizon.getHexString()}`);
      gradient.addColorStop(1, `#${colors.horizon.getHexString()}`);
      context.fillStyle = gradient;
      context.fillRect(0, 0, 4, 256);
    }
    const made = new THREE.CanvasTexture(canvas);
    made.colorSpace = THREE.SRGBColorSpace;
    return made;
  }, [colors]);
  useEffect(() => {
    scene.background = texture;
    scene.fog = new THREE.Fog(colors.horizon, 18, 46);
    return () => {
      scene.background = null;
      scene.fog = null;
    };
  }, [scene, texture, colors]);
  return null;
}

function rippleTexture(water: THREE.Color): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = `#${water.getHexString()}`;
    context.fillRect(0, 0, size, size);
    const light = water.clone().lerp(new THREE.Color("#ffffff"), 0.45);
    context.strokeStyle = `#${light.getHexString()}`;
    context.lineWidth = 3;
    context.lineCap = "round";
    const rng = createRng("ourspace:river:ripples");
    for (let index = 0; index < 22; index++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 18 + rng() * 34;
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(x + w / 2, y - 6, x + w, y);
      context.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function Water({
  chart,
  palette,
  still,
}: {
  chart: RiverChart;
  palette: RoomPalette;
  still: boolean;
}) {
  const length = chart.course.length * RIVER.spacing + 70;
  const middle = -((chart.course.length - 1) * RIVER.spacing) / 2;
  const water = useMemo(() => mix("#6fb0c4", palette.accent, 0.1), [palette.accent]);
  const texture = useDisposable(() => {
    const made = rippleTexture(water);
    made.repeat.set(70 / 7, length / 7);
    return made;
  }, [water, length]);
  useFrame((_, delta) => {
    if (!still) texture.offset.y += delta * 0.03;
  });
  return (
    <mesh position={[0, 0, middle]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[70, length]} />
      <meshStandardMaterial map={texture} roughness={0.55} />
    </mesh>
  );
}

/** Low clay hills and trees along both banks, merged into one mesh. */
function Banks({ chart, palette }: { chart: RiverChart; palette: RoomPalette }) {
  const geometry = useDisposable(() => {
    const curve = new THREE.CatmullRomCurve3(
      chart.course.map((point) => new THREE.Vector3(...point)),
    );
    const rng = createRng(`ourspace:river:banks:${chart.course.length}`);
    const grass = mix("#8fb46a", palette.floor, 0.2);
    const deep = mix("#5f8a52", palette.floor, 0.15);
    const parts: THREE.BufferGeometry[] = [];
    const point = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const steps = chart.course.length * 4 + 8;
    for (let index = -6; index < steps; index++) {
      const t = index / steps;
      curve.getPoint(Math.max(0, Math.min(1, t)), point);
      curve.getTangent(Math.max(0, Math.min(1, t)), tangent);
      if (t < 0) point.z += -t * steps * 2.4;
      if (t > 1) point.z -= (t - 1) * steps * 2.4;
      for (const side of [-1, 1]) {
        const off = 12 + rng() * 3;
        const x = point.x + -tangent.z * side * off;
        const z = point.z + tangent.x * side * off;
        const size = 2.2 + rng() * 2.4;
        const hill = place(
          new THREE.IcosahedronGeometry(size, 1),
          [x, size * 0.15, z],
          [0, rng() * 6, 0],
        );
        hill.scale(1, 0.45, 1);
        parts.push(tint(unindexed(hill), rng() > 0.5 ? grass : deep));
        if (rng() > 0.55) {
          const tx = x - -tangent.z * side * (size * 0.6);
          const tz = z - tangent.x * side * (size * 0.6);
          const h = 1.2 + rng() * 1.2;
          parts.push(
            tint(
              unindexed(
                place(new THREE.CylinderGeometry(0.08, 0.12, h * 0.5, 5), [tx, h * 0.25 + 0.4, tz]),
              ),
              "#7a5236",
            ),
            tint(
              unindexed(place(new THREE.ConeGeometry(0.55, h, 6), [tx, h * 0.5 + 0.75, tz])),
              deep,
            ),
          );
        }
      }
    }
    return merge(parts);
  }, [chart, palette.floor]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors roughness={1} flatShading />
    </mesh>
  );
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
  entry: IslandStop;
  chart: RiverChart;
  palette: RoomPalette;
  lit: boolean;
  near: boolean;
  reducedMotion: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
}) {
  const [x, , z] = entry.island;
  // Face the landmark toward the boat's stopping point.
  const course = chart.course[Math.round(entry.t * (chart.course.length - 1))];
  const facing = Math.atan2(course[0] - x, course[2] - z);
  const r = entry.radius;
  const shadow = useMemo(() => glowTexture(), []);
  const sand = useMemo(() => mix("#e7cf9b", palette.wall, 0.15), [palette.wall]);
  const grass = useMemo(() => mix("#9cc174", palette.floor, 0.18), [palette.floor]);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[r * 3.2, r * 3.2]} />
        <meshBasicMaterial
          map={shadow}
          color="#ffffff"
          transparent
          opacity={0.35}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[r, r * 1.12, 0.5, 9]} />
        <meshStandardMaterial color={sand} roughness={1} flatShading />
      </mesh>
      <mesh position={[0.1, 0.42, -0.05]}>
        <cylinderGeometry args={[r * 0.8, r * 0.92, 0.22, 8]} />
        <meshStandardMaterial color={grass} roughness={1} flatShading />
      </mesh>
      <mesh position={[r * 0.75, 0.35, r * 0.4]} rotation={[0.3, 1, 0.2]}>
        <dodecahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial color="#a39a8f" roughness={1} flatShading />
      </mesh>
      <group position={[0, 0.52, 0]} rotation={[0, facing, 0]}>
        <Pickable
          id={entry.module.id}
          title={entry.module.title || entry.module.kind}
          line={moduleLine(entry.module)}
          lit={lit}
          labelY={2.9}
          showTag={near || lit}
          reducedMotion={reducedMotion}
          onHover={onHover}
          onSelect={onSelect}
        >
          <Landmark module={entry.module} palette={palette} />
        </Pickable>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* The boat, the rower and the camera that rides along                 */
/* ------------------------------------------------------------------ */

function Boat({
  chart,
  stop,
  profile,
  palette,
  speech,
  looking,
  focusedStop,
  reducedMotion,
  onArrive,
}: {
  chart: RiverChart;
  stop: number;
  profile: WorldSceneProps["profile"];
  palette: RoomPalette;
  speech: string | null;
  looking: boolean;
  focusedStop: IslandStop | null;
  reducedMotion: boolean;
  onArrive: (stop: number) => void;
}) {
  const curve = useMemo(
    () => new THREE.CatmullRomCurve3(chart.course.map((point) => new THREE.Vector3(...point))),
    [chart],
  );
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const size = useThree((state) => state.size);
  const boat = useRef<THREE.Group>(null);
  const rower = useRef<THREE.Group>(null);
  const oars = useRef<THREE.Group>(null);
  const progress = useRef(0);
  const reported = useRef(-1);
  const stroke = useRef(0);
  const look = useRef(new THREE.Vector3(0, 1, -5));
  const first = useRef(true);
  const goal = chart.course.length > 1 ? stop / (chart.course.length - 1) : 0;
  const here = stop > 0 ? chart.stops[stop - 1] : null;
  const hull = useMemo(() => boatGeometry(), []);
  useEffect(() => () => Object.values(hull).forEach((value) => value.dispose()), [hull]);

  useEffect(() => {
    reported.current = -1;
  }, [stop]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const before = progress.current;
    progress.current = reducedMotion ? goal : before + (goal - before) * (1 - Math.exp(-1.5 * dt));
    if (Math.abs(goal - progress.current) < 0.004) progress.current = goal;
    const speed = Math.abs(progress.current - before) / Math.max(dt, 1e-4);
    if (progress.current === goal && reported.current !== stop) {
      reported.current = stop;
      onArrive(stop);
    }

    const p = progress.current;
    curve.getPoint(p, s.boat);
    curve.getTangent(p, s.tangent);
    s.tangent.y = 0;
    s.tangent.normalize();
    s.right.set(-s.tangent.z, 0, s.tangent.x);
    const t = state.clock.elapsedTime;

    const node = boat.current;
    if (node) {
      node.position.set(s.boat.x, Math.sin(t * 1.6) * 0.04, s.boat.z);
      node.rotation.set(
        Math.sin(t * 1.3) * 0.02,
        Math.atan2(s.tangent.x, s.tangent.z),
        Math.sin(t * 1.1) * 0.03,
      );
    }
    // Oars sweep while moving, rest when still.
    stroke.current += dt * (2 + Math.min(speed * 60, 3));
    const pull = Math.min(1, speed * 40);
    if (oars.current) {
      oars.current.children.forEach((child, index) => {
        const sideSign = index === 0 ? 1 : -1;
        child.rotation.y = sideSign * (0.25 + Math.sin(stroke.current) * 0.45 * pull);
        // Blades dip down to the water.
        child.rotation.z = -sideSign * (0.28 + Math.cos(stroke.current) * 0.1 * pull);
      });
    }
    // The rower faces the visitor; at an island they turn to point it out.
    if (rower.current) {
      let want = Math.PI;
      const target = focusedStop ?? (looking ? here : null);
      if (target) {
        const world = Math.atan2(target.island[0] - s.boat.x, target.island[2] - s.boat.z);
        want = world - Math.atan2(s.tangent.x, s.tangent.z);
      }
      let diff = want - rower.current.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rower.current.rotation.y += diff * (1 - Math.exp(-4 * dt));
    }

    // Camera: ride behind, look ahead; at an island, pan to it.
    const aspect = size.width / Math.max(1, size.height);
    const back = aspect < 0.8 ? 1.9 : 1;
    s.up.set(0, 1, 0);
    if (focusedStop) {
      s.target.set(focusedStop.island[0], 1.4, focusedStop.island[2]);
      s.eye.copy(s.boat).sub(s.target).setY(0).normalize();
      s.eye.multiplyScalar(6.8 * back).add(s.target);
      s.eye.y = 3.2 * back;
      if (aspect > 1.15) {
        s.side.crossVectors(s.target.clone().sub(s.eye).normalize(), s.up).normalize();
        s.target.addScaledVector(s.side, 2.1);
        s.eye.addScaledVector(s.side, 2.1);
      }
      if (aspect < 1) s.target.y -= 1.1;
    } else if (looking && here) {
      s.target.set(here.island[0], 1.2, here.island[2]);
      s.eye
        .copy(s.boat)
        .addScaledVector(s.tangent, -6 * back)
        .addScaledVector(s.right, -here.side * 2.2);
      s.eye.y = 3.5 * back;
      // Keep the rower in the frame: aim between them and the island.
      s.target.lerp(s.boat, 0.3);
    } else {
      s.eye.copy(s.boat).addScaledVector(s.tangent, -6.4 * back);
      s.eye.y = 3.4 * back;
      s.target.copy(s.boat).addScaledVector(s.tangent, 5);
      s.target.y = 0.9;
    }
    const k = first.current || reducedMotion ? 1 : 1 - Math.exp(-2.2 * dt);
    first.current = false;
    camera.position.lerp(s.eye, k);
    look.current.lerp(s.target, k);
    camera.lookAt(look.current);
  });

  return (
    <group ref={boat}>
      <mesh geometry={hull.hull}>
        <meshStandardMaterial color="#b4643e" roughness={0.9} flatShading side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={hull.trim}>
        <meshStandardMaterial color={palette.accent} roughness={1} flatShading />
      </mesh>
      <group ref={oars} position={[0, 0.55, 0.1]}>
        {[1, -1].map((side) => (
          <group key={side} position={[side * 0.62, 0, 0]}>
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
      <group ref={rower} position={[0, 0.12, 0.15]} rotation={[0, Math.PI, 0]} scale={0.78}>
        <Avatar doc={profile.avatar} />
      </group>
      {speech && (
        <Html position={[0, 2.5, 0]} center zIndexRange={[25, 0]} style={{ pointerEvents: "none" }}>
          <div className="world-bubble" key={speech}>
            {speech}
          </div>
        </Html>
      )}
    </group>
  );
}

const s = {
  boat: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  right: new THREE.Vector3(),
  side: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0),
  eye: new THREE.Vector3(),
  target: new THREE.Vector3(),
};

/** A little clay rowing boat, open on top, pointing down +z. */
function boatGeometry() {
  // Half of an octagonal tube, squashed: a trough with a flat-ish keel.
  const trough = new THREE.CylinderGeometry(0.85, 0.85, 3.1, 8, 1, true, Math.PI / 2, Math.PI);
  trough.rotateX(Math.PI / 2);
  trough.rotateZ(Math.PI);
  trough.scale(1, 0.62, 1);
  trough.translate(0, 0.55, 0);
  // Taper the ends toward a bow and a stern.
  const position = trough.getAttribute("position");
  for (let index = 0; index < position.count; index++) {
    const z = position.getZ(index);
    const end = Math.abs(z) / 1.55;
    position.setX(index, position.getX(index) * (1 - end * (z > 0 ? 0.75 : 0.35)));
  }
  trough.computeVertexNormals();
  const caps = merge([
    place(new THREE.BoxGeometry(1.4, 0.06, 0.32), [0, 0.42, 0.15]),
    place(new THREE.BoxGeometry(1.0, 0.06, 0.3), [0, 0.42, -1.0]),
  ]);
  return { hull: trough, trim: caps };
}
