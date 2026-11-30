import * as THREE from "three";
import type { AvatarDoc } from "@ourspace/core";
import type { Clay } from "./sculpt";

/**
 * Clay materials. One shared bump texture of thumbprints, smears and pits
 * gives every colour the same hand-worked surface.
 */

let prints: THREE.CanvasTexture | null = null;

/** A tiny repeatable random source; the texture must look the same each visit. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function thumbprints(): THREE.CanvasTexture | null {
  if (prints) return prints;
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const random = seeded(7);
  context.fillStyle = "#808080";
  context.fillRect(0, 0, size, size);
  const wrap = (x: number, y: number, reach: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        if (x + dx + reach < 0 || x + dx - reach > size) continue;
        if (y + dy + reach < 0 || y + dy - reach > size) continue;
        draw(x + dx, y + dy);
      }
    }
  };
  // Soft dents and swells where the clay was pressed.
  for (let i = 0; i < 46; i++) {
    const r = 14 + random() * 34;
    const light = random() > 0.5;
    wrap(random() * size, random() * size, r, (x, y) => {
      const gradient = context.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, light ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.32)");
      gradient.addColorStop(1, "rgba(128,128,128,0)");
      context.fillStyle = gradient;
      context.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
  // Thumbprints: a few sets of fine concentric ridges.
  context.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const cx = random() * size;
    const cy = random() * size;
    const squash = 0.6 + random() * 0.3;
    const turn = random() * Math.PI;
    wrap(cx, cy, 30, (x, y) => {
      for (let ring = 3; ring < 26; ring += 2.6) {
        context.strokeStyle = `rgba(255,255,255,${0.3 * (1 - ring / 28)})`;
        context.beginPath();
        context.ellipse(x, y, ring, ring * squash, turn, 0.3, Math.PI * 1.7);
        context.stroke();
      }
    });
  }
  // Pits and grit.
  for (let i = 0; i < 520; i++) {
    context.fillStyle = random() > 0.5 ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.2)";
    context.beginPath();
    context.arc(random() * size, random() * size, 0.5 + random() * 1.3, 0, Math.PI * 2);
    context.fill();
  }
  prints = new THREE.CanvasTexture(canvas);
  prints.wrapS = prints.wrapT = THREE.RepeatWrapping;
  prints.repeat.set(2, 2);
  return prints;
}

export const DEFAULT_ACCENT = "#ff5c8a";

export type ClayMaterials = Record<Clay, THREE.MeshStandardMaterial>;

const mix = (a: string, b: string, t: number) =>
  `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/** A clay material with the shared thumbprint surface, for props beside an avatar. */
export function clayMaterial(color: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.74,
    bumpMap: thumbprints(),
    bumpScale: 5,
  });
}

export function makeClay(doc: AvatarDoc, dissolve: boolean): ClayMaterials {
  const bumpMap = thumbprints();
  const clay = (color: string) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.74,
      bumpMap,
      bumpScale: 5,
      alphaHash: dissolve,
    });
  // Eyes are glazed beads: glossy, no thumbprints.
  const bead = (color: string) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.22, alphaHash: dissolve });
  return {
    skin: clay(doc.skin),
    hair: clay(doc.hairColor),
    top: clay(doc.top),
    bottom: clay(doc.bottom),
    shoes: clay(doc.shoes),
    sole: clay("#fbf1e2"),
    white: bead("#fffaf2"),
    iris: bead(doc.eyeColor),
    dark: bead("#2a1d24"),
    accent: clay(doc.accent ?? DEFAULT_ACCENT),
    mouth: clay(mix(doc.skin, "#6d1f33", 0.78)),
    blush: clay(mix(doc.skin, "#ff5578", 0.45)),
    leaf: clay("#57a773"),
    ink: clay("#3a2a33"),
    gold: new THREE.MeshStandardMaterial({
      color: "#f2b84b",
      roughness: 0.38,
      metalness: 0.35,
      alphaHash: dissolve,
    }),
  };
}
