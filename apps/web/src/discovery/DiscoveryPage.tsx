import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Avatar, type AvatarGait, type AvatarMotion } from "@ourspace/avatar";
import {
  CRAFTS,
  craftsFromInterests,
  createRng,
  lerp,
  smoothstep,
  type ProfileDoc,
} from "@ourspace/core";
import { AvatarStage } from "../components/AvatarStage";
import { Prewarm } from "../components/Prewarm";
import { useApp, type DiscoveryMode } from "../store";
import { DISCOVERY_CREATORS, sharedCraftCount, type DiscoveryCreator } from "./catalog";
import { Spaceship } from "./Spaceship";
import { Confetti, CrossStitches, NetVeil, PaperClouds, PaperSky, SoftWorld } from "./SoftWorlds";
import { cardTexture, crumpleTexture, feltTexture } from "./softTextures";
import { worldPlace } from "./worlds";
import { useNavigate } from "../navigation";
import {
  ARRIVE,
  COCKPIT_EYE,
  COCKPIT_LOOK,
  RUN_START_POINT,
  SEAT,
  TAKEOFF_POINT,
  avatarPose,
  cameraRig,
  canopyClosed,
  phaseAt,
  planetsArrived,
  shipPose,
  type FlightPhase,
} from "./flightPath";

const MODES: Array<{ id: DiscoveryMode; label: string; mark: string }> = [
  { id: "all", label: "Everyone", mark: "∞" },
  { id: "friends", label: "Friends", mark: "♥" },
  { id: "similar", label: "Like me", mark: "≈" },
  { id: "opposite", label: "Unlike me", mark: "↯" },
  { id: "random", label: "Surprise me", mark: "?" },
  { id: "new", label: "New here", mark: "+" },
];

