/**
 * What a circle does together before and around meeting: warm-up questions,
 * a shared photo wall, choosing a plan, small roles, and joining up with
 * another circle for one outing.
 *
 * House rules these functions encode:
 * - Everything happens in the group. There is no one-to-one channel, and a
 *   circle is never fewer than three people.
 * - Reciprocity: you see what others shared only after you share too.
 * - Slow steps: an easy question first, then photos, then the plan.
 * - No streaks, scores or countdowns. Nothing here rewards time in the app.
 *
 * Pure and deterministic like the rest of core.
 */

import { createRng, type Rng } from "./prng";
import {
  INTERESTS,
  MAX_CIRCLE,
  TIME_SLOTS,
  agesCompatible,
  closeEnough,
  getInterest,
  type Circle,
  type CircleAnswers,
  type Person,
} from "./matching";

function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

/* ------------------------------------------------------------------ */
/* Warm-up questions                                                   */
/* ------------------------------------------------------------------ */

export interface WarmupQuestion {
  id: string;
  text: string;
  /** Example answers, used for practice neighbours and as gentle placeholders. */
  samples: readonly string[];
}

/** Light, specific, easy to answer in one line. Nothing about looks, work status or romance. */
export const WARMUP_QUESTIONS: readonly WarmupQuestion[] = [
  {
    id: "small-joy",
    text: "What's a small thing that made your week better?",
    samples: [
      "Found a bakery that sells day-old croissants for a dollar",
      "My basil plant finally stopped sulking",
      "A stranger complimented my terrible bike",
      "Finished a puzzle I started in March",
      "Rain on the window while I had nowhere to be",
    ],
  },
  {
    id: "teach",
    text: "What could you teach the rest of us in ten minutes?",
    samples: [
      "How to fold a dumpling that stays shut",
      "Three chords that cover half of all songs",
      "How to whistle really loudly",
      "How to pick a ripe mango",
      "Juggling, badly but confidently",
    ],
  },
  {
    id: "rabbit-hole",
    text: "What's the last thing you got way too into?",
    samples: [
      "Sourdough. I named the starter.",
      "Maps of old tram lines",
      "A 90-hour farming game",
      "Fixing a film camera from a flea market",
      "Learning every bird call in my street",
    ],
  },
  {
    id: "perfect-saturday",
    text: "Describe a perfect slow Saturday in one line.",
    samples: [
      "Market, long lunch, nap, then a movie I've seen ten times",
      "Bike somewhere with water, swim, eat fries",
      "Coffee, sketchbook, nobody texting me",
      "Cook something that takes four hours for people I like",
      "Thrift shops until my arms give up",
    ],
  },
  {
    id: "always-wanted",
    text: "What have you always wanted to try but never had people to do it with?",
    samples: [
      "Karaoke, sober, in the afternoon",
      "A pottery wheel",
      "Camping somewhere properly dark",
      "A big board game that needs six players",
      "Dancing lessons where everyone is bad",
    ],
  },
  {
    id: "comfort",
    text: "What's your comfort food, show or song?",
    samples: [
      "Instant noodles with an egg and too much chili",
      "The same cooking show, any episode",
      "One song I've played since I was fourteen",
      "Toast. Just very good toast.",
      "Cartoons from when I was a kid",
    ],
  },
];

/** The question a circle gets this round. Same circle and round, same question. */
export function warmupQuestionFor(circleId: string, round: number): WarmupQuestion {
  const rng = createRng(`warmup:${circleId}:${round}`);
  return WARMUP_QUESTIONS[Math.floor(rng() * WARMUP_QUESTIONS.length)] as WarmupQuestion;
}

/** A made-up neighbour's answer, stable per person. */
export function sampleWarmupAnswer(question: WarmupQuestion, personId: string): string {
  const rng = createRng(`warmup-answer:${question.id}:${personId}`);
  return question.samples[Math.floor(rng() * question.samples.length)] as string;
}

/**
 * Reciprocity: answers stay sealed until the viewer has answered. This keeps
 * people from lurking and makes opening up feel mutual.
 */
export function visibleAnswers(
  answers: Readonly<Record<string, string>>,
  viewerId: string,
): Record<string, string> {
  const mine = answers[viewerId]?.trim();
  if (!mine) return {};
  return { ...answers };
}

export interface GuessCard {
  /** Position on the table, not tied to the writer. */
  slot: number;
  text: string;
  writerId: string;
}

