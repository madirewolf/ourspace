import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Avatar } from "@ourspace/avatar";
import { boilingTextures } from "../room/roomArt";
import { Prewarm } from "../../components/Prewarm";
import type { WorldSceneProps } from "./types";
import type { WorldPlace } from "./places";

/**
 * The shared engine for "guided trip" worlds (river, train, treehouse, market,
 * balloon, dive, book, constellation). A world supplies its scenery and one
 * camera pose per stop; this handles the rest the same way everywhere:
 *
 * - stop 0 is the start; stop k shows place k - 1
 * - the trip moves on by itself until the visitor takes over
 * - tapping a place (in the scene or a chip) goes straight to its stop
 * - the camera glides between poses, leans toward the pointer, and slides
 *   the subject aside when a detail sheet opens
 * - the owner talks in a paper caption at the bottom
 * - a "rider" (boat, basket, diving bell) can travel with the camera
 */

export type Vec3 = [number, number, number];

export interface TourStop {
  eye: Vec3;
  target: Vec3;
  /** Direction of travel here (radians about y), for riders. Defaults to the look direction. */
  heading?: number;
  /** Where the owner stands at this stop, if they walk the world with you. */
  host?: Vec3;
}

export interface TourState {
  stop: number;
  /** True once the camera has settled at `stop`. */
  arrived: boolean;
  place: WorldPlace | null;
  /** How far the look direction at this stop turns from the heading (radians). */
  lookYaw: number;
}

export interface TourWorldProps extends WorldSceneProps {
  className: string;
  stops: TourStop[];
  /** What the owner says at a stop. */
  say: (stop: number, place: WorldPlace | null, firstName: string) => string;
  /** The world's scenery and places. */
  children: (tour: TourState) => ReactNode;
  /** Things that travel with the camera, in a frame where +z is forward and the eye is at origin. */
  rider?: (tour: TourState) => ReactNode;
  /** Light set: day, dusk, night or under water. Fixed after warm-up. */
  light?: "day" | "dusk" | "night" | "under";
  fov?: number;
  /** How quickly the camera glides between stops (roughly units per second, halved). */
  pace?: number;
  /** Longest a glide may take, in seconds. */
  glide?: number;
  /** How much the camera looks ahead along the way while gliding (0 to 1). */
  cruise?: number;
  /** Glide around this vertical axis (x, z) instead of in a straight line. */
  orbit?: [number, number];
  /** How long to linger at a stop before moving on (ms). */
  linger?: number;
  /** Words for the trip controls. */
  verbs?: { next: string; back: string; again: string; start: string; unit: string };
  /** Transparent canvas: the app's paper backdrop shows through. */
  clear?: boolean;
  /** Size of the owner when they stand in the world (stops with `host`). */
  hostScale?: number;
  /** Step back on tall screens (off for enclosed worlds, where it would go through a wall). */
  pullback?: boolean;
}

const DEFAULT_VERBS = {
  next: "on →",
  back: "← back",
  again: "again ↺",
  start: "the start",
  unit: "stop",
};

