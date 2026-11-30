/**
 * Friend matching: small, recurring, local circles.
 *
 * Research basis (doc "How Ourspace could match friends"): friendships come
 * from shared interests, being nearby, seeing the same people again and
 * opening up slowly. Personality fit barely predicts friendship, so we ask
 * about ten quick taps (no personality quiz) and put people into small groups
 * that meet around something they like doing. One seat per circle can go to
 * someone from a neighbouring interest, so people meet a little outside
 * their bubble.
 *
 * Every rule here is explainable: each pairing carries plain reasons a person
 * can read. Pure and deterministic (no Math.random, no clocks).
 */

import { createRng } from "./prng";

/* ------------------------------------------------------------------ */
/* The taps                                                            */
/* ------------------------------------------------------------------ */

export type InterestFamily = "making" | "sound" | "food" | "outdoors" | "stories" | "body" | "mind";

export interface Interest {
  id: string;
  label: string;
  emoji: string;
  family: InterestFamily;
  /** What a circle anchored on this interest could do together. */
  activity: string;
}

export const INTERESTS: readonly Interest[] = [
  {
    id: "painting",
    label: "Painting",
    emoji: "🎨",
    family: "making",
    activity: "a paint night where everyone finishes one small piece",
  },
  {
    id: "drawing",
    label: "Drawing",
    emoji: "✏️",
    family: "making",
    activity: "a sketch walk, then swapping sketchbooks over coffee",
  },
  {
    id: "pottery",
    label: "Clay & pottery",
    emoji: "🏺",
    family: "making",
    activity: "a drop-in session at a community clay studio",
  },
  {
    id: "sewing",
    label: "Sewing & textiles",
    emoji: "🧵",
    family: "making",
    activity: "a mending circle: bring one thing that needs fixing",
  },
  {
    id: "making-music",
    label: "Making music",
    emoji: "🎸",
    family: "sound",
    activity: "a loose jam, any instrument or none",
  },
  {
    id: "live-music",
    label: "Live shows",
    emoji: "🎤",
    family: "sound",
    activity: "a small local show, then food after",
  },
  {
    id: "djing",
    label: "DJing & dancing",
    emoji: "🪩",
    family: "sound",
    activity: "a record swap and an early dance night",
  },
  {
    id: "cooking",
    label: "Cooking",
    emoji: "🍳",
    family: "food",
    activity: "a potluck where everyone brings one dish",
  },
  {
    id: "baking",
    label: "Baking",
    emoji: "🥐",
    family: "food",
    activity: "a bake-and-share afternoon",
  },
  {
    id: "food-spots",
    label: "Finding food spots",
    emoji: "🍜",
    family: "food",
    activity: "a crawl of three places none of you have tried",
  },
  {
    id: "hiking",
    label: "Hiking",
    emoji: "🥾",
    family: "outdoors",
    activity: "an easy trail walk with a picnic at the end",
  },
  {
    id: "cycling",
    label: "Cycling",
    emoji: "🚲",
    family: "outdoors",
    activity: "a slow social ride with a coffee stop",
  },
  {
    id: "climbing",
    label: "Climbing",
    emoji: "🧗",
    family: "outdoors",
    activity: "a bouldering session, beginners welcome",
  },
  {
    id: "gardening",
    label: "Gardening",
    emoji: "🌱",
    family: "outdoors",
    activity: "a plant swap or a community garden shift",
  },
  {
    id: "film",
    label: "Film",
    emoji: "🎬",
    family: "stories",
    activity: "a movie, then talking about it over food",
  },
  {
    id: "books",
    label: "Books",
    emoji: "📚",
    family: "stories",
    activity: "a tiny book club: everyone brings a favourite page",
  },
  {
    id: "writing",
    label: "Writing",
    emoji: "🖋️",
    family: "stories",
    activity: "a quiet writing session at a cafe, then reading one line aloud",
  },
  {
    id: "games",
    label: "Board games",
    emoji: "🎲",
    family: "stories",
    activity: "a board game night",
  },
  {
    id: "yoga",
    label: "Yoga & movement",
    emoji: "🧘",
    family: "body",
    activity: "an outdoor stretch, then breakfast",
  },
  {
    id: "running",
    label: "Running",
    emoji: "🏃",
    family: "body",
    activity: "an easy-pace run with no one left behind",
  },
  {
    id: "dance",
    label: "Dance classes",
    emoji: "💃",
    family: "body",
    activity: "a beginner drop-in dance class together",
  },
  {
    id: "photography",
    label: "Photography",
    emoji: "📷",
    family: "mind",
    activity: "a photo walk with one shared theme",
  },
  {
    id: "languages",
    label: "Languages",
    emoji: "🗣️",
    family: "mind",
    activity: "a language exchange over tea",
  },
  {
    id: "tech",
    label: "Building things with code",
    emoji: "💻",
    family: "mind",
    activity: "a small build-something afternoon",
  },
];

