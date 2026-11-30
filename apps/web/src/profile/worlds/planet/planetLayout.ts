import { createRng } from "@ourspace/core";
import type { WorldPlace } from "../places";

/**
 * The planet, as plain numbers: one continent per place, spread around a
 * band that circles the planet through its poles (the planet rolls toward
 * the visitor, so each continent comes over the top in turn), with wobbly
 * coastlines. Pure and seeded by the username, so a profile always
 * gets the same planet.
 */

export type Vec3 = [number, number, number];

export const PLANET = {
  radius: 2.4,
  /** How high land stands above the sea, as a share of the radius. */
  landRise: 0.07,
} as const;

export interface Continent {
  place: WorldPlace;
  /** Unit vector to the continent's middle. */
  center: Vec3;
  /** Angular radius in radians before the coastline wobble. */
  size: number;
  /** Seed for this coastline's wobble. */
  seed: number;
}

export function chartPlanet(places: WorldPlace[], username: string): Continent[] {
  const rng = createRng(`ourspace:planet:v1:${username}`);
  const count = Math.max(1, places.length);
  const size = Math.min(0.62, 1.45 / Math.sqrt(count + 1));
  return places.map((entry, index) => {
    const around = (index / count) * Math.PI * 2 + (rng() - 0.5) * 0.5;
    // Alternate a little either side of the band so neighbours don't touch.
    const across = (index % 2 === 0 ? 0.16 : -0.14) + (rng() - 0.5) * 0.16;
    const center: Vec3 = [
      Math.sin(across),
      Math.cos(across) * Math.cos(around),
      Math.cos(across) * Math.sin(around),
    ];
    return { place: entry, center, size: size * (0.85 + rng() * 0.3), seed: rng() * 100 };
  });
}

/**
 * Which continent a direction on the globe falls in, or -1 for sea. The
 * coastline is a circle bent by a few sine waves: cheap, smooth and stable.
 */
export function landAt(direction: Vec3, continents: Continent[]): number {
  let best = -1;
  let bestMargin = 0;
  for (let index = 0; index < continents.length; index++) {
    const { center, size, seed } = continents[index];
    const dot = direction[0] * center[0] + direction[1] * center[1] + direction[2] * center[2];
    const angle = Math.acos(Math.max(-1, Math.min(1, dot)));
    if (angle > size * 1.5) continue;
    const [x, y, z] = direction;
    const wobble =
      0.22 * Math.sin(x * 7.1 + seed) * Math.cos(z * 6.3 - seed) +
      0.14 * Math.sin(y * 11.7 + seed * 1.7) +
      0.08 * Math.cos((x + z) * 15.3 + seed);
    const margin = size * (1 + wobble) - angle;
    if (margin > bestMargin) {
      bestMargin = margin;
      best = index;
    }
  }
  return best;
}