function seededOrder(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const COCKPIT_EYE_POINT = new THREE.Vector3(...COCKPIT_EYE);
const WORLD_SCRATCH = new THREE.Vector3();

const STREAK_COUNT = 64;
const STREAK_NEAR = -1;
const STREAK_FAR = -13;
const STREAK_SPAN = STREAK_NEAR - STREAK_FAR;
const STREAK_COLOR = new THREE.Color("#fff8ef");
const FORWARD = new THREE.Vector3(0, 0, -1);

/**
 * Air streaks around the camera, laid along the direction of travel and
 * scrolled by the distance actually covered, so they speed up and slow down
 * with the fall. Each streak fades in far away and out before it reaches the
 * lens; nothing pops when one wraps around.
 */
function createSpeedLines() {
  const rng = createRng("orbit-speed-lines");
  const streaks = Array.from({ length: STREAK_COUNT }, () => {
    const angle = rng() * Math.PI * 2;
    const radius = 0.9 + rng() * 4.1;
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      offset: rng() * STREAK_SPAN,
      length: 0.7 + rng() * 1.5,
    };
  });
  const positions = new Float32Array(STREAK_COUNT * 6);
  const colors = new Float32Array(STREAK_COUNT * 6);
  const positionAttribute = new THREE.BufferAttribute(positions, 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  const colorAttribute = new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", positionAttribute);
  geometry.setAttribute("color", colorAttribute);
  const material = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const object = new THREE.LineSegments(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 2;
  const heading = new THREE.Quaternion();
  const direction = new THREE.Vector3();
  let travel = 0;
  let aimed = false;

  function update(origin: THREE.Vector3, velocity: THREE.Vector3, delta: number) {
    const speed = velocity.length();
    material.opacity = smoothstep(4.8, 7.5, speed) * 0.9;
    if (speed > 0.5) {
      heading.setFromUnitVectors(FORWARD, direction.copy(velocity).divideScalar(speed));
      if (aimed) object.quaternion.slerp(heading, 1 - Math.exp(-delta * 6));
      else object.quaternion.copy(heading);
      aimed = true;
    }
    object.position.copy(origin);
    travel += speed * delta * 1.35;
    if (material.opacity <= 0.001) return;
    for (let index = 0; index < STREAK_COUNT; index++) {
      const streak = streaks[index]!;
      const head = STREAK_FAR + ((streak.offset + travel) % STREAK_SPAN);
      const tail = head - streak.length;
      const fade =
        smoothstep(STREAK_FAR, STREAK_FAR + 3, tail) *
        (1 - smoothstep(STREAK_NEAR - 2.5, STREAK_NEAR, head));
      const offset = index * 6;
      positions[offset] = streak.x;
      positions[offset + 1] = streak.y;
      positions[offset + 2] = head;
      positions[offset + 3] = streak.x;
      positions[offset + 4] = streak.y;
      positions[offset + 5] = tail;
      colors[offset] = STREAK_COLOR.r * fade;
      colors[offset + 1] = STREAK_COLOR.g * fade;
      colors[offset + 2] = STREAK_COLOR.b * fade;
      colors[offset + 3] = STREAK_COLOR.r * fade * 0.12;
      colors[offset + 4] = STREAK_COLOR.g * fade * 0.12;
      colors[offset + 5] = STREAK_COLOR.b * fade * 0.12;
    }
    positionAttribute.needsUpdate = true;
    colorAttribute.needsUpdate = true;
  }

  return {
    object,
    update,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** The profile ledge sits so its far edge is just past where the run ends. */
const LEDGE_HALF_WIDTH = 5.3;
const LEDGE_POSITION: [number, number, number] = [
  TAKEOFF_POINT[0] + 0.3 - LEDGE_HALF_WIDTH,
  TAKEOFF_POINT[1],
  TAKEOFF_POINT[2],
];
const LEDGE_TILES = [
  { x: -4.25, color: "#b79cf5", tilt: 0.05 },
  { x: -2.55, color: "#7fd6b8", tilt: -0.04 },
  { x: -0.85, color: "#ff8a5c", tilt: 0.06 },
  { x: 0.85, color: "#8fb8f0", tilt: -0.05 },
  { x: 2.55, color: "#ff8fb0", tilt: 0.04 },
  { x: 4.25, color: "#ffd36e", tilt: -0.06 },
];
const LEDGE_NOTES = [-4.6, -2.9, -1.2, 0.5, 2.2, 3.9];

/**
 * Your profile as a slab of card: the moodboard you just left is the runway,
 * its squares cut from coloured paper and held down with tape.
 * Top face at y = 0, the running line along z = 0, the edge at x = +5.3.
 */
function MoodboardLedge() {
  const card = cardTexture();
  const paper = crumpleTexture();
  return (
    <group position={LEDGE_POSITION}>
      <mesh position={[0, -0.21, 0.6]}>
        <boxGeometry args={[LEDGE_HALF_WIDTH * 2, 0.42, 4.4]} />
        <meshStandardMaterial map={card} color="#f6e7d8" roughness={1} flatShading />
      </mesh>
      {/* A second sheet under the first, showing along the edges. */}
      <mesh position={[-0.15, -0.5, 0.75]} rotation={[0, 0.02, 0]}>
        <boxGeometry args={[LEDGE_HALF_WIDTH * 2 - 0.2, 0.16, 4.7]} />
        <meshStandardMaterial map={card} color="#f7a8b4" roughness={1} flatShading />
      </mesh>
      {LEDGE_TILES.map((tile, index) => (
        <group
          key={tile.x}
          position={[tile.x, 0.012, 0.35]}
          rotation={[-Math.PI / 2, 0, tile.tilt]}
        >
          <mesh>
            <planeGeometry args={[1.42, 2.2]} />
            <meshStandardMaterial map={paper} color={tile.color} roughness={1} />
          </mesh>
          {/* Washi tape across one corner. */}
          <mesh
            position={[index % 2 ? 0.55 : -0.55, 0.98, 0.004]}
            rotation={[0, 0, index % 2 ? -0.7 : 0.7]}
          >
            <planeGeometry args={[0.5, 0.16]} />
            <meshStandardMaterial color="#fff8ef" roughness={1} transparent opacity={0.85} />
          </mesh>
        </group>
      ))}
      {LEDGE_NOTES.map((x, index) => (
        <mesh
          key={x}
          position={[x, 0.2, -1.42]}
          rotation={[-0.12, index % 2 ? 0.08 : -0.06, index % 2 ? 0.12 : -0.08]}
        >
          <boxGeometry args={[0.78, 0.38, 0.03]} />
          <meshStandardMaterial
            map={paper}
            color={index % 2 ? "#ffd36e" : "#ff8fb0"}
            roughness={1}
          />
        </mesh>
      ))}
      {/* The edge of your page: a strip of felt marks where the run ends. */}
      <mesh position={[LEDGE_HALF_WIDTH, 0.03, 0.6]}>
        <boxGeometry args={[0.14, 0.12, 4.4]} />
        <meshStandardMaterial map={feltTexture()} color="#7fd6b8" roughness={1} />
      </mesh>
      <mesh position={[0, -0.03, 2.8]}>
        <boxGeometry args={[LEDGE_HALF_WIDTH * 2, 0.08, 0.06]} />
        <meshStandardMaterial map={feltTexture()} color="#ff5c8a" roughness={1} />
      </mesh>
    </group>
  );
}

/**
 * Critically damped follow (the classic SmoothDamp). It rounds off the one
 * corner in the avatar's path, the kick of the leap, without the lag of a
 * plain lerp.
 */
function smoothDamp(
  current: THREE.Vector3,
  target: THREE.Vector3,
  velocity: THREE.Vector3,
  smoothTime: number,
  delta: number,
) {
  const omega = 2 / smoothTime;
  const x = omega * delta;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  for (let axis = 0; axis < 3; axis++) {
    const change = current.getComponent(axis) - target.getComponent(axis);
    const pull = (velocity.getComponent(axis) + omega * change) * delta;
    velocity.setComponent(axis, (velocity.getComponent(axis) - omega * pull) * decay);
    current.setComponent(axis, target.getComponent(axis) + (change + pull) * decay);
  }
}

/** A replayed visit starts here: ship parked, canopy shut, planets in place. */
const SETTLED_TIME = ARRIVE + 0.6;

function FlightScene({
  profile,
  skipIntro,
  avatarMotion,
  creators,
  selectedId,
  onSelect,
  onStep,
  onPhase,
}: {
  profile: ProfileDoc;
  skipIntro: boolean;
  avatarMotion: AvatarMotion;
  creators: DiscoveryCreator[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** Move the pick to the next (1) or previous (-1) person. */
  onStep: (direction: -1 | 1) => void;
  onPhase: (phase: FlightPhase) => void;
}) {
  const avatar = useRef<THREE.Group>(null);
  const ship = useRef<THREE.Group>(null);
  const canopyLeft = useRef<THREE.Group>(null);
  const canopyRight = useRef<THREE.Group>(null);
  const stars = useRef<THREE.Points>(null);
  const planetField = useRef<THREE.Group>(null);
  const selectionLight = useRef<THREE.PointLight>(null);
  const gait = useRef<AvatarGait>({ phase: 0, amount: 0 });
  const drift = useRef({ want: 0, now: 0 });
  const step = useRef(onStep);
  step.current = onStep;
  const canvas = useThree((state) => state.gl.domElement);
  const flightTime = useRef<number | null>(null);
  const avatarFade = useRef(1);
  const lastPhase = useRef<FlightPhase | null>(null);
  const speedLines = useMemo(() => createSpeedLines(), []);
  useEffect(() => () => speedLines.dispose(), [speedLines]);
  const rig = useMemo(
    () => ({
      focus: new THREE.Vector3(),
      focusVelocity: new THREE.Vector3(),
      target: new THREE.Vector3(),
      eye: new THREE.Vector3(),
      look: new THREE.Vector3(),
      cockpitEye: new THREE.Vector3(),
      cockpitLook: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      seat: new THREE.Vector3(),
      head: new THREE.Vector3(),
      seatTurn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI),
      lightTarget: new THREE.Vector3(),
      gaze: new THREE.Vector2(),
      accent: new THREE.Color(),
    }),
    [],
  );
  const tall = useThree((state) => state.size.width / state.size.height < 0.8);
  const selectedIndex = creators.findIndex((creator) => creator.id === selectedId);
  // How far in the pilot may drift: up to the row before the deepest world.
  const driftLimit = useMemo(() => {
    let deepest = 0;
    for (let index = 0; index < creators.length; index++) {
      deepest = Math.min(deepest, worldPlace(index, tall)[2]);
    }
    return Math.max(3, -deepest - 11);
  }, [creators.length, tall]);
  useEffect(() => {
    const nudge = (amount: number) => {
      drift.current.want = THREE.MathUtils.clamp(drift.current.want + amount, 0, driftLimit);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      nudge(-event.deltaY * 0.006);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && /input|textarea/i.test(event.target.tagName)) {
        return;
      }
      if (event.key === "ArrowUp" || event.key.toLowerCase() === "w") nudge(1.2);
      if (event.key === "ArrowDown" || event.key.toLowerCase() === "s") nudge(-1.2);
    };
    // Touch: swipe sideways for the next person, pinch to drift in or out.
    const touches = new Map<number, { x: number; y: number; startX: number; startY: number }>();
    let spread = 0;
    let pinched = false;
    const gap = () => {
      const [a, b] = [...touches.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      touches.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
      });
      if (touches.size === 2) {
        spread = gap();
        pinched = true;
      }
    };
    const onMove = (event: PointerEvent) => {
      const touch = touches.get(event.pointerId);
      if (!touch) return;
      touch.x = event.clientX;
      touch.y = event.clientY;
      if (touches.size === 2) {
        const next = gap();
        nudge((next - spread) * 0.03);
        spread = next;
      }
    };
    const onUp = (event: PointerEvent) => {
      const touch = touches.get(event.pointerId);
      if (!touch) return;
      touches.delete(event.pointerId);
      const dx = event.clientX - touch.startX;
      const dy = event.clientY - touch.startY;
      if (!pinched && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        step.current(dx < 0 ? 1 : -1);
      }
      if (touches.size === 0) pinched = false;
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);
    return () => {
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
    };
  }, [canvas, driftLimit]);
  const accent = creators[selectedIndex]?.planetAccent ?? "#ffffff";

  useFrame((state, rawDelta) => {
    const avatarGroup = avatar.current;
    const shipGroup = ship.current;
    if (!avatarGroup || !shipGroup || !canopyLeft.current || !canopyRight.current) return;
    // One long frame (a tab switch, a GC pause) must not skip a beat of the flight.
    const delta = Math.min(rawDelta, 1 / 30);
    const firstFrame = flightTime.current === null;
    const time = firstFrame ? (skipIntro ? SETTLED_TIME : 0) : flightTime.current! + delta;
    flightTime.current = time;
    const camera = state.camera;

    const phase = phaseAt(time);
    if (phase !== lastPhase.current) {
      lastPhase.current = phase;
      onPhase(phase);
    }

    // ---- Ship ----
    const shipNow = shipPose(time);
    shipGroup.position.set(...shipNow.position);
    shipGroup.rotation.set(shipNow.pitch, 0, shipNow.roll);
    shipGroup.updateMatrixWorld();
    const closed = canopyClosed(time);
    canopyLeft.current.rotation.z = lerp(1.05, 0, closed);
    canopyRight.current.rotation.z = lerp(-1.05, 0, closed);

    // ---- Avatar ----
    const pose = avatarPose(time);
    gait.current.phase = pose.gaitPhase;
    gait.current.amount = pose.gaitAmount;
    if (pose.seated) {
      shipGroup.localToWorld(rig.seat.set(...SEAT));
      avatarGroup.position.copy(rig.seat);
      avatarGroup.quaternion.copy(shipGroup.quaternion).multiply(rig.seatTurn);
    } else {
      avatarGroup.position.set(...pose.position);
      avatarGroup.rotation.set(pose.pitch, pose.yaw, pose.roll, "YXZ");
    }
    rig.velocity.set(...pose.velocity);

    // ---- Camera: orbit the avatar on keyed spherical coordinates, then
    // hand over to the cockpit eye riding inside the ship ----
    rig.target.copy(avatarGroup.position);
    if (firstFrame) {
      rig.focus.copy(rig.target);
      rig.focusVelocity.copy(rig.velocity);
    } else {
      smoothDamp(rig.focus, rig.target, rig.focusVelocity, 0.08, delta);
    }
    const lens = cameraRig(time);
    const level = Math.cos(lens.elevation);
    rig.eye
      .set(Math.sin(lens.azimuth) * level, Math.sin(lens.elevation), Math.cos(lens.azimuth) * level)
      .multiplyScalar(lens.distance)
      .add(rig.focus);
    rig.look.copy(rig.focus);
    rig.look.y += lens.aim;
    if (lens.cockpit > 0) {
      // A pilot's idle sway, so the parked view still breathes.
      shipGroup.localToWorld(
        rig.cockpitEye.set(
          COCKPIT_EYE[0] + Math.sin(time * 0.34) * 0.035,
          COCKPIT_EYE[1] + Math.sin(time * 0.46) * 0.018,
          COCKPIT_EYE[2],
        ),
      );
      // Once parked, the pilot's head follows the pointer and leans a little
      // toward whoever is picked, so looking around feels like wandering.
      const picked = WORLD_SCRATCH.set(...worldPlace(Math.max(0, selectedIndex), tall));
      const settled = smoothstep(0.85, 1, lens.cockpit);
      const wantX = (state.pointer.x * 1.9 + picked.x * 0.3) * settled;
      const wantY = (state.pointer.y * 1.0 + picked.y * 0.22) * settled;
      rig.gaze.x = THREE.MathUtils.damp(rig.gaze.x, wantX, 3.2, delta);
      rig.gaze.y = THREE.MathUtils.damp(rig.gaze.y, wantY, 3.2, delta);
      shipGroup.localToWorld(
        rig.cockpitLook.set(
          COCKPIT_LOOK[0] + Math.sin(time * 0.22) * 0.06 + rig.gaze.x,
          COCKPIT_LOOK[1] + rig.gaze.y,
          COCKPIT_LOOK[2],
        ),
      );
      rig.eye.lerp(rig.cockpitEye, lens.cockpit);
      rig.look.lerp(rig.cockpitLook, lens.cockpit);
      // Arc up over the avatar's head on the way in, never through it.
      rig.eye.y += Math.sin(Math.PI * lens.cockpit) * 0.85;
    }
    camera.position.copy(rig.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(rig.look);
    camera.rotateZ(lens.roll);
    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== lens.fov) {
      camera.fov = lens.fov;
      camera.updateProjectionMatrix();
    }

    // The camera becomes the pilot: dissolve the avatar as the lens nears its head.
    let fade = 1;
    if (pose.seated) {
      rig.head.set(0, 1.65, 0).applyQuaternion(avatarGroup.quaternion).add(avatarGroup.position);
      fade = smoothstep(1.2, 2.6, camera.position.distanceTo(rig.head));
    }
    if (fade !== avatarFade.current) {
      avatarFade.current = fade;
      avatarGroup.traverse((object) => {
        const material = (object as THREE.Mesh).material;
        if (material && !Array.isArray(material)) material.opacity = fade;
      });
    }
    avatarGroup.visible = fade > 0.02;

    // ---- Things that hang off the camera ----
    stars.current?.position.copy(camera.position).sub(COCKPIT_EYE_POINT).multiplyScalar(0.9);
    speedLines.update(camera.position, rig.velocity, delta);

    // ---- Planets drift in out of the haze as the ship settles ----
    const field = planetField.current;
    if (field) {
      const arrival = planetsArrived(time);
      field.visible = arrival > 0;
      // The mobile is let down on its threads, dips a little and settles.
      field.position.y = 12 * (1 - arrival) - Math.sin(arrival * Math.PI) * arrival * 0.5;
      // Scrolling drifts the pilot in among the worlds.
      drift.current.now = THREE.MathUtils.damp(
        drift.current.now,
        Math.min(drift.current.want, driftLimit),
        3,
        delta,
      );
      field.position.z = drift.current.now * arrival;

      // One permanent light glides between planets: mounting a light per
      // selection would change the light count and recompile every shader.
      const light = selectionLight.current;
      const planetGroup = field.children[selectedIndex];
      if (light) {
        if (planetGroup) planetGroup.getWorldPosition(rig.lightTarget);
        if (light.intensity < 0.05) light.position.copy(rig.lightTarget);
        else light.position.lerp(rig.lightTarget, 1 - Math.exp(-delta * 9));
        light.color.lerp(rig.accent.set(accent), 1 - Math.exp(-delta * 8));
        light.intensity = THREE.MathUtils.damp(
          light.intensity,
          planetGroup && field.visible ? 5 * arrival : 0,
          8,
          delta,
        );
      }
    }
  });

  return (
    <>
      <color attach="background" args={["#ffe2cf"]} />
      <fog attach="fog" args={["#ffe2cf", 16, 46]} />
      <PaperSky />
      {/* Flat craft-table light: one lamp, soft fill, no coloured spots. */}
      <ambientLight intensity={1.25} color="#fff6ec" />
      <hemisphereLight args={["#fffaf2", "#f3b4b0", 1.15]} />
      <directionalLight position={[4, 7, 6]} color="#fff4e6" intensity={1.7} />
      <CrossStitches fieldRef={stars} />
      <Confetti />
      <PaperClouds />
      <NetVeil />
      <primitive object={speedLines.object} />

      <MoodboardLedge />
      <group ref={avatar} position={RUN_START_POINT}>
        <Avatar doc={profile.avatar} motion={avatarMotion} gait={gait} dissolve />
      </group>
      <Spaceship rootRef={ship} canopyLeftRef={canopyLeft} canopyRightRef={canopyRight} />
      <pointLight ref={selectionLight} intensity={0} distance={4.2} />

      <group ref={planetField} visible={skipIntro}>
        {creators.map((creator, index) => (
          <SoftWorld
            key={creator.id}
            creator={creator}
            position={worldPlace(index, tall)}
            size={tall ? 0.74 : 1}
            selected={creator.id === selectedId}
            onSelect={() => onSelect(creator.id)}
          />
        ))}
      </group>
    </>
  );
}

function reasonFor(creator: DiscoveryCreator, ownCrafts: string[], mode: DiscoveryMode): string {
  const shared = sharedCraftCount(ownCrafts, creator.profile.crafts);
  if (mode === "friends") return "already a friend";
  if (mode === "similar") return `${shared} shared practice${shared === 1 ? "" : "s"}`;
  if (mode === "opposite") return "nothing like your usual";
  if (mode === "new") return "just arrived on ourspace";
  if (mode === "random") return "pulled out of a hat";
  return creator.vibe;
}

export function DiscoveryPage({ resume = false }: { resume?: boolean }) {
  const profile = useApp((state) => state.profile);
  const setScreen = useNavigate();
  const mode = useApp((state) => state.discovery.mode);
  const query = useApp((state) => state.discovery.query);
  const randomSeed = useApp((state) => state.discovery.randomSeed);
  const selectedId = useApp((state) => state.discovery.selectedId);
  const updateDiscovery = useApp((state) => state.updateDiscovery);
  const orbit = useApp((state) => state.orbit);
  const circleInterests = useApp((state) => state.circleAnswers?.interests);
  // One interests thread: what you picked for circles widens what counts as
  // shared taste here, on top of the crafts on your space.
  const ownCrafts = useMemo(() => {
    const crafts = profile?.crafts ?? [];
    const extra = craftsFromInterests(circleInterests ?? []);
    return [...crafts, ...extra.filter((craft) => !crafts.includes(craft))];
  }, [profile, circleInterests]);
  const [reducedMotion] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  // Tapping "skip" remounts the scene already settled among the worlds.
  const [skipped, setSkipped] = useState(false);
  const skipSequence = resume || reducedMotion || skipped;
  const [phase, setPhase] = useState<FlightPhase>(skipSequence ? "arrived" : "depart");
  // The flight clock starts on the first rendered frame, which waits until every
  // shader is compiled, so the sequence never stalls mid-flight.
  const [warm, setWarm] = useState(false);
  const handleWarm = useCallback(() => setWarm(true), []);
  const setSelectedId = useCallback(
    (id: string) => updateDiscovery({ selectedId: id }),
    [updateDiscovery],
  );

  const creators = useMemo(() => {
    if (!profile) return [];
    let result = DISCOVERY_CREATORS.filter((creator) => {
      const shared = sharedCraftCount(ownCrafts, creator.profile.crafts);
      if (mode === "friends") return orbit.includes(creator.profile.username);
      if (mode === "similar") return shared > 0;
      if (mode === "opposite") return shared === 0;
      if (mode === "new") return creator.relation === "new";
      return true;
    });
    const needle = query.trim().toLowerCase();
    if (needle) {
      result = result.filter((creator) =>
        [creator.profile.name, creator.profile.username, creator.vibe, ...creator.profile.crafts]
          .join(" ")
          .toLowerCase()
          .includes(needle),
      );
    }
    if (mode === "random") {
      result = [...result].sort(
        (a, b) =>
          seededOrder(`${a.id}:${profile.username}:${randomSeed}`) -
          seededOrder(`${b.id}:${profile.username}:${randomSeed}`),
      );
    }
    return result;
  }, [mode, orbit, ownCrafts, profile, query, randomSeed]);

  useEffect(() => {
    if (creators.length && !creators.some((creator) => creator.id === selectedId)) {
      setSelectedId(creators[0]?.id ?? "");
    }
  }, [creators, selectedId, setSelectedId]);

  const selected = creators.find((creator) => creator.id === selectedId) ?? creators[0];
  const arrived = phase === "arrived";
  const avatarMotion: AvatarMotion =
    phase === "depart" || phase === "sprint"
      ? "run"
      : phase === "leap"
        ? "jump"
        : phase === "fall"
          ? "fall"
          : phase === "catch" || phase === "merge"
            ? "land"
            : "idle";
  const selectRelative = useCallback(
    (direction: -1 | 1) => {
      if (!creators.length) return;
      const current = Math.max(
        0,
        creators.findIndex((creator) => creator.id === selectedId),
      );
      const next = (current + direction + creators.length) % creators.length;
      setSelectedId(creators[next]?.id ?? "");
    },
    [creators, selectedId, setSelectedId],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        !arrived ||
        (event.target instanceof HTMLElement && /input|textarea/i.test(event.target.tagName))
      )
        return;
      if (event.key === "Escape") setScreen({ name: "profile" });
      if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") selectRelative(1);
      if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") selectRelative(-1);
      if ((event.key === "Enter" || event.key === " ") && selected) {
        setScreen({ name: "visitor", username: selected.profile.username });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [arrived, selectRelative, selected, setScreen]);

  if (!profile) return null;

  return (
    <main className={`discovery${arrived ? " arrived" : " in-flight"}${warm ? " warm" : ""}`}>
      <Canvas
        className="flight-canvas"
        style={{ touchAction: "none" }}
        frameloop={warm ? "always" : "never"}
        camera={{ fov: 47, near: 0.06, far: 80, position: [-0.85, 2.68, 7.75] }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          // Paper and clay are flat colour; filmic tone mapping greys them out.
          gl.toneMapping = THREE.NoToneMapping;
        }}
      >
        <FlightScene
          key={skipped ? "settled" : "flight"}
          profile={profile}
          skipIntro={skipSequence}
          avatarMotion={avatarMotion}
          creators={creators}
          selectedId={selected?.id ?? ""}
          onSelect={setSelectedId}
          onStep={selectRelative}
          onPhase={setPhase}
        />
        <Prewarm onReady={handleWarm} />
      </Canvas>

      <div className="discovery-ui">
        {!arrived && (
          <button
            type="button"
            className="btn small ghost flight-skip"
            onClick={() => {
              setSkipped(true);
              setPhase("arrived");
            }}
          >
            Skip the flight →
          </button>
        )}
        <div className="flight-cinematic-frame" aria-hidden="true">
          <i />
          <i />
          <span>paper ship no. 1</span>
          <b>◇</b>
        </div>
        <header className="flight-status">
          <button
            type="button"
            className="flight-home"
            onClick={() => setScreen({ name: "profile" })}
          >
            our<span>space</span>★
          </button>
          <div>
            <span className="flight-pulse" />
            <b>
              {phase === "depart"
                ? "deep breath"
                : phase === "sprint"
                  ? "running off your page"
                  : phase === "leap"
                    ? "jump!"
                    : phase === "fall"
                      ? "falling through the paper sky"
                      : phase === "catch"
                        ? "caught you"
                        : phase === "merge"
                          ? "settling in"
                          : "wander freely"}
            </b>
          </div>
          <small>
            {arrived
              ? "← → pick someone · scroll to drift closer · enter to visit · esc home"
              : "one long glide, hold tight"}
          </small>
        </header>

        <aside className="discovery-filters" aria-label="Discovery filters">
          <div className="cockpit-panel-head">
            <span>find a mood</span>
            <b>
              {creators.length} {creators.length === 1 ? "person" : "people"} nearby
            </b>
          </div>
          <label className="discovery-search">
            <span>⌕</span>
            <input
              value={query}
              onChange={(event) => updateDiscovery({ query: event.target.value })}
              placeholder="name, craft, feeling…"
              aria-label="Search people"
            />
          </label>
          <div className="filter-grid">
            {MODES.map((item) => (
              <button
                type="button"
                key={item.id}
                className={mode === item.id ? "selected" : ""}
                onClick={() => {
                  updateDiscovery({
                    mode: item.id,
                    ...(item.id === "random" ? { randomSeed: randomSeed + 1 } : {}),
                  });
                }}
              >
                <b>{item.mark}</b>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </aside>

        {selected ? (
          <aside className="discovery-preview" aria-label={`Preview @${selected.profile.username}`}>
            <div className="cockpit-panel-head">
              <span>a peek inside</span>
              <b>
                {orbit.includes(selected.profile.username)
                  ? "a friend"
                  : selected.relation === "new"
                    ? "new here"
                    : "someone new to you"}
              </b>
            </div>
            <div className="preview-person">
              <div className="preview-avatar">
                <AvatarStage doc={selected.profile.avatar} turntable />
              </div>
              <div>
                <small>you found</small>
                <h1>{selected.profile.name}</h1>
                <p>@{selected.profile.username}</p>
              </div>
            </div>
            <p className="preview-about">{selected.profile.about}</p>
            <div className="preview-vibe">
              <span>why this person</span>
              <strong>{reasonFor(selected, ownCrafts, mode)}</strong>
            </div>
            <div className="preview-crafts">
              {selected.profile.crafts.map((craft) => (
                <span key={craft}>{CRAFTS.find((item) => item.id === craft)?.label ?? craft}</span>
              ))}
            </div>
            <div className="preview-signal">◎ {selected.signal}</div>
            <div className="preview-actions">
              <button
                type="button"
                className="planet-step"
                onClick={() => selectRelative(-1)}
                aria-label="Previous world"
              >
                ←
              </button>
              <button
                type="button"
                className="btn primary visit-world"
                onClick={() => setScreen({ name: "visitor", username: selected.profile.username })}
              >
                Visit @{selected.profile.username}
              </button>
              <button
                type="button"
                className="planet-step"
                onClick={() => selectRelative(1)}
                aria-label="Next world"
              >
                →
              </button>
            </div>
          </aside>
        ) : (
          <aside className="discovery-preview empty-signal">
            <strong>nobody here yet</strong>
            <p>Try a wider mood or clear your search.</p>
          </aside>
        )}

        <nav className="planet-dock" aria-label="People in this orbit">
          {creators.map((creator, index) => (
            <button
              type="button"
              key={creator.id}
              className={creator.id === selected?.id ? "selected" : ""}
              onClick={() => setSelectedId(creator.id)}
            >
              <i style={{ background: creator.planetAccent }} />
              <span>{String(index + 1).padStart(2, "0")}</span>
              <b>@{creator.profile.username}</b>
            </button>
          ))}
        </nav>
      </div>
    </main>
  );
}
