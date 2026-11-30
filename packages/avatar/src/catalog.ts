import { pick, type AvatarDoc, type Rng } from "@ourspace/core";

/**
 * Everything an avatar can be. Ids are stable forever — an AvatarDoc written
 * today must render the same after any catalog addition (append, never
 * renumber or repurpose).
 */

export interface CatalogEntry {
  id: string;
  label: string;
}

export const SKIN_TONES: readonly string[] = [
  "#f9e0c7",
  "#f6d7b0",
  "#eec1a3",
  "#d9a066",
  "#b07b4f",
  "#8c5a33",
  "#5d3a1f",
  "#b8e0c9", // mint — creators get to be mint
  "#cbb3e6", // lavender
];

export const HAIR_COLORS: readonly string[] = [
  "#241f1c",
  "#4a342a",
  "#8a5a2e",
  "#c98a3d",
  "#e8d8a0",
  "#b8443a",
  "#d96fa8",
  "#5a7fd6",
  "#57a773",
  "#c9c9d4",
];

export const EYE_COLORS: readonly string[] = [
  "#2b2420",
  "#4a342a",
  "#3d6b4f",
  "#3a5f8a",
  "#7a4a8a",
  "#a83a3a",
];

export const OUTFIT_COLORS: readonly string[] = [
  "#f2ede4",
  "#26221c",
  "#b5443a",
  "#d98e32",
  "#e8c84a",
  "#57a773",
  "#3d6b4f",
  "#5a7fd6",
  "#3a4a6b",
  "#8a6fc0",
  "#d96fa8",
  "#8c6a4f",
];

export const HAIR_STYLES: readonly CatalogEntry[] = [
  { id: "none", label: "Bald" },
  { id: "buzz", label: "Buzz" },
  { id: "bowl", label: "Bowl" },
  { id: "spiky", label: "Spiky" },
  { id: "ponytail", label: "Ponytail" },
  { id: "buns", label: "Buns" },
  { id: "afro", label: "Afro" },
  { id: "long", label: "Long" },
  { id: "bob", label: "Bob" },
  { id: "curls", label: "Curls" },
  { id: "mohawk", label: "Mohawk" },
  { id: "braids", label: "Braids" },
  { id: "topknot", label: "Top knot" },
  { id: "locs", label: "Locs" },
  { id: "swoop", label: "Swoop" },
  { id: "pigtails", label: "Pigtails" },
];

export const ACCESSORIES: readonly CatalogEntry[] = [
  { id: "none", label: "None" },
  { id: "glasses", label: "Glasses" },
  { id: "shades", label: "Shades" },
  { id: "beret", label: "Beret" },
  { id: "headphones", label: "Headphones" },
  { id: "beanie", label: "Beanie" },
  { id: "cap", label: "Cap" },
  { id: "headscarf", label: "Headscarf" },
  { id: "scarf", label: "Scarf" },
  { id: "flower", label: "Flower" },
  { id: "bow", label: "Bow" },
  { id: "hoops", label: "Hoops" },
  { id: "cat-ears", label: "Cat ears" },
  { id: "halo", label: "Halo" },
];

/*
 * The lists below describe optional AvatarDoc fields. The first entry of each
 * is what an avatar saved without that field looks like.
 */

export const BUILDS: readonly CatalogEntry[] = [
  { id: "classic", label: "Classic" },
  { id: "round", label: "Round" },
  { id: "slim", label: "Slim" },
  { id: "broad", label: "Broad" },
  { id: "small", label: "Small" },
  { id: "tall", label: "Tall" },
];

export const MOUTHS: readonly CatalogEntry[] = [
  { id: "smile", label: "Smile" },
  { id: "grin", label: "Grin" },
  { id: "flat", label: "Level" },
  { id: "smirk", label: "Smirk" },
  { id: "o", label: "Oh" },
  { id: "pout", label: "Pout" },
  { id: "cat", label: "Cat" },
];