/**
 * "Who said that?": everyone else's answers shuffled without names. The
 * circle guesses the writer, then names are shown. A reason to actually read
 * each other, with nothing to win.
 */
export function guessCards(
  answers: Readonly<Record<string, string>>,
  viewerId: string,
  seed: string,
): GuessCard[] {
  const others = Object.entries(visibleAnswers(answers, viewerId)).filter(
    ([id, text]) => id !== viewerId && text.trim() !== "",
  );
  return shuffle(createRng(`guess:${seed}`), others).map(([writerId, text], slot) => ({
    slot,
    text,
    writerId,
  }));
}

/* ------------------------------------------------------------------ */
/* Photo wall                                                          */
/* ------------------------------------------------------------------ */

export interface PhotoPrompt {
  id: string;
  text: string;
}

/** Prompts point the camera at your life, not your face. */
export const PHOTO_PROMPTS: readonly PhotoPrompt[] = [
  { id: "made", text: "Something you made" },
  { id: "place", text: "A place you love" },
  { id: "doing", text: "You doing your thing" },
  { id: "desk", text: "Where the magic happens (desk, kitchen, shed)" },
  { id: "treasure", text: "An object with a story" },
];

/** Each person may pin this many photos to a circle's wall. */
export const MAX_WALL_PHOTOS = 3;

/* ------------------------------------------------------------------ */
/* Warm-up stages                                                      */
/* ------------------------------------------------------------------ */

export type WarmupStage = "question" | "photos" | "plan" | "ready";

/**
 * Slow steps. The wall opens once you've answered the question, the plan once
 * you've pinned a photo (or chose to skip), and the circle is ready to meet
 * when more than half voted for the same plan.
 */
export function warmupStage(state: {
  answered: boolean;
  photosDone: boolean;
  planChosen: boolean;
}): WarmupStage {
  if (!state.answered) return "question";
  if (!state.photosDone) return "photos";
  if (!state.planChosen) return "plan";
  return "ready";
}

/* ------------------------------------------------------------------ */
/* Common ground                                                       */
/* ------------------------------------------------------------------ */