export function TourWorld(props: TourWorldProps) {
  const { places, focused, active, reducedMotion, stops } = props;
  const [warm, setWarm] = useState(false);
  const [shown, setShown] = useState(false);
  const handleWarm = useCallback(() => setWarm(true), []);
  const onShown = props.onShown;
  const handleShown = useCallback(() => {
    setShown(true);
    onShown?.();
  }, [onShown]);

  const [stop, setStop] = useState(0);
  const [arrived, setArrived] = useState(-1);
  const [touched, setTouched] = useState(false);
  const last = places.length;
  const focusIndex = places.findIndex((place) => place.id === focused);

  useEffect(() => {
    if (focusIndex >= 0) setStop(focusIndex + 1);
  }, [focusIndex]);
  useEffect(() => {
    if (stop > last) setStop(last);
  }, [stop, last]);

  const docked = arrived === stop;
  useEffect(() => {
    if (!shown || !active || reducedMotion || touched || focused || !docked || stop >= last) return;
    const timer = window.setTimeout(
      () => setStop((current) => Math.min(last, current + 1)),
      stop === 0 ? 3000 : (props.linger ?? 6000),
    );
    return () => window.clearTimeout(timer);
  }, [shown, active, reducedMotion, touched, focused, docked, stop, last, props.linger]);

  // Arrow keys row, drive, climb: whatever the world does.
  const onSelect = props.onSelect;
  const step = useCallback(
    (direction: 1 | -1 | 0) => {
      setTouched(true);
      onSelect(null);
      setStop((current) =>
        direction === 0 ? 0 : Math.max(0, Math.min(last, current + direction)),
      );
    },
    [last, onSelect],
  );
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") step(1);
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  const pose = stops[Math.min(stop, stops.length - 1)] ?? { eye: [0, 2, 6], target: [0, 1, 0] };
  const place = stop > 0 ? (places[stop - 1] ?? null) : null;
  const lookHeading = Math.atan2(pose.target[0] - pose.eye[0], pose.target[2] - pose.eye[2]);
  const heading = pose.heading ?? lookHeading;
  let lookYaw = lookHeading - heading;
  while (lookYaw > Math.PI) lookYaw -= Math.PI * 2;
  while (lookYaw < -Math.PI) lookYaw += Math.PI * 2;
  const tour: TourState = { stop, arrived: docked, place, lookYaw };

  const firstName = props.profile.name.split(/\s+/)[0] || props.profile.username;
  const speech = docked ? props.say(stop, place, firstName) : null;
  const verbs = props.verbs ?? DEFAULT_VERBS;

  return (
    <div className={`world-scene tour-scene ${props.className}`}>
      <Canvas
        camera={{ fov: props.fov ?? 55, position: pose.eye, near: 0.1, far: 220 }}
        dpr={[1, 1.6]}
        frameloop={warm && active ? "always" : "never"}
        gl={{ antialias: true, alpha: Boolean(props.clear) }}
        onPointerMissed={() => props.onSelect(null)}
      >
        <Lights mood={props.light ?? "day"} palette={props.palette} />
        {props.children(tour)}
        {pose.host && (
          <Host
            profile={props.profile}
            at={pose.host}
            scale={props.hostScale ?? 1}
            still={reducedMotion}
          />
        )}
        <Rig
          pose={pose}
          heading={heading}
          stop={stop}
          focused={focusIndex >= 0}
          pace={props.pace ?? 1.6}
          glide={props.glide ?? 4}
          cruise={props.cruise ?? 0.3}
          orbit={props.orbit}
          pullback={props.pullback ?? true}
          reducedMotion={reducedMotion}
          onArrive={setArrived}
        >
          {props.rider?.(tour)}
        </Rig>
        <Boil still={reducedMotion} />
        <Prewarm onReady={handleWarm} onShown={handleShown} />
      </Canvas>

      {speech && (
        <div className="world-caption" key={`${stop}-${speech}`} aria-live="polite">
          <b>{firstName}</b>
          <span>{speech}</span>
        </div>
      )}

      {last > 0 && !focused && (
        <div className="world-oars" role="group" aria-label="Move through this world">
          <button
            type="button"
            className="btn tiny ghost"
            disabled={stop === 0}
            onClick={() => step(-1)}
          >
            {verbs.back}
          </button>
          <span>{stop === 0 ? verbs.start : `${verbs.unit} ${stop} of ${last}`}</span>
          {stop < last ? (
            <button type="button" className="btn tiny primary" onClick={() => step(1)}>
              {verbs.next}
            </button>
          ) : (
            <button type="button" className="btn tiny primary" onClick={() => step(0)}>
              {verbs.again}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Lights({
  mood,
  palette,
}: {
  mood: NonNullable<TourWorldProps["light"]>;
  palette: WorldSceneProps["palette"];
}) {
  const set = useMemo(() => {
    switch (mood) {
      case "day":
        return {
          sky: palette.light,
          ground: "#5d7f6a",
          hemi: 1.5,
          key: 1.6,
          keyColor: palette.light,
          rim: 0.4,
        };
      case "dusk":
        return {
          sky: "#ffd2b0",
          ground: "#3a3050",
          hemi: 1.1,
          key: 1.1,
          keyColor: "#ffb48a",
          rim: 0.6,
        };
      case "night":
        return {
          sky: "#8f9ad8",
          ground: "#1d1b33",
          hemi: 0.9,
          key: 0.6,
          keyColor: "#b8c4ff",
          rim: 0.7,
        };
      case "under":
        return {
          sky: "#bff0f5",
          ground: "#1d4a5e",
          hemi: 1.3,
          key: 0.9,
          keyColor: "#d9fbff",
          rim: 0.4,
        };
    }
  }, [mood, palette.light]);
  return (
    <>
      <hemisphereLight args={[set.sky, set.ground, set.hemi]} />
      <directionalLight position={[6, 10, 4]} intensity={set.key} color={set.keyColor} />
      <directionalLight position={[-6, 4, -6]} intensity={set.rim} color={palette.accent} />
    </>
  );
}

const scratch = {
  eye: new THREE.Vector3(),
  target: new THREE.Vector3(),
  look: new THREE.Vector3(),
  dir: new THREE.Vector3(),
  right: new THREE.Vector3(),
  ahead: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0),
};

/**
 * Stop-motion boil: about eight times a second every cloth texture in the
 * scene shifts by a hair, the way felt and yarn twitch between frames of a
 * hand-animated film. Off for reduced motion.
 */
export function Boil({ still }: { still: boolean }) {
  const clock = useRef(0);
  useFrame((_, delta) => {
    if (still) return;
    clock.current += delta;
    if (clock.current < 0.125) return;
    clock.current = 0;
    boilingTextures.forEach((texture) => {
      texture.rotation = (Math.random() - 0.5) * 0.005;
    });
  });
  return null;
}

/**
 * Leaves at once, settles slowly: mostly an ease-out, so a press moves the
 * camera that same frame, with a little ease-in folded in so the start is
 * never a jolt. The follower in Rig rounds off any change of course.
 */
function ease(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  const smooth = x * x * x * (x * (x * 6 - 15) + 10);
  const out = 1 - Math.pow(1 - x, 3);
  return smooth * 0.35 + out * 0.65;
}

function usePointer(reducedMotion: boolean) {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (reducedMotion) return;
    const move = (event: PointerEvent) => {
      pointer.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [reducedMotion]);
  return pointer;
}

function Rig({
  pose,
  heading,
  stop,
  focused,
  pace,
  glide,
  cruise,
  orbit,
  pullback,
  reducedMotion,
  onArrive,
  children,
}: {
  pullback: boolean;
  pose: TourStop;
  heading: number;
  stop: number;
  focused: boolean;
  pace: number;
  glide: number;
  cruise: number;
  orbit?: [number, number];
  reducedMotion: boolean;
  onArrive: (stop: number) => void;
  children?: ReactNode;
}) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const size = useThree((state) => state.size);
  const rider = useRef<THREE.Group>(null);
  const eye = useRef(new THREE.Vector3(...pose.eye));
  const look = useRef(new THREE.Vector3(...pose.target));
  const yaw = useRef(heading);
  const reported = useRef(-1);
  const offset = useRef({ x: 0, y: 0 });
  const pointer = usePointer(reducedMotion);
  // A soft follower on top of the planned path, like a camera on a fluid head:
  // a change of plan mid-glide bends the move instead of jerking it.
  const shot = useRef({
    eye: new THREE.Vector3(...pose.eye),
    look: new THREE.Vector3(...pose.target),
    lean: { x: 0, y: 0 },
    lift: 0,
  });
  // One glide per stop: where it set off from, when, and for how long.
  const trip = useRef({
    pose,
    fromEye: new THREE.Vector3(...pose.eye),
    fromLook: new THREE.Vector3(...pose.target),
    start: -1,
    length: 0,
  });

  useEffect(() => {
    reported.current = -1;
  }, [stop]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = state.clock.elapsedTime;
    const aspect = size.width / Math.max(1, size.height);
    const { eye: goalEye, target: goalTarget } = scratch;
    goalEye.set(...pose.eye);
    goalTarget.set(...pose.target);
    // Tall screens: step back a little so more of the scene fits across.
    if (pullback && aspect < 0.8) {
      scratch.dir.copy(goalEye).sub(goalTarget);
      goalEye.copy(goalTarget).addScaledVector(scratch.dir, 1 + (0.8 - aspect) * 0.9);
    }
    const run = trip.current;
    if (run.pose !== pose) {
      run.pose = pose;
      run.fromEye.copy(eye.current);
      run.fromLook.copy(look.current);
      run.start = now;
      const distance = Math.max(
        eye.current.distanceTo(goalEye),
        look.current.distanceTo(goalTarget) * 0.5,
      );
      run.length = Math.min(glide, Math.max(1.1, 0.7 + distance / (pace * 2.4)));
      // Open worlds crane up a touch over longer moves; enclosed ones stay level.
      shot.current.lift = pullback ? Math.min(0.9, distance * 0.045) : 0;
    }
    const progress = reducedMotion || run.start < 0 ? 1 : (now - run.start) / run.length;
    const e = ease(progress);
    if (orbit) {
      // Circle the axis: angle, radius and height each ease on their own.
      const [ox, oz] = orbit;
      const a0 = Math.atan2(run.fromEye.x - ox, run.fromEye.z - oz);
      let a1 = Math.atan2(goalEye.x - ox, goalEye.z - oz);
      while (a1 - a0 > Math.PI) a1 -= Math.PI * 2;
      while (a1 - a0 < -Math.PI) a1 += Math.PI * 2;
      const r0 = Math.hypot(run.fromEye.x - ox, run.fromEye.z - oz);
      const r1 = Math.hypot(goalEye.x - ox, goalEye.z - oz);
      const angle = a0 + (a1 - a0) * e;
      const radius = r0 + (r1 - r0) * e;
      eye.current.set(
        ox + Math.sin(angle) * radius,
        run.fromEye.y + (goalEye.y - run.fromEye.y) * e,
        oz + Math.cos(angle) * radius,
      );
    } else {
      eye.current.copy(run.fromEye).lerp(goalEye, e);
    }
    eye.current.y += Math.sin(Math.PI * Math.min(1, progress)) * shot.current.lift;
    look.current.copy(run.fromLook).lerp(goalTarget, e);
    // Mid-glide, gaze drifts toward where you are heading, then settles on the stop.
    const swing = Math.sin(Math.PI * Math.min(1, progress)) * cruise;
    if (swing > 0.001) {
      scratch.ahead.copy(goalEye).sub(run.fromEye);
      scratch.ahead.y = 0;
      if (scratch.ahead.lengthSq() > 0.01) {
        scratch.ahead.normalize().multiplyScalar(10).add(eye.current);
        scratch.ahead.y = eye.current.y - 0.4;
        look.current.lerp(scratch.ahead, swing);
      }
    }
    const k = reducedMotion ? 1 : 1 - Math.exp(-1.6 * dt);
    if (progress >= 1 && reported.current !== stop) {
      reported.current = stop;
      onArrive(stop);
    }

    const view = shot.current;
    const follow = reducedMotion ? 1 : 1 - Math.exp(-9 * dt);
    view.eye.lerp(eye.current, follow);
    view.look.lerp(look.current, follow);
    camera.position.copy(view.eye);
    // A slow breath, and an unhurried lean toward the pointer.
    const t = state.clock.elapsedTime;
    if (!reducedMotion) {
      camera.position.y += Math.sin(t * 0.7) * 0.025;
      camera.position.x += Math.sin(t * 0.43) * 0.015;
    }
    const lean = 1 - Math.exp(-3.5 * dt);
    view.lean.x += (pointer.current.x - view.lean.x) * lean;
    view.lean.y += (pointer.current.y - view.lean.y) * lean;
    scratch.look.copy(view.look);
    scratch.dir.copy(scratch.look).sub(camera.position);
    const distance = scratch.dir.length();
    scratch.right.crossVectors(scratch.dir.normalize(), scratch.up).normalize();
    scratch.look
      .addScaledVector(scratch.right, view.lean.x * distance * 0.08)
      .addScaledVector(scratch.up, -view.lean.y * distance * 0.04);
    camera.lookAt(scratch.look);

    // Slide the subject clear of the detail sheet: left on wide screens, up on tall ones.
    const wantX = focused && aspect > 1.15 ? size.width * 0.2 : 0;
    const wantY = focused && aspect <= 1.15 ? size.height * 0.22 : 0;
    offset.current.x += (wantX - offset.current.x) * k;
    offset.current.y += (wantY - offset.current.y) * k;
    if (Math.abs(offset.current.x) + Math.abs(offset.current.y) > 0.5) {
      camera.setViewOffset(
        size.width,
        size.height,
        offset.current.x,
        offset.current.y,
        size.width,
        size.height,
      );
    } else if (camera.view) {
      camera.clearViewOffset();
    }

    // The rider follows the eye, turned to the direction of travel.
    let turn = heading - yaw.current;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    yaw.current += turn * k;
    if (rider.current) {
      rider.current.position.copy(view.eye);
      rider.current.rotation.set(0, yaw.current, 0);
    }
  });

  useEffect(() => () => camera.clearViewOffset(), [camera]);

  return <group ref={rider}>{children}</group>;
}

/** The owner, walking from stop to stop and turning to face you. */
function Host({
  profile,
  at,
  scale,
  still,
}: {
  profile: WorldSceneProps["profile"];
  at: Vec3;
  scale: number;
  still: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const goal = useMemo(() => new THREE.Vector3(...at), [at]);
  const first = useRef(true);
  useFrame(({ camera }, delta) => {
    const node = group.current;
    if (!node) return;
    if (first.current || still) {
      node.position.copy(goal);
      first.current = false;
    } else {
      node.position.lerp(goal, 1 - Math.exp(-2.4 * Math.min(delta, 0.05)));
    }
    const want = Math.atan2(
      camera.position.x - node.position.x,
      camera.position.z - node.position.z,
    );
    let diff = want - node.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    node.rotation.y += diff * (1 - Math.exp(-5 * Math.min(delta, 0.05)));
  });
  return (
    <group ref={group} scale={scale}>
      <Avatar doc={profile.avatar} />
    </group>
  );
}
