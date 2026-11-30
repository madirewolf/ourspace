import type { ProfileDoc, WorldTemplateId } from "./types";

/** Every template a profile can choose, in picker order. */
export const WORLD_TEMPLATE_IDS: readonly WorldTemplateId[] = [
  "room",
  "river",
  "planet",
  "train",
  "treehouse",
  "market",
  "balloon",
  "dive",
  "book",
  "stars",
];

export function isWorldTemplateId(value: unknown): value is WorldTemplateId {
  return typeof value === "string" && (WORLD_TEMPLATE_IDS as readonly string[]).includes(value);
}

/** The template a profile shows as; unknown or missing falls back to the room. */
export function worldTemplateOf(
  profile: Pick<ProfileDoc, "world"> | null | undefined,
): WorldTemplateId {
  const id = profile?.world?.template;
  return isWorldTemplateId(id) ? id : "room";
}