const INTEREST_BY_ID = new Map(INTERESTS.map((interest) => [interest.id, interest]));

export function getInterest(id: string): Interest | undefined {
  return INTEREST_BY_ID.get(id);
}

export type TimeSlot = "weekday-evenings" | "weekend-days" | "weekend-evenings";
export const TIME_SLOTS: readonly { id: TimeSlot; label: string }[] = [
  { id: "weekday-evenings", label: "Weekday evenings" },
  { id: "weekend-days", label: "Weekend daytime" },
  { id: "weekend-evenings", label: "Weekend evenings" },
];

export type Energy = "calm" | "between" | "lively";
export const ENERGIES: readonly { id: Energy; label: string }[] = [
  { id: "calm", label: "Quiet and cozy" },
  { id: "between", label: "Somewhere in between" },
  { id: "lively", label: "Loud and lively" },
];

export type Seeking = "friends" | "makers" | "crew";
export const SEEKING: readonly { id: Seeking; label: string }[] = [
  { id: "friends", label: "New friends" },
  { id: "makers", label: "People to make things with" },
  { id: "crew", label: "A crew for an activity" },
];

export type AgeBand = "16-17" | "18-24" | "25-34" | "35-49" | "50+";
export const AGE_BANDS: readonly AgeBand[] = ["16-17", "18-24", "25-34", "35-49", "50+"];

/** How far someone will travel to meet, in kilometres. */
export type Reach = 2 | 6 | 15;
export const REACHES: readonly { km: Reach; label: string }[] = [
  { km: 2, label: "Walking distance" },
  { km: 6, label: "A short ride" },
  { km: 15, label: "Anywhere in town" },
];

/** A rough point: rounded before it is ever stored, never an exact address. */
export interface RoughPoint {
  lat: number;
  lng: number;
}

/** Everything matching knows about a person. Nothing else is collected. */
export interface CircleAnswers {
  version: 1;
  /** 3 to 5 interest ids. */
  interests: string[];
  /** Free-text city, compared loosely ("Toronto" == " toronto "). */
  city: string;
  /** Optional, already rounded with roughenPoint. */
  point?: RoughPoint;
  reach: Reach;
  slots: TimeSlot[];
  energy: Energy;
  seeking: Seeking;
  ageBand: AgeBand;
}

export const MIN_INTERESTS = 3;
export const MAX_INTERESTS = 5;

/** Grid step for stored locations: 0.02 degrees is about 2 km. */
const POINT_STEP = 0.02;

export function roughenPoint(lat: number, lng: number): RoughPoint {
  const snap = (v: number) => Math.round(Math.round(v / POINT_STEP) * POINT_STEP * 1000) / 1000;
  return { lat: snap(lat), lng: snap(lng) };
}

export function answersComplete(a: Partial<CircleAnswers>): a is CircleAnswers {
  return (
    Array.isArray(a.interests) &&
    a.interests.length >= MIN_INTERESTS &&
    a.interests.length <= MAX_INTERESTS &&
    typeof a.city === "string" &&
    a.city.trim().length > 0 &&
    a.reach !== undefined &&
    Array.isArray(a.slots) &&
    a.slots.length > 0 &&
    a.energy !== undefined &&
    a.seeking !== undefined &&
    a.ageBand !== undefined
  );
}

/* ------------------------------------------------------------------ */
/* Pairs                                                               */
/* ------------------------------------------------------------------ */

export function distanceKm(a: RoughPoint, b: RoughPoint): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function sameCity(a: string, b: string): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  return norm(a) === norm(b);
}

/**
 * Minors only meet minors. Adults meet people in their own or the next age
 * band, so a circle never spans, say, 19 and 45.
 */
