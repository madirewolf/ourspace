import { createRng, type ProfileDoc } from "@ourspace/core";
import { randomAvatar } from "@ourspace/avatar";
import { planetArt } from "../art/cosmosArt";

/**
 * The owner's own page, drawn from their site limiliminal.com: a universe
 * you fly through, where every planet is a discipline and every moon is a
 * project. Everything here is plain ProfileDoc data (works, pinned colors,
 * words), so the look travels with the document into any future profile
 * world (room, river, planet). The palette comes from the planet works and
 * the pinned teal, sun and nebula swatches through the usual art palette.
 */
export function limiliminalProfile(): ProfileDoc {
  const id = (key: string) => `lim-${key}`;
  return {
    version: 1,
    name: "Mohammad Abu Daqer",
    username: "limiliminal",
    about:
      "Computer engineer. I build universes you fly through instead of scroll: a planet for every discipline, a moon for every project, a hand-written shader on each one. Come in with sound on (:",
    avatar: {
      ...randomAvatar(createRng("ourspace:avatar:v1:limiliminal")),
      top: "#3a4a6b",
      bottom: "#26221c",
      accent: "#d98e32",
      outfit: "hoodie",
      pattern: "star",
      accessory: "headphones",
      held: "none",
      eyeStyle: "sparkle",
    },
    crafts: ["visual", "music", "maker"],
    modules: [
      {
        id: id("graphics"),
        kind: "photos",
        title: "Planet Graphics",
        items: [
          {
            id: id("universe"),
            src: planetArt("this-universe", "nebula"),
            caption:
              "This Universe: a portfolio you fly through. Two universes and a GLSL shader per planet; the warp between them rides the compositor thread while the shaders compile.",
          },
          {
            id: id("pinball"),
            src: planetArt("pinball", "lava"),
            caption:
              "DE1-SoC Pinball Engine: physics and renderer from scratch in C, on an FPGA board's ARM core, driving VGA in real time.",
          },
          {
            id: id("pixelmon"),
            src: planetArt("pixelmon", "gas"),
            caption:
              "Pixelmon Dream Generator: a DCGAN that dreams up creatures that never existed.",
          },
          {
            id: id("websites"),
            src: planetArt("websites", "ringed"),
            caption:
              "Websites: a rave collective's countdown, a supplement store told by scrolling, a made-up artist's gallery.",
          },
        ],
      },
      {
        id: id("instrument"),
        kind: "music",
        title: "Signals from the rift",
        tracks: [
          { id: id("track-warp"), title: "Warp between universes (Web Audio instrument)" },
          { id: id("track-orbit"), title: "Low orbit hum" },
        ],
        favoriteTrackId: id("track-warp"),
      },
      {
        id: id("controls"),
        kind: "photos",
        title: "Planet Controls & Perception",
        items: [
          {
            id: id("helicopter"),
            src: planetArt("helicopter", "ocean"),
            caption:
              "Autonomous Helicopter: an online path replanner for an autonomous Bell-412, Dubins arcs stitched into quintic splines. Cruise, replan, land.",
          },
          {
            id: id("lark"),
            src: planetArt("lark", "ice"),
            caption:
              "LARK: vision, inertia and lidar fused into a GPS signal, so a drone's firmware never knows GPS is gone.",
          },
          {
            id: id("finalfusion"),
            src: planetArt("finalfusion", "hole"),
            caption:
              "FinalFusion: radar, satellite, ship and weather streams fused into answers that explain themselves.",
          },
        ],
      },
      {
        id: id("mood"),
        kind: "moodboard",
        title: "Star chart",
        items: [
          {
            id: id("note-1"),
            kind: "note",
            text: "every planet is a discipline, every moon is a project",
          },
          { id: id("teal"), kind: "color", value: "#4dd0c8" },
          { id: id("sun"), kind: "color", value: "#f2a04a" },
          { id: id("sun-image"), kind: "image", src: planetArt("home-star", "sun") },
          { id: id("nebula"), kind: "color", value: "#d96fa8" },
          { id: id("night"), kind: "color", value: "#0c1a1f" },
          {
            id: id("note-2"),
            kind: "note",
            text: "the warp keeps moving while the GPU catches up",
          },
        ],
      },
      {
        id: id("algorithms"),
        kind: "text",
        title: "Planet Algorithms",
        body: "DeLorean GIS & Routing. A map for students with POIs filtered by type and budget, decluttered by an invisible grid, tested with think-aloud studies and heatmaps. Then routing: BFS to Dijkstra to A*, all the way to a travelling courier solved with greedy, multistart and two-opt.",
      },
      {
        id: id("ai"),
        kind: "text",
        title: "Planet Applied AI",
        body: "JobFinder. Live postings in, ranked against my own profile with local embeddings and pgvector, triaged and drafted by Claude, tracked in a small FastAPI and HTMX app. Automation that has to be careful because it acts for a real person.",
      },
      {
        id: id("elsewhere"),
        kind: "text",
        title: "Fly through the real one",
        body: "The whole universe, with sound: limiliminal.com",
      },
    ],
  };
}
