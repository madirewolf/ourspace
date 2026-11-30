import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { WorldTemplateId } from "@ourspace/core";
import type { WorldSceneProps } from "./types";

/**
 * Scene components for each world, loaded only when a profile shows that
 * world. The room is special-cased in RoomHero (it furnishes slots).
 */
export const WORLD_SCENES: Record<
  Exclude<WorldTemplateId, "room">,
  LazyExoticComponent<ComponentType<WorldSceneProps>>
> = {
  river: lazy(() => import("./river/RiverWorld")),
  planet: lazy(() => import("./planet/PlanetWorld")),
};
