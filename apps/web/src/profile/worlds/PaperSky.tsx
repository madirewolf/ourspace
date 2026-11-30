import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { createRng } from "@ourspace/core";
import type { RoomPalette } from "../../art/palette";
import { useDisposable } from "./Landmarks";

/**
 * A seamless paper panorama around the camera: a sky of grainy paper,
 * stitched felt clouds and layers of torn paper hills, tinted from the
 * person's palette. It rides along with the camera so it never ends, and the
 * fog fades the ground into its horizon so there's no visible edge.
 */
export type SkyMood = "day" | "dusk" | "night" | "under";

export interface SkyColors {
  top: THREE.Color;
  horizon: THREE.Color;
  hills: THREE.Color[];
}

export interface SkyTint {
  sky: THREE.Color;
  fog: THREE.Color;
}

export function skyColors(palette: RoomPalette, mood: SkyMood): SkyColors {
  const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
  switch (mood) {
    case "day":
      return {
        top: mix("#9fc4dc", palette.accent, 0.12),
        horizon: mix("#f7e9da", palette.wall, 0.3),
        hills: [
          mix("#c9d8b4", palette.wall, 0.3),
          mix("#9fbd88", palette.floor, 0.2),
          mix("#7a9f6c", palette.floor, 0.2),
        ],
      };
    case "dusk":
      return {
        top: mix("#3b3461", palette.accent, 0.15),
        horizon: mix("#f0a58a", palette.accent, 0.15),
        hills: [
          mix("#8a6a86", palette.accent, 0.1),
          mix("#5e4c6f", palette.floor, 0.1),
          mix("#3d3350", palette.floor, 0.1),
        ],
      };
    case "night":
      return {
        top: mix("#141a33", palette.accent, 0.08),
        horizon: mix("#3a3d6b", palette.accent, 0.15),
        hills: [
          mix("#2c2c52", palette.accent, 0.08),
          mix("#22213f", palette.floor, 0.05),
          mix("#191831", palette.floor, 0.05),
        ],
      };
    case "under":
      return {
        top: mix("#7fc7d6", palette.accent, 0.1),
        horizon: mix("#2f6f8a", palette.accent, 0.1),
        hills: [],
      };
  }
}

function hex(color: THREE.Color): string {
  return `#${color.getHexString()}`;
}

function panoramaTexture(colors: SkyColors, mood: SkyMood, seed: string): THREE.CanvasTexture {
  const width = 2048;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  const rng = createRng(`ourspace:sky:${seed}:${mood}`);
  if (context) {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, hex(colors.top));
    gradient.addColorStop(0.62, hex(colors.horizon));
    gradient.addColorStop(1, hex(colors.horizon));
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);

    if (mood === "night" || mood === "dusk") {
      context.fillStyle = "rgba(255, 244, 214, 0.9)";
      for (let index = 0; index < (mood === "night" ? 220 : 60); index++) {
        const size = rng() * 2.2 + 0.6;
        context.fillRect(rng() * width, rng() * height * 0.55, size, size);
      }
    }
    if (mood === "under") {
      // Shafts of light from above.
      context.globalAlpha = 0.12;
      context.fillStyle = "#ffffff";
      for (let index = 0; index < 14; index++) {
        const x = rng() * width;
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x + 40 + rng() * 60, 0);
        context.lineTo(x + 140 + rng() * 80, height);
        context.lineTo(x + 60, height);
        context.fill();
      }
      context.globalAlpha = 1;
    } else {
      // Felt clouds with running stitches round them.
      for (let index = 0; index < 9; index++) {
        const x = rng() * width;
        const y = 40 + rng() * height * 0.3;
        const w = 70 + rng() * 120;
        const h = 18 + rng() * 22;
        context.fillStyle =
          mood === "night" ? "rgba(90, 96, 150, 0.55)" : "rgba(255, 251, 244, 0.85)";
        context.beginPath();
        context.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
        context.ellipse(x - w * 0.4, y + 4, w * 0.5, h * 0.9, 0, 0, Math.PI * 2);
        context.fill();
        context.setLineDash([6, 6]);
        context.strokeStyle =
          mood === "night" ? "rgba(160, 170, 220, 0.5)" : "rgba(180, 150, 140, 0.55)";
        context.lineWidth = 2;
        context.beginPath();
        context.ellipse(x, y, w - 8, h - 6, 0, 0, Math.PI * 2);
        context.stroke();
        context.setLineDash([]);
      }
      // Torn paper hills, back to front. Ends match so the strip wraps.
      colors.hills.forEach((color, layer) => {
        const base = height * (0.6 + layer * 0.07);
        const amp = 46 - layer * 10;
        const f1 = 2 + layer;
        const f2 = 5 + layer * 2;
        const p1 = rng() * 6;
        const p2 = rng() * 6;
        context.fillStyle = hex(color);
        context.beginPath();
        context.moveTo(0, height);
        for (let x = 0; x <= width; x += 8) {
          const u = (x / width) * Math.PI * 2;
          const jag = (rng() - 0.5) * 3;
          const y =
            base - Math.abs(Math.sin(u * f1 + p1)) * amp - Math.sin(u * f2 + p2) * amp * 0.3 + jag;
          context.lineTo(x, y);
        }
        context.lineTo(width, height);
        context.closePath();
        context.fill();
        // A pale torn edge along the top.
        context.strokeStyle = "rgba(255, 250, 240, 0.35)";
        context.lineWidth = 2;
        context.stroke();
      });
    }
    // Paper grain over everything.
    const grain = context.getImageData(0, 0, width, height);
    for (let index = 0; index < grain.data.length; index += 4) {
      const n = (rng() - 0.5) * 16;
      grain.data[index] += n;
      grain.data[index + 1] += n;
      grain.data[index + 2] += n;
    }
    context.putImageData(grain, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

export function PaperSky({
  palette,
  mood,
  seed,
  fog = [16, 48],
  drift = true,
  tint,
}: {
  palette: RoomPalette;
  mood: SkyMood;
  seed: string;
  /** Fog near and far, in world units. */
  fog?: [number, number];
  drift?: boolean;
  /** Live colours that shift the sky and fog as you travel (the river's stretches). */
  tint?: { current: SkyTint | null };
}) {
  const scene = useThree((state) => state.scene);
  const colors = useMemo(() => skyColors(palette, mood), [palette, mood]);
  const texture = useDisposable(() => panoramaTexture(colors, mood, seed), [colors, mood, seed]);
  const shell = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.MeshBasicMaterial>(null);
  const geometry = useDisposable(() => {
    const made = new THREE.CylinderGeometry(70, 70, 70, 48, 1, true);
    made.scale(-1, 1, 1);
    return made;
  }, []);

  useEffect(() => {
    scene.background = colors.top.clone();
    scene.fog = new THREE.Fog(colors.horizon, fog[0], fog[1]);
    return () => {
      scene.background = null;
      scene.fog = null;
    };
  }, [scene, colors, fog]);

  useFrame(({ camera }, delta) => {
    const node = shell.current;
    if (!node) return;
    node.position.set(camera.position.x, camera.position.y + 11, camera.position.z);
    if (drift) texture.offset.x += delta * 0.002;
    const shade = tint?.current;
    if (shade) {
      material.current?.color.copy(shade.sky);
      if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(shade.fog);
      if (scene.background instanceof THREE.Color) scene.background.copy(shade.fog);
    }
  });

  return (
    <mesh ref={shell} geometry={geometry} renderOrder={-10}>
      <meshBasicMaterial
        ref={material}
        map={texture}
        fog={false}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
