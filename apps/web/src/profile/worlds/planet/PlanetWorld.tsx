import { useCallback, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { Avatar } from "@ourspace/avatar";
import { createRng } from "@ourspace/core";
import { clayRoom, type RoomPalette } from "../../../art/palette";
import { glowTexture } from "../../../components/glowTexture";
import { Prewarm } from "../../../components/Prewarm";
import { Landmark, Pickable, moduleLine, useDisposable } from "../Landmarks";
import type { WorldSceneProps } from "../types";
import { chartPlanet, landAt, PLANET, type Continent, type Vec3 } from "./planetLayout";

/**
 * The planet world: a small clay planet with one continent per module, each
 * with its landmark. It rolls slowly toward you, so each continent comes over
 * the top in turn, while the owner sits on its shoulder. Drag to spin it; tap
 * a continent or chip and it turns that continent to the top.
 */

export default function PlanetWorld(props: WorldSceneProps) {
  const { profile, modules, focused, active, reducedMotion } = props;
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const continents = useMemo(
    () => chartPlanet(modules, profile.username),
    [modules, profile.username],
  );
  const [warm, setWarm] = useState(false);
  const handleWarm = useCallback(() => setWarm(true), []);
  const spin = useRef({ dragging: false, x: 0, y: 0, vx: 0, vy: 0, moved: 0 });
  const focusedContinent = continents.find((entry) => entry.module.id === focused) ?? null;

  const firstName = profile.name.split(/\s+/)[0] || profile.username;
  const speech = focusedContinent
    ? `this is ${focusedContinent.module.title || focusedContinent.module.kind}`
    : modules.length > 0
      ? `hi, I'm ${firstName}. spin my planet!`
      : `hi, I'm ${firstName}. my planet is still cooling.`;

  return (
    <div
      className="world-scene planet-scene"
      onPointerDown={(event) => {
        spin.current.dragging = true;
        spin.current.moved = 0;
        spin.current.x = event.clientX;
        spin.current.y = event.clientY;
      }}
      onPointerMove={(event) => {
        const state = spin.current;
        if (!state.dragging) return;
        const dx = event.clientX - state.x;
        const dy = event.clientY - state.y;
        state.x = event.clientX;
        state.y = event.clientY;
        state.moved += Math.abs(dx) + Math.abs(dy);
        state.vx = dx * 0.006;
        state.vy = dy * 0.006;
      }}
      onPointerUp={() => void (spin.current.dragging = false)}
      onPointerLeave={() => void (spin.current.dragging = false)}
    >
      <Canvas
        camera={{ fov: 38, position: [0, 1.4, 10] }}
        dpr={[1, 1.6]}
        frameloop={warm && active ? "always" : "never"}
        gl={{ alpha: true, antialias: true }}
        onPointerMissed={() => {
          // A drag that ends off the planet is a spin, not a tap on empty space.
          if (spin.current.moved < 6) props.onSelect(null);
        }}
      >
        <hemisphereLight args={[palette.light, "#4a5d7a", 1.4]} />
        <directionalLight position={[5, 6, 8]} intensity={1.8} color={palette.light} />
        <directionalLight position={[-7, -2, -4]} intensity={0.5} color={palette.accent} />

        <Globe
          continents={continents}
          palette={palette}
          spin={spin}
          focused={focusedContinent}
          hovered={props.hovered}
          reducedMotion={reducedMotion}
          onHover={props.onHover}
          onSelect={(id) => {
            if (spin.current.moved < 6) props.onSelect(id);
          }}
        />
        <Keeper profile={profile} speech={speech} />
        <Moon palette={palette} still={reducedMotion} />
        <Framing focused={Boolean(focusedContinent)} />
        <Prewarm onReady={handleWarm} onShown={props.onShown} />
      </Canvas>
      <p className="world-hint" aria-hidden="true">
        drag to spin
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function mixColor(a: string, b: string, t: number): THREE.Color {
  return new THREE.Color(a).lerp(new THREE.Color(b), t);
}

/** The sphere: faceted sea, raised continents, each tinted its own way. */
function planetGeometry(continents: Continent[], palette: RoomPalette): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(PLANET.radius, 9).toNonIndexed();
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const sea = mixColor("#5fa3c0", palette.accent, 0.12);
  const shallow = sea.clone().lerp(new THREE.Color("#cfe9ef"), 0.35);
  const sand = mixColor("#e9d3a1", palette.wall, 0.2);
  const lands = continents.map((_, index) =>
    mixColor(
      ["#8fbf6c", "#c7a96b", "#79b08f", "#d59a7a", "#a5c27a", "#b89acb"][index % 6],
      palette.floor,
      0.2,
    ),
  );
  const direction: Vec3 = [0, 0, 0];
  const vertex = new THREE.Vector3();
  const land: number[] = [];
  for (let index = 0; index < position.count; index++) {
    vertex.fromBufferAttribute(position, index).normalize();
    direction[0] = vertex.x;
    direction[1] = vertex.y;
    direction[2] = vertex.z;
    const which = landAt(direction, continents);
    land.push(which);
    const lift = which >= 0 ? 1 + PLANET.landRise : 1;
    vertex.multiplyScalar(PLANET.radius * lift);
    position.setXYZ(index, vertex.x, vertex.y, vertex.z);
  }
  // Colour whole faces so the coastline stays crisp and faceted.
  for (let face = 0; face < position.count; face += 3) {
    const marks = [land[face], land[face + 1], land[face + 2]];
    const landCount = marks.filter((mark) => mark >= 0).length;
    const owner = marks.find((mark) => mark >= 0) ?? -1;
    const color =
      landCount === 3
        ? lands[owner]
        : landCount > 0
          ? sand
          : landCount === 0 && nearCoast(face, land)
            ? shallow
            : sea;
    for (let corner = 0; corner < 3; corner++) {
      colors[(face + corner) * 3] = color.r;
      colors[(face + corner) * 3 + 1] = color.g;
      colors[(face + corner) * 3 + 2] = color.b;
    }
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function nearCoast(face: number, land: number[]): boolean {
  // Cheap: the faces either side in build order are usually neighbours.
  return land[face - 3] >= 0 || land[face + 3] >= 0;
}

function Globe({
  continents,
  palette,
  spin,
  focused,
  hovered,
  reducedMotion,
  onHover,
  onSelect,
}: {
  continents: Continent[];
  palette: RoomPalette;
  spin: RefObject<{ dragging: boolean; vx: number; vy: number }>;
  focused: Continent | null;
  hovered: string | null;
  reducedMotion: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const geometry = useDisposable(() => planetGeometry(continents, palette), [continents, palette]);
  const halo = useMemo(() => glowTexture(), []);
  // Start with the first continent turned a little toward you.
  const started = useRef(false);

  useFrame((_, delta) => {
    const node = group.current;
    const state = spin.current;
    if (!node || !state) return;
    const dt = Math.min(delta, 0.05);
    if (!started.current && continents[0]) {
      started.current = true;
      node.quaternion.copy(turnTo(node.quaternion, continents[0].center, START));
    }
    if (focused && !state.dragging) {
      q.target.copy(turnTo(node.quaternion, focused.center, SHOW));
      node.quaternion.slerp(q.target, reducedMotion ? 1 : 1 - Math.exp(-3 * dt));
      state.vx = 0;
      state.vy = 0;
      return;
    }
    let vx = state.vx;
    let vy = state.vy;
    if (!state.dragging) {
      // Coast to a stop, then drift slowly on its own.
      state.vx *= Math.exp(-2.5 * dt);
      state.vy *= Math.exp(-2.5 * dt);
      vx = state.vx;
      // Roll toward the visitor, slowly.
      vy = state.vy + (reducedMotion ? 0 : 0.1 * dt);
    } else {
      state.vx = 0;
      state.vy = 0;
    }
    q.step.setFromAxisAngle(axis.y, vx);
    node.quaternion.premultiply(q.step);
    q.step.setFromAxisAngle(axis.x, vy);
    node.quaternion.premultiply(q.step);
  });

  return (
    <group>
      <mesh scale={PLANET.radius * 2.9} renderOrder={-1}>
        <planeGeometry />
        <meshBasicMaterial
          map={halo}
          color={palette.accent}
          transparent
          opacity={0.35}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <group ref={group}>
        <mesh geometry={geometry}>
          <meshStandardMaterial vertexColors roughness={0.95} flatShading />
        </mesh>
        <Clouds still={reducedMotion} />
        {continents.map((entry) => (
          <ContinentMark
            key={entry.module.id}
            entry={entry}
            palette={palette}
            lit={hovered === entry.module.id || focused?.module.id === entry.module.id}
            reducedMotion={reducedMotion}
            onHover={onHover}
            onSelect={onSelect}
          />
        ))}
      </group>
    </group>
  );
}

const axis = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0) };
const q = { target: new THREE.Quaternion(), step: new THREE.Quaternion() };
/** Where a shown continent sits: the top of the planet, leaning toward you. */
const SHOW = new THREE.Vector3(0, 0.8, 0.6).normalize();
const START = new THREE.Vector3(0.25, 0.75, 0.62).normalize();

/** The current rotation, turned the shortest way so `center` points at `goal`. */
function turnTo(current: THREE.Quaternion, center: Vec3, goal: THREE.Vector3): THREE.Quaternion {
  const now = new THREE.Vector3(...center).applyQuaternion(current);
  return new THREE.Quaternion().setFromUnitVectors(now, goal).multiply(current);
}

function ContinentMark({
  entry,
  palette,
  lit,
  reducedMotion,
  onHover,
  onSelect,
}: {
  entry: Continent;
  palette: RoomPalette;
  lit: boolean;
  reducedMotion: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
}) {
  const transform = useMemo(() => {
    const normal = new THREE.Vector3(...entry.center);
    const position = normal.clone().multiplyScalar(PLANET.radius * (1 + PLANET.landRise) - 0.02);
    const quaternion = new THREE.Quaternion().setFromUnitVectors(axis.y, normal);
    return { position, quaternion };
  }, [entry.center]);
  return (
    <group position={transform.position} quaternion={transform.quaternion} scale={0.5}>
      <Pickable
        id={entry.module.id}
        title={entry.module.title || entry.module.kind}
        line={moduleLine(entry.module)}
        lit={lit}
        labelY={3}
        showTag={lit}
        reducedMotion={reducedMotion}
        onHover={onHover}
        onSelect={onSelect}
      >
        <Landmark module={entry.module} palette={palette} />
      </Pickable>
    </group>
  );
}

function Clouds({ still }: { still: boolean }) {
  const group = useRef<THREE.Group>(null);
  const puffs = useMemo(() => {
    const rng = createRng("ourspace:planet:clouds");
    return Array.from({ length: 7 }, () => {
      const theta = rng() * Math.PI * 2;
      const phi = (rng() - 0.5) * 1.6;
      const r = PLANET.radius * 1.32;
      return {
        position: [
          Math.cos(phi) * Math.sin(theta) * r,
          Math.sin(phi) * r,
          Math.cos(phi) * Math.cos(theta) * r,
        ] as Vec3,
        size: 0.18 + rng() * 0.16,
      };
    });
  }, []);
  useFrame((_, delta) => {
    if (group.current && !still) group.current.rotation.y += delta * 0.05;
  });
  return (
    <group ref={group}>
      {puffs.map((puff, index) => (
        <group key={index} position={puff.position}>
          {[-1, 0, 1].map((offset) => (
            <mesh
              key={offset}
              position={[offset * puff.size * 1.1, offset === 0 ? puff.size * 0.3 : 0, 0]}
            >
              <icosahedronGeometry args={[puff.size * (offset === 0 ? 1.25 : 1), 0]} />
              <meshStandardMaterial color="#fbf7f0" roughness={1} flatShading />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Moon({ palette, still }: { palette: RoomPalette; still: boolean }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (group.current && !still) group.current.rotation.y += delta * 0.18;
  });
  return (
    <group ref={group} rotation={[0.35, 0, 0.2]}>
      <mesh position={[PLANET.radius * 1.9, 0.4, 0]}>
        <icosahedronGeometry args={[0.32, 1]} />
        <meshStandardMaterial color={palette.trim} roughness={1} flatShading />
      </mesh>
    </group>
  );
}

const PERCH = new THREE.Vector3(0.55, 0.83, -0.1).normalize();
const PERCH_TURN = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), PERCH);

/** The owner, standing on their planet's shoulder while it rolls beneath them. */
function Keeper({ profile, speech }: { profile: WorldSceneProps["profile"]; speech: string }) {
  const at = PERCH.clone().multiplyScalar(PLANET.radius * (1 + PLANET.landRise * 0.5) - 0.05);
  return (
    <group position={at} quaternion={PERCH_TURN}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[0.4, 16]} />
        <meshBasicMaterial color="#000" transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <group scale={0.62}>
        <Avatar doc={profile.avatar} />
      </group>
      <Html
        position={[0.1, 1.85, 0]}
        center
        zIndexRange={[25, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div className="world-bubble" key={speech}>
          {speech}
        </div>
      </Html>
    </group>
  );
}

/** Fit the planet to the frame; nudge it aside when a detail sheet opens. */
function Framing({ focused }: { focused: boolean }) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const size = useThree((state) => state.size);
  const goal = useRef(new THREE.Vector3());
  useFrame((_, delta) => {
    const aspect = size.width / Math.max(1, size.height);
    // Keep the whole planet (and the keeper on top) in view on tall screens.
    const distance = Math.max(11, 3.1 / (Math.tan(THREE.MathUtils.degToRad(19)) * aspect));
    let x = 0;
    // On tall screens the name sits over the top: let the planet ride lower.
    let y = aspect < 0.8 ? 1.4 : 0.9;
    if (focused && aspect > 1.15) x = 2.4;
    if (focused && aspect <= 1) y = -1.6;
    goal.current.set(x, 1.4 + y, distance);
    camera.position.lerp(goal.current, 1 - Math.exp(-3 * Math.min(delta, 0.05)));
    camera.lookAt(x, y, 0);
  });
  return null;
}
