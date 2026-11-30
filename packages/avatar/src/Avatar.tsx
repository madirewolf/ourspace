import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";
import type { AvatarDoc } from "@ourspace/core";
import { makeClay, type ClayMaterials } from "./clay";
import {
  buildOf,
  disposeSculpture,
  HEAD_CENTRE,
  HEAD_SQUASH,
  sculpt,
  type Bone,
  type Clay,
  type Sculpture,
} from "./sculpt";

/**
 * A deterministic clay person, sculpted from an AvatarDoc: rolled balls,
 * coils and sausages with thumbprints left in. It is animated on twos like
 * stop-motion, with a slight "boil" so it never sits perfectly still.
 */

/** Poses change this many times a second, like a stop-motion film. */
const POSES_PER_SECOND = 12;

function Part({
  sculpture,
  bone,
  materials,
}: {
  sculpture: Sculpture;
  bone: Bone;
  materials: ClayMaterials;
}) {
  return (
    <>
      {(Object.keys(sculpture[bone]) as Clay[]).map((clay) => (
        <mesh key={clay} geometry={sculpture[bone][clay]} material={materials[clay]} />
      ))}
    </>
  );
}

/** A stable number from a document, so two avatars never blink in unison. */
function offsetOf(doc: AvatarDoc): number {
  const text = `${doc.skin}${doc.hairColor}${doc.top}${doc.hairStyle}`;
  let sum = 0;
  for (let i = 0; i < text.length; i++) sum = (sum * 31 + text.charCodeAt(i)) % 9973;
  return sum / 9973;
}
export type AvatarProps = ThreeElements["group"] & {
  doc: AvatarDoc;
  moving?: boolean;
  /** Raised hands and a rhythmic bounce for sound-room DJ booths. */
  performing?: boolean;
  /** Explicit animation state for authored sequences such as the orbit launch. */
  motion?: AvatarMotion;
  /**
   * Build materials with alpha hashing so the caller can fade the avatar out by
   * lowering `material.opacity` — a screen-door dissolve that needs no sorting.
   */
  dissolve?: boolean;
  /**
   * Drives walk and run from the caller instead of the clock. Set `phase` from
   * the distance travelled and `amount` from the speed, so feet never slide
   * while the character speeds up or slows down.
   */
  gait?: RefObject<AvatarGait>;
  /**
   * Where the head should turn, in radians away from straight ahead: `x` to
   * the avatar's left, `y` downward. Lets a stage make the figure look at the
   * visitor's pointer. Replaces the idle glances while set.
   */
  gaze?: RefObject<{ x: number; y: number }>;
};

export type AvatarMotion = "idle" | "walk" | "run" | "jump" | "fall" | "land" | "perform" | "wave";

export interface AvatarGait {
  /** Stride cycle in radians: one full cycle is two steps. */
  phase: number;
  /** 0 standing still to 1 full stride. */
  amount: number;
}

