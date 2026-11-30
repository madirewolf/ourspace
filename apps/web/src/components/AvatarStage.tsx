import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Avatar, clayMaterial, headHeight } from "@ourspace/avatar";
import type { AvatarDoc } from "@ourspace/core";
import { Prewarm } from "./Prewarm";
import { glowTexture } from "./glowTexture";

const FRAMES = {
  full: { fov: 29, from: [0, 1.4, 5.35], look: 0.95 },
  bust: { fov: 26, from: [0, 0.02, 3.2], look: -0.1 },
} as const;

/**
 * Frames the whole figure or just the head and shoulders, and glides between
 * the two when the framing changes. Portrait framing follows the head, so a
 * short or tall build stays centred.
 */
function CameraRig({ zoom, headY }: { zoom: "full" | "bust"; headY: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const look = useRef<number | null>(null);
  useFrame((_, delta) => {
    const frame = FRAMES[zoom];
    const lift = zoom === "bust" ? headY : 0;
    const targetLook = frame.look + lift;
    if (look.current === null) {
      // First frame: start in place rather than flying in.
      look.current = targetLook;
      camera.position.set(frame.from[0], frame.from[1] + lift, frame.from[2]);
      camera.fov = frame.fov;
    } else {
      const ease = (current: number, target: number) =>
        THREE.MathUtils.damp(current, target, 5, delta);
      look.current = ease(look.current, targetLook);
      camera.position.y = ease(camera.position.y, frame.from[1] + lift);
      camera.position.z = ease(camera.position.z, frame.from[2]);
      camera.fov = ease(camera.fov, frame.fov);
    }
    camera.lookAt(0, look.current, 0);
    camera.updateProjectionMatrix();
  });
  return null;
}

/**
 * Draws the stage only as often as the clay moves: twelve times a second,
 * and not at all while it is scrolled out of view or the tab is hidden.
 * A drag asks for extra frames itself so turning stays smooth under a finger.
 */
function StageClock({ wake }: { wake: RefObject<(() => void) | null> }) {
  const invalidate = useThree((s) => s.invalidate);
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    wake.current = () => invalidate();
    let onScreen = true;
    let timer = 0;
    const sync = () => {
      const run = onScreen && !document.hidden;
      if (run && !timer) timer = window.setInterval(() => invalidate(), 1000 / 12);
      if (!run && timer) {
        window.clearInterval(timer);
        timer = 0;
      }
    };
    const watcher = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      sync();
    });
    watcher.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      watcher.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.clearInterval(timer);
      wake.current = null;
    };
  }, [invalidate, canvas, wake]);
  return null;
}

interface Spin {
  yaw: number;
  /** Radians a second the figure keeps turning after a flick. */
  velocity: number;
  dragging: boolean;
  lastX: number;
  /** How far this press has moved, to tell a tap from a drag. */
  moved: number;
  /** Clock time until which the figure holds still facing the viewer. */
  holdUntil: number;
  faceFront: boolean;
  /** Seconds since the last change, driving the little squash. */
  pop: number;
}

/** The squash a lump of clay does when it is pressed: five held poses. */
const POP = [0.9, 1.07, 0.97, 1.02, 1];

function Turntable({
  enabled,
  spin,
  gaze,
  children,
}: {
  enabled: boolean;
  spin: RefObject<Spin>;
  gaze: RefObject<{ x: number; y: number }>;
  children: ReactNode;
}) {
  const group = useRef<THREE.Group>(null);
  const figure = useRef<THREE.Group>(null);
  // Where the pointer is relative to the stage, anywhere on the page:
  // -1..1 across and up, measured in half-windows.
  const canvas = useThree((s) => s.gl.domElement);
  const pointerAt = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const onMove = (event: globalThis.PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const clamp = (value: number) => THREE.MathUtils.clamp(value, -1, 1);
      pointerAt.current.x = clamp(
        (event.clientX - (box.left + box.width / 2)) / (window.innerWidth / 2),
      );
      pointerAt.current.y = clamp(
        -(event.clientY - (box.top + box.height * 0.3)) / (window.innerHeight / 2),
      );
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [canvas]);
  useFrame((state, frameDelta) => {
    const s = spin.current;
    if (!group.current || !s) return;
    // A long gap (first frame, a hidden tab) must not fling the figure round.
    const delta = Math.min(frameDelta, 0.12);
    if (s.faceFront) {
      s.faceFront = false;
      s.holdUntil = state.clock.elapsedTime + 6;
      s.velocity = 0;
    }
    if (!s.dragging) {
      if (state.clock.elapsedTime < s.holdUntil) {
        // Ease round to the nearest front-facing turn and wait there.
        const front = Math.round(s.yaw / (Math.PI * 2)) * Math.PI * 2;
        s.yaw = THREE.MathUtils.damp(s.yaw, front + 0.32, 7, delta);
      } else {
        s.velocity = THREE.MathUtils.damp(s.velocity, enabled ? 0.6 : 0, 2.2, delta);
        s.yaw += s.velocity * delta;
      }
    }
    group.current.rotation.y = s.yaw;
    // Turn the head toward the pointer while the face is roughly toward us.
    const pointer = pointerAt.current;
    const away = Math.atan2(Math.sin(pointer.x * 0.9 - s.yaw), Math.cos(pointer.x * 0.9 - s.yaw));
    const facing = THREE.MathUtils.clamp(1.6 - Math.abs(away), 0, 1);
    if (gaze.current) {
      gaze.current.x = THREE.MathUtils.clamp(away, -0.75, 0.75) * facing;
      gaze.current.y = -pointer.y * 0.2 * facing;
    }
    if (figure.current) {
      s.pop += delta;
      const squash = POP[Math.min(POP.length - 1, Math.floor(s.pop * 12))] ?? 1;
      figure.current.scale.set(2 - squash, squash, 2 - squash);
    }
  });
  return (
    <group ref={group}>
      <group ref={figure}>{children}</group>
    </group>
  );
}

