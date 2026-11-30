import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useApp, type Screen } from "./store";
import { pathToScreen, screenToPath } from "./routes";
import { inferTransition, type TransitionKind } from "./motion/kinds";
import { playTransition } from "./motion/sound";
import { creaseOverlay } from "./motion/creases";

/**
 * Screen changes go through the View Transitions API so nothing ever hard-cuts.
 * The kinds are described in motion/kinds.ts and drawn in motion/motion.css.
 * Falls back to an instant change without support or with reduced motion.
 */
export type { TransitionKind };

let pending = 0;
// Resolves when the screen change in flight has finished drawing.
let settled: Promise<void> = Promise.resolve();

/**
 * False while a screen transition is still playing, then true. Heavy screens
 * (the 3D rooms) wait for it before building their scene, so compiling shaders
 * and uploading textures never steals frames from the crumple in front of them.
 */
export function useTransitionSettled(): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    let live = true;
    void settled.then(() => {
      if (live) setDone(true);
    });
    return () => {
      live = false;
    };
  }, []);
  return done;
}

export function withTransition(update: () => void, kind: TransitionKind = "fade") {
  const apply = () => flushSync(update);
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduced || typeof document.startViewTransition !== "function") {
    apply();
    return;
  }
  const root = document.documentElement;
  const token = ++pending;
  // The attribute scopes the transition's CSS; it must be set before the old
  // frame is captured and stay until the animation ends.
  root.dataset.transition = kind;
  playTransition(kind);
  // Crumpling and unfolding get fold lines, laid over the page for the length
  // of the transition only. They are added inside the update so they are never
  // painted on the live page, and they fade on their own clock (motion.css).
  const creases = kind === "crumple" || kind === "unfold" ? creaseOverlay() : null;
  const transition = document.startViewTransition(() => {
    apply();
    if (creases) document.body.appendChild(creases);
  });
  settled = transition.finished.then(
    () => undefined,
    () => undefined,
  );
  void transition.finished.finally(() => {
    creases?.remove();
    if (token === pending) delete root.dataset.transition;
  });
}

/** Leave `kind` out to let the two screens decide (see inferTransition). */
export function goTo(screen: Screen, kind?: TransitionKind) {
  pushNext = true;
  const chosen = kind ?? inferTransition(useApp.getState().screen, screen);
  withTransition(() => useApp.getState().setScreen(screen), chosen);
}

/* ------------------------------------------------------------------ */
/* URL sync. Every screen has a path (see routes.ts). Navigating with  */
/* goTo pushes a history entry, so the browser back button works;     */
/* any other screen change (sign in, demo seeding) replaces the URL.  */
/* ------------------------------------------------------------------ */

let pushNext = false;

function ownUsername(): string | null {
  const { profile, signedOut } = useApp.getState();
  return profile && !signedOut ? profile.username : null;
}

function syncUrl(screen: Screen) {
  const push = pushNext;
  pushNext = false;
  const path = screenToPath(screen, ownUsername());
  if (path === window.location.pathname) return;
  const url = path + window.location.search;
  if (push) window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

function screenFromLocation(): Screen {
  return pathToScreen(window.location.pathname, ownUsername()) ?? { name: "profile" };
}

/** Reads the starting screen from the URL and keeps the two in step. Call once at boot. */
export function startRouting() {
  // "/" keeps whatever screen boot chose (for example the ?demo=1&room=1 shortcut).
  if (window.location.pathname !== "/") useApp.getState().setScreen(screenFromLocation());
  syncUrl(useApp.getState().screen);
  useApp.subscribe((state, previous) => {
    if (state.screen !== previous.screen || state.signedOut !== previous.signedOut) {
      syncUrl(state.screen);
    }
  });
  window.addEventListener("popstate", () => {
    let screen = screenFromLocation();
    // Coming back to the orbit should not replay the launch sequence.
    if (screen.name === "discovery") screen = { name: "discovery", resume: true };
    const kind = inferTransition(useApp.getState().screen, screen, true);
    withTransition(() => useApp.getState().setScreen(screen), kind);
  });
}

/** Drop-in for `useApp((s) => s.setScreen)` that transitions between screens. */
export function useNavigate() {
  return goTo;
}
