/**
 * Watch: the general video tab. It only ever draws on things the viewer
 * chose out loud: topics they picked, people they follow, and videos they
 * saved. It never looks at how long anyone watched, paused or lingered, and
 * every pick can say why it is there.
 */

export interface WatchCandidate {
  id: string;
  topic: string;
  /** The ourspace maker who shared it, or "" for a starter pick. */
  username: string;
  /** The outside creator credited on a video shared by link, or "". */
  credit: string;
  createdAt: string;
}

export interface WatchChoices {
  /** Topic ids the viewer keeps as tabs. */
  topics: readonly string[];
  /** Usernames the viewer follows. */
  follows: readonly string[];
  /** Videos the viewer saved. */
  saved: readonly Pick<WatchCandidate, "id" | "username" | "credit">[];
}

export type WatchReason =
  | { kind: "follow"; username: string }
  | { kind: "topic"; topic: string }
  | { kind: "savedMaker"; maker: string };

export interface WatchPick {
  id: string;
  reasons: WatchReason[];
}

export const ROUND_SIZES = [3, 5, 8, 12] as const;
export const DEFAULT_ROUND_SIZE = 5;

const WEIGHT = { follow: 3, savedMaker: 2, topic: 2 } as const;

/** One name for whoever made a video, whether they are on ourspace or not. */
export function makerKey(video: Pick<WatchCandidate, "username" | "credit">): string {
  if (video.username) return `@${video.username.toLowerCase()}`;
  const credit = video.credit.trim().toLowerCase();
  return credit ? `by:${credit}` : "";
}

export function hasWatchChoices(choices: WatchChoices): boolean {
  return choices.topics.length + choices.follows.length + choices.saved.length > 0;
}

/**
 * Orders candidates for the Watch tab. A video appears only if at least one
 * of the viewer's own choices points at it. More reasons rank higher; ties go
 * to the newest. Videos already saved are left out (they live under Saved).
 */
export function rankForWatch(
  candidates: readonly WatchCandidate[],
  choices: WatchChoices,
): WatchPick[] {
  const topics = new Set(choices.topics);
  const follows = new Set(choices.follows.map((name) => name.toLowerCase()));
  const savedIds = new Set(choices.saved.map((video) => video.id));
  const savedMakers = new Set(choices.saved.map(makerKey).filter(Boolean));

  const scored: { pick: WatchPick; score: number; createdAt: string }[] = [];
  const seen = new Set<string>();
  for (const video of candidates) {
    if (seen.has(video.id) || savedIds.has(video.id)) continue;
    seen.add(video.id);
    const reasons: WatchReason[] = [];
    let score = 0;
    if (video.username && follows.has(video.username.toLowerCase())) {
      reasons.push({ kind: "follow", username: video.username });
      score += WEIGHT.follow;
    }
    if (topics.has(video.topic)) {
      reasons.push({ kind: "topic", topic: video.topic });
      score += WEIGHT.topic;
    }
    const maker = makerKey(video);
    if (maker && savedMakers.has(maker)) {
      reasons.push({ kind: "savedMaker", maker: video.username || video.credit });
      score += WEIGHT.savedMaker;
    }
    if (score > 0)
      scored.push({ pick: { id: video.id, reasons }, score, createdAt: video.createdAt });
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0) ||
      (a.pick.id < b.pick.id ? -1 : 1),
  );
  return scored.map((entry) => entry.pick);
}