/** A thumbed disc of clay to stand on, with a rolled rim and a soft shadow. */
function Pedestal() {
  const shadow = useMemo(() => glowTexture(), []);
  const [base, rim] = useMemo(() => [clayMaterial("#ffd9a8"), clayMaterial("#ff8fab")], []);
  useEffect(
    () => () => {
      base.dispose();
      rim.dispose();
    },
    [base, rim],
  );
  const slab = useMemo(() => {
    const profile = new THREE.SplineCurve([
      new THREE.Vector2(0.001, -0.14),
      new THREE.Vector2(0.84, -0.14),
      new THREE.Vector2(0.93, -0.1),
      new THREE.Vector2(0.92, -0.035),
      new THREE.Vector2(0.84, 0),
      new THREE.Vector2(0.001, 0),
    ]).getPoints(28);
    return new THREE.LatheGeometry(profile, 40);
  }, []);
  useEffect(() => () => slab.dispose(), [slab]);
  return (
    <group>
      <mesh geometry={slab} material={base} />
      <mesh position={[0, -0.075, 0]} rotation={[Math.PI / 2, 0, 0]} material={rim}>
        <torusGeometry args={[0.93, 0.045, 10, 44]} />
      </mesh>
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[1.3, 1.3]} />
        <meshBasicMaterial
          color="#4a1f2b"
          map={shadow}
          transparent
          opacity={0.32}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export interface AvatarStageProps {
  doc: AvatarDoc;
  turntable?: boolean;
  /** Camera distance — smaller is closer (portrait) framing. */
  zoom?: "full" | "bust";
  /** Change this number to turn the figure to face the viewer for a moment. */
  facing?: number;
}

/**
 * A little clay stand for previewing an avatar. Transparent background. Drag
 * to turn the figure; let go and it drifts back to its slow spin.
 * The canvas stays hidden until every shader is compiled, then fades in, so a
 * stage never pops in half-lit or stalls the page around it.
 */
export function AvatarStage({ doc, turntable = false, zoom = "full", facing }: AvatarStageProps) {
  const [warm, setWarm] = useState(false);
  const handleWarm = useCallback(() => setWarm(true), []);
  const spin = useRef<Spin>({
    yaw: 0.32,
    velocity: 0,
    dragging: false,
    lastX: 0,
    moved: 0,
    holdUntil: 0,
    // Meet people face-on: hold the front view for the first few seconds.
    faceFront: true,
    pop: 1,
  });

  // People who ask for less motion get a figure that only turns when dragged.
  const calm = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  // A wave hello when the figure first appears, and whenever it is tapped.
  const [waving, setWaving] = useState(false);
  const waveTimer = useRef(0);
  const wave = useCallback(() => {
    window.clearTimeout(waveTimer.current);
    setWaving(true);
    waveTimer.current = window.setTimeout(() => setWaving(false), 1500);
  }, []);
  useEffect(() => () => window.clearTimeout(waveTimer.current), []);
  useEffect(() => {
    if (warm && !calm) wave();
  }, [warm, wave, calm]);

  const gaze = useRef({ x: 0, y: 0 });
  const wake = useRef<(() => void) | null>(null);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    spin.current.pop = 0;
  }, [doc]);
  useEffect(() => {
    if (facing !== undefined && facing > 0) spin.current.faceFront = true;
  }, [facing]);

  const drag = {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      spin.current.dragging = true;
      spin.current.lastX = event.clientX;
      spin.current.moved = 0;
      spin.current.holdUntil = 0;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      const s = spin.current;
      if (!s.dragging) return;
      const turned = (event.clientX - s.lastX) * 0.012;
      s.lastX = event.clientX;
      s.moved += Math.abs(turned);
      wake.current?.();
      s.yaw += turned;
      s.velocity = THREE.MathUtils.clamp(turned * 40, -9, 9);
    },
    onPointerUp: () => {
      if (spin.current.dragging && spin.current.moved < 0.05) {
        spin.current.faceFront = true;
        wave();
      }
      spin.current.dragging = false;
    },
    onPointerCancel: () => {
      spin.current.dragging = false;
    },
  };

  return (
    <Canvas
      camera={{ fov: FRAMES[zoom].fov, position: [0, 1.4, 5.35] }}
      dpr={[1, 1.5]}
      frameloop={warm ? "demand" : "never"}
      gl={{ alpha: true, antialias: true }}
      style={{
        opacity: warm ? 1 : 0,
        transition: "opacity 420ms ease-out",
        cursor: "grab",
        touchAction: "pan-y",
      }}
      {...drag}
    >
      <StageClock wake={wake} />
      <CameraRig zoom={zoom} headY={headHeight(doc)} />
      {/* Warm studio key, peach bounce from below, butter rim behind. */}
      <hemisphereLight args={["#fff1e4", "#f6c3b4", 1.05]} />
      <directionalLight position={[2.6, 4.2, 4]} intensity={2.3} color="#ffe6cf" />
      <directionalLight position={[-3.4, 1.4, 2.6]} intensity={0.45} color="#9fd8ff" />
      <directionalLight position={[-3, 2.6, -3.4]} intensity={0.9} color="#ffc857" />
      <Turntable enabled={turntable && !calm} spin={spin} gaze={gaze}>
        <Avatar doc={doc} motion={waving ? "wave" : "idle"} gaze={gaze} />
      </Turntable>
      <Pedestal />
      <Prewarm onReady={handleWarm} />
    </Canvas>
  );
}