/** Things the circle has in common, most widely shared first. */
export function commonGround(members: readonly CircleAnswers[]): string[] {
  const lines: string[] = [];
  const n = members.length;
  if (n < 2) return lines;
  const counts = new Map<string, number>();
  for (const member of members) {
    for (const id of member.interests) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const ranked = [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 4);
  for (const [id, count] of ranked) {
    const label = getInterest(id)?.label.toLowerCase() ?? id;
    lines.push(count === n ? `All of you picked ${label}` : `${count} of you picked ${label}`);
  }
  for (const slot of TIME_SLOTS) {
    if (members.every((m) => m.slots.includes(slot.id))) {
      lines.push(`Everyone is free ${slot.label.toLowerCase()}`);
    }
  }
  if (members.every((m) => m.energy === members[0]?.energy)) {
    const energy = members[0]?.energy;
    lines.push(
      energy === "calm"
        ? "You all like it quiet and cozy"
        : energy === "lively"
          ? "You all like it loud and lively"
          : "You all like a middle pace",
    );
  }
  return lines;
}

/* ------------------------------------------------------------------ */
/* Choosing the plan together                                          */
/* ------------------------------------------------------------------ */

export interface PlanOption {
  id: string;
  emoji: string;
  text: string;
}

/** Three first-meetup ideas: the anchor's own, plus two from neighbouring interests. */
export function planOptions(circle: Pick<Circle, "id" | "anchor">): PlanOption[] {
  const anchor = getInterest(circle.anchor);
  if (!anchor) return [];
  const rng = createRng(`plan:${circle.id}`);
  const family = shuffle(
    rng,
    INTERESTS.filter((i) => i.family === anchor.family && i.id !== anchor.id),
  );
  const rest = shuffle(
    rng,
    INTERESTS.filter((i) => i.family !== anchor.family),
  );
  return [anchor, ...family, ...rest]
    .slice(0, 3)
    .map((i) => ({ id: i.id, emoji: i.emoji, text: i.activity }));
}

export interface PlanTally {
  counts: Record<string, number>;
  /** Set once more than half the circle agrees. */
  winner?: string;
}

export function tallyPlan(votes: Readonly<Record<string, string>>, memberCount: number): PlanTally {
  const counts: Record<string, number> = {};
  for (const option of Object.values(votes)) counts[option] = (counts[option] ?? 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return top && top[1] > memberCount / 2 ? { counts, winner: top[0] } : { counts };
}

/** A practice neighbour's plan vote. Most lean toward the circle's own interest. */
export function samplePlanVote(options: readonly PlanOption[], personId: string): string {
  const rng = createRng(`plan-vote:${personId}`);
  const roll = rng();
  const index = roll < 0.6 ? 0 : roll < 0.85 ? 1 : 2;
  return (options[Math.min(index, options.length - 1)] as PlanOption).id;
}

/* ------------------------------------------------------------------ */
/* Small roles                                                         */
/* ------------------------------------------------------------------ */

export interface MeetupRole {
  id: string;
  emoji: string;
  text: string;
}

/** Tiny jobs so nobody arrives empty-handed or unsure what to do. */
export const MEETUP_ROLES: readonly MeetupRole[] = [
  { id: "spot", emoji: "📍", text: "Picks the spot" },
  { id: "snack", emoji: "🍊", text: "Brings a snack to share" },
  { id: "question", emoji: "💬", text: "Brings one good question" },
  { id: "photo", emoji: "📸", text: "Takes the group photo" },
  { id: "playlist", emoji: "🎧", text: "Makes a five-song playlist" },
  { id: "nudge", emoji: "⏰", text: "Sends the day-before reminder" },
];

/** One role each, dealt fairly and reproducibly. */
export function assignRoles(
  memberIds: readonly string[],
  seed: string,
): Record<string, MeetupRole> {
  const roles = shuffle(createRng(`roles:${seed}`), MEETUP_ROLES);
  const result: Record<string, MeetupRole> = {};
  [...memberIds].sort().forEach((id, index) => {
    result[id] = roles[index % roles.length] as MeetupRole;
  });
  return result;
}

/* ------------------------------------------------------------------ */
/* Circles meeting circles                                             */
/* ------------------------------------------------------------------ */

export interface Mixer {
  circleIds: [string, string];
  slot: Circle["slot"];
  /** The interest the joint outing leans on. */
  anchor: string;
  headcount: number;
}

/** Two circles together should still fit around a couple of tables. */
export const MAX_MIXER = MAX_CIRCLE * 2;

/**
 * Pairs circles for one shared outing. Both must be free at the same time
 * (the same or a neighbouring interest is preferred), and every person must be
 * age-compatible with and near every person in the other circle. Each circle
 * gets at most one mixer per round. A mixer only happens if both circles say yes.
 */
export function suggestMixers(circles: readonly Circle[], people: readonly Person[]): Mixer[] {
  const byId = new Map(people.map((p) => [p.id, p.answers]));
  const family = (id: string) => getInterest(id)?.family;
  const candidates: { a: Circle; b: Circle; score: number }[] = [];

  for (let i = 0; i < circles.length; i++) {
    for (let j = i + 1; j < circles.length; j++) {
      const a = circles[i] as Circle;
      const b = circles[j] as Circle;
      if (a.slot !== b.slot) continue;
      if (a.memberIds.length + b.memberIds.length > MAX_MIXER) continue;
      const same = a.anchor === b.anchor;
      const kin = !same && family(a.anchor) === family(b.anchor);
      let ok = true;
      let shared = 0;
      for (const x of a.memberIds) {
        for (const y of b.memberIds) {
          const p = byId.get(x);
          const q = byId.get(y);
          if (!p || !q || !agesCompatible(p.ageBand, q.ageBand) || closeEnough(p, q) === null) {
            ok = false;
            break;
          }
          shared += p.interests.filter((id) => q.interests.includes(id)).length;
        }
        if (!ok) break;
      }
      if (!ok) continue;
      const pairs = a.memberIds.length * b.memberIds.length;
      // Any two circles may mix (a cooking circle meeting a film circle widens
      // horizons), but the same or a neighbouring interest is preferred.
      candidates.push({ a, b, score: shared / pairs + (same ? 0.5 : kin ? 0.25 : 0) });
    }
  }

  candidates.sort((x, y) => y.score - x.score || x.a.id.localeCompare(y.a.id));
  const taken = new Set<string>();
  const mixers: Mixer[] = [];
  for (const { a, b } of candidates) {
    if (taken.has(a.id) || taken.has(b.id)) continue;
    taken.add(a.id);
    taken.add(b.id);
    mixers.push({
      circleIds: [a.id, b.id],
      slot: a.slot,
      anchor: a.anchor,
      headcount: a.memberIds.length + b.memberIds.length,
    });
  }
  return mixers;
}
