/**
 * The document model. Avatars and profiles are parameters, not meshes
 * (CLAUDE.md principle 3): compact JSON rendered deterministically on the
 * client. These shapes are what a backend will eventually store verbatim.
 */

export interface AvatarDoc {
  version: 1;
  /** Hex colors. */
  skin: string;
  hairColor: string;
  eyeColor: string;
  top: string;
  bottom: string;
  shoes: string;
  /** Ids from the avatar catalog (packages/avatar). */
  hairStyle: string;
  accessory: string;
  /**
   * Everything below is optional so documents saved before it existed still
   * load and render exactly as their owner left them. Ids come from the
   * avatar catalog; an unknown or missing id falls back to the default.
   */
  /** Body shape. */
  build?: string;
  /** Hex color for accessories, hair ties and jumper patterns. */
  accent?: string;
  mouth?: string;
  eyeStyle?: string;
  cheeks?: string;
  facialHair?: string;
  /** What is worn on top: jumper, tee, hoodie, overalls, dress. */
  outfit?: string;
  /** Something carried in the hand: a brush, a camera, a balloon. */
  held?: string;
  /** Decoration on the jumper. */
  pattern?: string;
}

export type ModuleKind = "photos" | "music" | "moodboard" | "text";

export interface PhotoItem {
  id: string;
  /** Data URL or (later) storage URL. */
  src: string;
  caption?: string;
}

export interface TrackItem {
  id: string;
  title: string;
  /** Object/data URL when a file is attached this session; may be absent. */
  src?: string;
}

export type MoodItem =
  | { id: string; kind: "color"; value: string }
  | { id: string; kind: "image"; src: string }
  | { id: string; kind: "note"; text: string };

interface ModuleBase {
  id: string;
  kind: ModuleKind;
  title: string;
}

export interface PhotosModule extends ModuleBase {
  kind: "photos";
  items: PhotoItem[];
}

export interface MusicModule extends ModuleBase {
  kind: "music";
  tracks: TrackItem[];
  /** The MySpace move: this track plays on the profile page. */
  favoriteTrackId?: string;
}

export interface MoodboardModule extends ModuleBase {
  kind: "moodboard";
  items: MoodItem[];
}

export interface TextModule extends ModuleBase {
  kind: "text";
  body: string;
}

export type ModuleDoc = PhotosModule | MusicModule | MoodboardModule | TextModule;

export interface ProfileDoc {
  version: 1;
  name: string;
  username: string;
  about: string;
  avatar: AvatarDoc;
  /** Craft ids chosen in onboarding (see archetypes.ts). */
  crafts: string[];
  modules: ModuleDoc[];
  /** Which world the profile is shown as. Missing means the room. */
  world?: WorldDoc;
}

/**
 * Profile worlds ("templates"): the same profile content staged as a room, a
 * river trip, a planet, and more later. The id picks the template; settings
 * are that template's own knobs. A future hand-built page fits here as a
 * template whose settings hold the person's own layout.
 */
export type WorldTemplateId =
  | "room"
  | "river"
  | "planet"
  | "train"
  | "treehouse"
  | "market"
  | "balloon"
  | "dive"
  | "book"
  | "stars";

export interface WorldDoc {
  template: WorldTemplateId;
  /** Template-specific options, kept small and JSON-safe. */
  settings?: Record<string, string | number | boolean>;
}
