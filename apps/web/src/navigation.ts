import { flushSync } from "react-dom";
import { useApp, type Screen } from "./store";
import { pathToScreen, screenToPath } from "./routes";

/**
 * Screen changes go through the View Transitions API so nothing ever hard-cuts:
 * a soft cross-fade by default, the orbit launch when leaving for discovery.
 * Falls back to an instant change without support or with reduced motion.
 */
export type TransitionKind = "fade" | "orbit";

let pending = 0;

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
  const transition = document.startViewTransition(apply);
  void transition.finished.finally(() => {
    if (token === pending) delete root.dataset.transition;
  });
}

export function goTo(screen: Screen, kind: TransitionKind = "fade") {
  pushNext = true;
  withTransition(() => useApp.getState().setScreen(screen), kind);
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
    withTransition(() => useApp.getState().setScreen(screen));
  });
}

/** Drop-in for `useApp((s) => s.setScreen)` that transitions between screens. */
export function useNavigate() {
  return goTo;
}
