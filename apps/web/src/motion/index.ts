import "./motion.css";
import { installFeel } from "./feel";

export { inferTransition, isRoom, type TransitionKind } from "./kinds";
export { play, setSound, soundOn, type Sound } from "./sound";

/** Call once at boot, after the theme stylesheets are imported. */
export function installMotion(): () => void {
  return installFeel();
}
