/**
 * Reels: short videos a viewer picks by topic. There is no "for you" feed and
 * no ranking: a viewer chooses a topic tab and sees that topic's newest reels,
 * a few at a time, with a stopping point between batches.
 *
 * The topic ids here must match the check constraint on public.reels
 * (supabase/migrations/20261130000000_reels.sql).
 */

export interface ReelTopic {
  id: string;
  label: string;
  emoji: string;
  blurb: string;
}

export const REEL_TOPICS: readonly ReelTopic[] = [
  { id: "cooking", label: "Cooking", emoji: "🍳", blurb: "recipes, techniques, kitchen tricks" },
  { id: "art", label: "Art", emoji: "🎨", blurb: "drawing, painting, process videos" },
  { id: "music", label: "Music", emoji: "🎧", blurb: "playing, producing, theory" },
  { id: "making", label: "Making", emoji: "🧵", blurb: "crafts, sewing, woodwork, DIY" },
  { id: "movement", label: "Movement", emoji: "🤸", blurb: "dance, sport, stretching" },
  { id: "nature", label: "Nature", emoji: "🌿", blurb: "plants, animals, the outdoors" },
  { id: "science", label: "Science", emoji: "🔭", blurb: "how things work, experiments" },
  { id: "languages", label: "Languages", emoji: "🗣️", blurb: "words, phrases, culture" },
  { id: "fixing", label: "Fixing", emoji: "🔧", blurb: "repair, mending, maintenance" },
  { id: "film", label: "Film & photo", emoji: "🎞️", blurb: "shooting, editing, light" },
];

export function reelTopic(id: string | undefined): ReelTopic | undefined {
  return REEL_TOPICS.find((topic) => topic.id === id);
}

export const REEL_LIMITS = {
  /** Seconds. Short enough to stay a "reel", long enough to teach one thing. */
  maxSeconds: 180,
  /** Bytes. Supabase's free plan caps a single upload at 50 MB. */
  maxBytes: 50 * 1024 * 1024,
  titleMax: 80,
  noteMax: 300,
  /** Reels shown before a stopping point. */
  batchSize: 8,
  types: ["video/mp4", "video/webm", "video/quicktime"] as readonly string[],
} as const;

export interface ReelDraft {
  topic: string;
  title: string;
  note: string;
  fileType: string;
  fileBytes: number;
  /** From the video's metadata; NaN or undefined when it could not be read. */
  durationSeconds: number | undefined;
}

/** Everything wrong with a draft, in plain words. Empty when it can be shared. */
export function reelDraftProblems(draft: ReelDraft): string[] {
  const problems: string[] = [];
  if (!reelTopic(draft.topic)) problems.push("Pick a topic.");
  const title = draft.title.trim();
  if (!title) problems.push("Give it a title.");
  if (title.length > REEL_LIMITS.titleMax) {
    problems.push(`Keep the title under ${REEL_LIMITS.titleMax} characters.`);
  }
  if (draft.note.trim().length > REEL_LIMITS.noteMax) {
    problems.push(`Keep the note under ${REEL_LIMITS.noteMax} characters.`);
  }
  if (!REEL_LIMITS.types.includes(draft.fileType)) {
    problems.push("Use an MP4, WebM or MOV video.");
  }
  if (draft.fileBytes > REEL_LIMITS.maxBytes) problems.push("Keep the video under 50 MB.");
  const seconds = draft.durationSeconds;
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    problems.push("This video couldn't be read. Try another file.");
  } else if (seconds > REEL_LIMITS.maxSeconds + 0.5) {
    problems.push("Keep it to 3 minutes or less.");
  }
  return problems;
}

/** "1:05" style length label. */
export function formatReelLength(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * The 11-character video id from a YouTube link (watch, youtu.be, shorts,
 * embed or live), or null when the text is not one.
 */
export function parseYouTubeId(input: string): string | null {
  const text = input.trim();
  const match =
    /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(
      text,
    );
  return match?.[1] ?? null;
}

export interface ReelLinkDraft {
  topic: string;
  title: string;
  note: string;
  credit: string;
  link: string;
}

/** Everything wrong with a link draft, in plain words. */
export function reelLinkProblems(draft: ReelLinkDraft): string[] {
  const problems: string[] = [];
  if (!parseYouTubeId(draft.link)) problems.push("Paste a YouTube link.");
  if (!reelTopic(draft.topic)) problems.push("Pick a topic.");
  const title = draft.title.trim();
  if (!title) problems.push("Give it a title.");
  if (title.length > REEL_LIMITS.titleMax) {
    problems.push(`Keep the title under ${REEL_LIMITS.titleMax} characters.`);
  }
  if (draft.note.trim().length > REEL_LIMITS.noteMax) {
    problems.push(`Keep the note under ${REEL_LIMITS.noteMax} characters.`);
  }
  if (draft.credit.trim().length > REEL_LIMITS.titleMax) {
    problems.push(`Keep the creator's name under ${REEL_LIMITS.titleMax} characters.`);
  }
  return problems;
}