export function agesCompatible(a: AgeBand, b: AgeBand): boolean {
  if (a === "16-17" || b === "16-17") return a === b;
  return Math.abs(AGE_BANDS.indexOf(a) - AGE_BANDS.indexOf(b)) <= 1;
}

/** Rounding slack so two people on neighbouring grid cells still count as close. */
const ROUNDING_SLACK_KM = 2;

/** Distance in km if both shared a point, "same-city" without points, or null when too far. */
export function closeEnough(a: CircleAnswers, b: CircleAnswers): number | "same-city" | null {
  if (a.point && b.point) {
    const km = distanceKm(a.point, b.point);
    return km <= Math.min(a.reach, b.reach) + ROUNDING_SLACK_KM ? km : null;
  }
  return sameCity(a.city, b.city) ? "same-city" : null;
}

function neighbours(a: string, b: string): boolean {
  const x = INTEREST_BY_ID.get(a);
  const y = INTEREST_BY_ID.get(b);
  return x !== undefined && y !== undefined && a !== b && x.family === y.family;
}

/** Interests of `b` that sit in the same family as one of `a`'s, but are not shared. */
function neighbourInterests(a: CircleAnswers, b: CircleAnswers): string[] {
  return b.interests.filter(
    (theirs) =>
      !a.interests.includes(theirs) && a.interests.some((mine) => neighbours(mine, theirs)),
  );
}

export type PairHistory = "bonded" | "blocked" | undefined;

export interface PairFit {
  score: number;
  shared: string[];
  nearby: string[];
  slots: TimeSlot[];
  distance: number | "same-city";
}

const ENERGY_ORDER: Energy[] = ["calm", "between", "lively"];

/**
 * How well two people fit, or null if they should never be put together
 * (age, distance, no common time, or either said "not again").
 */
export function pairFit(a: CircleAnswers, b: CircleAnswers, history?: PairHistory): PairFit | null {
  if (history === "blocked") return null;
  if (!agesCompatible(a.ageBand, b.ageBand)) return null;
  const distance = closeEnough(a, b);
  if (distance === null) return null;
  const slots = a.slots.filter((slot) => b.slots.includes(slot));
  if (slots.length === 0) return null;

  const shared = a.interests.filter((id) => b.interests.includes(id));
  const nearby = neighbourInterests(a, b);
  const energyGap = Math.abs(ENERGY_ORDER.indexOf(a.energy) - ENERGY_ORDER.indexOf(b.energy));

  let score = shared.length * 1 + Math.min(nearby.length, 2) * 0.4;
  score += (slots.length - 1) * 0.15;
  score += energyGap === 0 ? 0.3 : energyGap === 1 ? 0.1 : -0.3;
  score += a.seeking === b.seeking ? 0.2 : 0;
  if (typeof distance === "number") score += Math.max(0, 1 - distance / 15) * 0.4;
  if (history === "bonded") score += 1.5;
  return { score, shared, nearby, slots, distance };
}

/** Plain-language reasons why `other` was put in `me`'s circle. */
export function explainFit(me: CircleAnswers, other: CircleAnswers): string[] {
  const fit = pairFit(me, other);
  if (!fit) return [];
  const label = (id: string) => INTEREST_BY_ID.get(id)?.label.toLowerCase() ?? id;
  const reasons: string[] = [];
  if (fit.shared.length > 0) reasons.push(`You both picked ${listOf(fit.shared.map(label))}`);
  if (fit.nearby.length > 0)
    reasons.push(`Brings ${listOf(fit.nearby.map(label))}, close to what you like`);
  if (typeof fit.distance === "number") {
    reasons.push(
      fit.distance < 2 ? "Lives very close to you" : `About ${Math.round(fit.distance)} km away`,
    );
  } else {
    reasons.push(`Also in ${other.city.trim()}`);
  }
  const slotLabels = fit.slots.map(
    (s) => TIME_SLOTS.find((t) => t.id === s)?.label.toLowerCase() ?? s,
  );
  reasons.push(`Free ${listOf(slotLabels)}`);
  return reasons;
}