export const EYE_STYLES: readonly CatalogEntry[] = [
  { id: "round", label: "Round" },
  { id: "dot", label: "Beads" },
  { id: "wide", label: "Wide" },
  { id: "sleepy", label: "Sleepy" },
  { id: "sparkle", label: "Sparkle" },
  { id: "lash", label: "Lashes" },
];

export const CHEEKS: readonly CatalogEntry[] = [
  { id: "blush", label: "Blush" },
  { id: "freckles", label: "Freckles" },
  { id: "none", label: "Bare" },
];

export const FACIAL_HAIR: readonly CatalogEntry[] = [
  { id: "none", label: "None" },
  { id: "mustache", label: "Mustache" },
  { id: "goatee", label: "Goatee" },
  { id: "beard", label: "Beard" },
];

export const OUTFITS: readonly CatalogEntry[] = [
  { id: "jumper", label: "Jumper" },
  { id: "tee", label: "Tee" },
  { id: "hoodie", label: "Hoodie" },
  { id: "overalls", label: "Overalls" },
  { id: "dress", label: "Dress" },
];

export const HELD: readonly CatalogEntry[] = [
  { id: "none", label: "Nothing" },
  { id: "brush", label: "Brush" },
  { id: "pencil", label: "Pencil" },
  { id: "camera", label: "Camera" },
  { id: "mic", label: "Mic" },
  { id: "book", label: "Book" },
  { id: "mug", label: "Mug" },
  { id: "flower", label: "Flower" },
  { id: "balloon", label: "Balloon" },
];

export const PATTERNS: readonly CatalogEntry[] = [
  { id: "buttons", label: "Buttons" },
  { id: "plain", label: "Plain" },
  { id: "stripes", label: "Stripes" },
  { id: "dots", label: "Dots" },
  { id: "heart", label: "Heart" },
  { id: "star", label: "Star" },
  { id: "pocket", label: "Pocket" },
];

export const ACCENT_COLORS: readonly string[] = [
  "#ff5c8a",
  "#ff8a5c",
  "#ffd36e",
  "#7fd6b8",
  "#5a7fd6",
  "#b79cf5",
  "#fff8ef",
  "#26221c",
];

export const DEFAULT_AVATAR: AvatarDoc = {
  version: 1,
  skin: "#eec1a3",
  hairColor: "#4a342a",
  eyeColor: "#2b2420",
  top: "#57a773",
  bottom: "#3a4a6b",
  shoes: "#26221c",
  hairStyle: "bowl",
  accessory: "none",
};

/** A deterministic avatar from a seeded PRNG (e.g. seeded by username). */
export function randomAvatar(rng: Rng): AvatarDoc {
  return {
    version: 1,
    skin: pick(rng, SKIN_TONES),
    hairColor: pick(rng, HAIR_COLORS),
    eyeColor: pick(rng, EYE_COLORS),
    top: pick(rng, OUTFIT_COLORS),
    bottom: pick(rng, OUTFIT_COLORS),
    shoes: pick(rng, OUTFIT_COLORS),
    hairStyle: pick(rng, HAIR_STYLES).id,
    // A third of people wear nothing extra, so the extras stay special.
    accessory: rng() < 0.34 ? "none" : pick(rng, ACCESSORIES).id,
    build: pick(rng, BUILDS).id,
    accent: pick(rng, ACCENT_COLORS),
    mouth: pick(rng, MOUTHS).id,
    eyeStyle: pick(rng, EYE_STYLES).id,
    cheeks: pick(rng, CHEEKS).id,
    // Most faces are bare, so facial hair is the rarer roll.
    facialHair: rng() < 0.14 ? pick(rng, FACIAL_HAIR).id : "none",
    pattern: pick(rng, PATTERNS).id,
    outfit: pick(rng, OUTFITS).id,
    held: rng() < 0.45 ? "none" : pick(rng, HELD).id,
  };
}
