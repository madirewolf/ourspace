import { useApp } from "../store";
import { isRoom } from "./kinds";
import { onSoundChange, play, setSound, soundOn } from "./sound";

/**
 * How things answer a touch. Clay keeps your thumbprint for a moment and
 * springs back when you let go; typing scratches like a pencil (when sound is
 * on). One listener on the window, no per-component wiring, and it leaves the
 * elements themselves alone: the print is drawn in an overlay on top.
 *
 * Nothing here calls for attention. Every effect is an answer to a press.
 */

const PRESSABLE = "button, .btn, [role='button'], .room-chip, summary";
const TYPABLE = "input:not([type='range']):not([type='checkbox']):not([type='radio']), textarea";

function pressable(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const found = target.closest<HTMLElement>(PRESSABLE);
  if (!found || found.matches(":disabled, [aria-disabled='true']")) return null;
  return found;
}

/** Leaves a thumb-sized dent where the clay was pressed, then lets it fill back in. */
function thumbprint(el: HTMLElement, x: number, y: number) {
  const box = el.getBoundingClientRect();
  if (box.width < 12 || box.height < 12) return;
  const holder = document.createElement("span");
  holder.className = "thumbprint";
  holder.setAttribute("aria-hidden", "true");
  holder.style.left = `${box.left}px`;
  holder.style.top = `${box.top}px`;
  holder.style.width = `${box.width}px`;
  holder.style.height = `${box.height}px`;
  holder.style.borderRadius = getComputedStyle(el).borderRadius;
  const dent = document.createElement("i");
  const size = Math.max(34, Math.min(64, box.height * 1.1));
  dent.style.width = `${size}px`;
  dent.style.height = `${size * 1.2}px`;
  dent.style.left = `${x - box.left - size / 2}px`;
  dent.style.top = `${y - box.top - size * 0.6}px`;
  dent.style.rotate = `${Math.round(Math.random() * 50 - 25)}deg`;
  holder.appendChild(dent);
  document.body.appendChild(holder);
  window.setTimeout(() => holder.remove(), 1000);
}

function soundToggle(): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "feel-toggle";
  const paint = (on: boolean) => {
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", on ? "Turn sounds off" : "Turn sounds on");
    button.title = on ? "Sounds are on" : "Sounds are off";
    button.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" ' +
      'stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>' +
      (on
        ? '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'
        : '<path d="m16 9.5 5 5m0-5-5 5"/>') +
      "</svg>";
  };
  paint(soundOn());
  onSoundChange(paint);
  button.addEventListener("click", () => setSound(!soundOn()));
  return button;
}

export function installFeel(): () => void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  let held: HTMLElement | null = null;

  const onDown = (event: PointerEvent) => {
    const el = pressable(event.target);
    if (!el) return;
    held = el;
    play("press");
    if (soundOn()) navigator.vibrate?.(8);
    if (!reduce.matches && !el.classList.contains("feel-toggle")) {
      thumbprint(el, event.clientX, event.clientY);
    }
  };
  const onUp = () => {
    const el = held;
    held = null;
    if (!el) return;
    play("release");
    if (reduce.matches) return;
    // Restart the rebound even on a quick double press.
    el.classList.remove("clay-rebound");
    void el.offsetWidth;
    el.classList.add("clay-rebound");
    window.setTimeout(() => el.classList.remove("clay-rebound"), 420);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.repeat || event.metaKey || event.ctrlKey) return;
    if (event.target instanceof Element && event.target.matches(TYPABLE)) play("tick");
  };

  // Rooms have their own controls along the edges, so the button waits outside.
  const markScene = () => {
    root.dataset.scene = isRoom(useApp.getState().screen) ? "room" : "page";
  };
  markScene();
  const unsubscribe = useApp.subscribe(markScene);

  const toggle = soundToggle();
  document.body.appendChild(toggle);

  window.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });
  window.addEventListener("pointercancel", onUp, { passive: true });
  window.addEventListener("keydown", onKey, { passive: true });
  return () => {
    window.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("keydown", onKey);
    unsubscribe();
    toggle.remove();
  };
}
