import type { ModuleDoc, ProfileDoc } from "@ourspace/core";
import type { RoomPalette } from "../../art/palette";

/** What every world scene gets. The chrome around it is shared (RoomHero). */
export interface WorldSceneProps {
  profile: ProfileDoc;
  palette: RoomPalette;
  /** The modules this world stages, in order. */
  modules: ModuleDoc[];
  hovered: string | null;
  focused: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
  /** False while scrolled out of view: rendering stops. */
  active: boolean;
  reducedMotion: boolean;
  /** Called once the first frame is on screen. */
  onShown?: () => void;
}
