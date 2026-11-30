/**
 * Practice neighbours: made-up people for testing circles before real people
 * sign up. Deterministic, so the same seed always gives the same town.
 */

import { createRng, pick, randInt, type Rng } from "./prng";
import {
  AGE_BANDS,
  INTERESTS,
  roughenPoint,
  type AgeBand,
  type CircleAnswers,
  type Energy,
  type Person,
  type Reach,
  type RoughPoint,
  type Seeking,
  type TimeSlot,
} from "./matching";

const FIRST_NAMES = [
  "Ada",
  "Bo",
  "Cyrus",
  "Dani",
  "Eli",
  "Fen",
  "Gia",
  "Hana",
  "Ivo",
  "Jun",
  "Kai",
  "Lena",
  "Milo",
  "Nia",
  "Omar",
  "Pia",
  "Quinn",
  "Rae",
  "Sami",
  "Tova",
  "Uma",
  "Vik",
  "Wren",
  "Yara",
  "Zane",
  "Amir",
  "Bea",
  "Coco",
  "Dev",
  "Esme",
  "Femi",
  "Gus",
  "Ines",
  "Jo",
  "Kofi",
  "Luz",
];

export interface SamplePerson extends Person {
  name: string;
}

function shuffled<T>(rng: Rng, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

/**
 * `count` people scattered within about 8 km of `around`. Interests cluster a
 * little (people often like several things in one family), like real towns.
 */
export function sampleNeighbours(
  count: number,
  seed: string,
  around: { city: string; point?: RoughPoint; ageBand?: AgeBand },
): SamplePerson[] {
  const rng = createRng(`neighbours:${seed}`);
  const centre = around.point ?? { lat: 43.65, lng: -79.38 };
  const people: SamplePerson[] = [];
  for (let i = 0; i < count; i++) {
    const first = pick(rng, INTERESTS);
    const sameFamily = INTERESTS.filter((x) => x.family === first.family && x.id !== first.id);
    const picks = new Set([first.id, pick(rng, sameFamily).id]);
    const extra = randInt(rng, 1, 3);
    for (const other of shuffled(rng, INTERESTS)) {
      if (picks.size >= 2 + extra) break;
      picks.add(other.id);
    }
    const slots = shuffled(rng, [
      "weekday-evenings",
      "weekend-days",
      "weekend-evenings",
    ] as TimeSlot[]).slice(0, randInt(rng, 1, 3));
    // Most practice neighbours sit near the person's own age, like a real local pool would.
    const adultBands = AGE_BANDS.filter((band) => band !== "16-17");
    const home = around.ageBand && around.ageBand !== "16-17" ? around.ageBand : "25-34";
    const homeIndex = adultBands.indexOf(home);
    const ageBand =
      around.ageBand === "16-17"
        ? "16-17"
        : (adultBands[
            Math.max(0, Math.min(adultBands.length - 1, homeIndex + randInt(rng, -1, 1)))
          ] as AgeBand);
    const answers: CircleAnswers = {
      version: 1,
      interests: [...picks],
      city: around.city,
      point: roughenPoint(centre.lat + (rng() - 0.5) * 0.12, centre.lng + (rng() - 0.5) * 0.16),
      reach: pick(rng, [6, 15, 15] as Reach[]),
      slots,
      energy: pick(rng, ["calm", "between", "lively"] as Energy[]),
      seeking: pick(rng, ["friends", "makers", "crew"] as Seeking[]),
      ageBand,
    };
    const name = `${FIRST_NAMES[i % FIRST_NAMES.length]}${i >= FIRST_NAMES.length ? ` ${Math.floor(i / FIRST_NAMES.length) + 1}` : ""}`;
    people.push({ id: `sample-${seed}-${i}`, name, answers });
  }
  return people;
}