function listOf(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/* ------------------------------------------------------------------ */
/* "Meet again?" feedback                                              */
/* ------------------------------------------------------------------ */

/** One person's private answer about another member after meeting. */
export interface MeetAgainVote {
  from: string;
  to: string;
  again: boolean;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Turns private votes into pair history. A pair is "bonded" only when both
 * said yes; a single "no" blocks the pair for good. Nobody ever learns how
 * someone else voted, only that they were (or were not) grouped again.
 */
export function historyFromVotes(votes: readonly MeetAgainVote[]): Map<string, PairHistory> {
  const yes = new Set<string>();
  const result = new Map<string, PairHistory>();
  for (const vote of votes) {
    const key = pairKey(vote.from, vote.to);
    if (!vote.again) {
      result.set(key, "blocked");
    } else if (yes.has(`${vote.to}>${vote.from}`) && result.get(key) !== "blocked") {
      result.set(key, "bonded");
    }
    if (vote.again) yes.add(`${vote.from}>${vote.to}`);
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Circles                                                             */
/* ------------------------------------------------------------------ */

export interface Person {
  id: string;
  answers: CircleAnswers;
}

export interface Circle {
  id: string;
  /** The interest the circle gathers around. */
  anchor: string;
  /** When everyone in the circle is free. */
  slot: TimeSlot;
  memberIds: string[];
  /** The member from a neighbouring interest, if any (the "wider horizons" seat). */
  explorerId?: string;
  /** Mean pair score, for comparing rounds. */
  quality: number;
}

export interface CircleOptions {
  /** Preferred circle size. */
  size?: number;
  /** Smallest circle worth forming. */
  min?: number;
  /** Seed for tie-breaking, so a round is reproducible. */
  seed?: string;
  votes?: readonly MeetAgainVote[];
  /**
   * Friends who sign up together (2 to 3 ids each). A crew is never split:
   * its members land in the same circle or wait together. Crew mates skip
   * the pair filters between themselves, because they already chose each other.
   */
  crews?: readonly (readonly string[])[];
}

/** A circle never grows past this, so it stays a conversation and not a crowd. */
export const MAX_CIRCLE = 6;

export interface CircleRound {
  circles: Circle[];
  /** People we could not place yet (too few compatible people nearby). */
  waiting: string[];
}

/**
 * Greedy circle building. People with the fewest compatible others go first
 * so they are not left out; each tries every (interest, time) pair it could
 * anchor on and keeps the strongest circle. Every member is compatible with
 * every other member, all share the anchor interest except at most one
 * explorer, and all are free at the chosen time.
 *
 * Quadratic in people; fine for a city's worth of sign-ups. A larger launch
 * would bucket by city first.
 */
export function formCircles(people: readonly Person[], options: CircleOptions = {}): CircleRound {
  const size = options.size ?? 4;
  const min = options.min ?? 3;
  const rng = createRng(options.seed ?? "circles");
  const history = historyFromVotes(options.votes ?? []);
  const byId = new Map(people.map((p) => [p.id, p]));
  const tiebreak = new Map(people.map((p) => [p.id, rng()]));

  const mates = new Map<string, string[]>();
  for (const crew of options.crews ?? []) {
    const present = crew.filter((id) => byId.has(id)).slice(0, 3);
    for (const id of present) {
      mates.set(
        id,
        present.filter((other) => other !== id),
      );
    }
  }
  const matesOf = (id: string): string[] => mates.get(id) ?? [];

  const fits = new Map<string, PairFit | null>();
  const fit = (a: string, b: string): PairFit | null => {
    const key = pairKey(a, b);
    if (!fits.has(key)) {
      const x = byId.get(a);
      const y = byId.get(b);
      let value = x && y ? pairFit(x.answers, y.answers, history.get(key)) : null;
      if (x && y && matesOf(a).includes(b)) {
        value = {
          score: (value?.score ?? 0) + 2,
          shared: x.answers.interests.filter((id) => y.answers.interests.includes(id)),
          nearby: [],
          slots: x.answers.slots.filter((slot) => y.answers.slots.includes(slot)),
          distance: value?.distance ?? "same-city",
        };
      }
      fits.set(key, value);
    }
    return fits.get(key) ?? null;
  };
  const freeAt = (id: string, slot: TimeSlot) =>
    byId.get(id)?.answers.slots.includes(slot) === true;

  const degree = new Map(
    people.map((p) => [p.id, people.filter((q) => q.id !== p.id && fit(p.id, q.id)).length]),
  );
  const order = [...people].sort(
    (a, b) =>
      (degree.get(a.id) ?? 0) - (degree.get(b.id) ?? 0) ||
      (tiebreak.get(a.id) ?? 0) - (tiebreak.get(b.id) ?? 0),
  );

  const open = new Set(people.map((p) => p.id));
  const circles: Circle[] = [];
  const waiting: string[] = [];

  for (const seed of order) {
    if (!open.has(seed.id)) continue;
    let best: Circle | null = null;

    for (const anchor of seed.answers.interests) {
      for (const slot of seed.answers.slots) {
        const members = [seed.id, ...matesOf(seed.id).filter((id) => open.has(id))];
        if (!members.every((id) => freeAt(id, slot))) continue;
        let explorerId: string | undefined;
        const pool = [...open].filter((id) => {
          if (members.includes(id)) return false;
          const person = byId.get(id);
          return (
            person !== undefined && person.answers.slots.includes(slot) && fit(seed.id, id) !== null
          );
        });

        while (members.length < size) {
          let pick: { id: string; unit: string[]; gain: number; explorer: boolean } | null = null;
          for (const id of pool) {
            if (members.includes(id)) continue;
            const person = byId.get(id);
            if (!person) continue;
            const core = person.answers.interests.includes(anchor);
            const explorer =
              !core && person.answers.interests.some((other) => neighbours(anchor, other));
            if (!core && !(explorer && explorerId === undefined && members.length >= 2)) continue;
            // A crew joins as one unit, so nobody's friend is left behind.
            const unit = [id, ...matesOf(id).filter((m) => open.has(m) && !members.includes(m))];
            if (unit.length > 1 && members.length + unit.length > MAX_CIRCLE) continue;
            if (!unit.every((m) => freeAt(m, slot))) continue;
            let gain = 0;
            let ok = true;
            for (const member of members) {
              for (const joining of unit) {
                const f = fit(member, joining);
                if (!f) {
                  ok = false;
                  break;
                }
                if (joining === id) gain += f.score;
              }
              if (!ok) break;
            }
            if (!ok) continue;
            gain = gain / members.length + (tiebreak.get(id) ?? 0) * 0.01;
            // A small nudge toward filling the explorer seat: wider horizons on purpose.
            if (explorer) gain += 0.25;
            if (!pick || gain > pick.gain) pick = { id, unit, gain, explorer };
          }
          if (!pick) break;
          members.push(...pick.unit);
          if (pick.explorer) explorerId = pick.id;
        }

        if (members.length < min) continue;
        // A circle of only your own crew would introduce nobody new.
        if (members.every((id) => id === seed.id || matesOf(seed.id).includes(id))) continue;
        const quality = meanPairScore(members, fit);
        const candidate: Circle = {
          id: `circle-${anchor}-${slot}-${seed.id}`,
          anchor,
          slot,
          memberIds: members,
          ...(explorerId ? { explorerId } : {}),
          quality,
        };
        if (
          !best ||
          candidate.memberIds.length > best.memberIds.length ||
          (candidate.memberIds.length === best.memberIds.length && quality > best.quality)
        ) {
          best = candidate;
        }
      }
    }

    if (best) {
      circles.push(best);
      for (const id of best.memberIds) open.delete(id);
    }
  }

  // Second pass: slot leftovers into an existing circle (up to 6) when they fit everyone.
  const maxSize = Math.max(size, MAX_CIRCLE);
  for (const person of order) {
    if (!open.has(person.id)) continue;
    const home = matesOf(person.id).some((id) => open.has(id))
      ? undefined
      : circles.find(
          (circle) =>
            circle.memberIds.length < maxSize &&
            person.answers.interests.includes(circle.anchor) &&
            person.answers.slots.includes(circle.slot) &&
            circle.memberIds.every((id) => fit(id, person.id) !== null),
        );
    if (home) {
      home.memberIds.push(person.id);
      home.quality = meanPairScore(home.memberIds, fit);
      open.delete(person.id);
    } else {
      waiting.push(person.id);
    }
  }

  return { circles, waiting };
}

function meanPairScore(ids: string[], fit: (a: string, b: string) => PairFit | null): number {
  let total = 0;
  let pairs = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      total += fit(ids[i] as string, ids[j] as string)?.score ?? 0;
      pairs++;
    }
  }
  return pairs === 0 ? 0 : total / pairs;
}
