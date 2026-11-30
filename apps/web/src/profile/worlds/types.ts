import type { ProfileDoc } from "@ourspace/core";
import type { RoomPalette } from "../../art/palette";
import type { WorldPlace } from "./places";

/** What every world scene gets. The chrome around it is shared (RoomHero). */
export interface WorldSceneProps {
  profile: ProfileDoc;
  palette: RoomPalette;
  /** Everything this world stages, in order: modules and the page's other parts. */
  places: WorldPlace[];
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
