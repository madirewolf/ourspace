// Pure, deterministic core: document types, archetype logic, seeded PRNG,
// color utilities. No three.js, no DOM, no Math.random, no clocks
// (enforced by ESLint).

export { clamp, lerp, smoothstep } from "./math";
export { createRng, randRange, randInt, pick, type Rng } from "./prng";
export {
  hexToRgb,
  rgbToHex,
  rgbToHsl,
  hslToRgb,
  shiftHue,
  shade,
  mixRgb,
  readableAccent,
  neonAccent,
  type Rgb,
} from "./color";
export { CRAFTS, modulesForCrafts, type Craft } from "./archetypes";
export { WORLD_TEMPLATE_IDS, isWorldTemplateId, worldTemplateOf } from "./worlds";
export type {
  AvatarDoc,
  ProfileDoc,
  WorldDoc,
  WorldTemplateId,
  ModuleDoc,
  ModuleKind,
  PhotosModule,
  MusicModule,
  MoodboardModule,
  TextModule,
  PhotoItem,
  TrackItem,
  MoodItem,
} from "./types";
export {
  INTERESTS,
  TIME_SLOTS,
  ENERGIES,
  SEEKING,
  AGE_BANDS,
  REACHES,
  MIN_INTERESTS,
  MAX_INTERESTS,
  getInterest,
  roughenPoint,
  answersComplete,
  distanceKm,
  agesCompatible,
  closeEnough,
  pairFit,
  explainFit,
  historyFromVotes,
  formCircles,
  type Interest,
  type InterestFamily,
  type TimeSlot,
  type Energy,
  type Seeking,
  type AgeBand,
  type Reach,
  type RoughPoint,
  type CircleAnswers,
  type PairFit,
  type PairHistory,
  type MeetAgainVote,
  type Person,
  type Circle,
  type CircleOptions,
  type CircleRound,
} from "./matching";
export { sampleNeighbours, type SamplePerson } from "./matchingSamples";
export {
  REEL_TOPICS,
  REEL_LIMITS,
  reelTopic,
  reelDraftProblems,
  formatReelLength,
  parseYouTubeId,
  reelLinkProblems,
  type ReelTopic,
  type ReelDraft,
  type ReelLinkDraft,
} from "./reels";