export function Avatar({
  doc,
  moving = false,
  performing = false,
  motion,
  dissolve = false,
  gait,
  gaze,
  ...groupProps
}: AvatarProps) {
  const materials = useMemo(() => makeClay(doc, dissolve), [doc, dissolve]);
  useEffect(
    () => () => Object.values(materials).forEach((material) => material.dispose()),
    [materials],
  );
  const sculpture = useMemo(() => sculpt(doc), [doc]);
  useEffect(() => () => disposeSculpture(sculpture), [sculpture]);
  const build = buildOf(doc);
  const blinkOffset = useMemo(() => offsetOf(doc), [doc]);
  const still = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const shinL = useRef<THREE.Group>(null);
  const shinR = useRef<THREE.Group>(null);
  const footL = useRef<THREE.Group>(null);
  const footR = useRef<THREE.Group>(null);
  const lids = useRef<THREE.Group>(null);
  const pending = useRef(0);
  const poseCount = useRef(0);
  const activeMotion = motion ?? (performing ? "perform" : moving ? "walk" : "idle");
  const previousMotion = useRef<AvatarMotion>(activeMotion);
  const motionStartedAt = useRef(0);

  useFrame((state, frameDelta) => {
    // Hold each pose for a twelfth of a second, then snap to the next.
    pending.current += frameDelta;
    // The small allowance keeps a stage that only draws twelve frames a second
    // from skipping every other pose when a frame arrives a hair early.
    if (pending.current < 1 / POSES_PER_SECOND - 0.012) return;
    const delta = Math.min(pending.current, 0.25);
    pending.current = 0;
    poseCount.current += 1;
    const t = state.clock.elapsedTime;
    if (previousMotion.current !== activeMotion) {
      previousMotion.current = activeMotion;
      motionStartedAt.current = t;
    }
    const localTime = t - motionStartedAt.current;
    const idle = Math.sin(t * 2);
    const damp = (current: number, target: number, speed = 12) =>
      THREE.MathUtils.damp(current, target, speed, delta);

    let armLX = idle * 0.045;
    let armRX = -idle * 0.045;
    let armLZ = 0;
    let armRZ = 0;
    let legLX = 0;
    let legRX = 0;
    let legLZ = 0;
    let legRZ = 0;
    let shinLX = 0;
    let shinRX = 0;
    let footLX = 0;
    let footRX = 0;
    let bodyY = idle * 0.01;
    let bodyX = 0;
    let bodyZ = 0;
    let headX = 0;
    let headZ = idle * 0.018;
    let headY = 0;

    if (activeMotion === "idle") {
      // Standing is never still: weight drifts from foot to foot, and every
      // few seconds the head turns to glance at something.
      const drift = Math.sin(t * 0.55 + blinkOffset * 6);
      bodyZ = drift * 0.022;
      legLZ = drift * 0.012;
      legRZ = drift * 0.012;
      const glance = (t * 0.16 + blinkOffset) % 1;
      if (glance > 0.62 && glance < 0.8) headY = blinkOffset > 0.5 ? 0.42 : -0.42;
      else if (glance > 0.86 && glance < 0.93) headY = blinkOffset > 0.5 ? -0.22 : 0.22;
      headX = Math.sin(t * 0.4) * 0.03;
    } else if (activeMotion === "wave") {
      const flap = Math.sin(localTime * 13);
      armLZ = 2.45 + flap * 0.3;
      armLX = -0.1;
      armRZ = -0.12;
      bodyY = Math.abs(Math.sin(localTime * 6.5)) * 0.03;
      headZ = -0.14;
    }

    if (activeMotion === "walk" || activeMotion === "run") {
      const running = activeMotion === "run";
      const driven = gait?.current;
      const cycle = driven ? driven.phase : localTime * (running ? 11.2 : 7.1);
      const amount = driven ? Math.min(1, Math.max(0, driven.amount)) : 1;
      const swing = Math.sin(cycle);
      const stride = (running ? 0.82 : 0.5) * amount;
      legLX = -swing * stride;
      legRX = swing * stride;
      // Knees fold on the recovering leg, and a little on the planted one too.
      shinLX = (Math.max(0, swing) * (running ? 0.98 : 0.5) + (running ? 0.12 : 0)) * amount;
      shinRX = (Math.max(0, -swing) * (running ? 0.98 : 0.5) + (running ? 0.12 : 0)) * amount;
      footLX = -shinLX * 0.62;
      footRX = -shinRX * 0.62;
      armLX = swing * (running ? 0.92 : 0.52) * amount;
      armRX = -armLX;
      // Arms held a little out from the torso so a pumping arm never clips it.
      armLZ = running ? 0.1 * amount : 0;
      armRZ = -armLZ;
      // Two bounces per cycle: the body lifts on each push-off.
      bodyY = Math.abs(Math.sin(cycle)) * (running ? 0.06 : 0.025) * amount;
      bodyX = (running ? 0.16 : 0.035) * amount;
      bodyZ = swing * (running ? 0.03 : 0.012) * amount;
      headX = (running ? -0.07 : 0.018) * amount;
      headZ = -bodyZ * 0.6;
    } else if (activeMotion === "jump") {
      const anticipation = 1 - Math.min(1, localTime / 0.24);
      const release = Math.min(1, Math.max(0, (localTime - 0.18) / 0.28));
      bodyY = -anticipation * 0.12 + release * 0.035;
      bodyX = 0.16;
      legLX = -0.18 * anticipation + 0.34 * release;
      legRX = -0.18 * anticipation - 0.12 * release;
      shinLX = 0.72 * anticipation + 0.36 * release;
      shinRX = 0.72 * anticipation + 0.62 * release;
      armLX = 0.65 * anticipation - 1.05 * release;
      armRX = armLX * 0.86;
      headX = -0.08;
    } else if (activeMotion === "fall") {
      // Arms thrown up and out, legs paddling: a body in free fall, not a plank.
      // Positive z swings the left arm (and leg) outward, negative the right.
      const drift = Math.sin(localTime * 2.3);
      const flutter = Math.sin(localTime * 7.4);
      const kick = Math.sin(localTime * 4.2);
      bodyX = -0.06 + drift * 0.04;
      bodyZ = drift * 0.05;
      armLX = -0.3 + flutter * 0.12;
      armRX = -0.3 - flutter * 0.12;
      armLZ = 2.05 + drift * 0.16 + flutter * 0.1;
      armRZ = -(2.05 - drift * 0.16 + flutter * 0.1);
      legLX = 0.12 + kick * 0.3;
      legRX = 0.12 - kick * 0.3;
      legLZ = 0.16;
      legRZ = -0.16;
      shinLX = 0.42 + Math.max(0, kick) * 0.42;
      shinRX = 0.42 + Math.max(0, -kick) * 0.42;
      footLX = -0.22;
      footRX = -0.22;
      headX = 0.2 + drift * 0.04;
      headZ = -drift * 0.06;
    } else if (activeMotion === "land") {
      const impact = Math.exp(-localTime * 4.8);
      bodyY = -0.17 * impact;
      bodyX = 0.16 * impact;
      legLX = -0.24 * impact;
      legRX = -0.2 * impact;
      shinLX = 0.88 * impact;
      shinRX = 0.82 * impact;
      armLX = -0.72 * impact;
      armRX = -0.58 * impact;
      // Arms flare out for balance on impact.
      armLZ = 0.42 * impact;
      armRZ = -0.42 * impact;
      headX = 0.11 * impact;
    } else if (activeMotion === "perform") {
      const beat = Math.sin(localTime * 5.5);
      armLX = -1.02 + beat * 0.18;
      armRX = armLX - beat * 0.12;
      armLZ = -0.18;
      armRZ = 0.18;
      bodyY = Math.max(0, beat) * 0.035;
      headZ = beat * 0.055;
    }

    const looking = gaze?.current;
    if (looking && (activeMotion === "idle" || activeMotion === "wave")) {
      headY = looking.x;
      headX += looking.y;
    }

    if (armL.current) {
      armL.current.rotation.x = damp(armL.current.rotation.x, armLX);
      armL.current.rotation.z = damp(armL.current.rotation.z, armLZ);
    }
    if (armR.current) {
      armR.current.rotation.x = damp(armR.current.rotation.x, armRX);
      armR.current.rotation.z = damp(armR.current.rotation.z, armRZ);
    }
    if (legL.current) {
      legL.current.rotation.x = damp(legL.current.rotation.x, legLX);
      legL.current.rotation.z = damp(legL.current.rotation.z, legLZ);
    }
    if (legR.current) {
      legR.current.rotation.x = damp(legR.current.rotation.x, legRX);
      legR.current.rotation.z = damp(legR.current.rotation.z, legRZ);
    }
    if (shinL.current) shinL.current.rotation.x = damp(shinL.current.rotation.x, shinLX);
    if (shinR.current) shinR.current.rotation.x = damp(shinR.current.rotation.x, shinRX);
    if (footL.current) footL.current.rotation.x = damp(footL.current.rotation.x, footLX);
    if (footR.current) footR.current.rotation.x = damp(footR.current.rotation.x, footRX);
    if (lids.current) {
      const cycle = (t * 0.27 + blinkOffset) % 1;
      lids.current.visible = cycle < 0.035 || (cycle > 0.07 && cycle < 0.095);
    }
    if (body.current && !still && poseCount.current % 2 === 0) {
      // The boil: every other pose the clay is a hair fatter or thinner.
      const n = poseCount.current;
      const jitter = (k: number) => 1 + Math.sin(n * 12.9898 + k * 78.233) * 0.007;
      body.current.scale.set(jitter(1), jitter(2), jitter(3));
    }
    if (body.current) {
      body.current.position.y = damp(body.current.position.y, bodyY);
      body.current.rotation.x = damp(body.current.rotation.x, bodyX);
      body.current.rotation.z = damp(body.current.rotation.z, bodyZ);
    }
    if (head.current) {
      head.current.rotation.z = damp(head.current.rotation.z, headZ);
      head.current.rotation.x = damp(head.current.rotation.x, headX);
      head.current.rotation.y = damp(head.current.rotation.y, headY, 9);
    }
  });

  const limbs = { sculpture, materials };
  return (
    <group {...groupProps}>
      <group scale={build.height}>
        <group ref={body}>
          <group ref={legL} position={[0.118, 0.7, 0]}>
            <Part bone="thigh" {...limbs} />
            <group ref={shinL} position={[0, -0.38, 0]}>
              <Part bone="shin" {...limbs} />
              <group ref={footL} position={[0, -0.32, 0.065]}>
                <Part bone="foot" {...limbs} />
              </group>
            </group>
          </group>
          <group ref={legR} position={[-0.118, 0.7, 0]}>
            <Part bone="thigh" {...limbs} />
            <group ref={shinR} position={[0, -0.38, 0]}>
              <Part bone="shin" {...limbs} />
              <group ref={footR} position={[0, -0.32, 0.065]}>
                <Part bone="foot" {...limbs} />
              </group>
            </group>
          </group>

          <Part bone="torso" {...limbs} />

          <group ref={armL} position={[build.shoulder, 1.24, 0]}>
            <Part bone="arm" {...limbs} />
          </group>
          <group ref={armR} position={[-build.shoulder, 1.24, 0]}>
            <Part bone="arm" {...limbs} />
            <Part bone="held" {...limbs} />
          </group>

          <group ref={head} position={[0, 1.43, 0]}>
            <group
              position={[0, HEAD_CENTRE[1] * build.head, 0]}
              scale={[
                HEAD_SQUASH[0] * build.head,
                HEAD_SQUASH[1] * build.head,
                HEAD_SQUASH[2] * build.head,
              ]}
            >
              <Part bone="head" {...limbs} />
              <group ref={lids} visible={false}>
                <Part bone="lids" {...limbs} />
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
