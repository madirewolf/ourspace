import type { ModuleDoc, ModuleKind } from "@ourspace/core";
import type { ReactNode } from "react";

/**
 * Everything a world stages. A full-screen world carries the whole profile:
 * every module, plus the page's other parts (who they are, their song, the
 * circle and orbit invitations, or a visitor's follow button). Each becomes
 * one place: an island, a continent, a carriage, a stall.
 */
export type ExtraKind = "about" | "song" | "circles" | "orbit";
export type PlaceKind = ModuleKind | ExtraKind;

/** A non-module part of the page, supplied by the page that shows the world. */
export interface WorldExtra {
  id: string;
  kind: ExtraKind;
  title: string;
  /** A few words under the title on tags and chips. */
  line: string;
  /** The small kicker over its detail sheet. */
  label: string;
  /** Where in the trip it goes: before the modules or after them. */
  at: "start" | "end";
  /** What its detail sheet holds. */
  body: ReactNode;
}

export interface WorldPlace {
  id: string;
  kind: PlaceKind;
  title: string;
  line: string;
  module?: ModuleDoc;
  extra?: WorldExtra;
}

export function moduleLine(module: ModuleDoc): string {
  switch (module.kind) {
    case "photos":
      return `${module.items.length} ${module.items.length === 1 ? "work" : "works"}`;
    case "music":
      return `${module.tracks.length} ${module.tracks.length === 1 ? "track" : "tracks"}`;
    case "moodboard":
      return `${module.items.length} pinned`;
    case "text": {
      const words = module.body.trim() ? module.body.trim().split(/\s+/).length : 0;
      return `${words} ${words === 1 ? "word" : "words"}`;
    }
  }
}

/** Extras that open the trip, then the modules, then extras that close it. */
export function buildPlaces(modules: ModuleDoc[], extras: WorldExtra[], max: number): WorldPlace[] {
  const fromExtra = (extra: WorldExtra): WorldPlace => ({
    id: extra.id,
    kind: extra.kind,
    title: extra.title,
    line: extra.line,
    extra,
  });
  const start = extras.filter((extra) => extra.at === "start").map(fromExtra);
  const end = extras.filter((extra) => extra.at === "end").map(fromExtra);
  const room = Math.max(0, max - start.length - end.length);
  const fromModules = modules.slice(0, room).map((module): WorldPlace => ({
    id: module.id,
    kind: module.kind,
    title: module.title || module.kind,
    line: moduleLine(module),
    module,
  }));
  return [...start, ...fromModules, ...end];
}
