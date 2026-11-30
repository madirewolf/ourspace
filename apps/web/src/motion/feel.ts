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
  // The print belongs to the clay: if the button leaves or moves, it goes too.
  const watch = window.setInterval(() => {
    const now = el.isConnected ? el.getBoundingClientRect() : null;
    if (!now || Math.abs(now.left - box.left) > 8 || Math.abs(now.top - box.top) > 8) {
      holder.remove();
    }
    if (!holder.isConnected) window.clearInterval(watch);
  }, 90);
  dent.addEventListener("animationend", () => holder.remove());
  window.setTimeout(() => holder.remove(), 2500);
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
  let fold = 0;
  button.addEventListener("click", () => {
    setSound(!soundOn());
    // Say what just happened on a little paper tag, then fold it away.
    button.dataset.say = soundOn() ? "sounds on" : "sounds off";
    window.clearTimeout(fold);
    fold = window.setTimeout(() => delete button.dataset.say, 1600);
  });
  return button;
}

function checked(el: HTMLElement): boolean {
  return (el.textContent ?? "").trimStart().startsWith("✓");
}

/** A button that turns into a tick (followed, link copied) lands like a rubber stamp. */
function stampIfTicked(el: HTMLElement, wasTicked: boolean, reduced: boolean) {
  window.setTimeout(() => {
    if (!el.isConnected || wasTicked || !checked(el)) return;
    play("stamp");
    if (reduced) return;
    el.classList.remove("clay-rebound");
    el.classList.add("clay-stamp");
    window.setTimeout(() => el.classList.remove("clay-stamp"), 520);
  }, 160);
}

/**
 * Throwing something away: when a press on a remove button really does take
 * its card off the page, a copy of the card is crumpled and tossed from where
 * it stood. The copy is made on press, so nothing has to wait for the animation.
 */
const REMOVER = "[aria-label^='Remove']";
const REMOVABLE = ".module, .photo, .mood, li";

function ghostOf(target: EventTarget | null): (() => void) | null {
  if (!(target instanceof Element)) return null;
  const card = target.closest(REMOVER)?.closest<HTMLElement>(REMOVABLE);
  if (!card) return null;
  const box = card.getBoundingClientRect();
  return () => {
    if (card.isConnected || box.width === 0) return;
    const ghost = card.cloneNode(true) as HTMLElement;
    ghost.setAttribute("aria-hidden", "true");
    ghost.inert = true;
    ghost.classList.add("crumple-ghost");
    ghost.style.left = `${box.left}px`;
    ghost.style.top = `${box.top}px`;
    ghost.style.width = `${box.width}px`;
    ghost.style.height = `${box.height}px`;
    document.body.appendChild(ghost);
    play("crumple");
    window.setTimeout(() => ghost.remove(), 800);
  };
}

/**
 * Reordering: the cards slide past each other to their new places, like
 * sheets being re-dealt, instead of jumping. Measured on press, played after.
 */
const MOVER = "[aria-label^='Move']";

function reshuffle(target: EventTarget | null): (() => void) | null {
  if (!(target instanceof Element)) return null;
  const list = target.closest(MOVER)?.closest(".module")?.parentElement;
  if (!list) return null;
  const before = new Map<Element, number>();
  for (const card of list.querySelectorAll(":scope > .module")) {
    before.set(card, card.getBoundingClientRect().top);
  }
  return () => {
    for (const [card, top] of before) {
      if (!card.isConnected) continue;
      const moved = top - card.getBoundingClientRect().top;
      if (Math.abs(moved) < 2) continue;
      card.animate(
        [
          { translate: `0 ${moved}px`, rotate: `${moved > 0 ? -1.6 : 1.6}deg`, zIndex: 3 },
          { translate: "0 0", rotate: "0deg", zIndex: 3 },
        ],
        { duration: 440, easing: "steps(7, end)" },
      );
    }
    play("tear");
  };
}

/**
 * The one celebration in the app: when someone finishes making their space,
 * cut paper falls once across the screen. It marks something they just did;
 * it never returns on its own.
 */
const CONFETTI = ["#ff5c8a", "#ffd36e", "#7fd1b9", "#a58cff", "#fff8ef", "#ff8a5c"];

export function paperConfetti() {
  const layer = document.createElement("div");
  layer.className = "paper-confetti";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 46; i++) {
    const scrap = document.createElement("i");
    const size = 8 + Math.random() * 14;
    scrap.style.left = `${Math.random() * 100}%`;
    scrap.style.width = `${size}px`;
    scrap.style.height = `${size * (0.5 + Math.random() * 0.8)}px`;
    scrap.style.background = CONFETTI[i % CONFETTI.length] ?? "#ff5c8a";
    layer.appendChild(scrap);
    const drift = (Math.random() - 0.5) * 240;
    const spin = (Math.random() - 0.5) * 900;
    scrap.animate(
      [
        { transform: "translate(0, -8vh) rotate(0deg)", opacity: 1 },
        {
          transform: `translate(${drift * 0.6}px, 60vh) rotate(${spin * 0.6}deg)`,
          opacity: 1,
          offset: 0.7,
        },
        { transform: `translate(${drift}px, 108vh) rotate(${spin}deg)`, opacity: 0.9 },
      ],
      {
        duration: 1500 + Math.random() * 1300,
        delay: Math.random() * 500,
        easing: "steps(14, end)",
        fill: "both",
      },
    );
  }
  document.body.appendChild(layer);
  play("hello");
  window.setTimeout(() => layer.remove(), 3500);
}

/**
 * Poking the page itself: bare paper or cloth puckers where it is pressed,
 * three uneven rings that spread and settle. Only on the flat pages, and only
 * where nothing else is listening for the press.
 */
const NOT_BARE = "a, button, input, textarea, select, label, canvas, audio, video, img, summary";

/** Words are for reading and selecting, so a press on them is left alone. */
function hasOwnText(el: Element): boolean {
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) return true;
  }
  return false;
}

function poke(x: number, y: number) {
  const mark = document.createElement("span");
  mark.className = "paper-poke";
  mark.setAttribute("aria-hidden", "true");
  mark.style.left = `${x}px`;
  mark.style.top = `${y}px`;
  mark.style.rotate = `${Math.round(Math.random() * 360)}deg`;
  document.body.appendChild(mark);
  window.setTimeout(() => mark.remove(), 700);
}

/** A thread sewn down the edge of the page as you scroll: one stitch at a time. */
function scrollThread(): HTMLElement {
  const thread = document.createElement("div");
  thread.className = "scroll-thread";
  thread.setAttribute("aria-hidden", "true");
  thread.appendChild(document.createElement("i"));
  thread.appendChild(document.createElement("b"));
  return thread;
}

export function installFeel(): () => void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  let held: HTMLElement | null = null;

  const onDown = (event: PointerEvent) => {
    const el = pressable(event.target);
    if (!el) {
      const bare =
        root.dataset.scene === "page" &&
        event.target instanceof Element &&
        !event.target.closest(NOT_BARE) &&
        !hasOwnText(event.target);
      if (bare && !reduce.matches) {
        poke(event.clientX, event.clientY);
        play("poke");
      }
      return;
    }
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
  const onClick = (event: MouseEvent) => {
    if (!reduce.matches) {
      const toss = ghostOf(event.target);
      // Two frames: enough for the click handler and React to take the card away.
      if (toss) requestAnimationFrame(() => requestAnimationFrame(toss));
      const deal = reshuffle(event.target);
      if (deal) requestAnimationFrame(() => requestAnimationFrame(deal));
    }
    const el = pressable(event.target);
    if (el) stampIfTicked(el, checked(el), reduce.matches);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.repeat || event.metaKey || event.ctrlKey) return;
    if (!(event.target instanceof Element)) return;
    if (event.target.matches(TYPABLE)) {
      play("tick");
      return;
    }
    // The keyboard gets the same answer as a finger: a print in the middle.
    if (event.key !== "Enter" && event.key !== " ") return;
    const el = pressable(event.target);
    if (!el) return;
    held = el;
    play("press");
    if (!reduce.matches && !el.classList.contains("feel-toggle")) {
      const box = el.getBoundingClientRect();
      thumbprint(el, box.left + box.width / 2, box.top + box.height / 2);
    }
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") onUp();
  };

  // Rooms have their own controls along the edges, so the button waits outside.
  const markScene = () => {
    root.dataset.scene = isRoom(useApp.getState().screen) ? "room" : "page";
  };
  markScene();
  // Only a space someone just made in sign-up gets the paper: signing back in
  // or loading a saved space changes the profile too, with no sign-up on screen.
  const unsubscribe = useApp.subscribe((state, previous) => {
    markScene();
    const making = document.querySelector(".onboarding") !== null;
    if (making && !previous.profile && state.profile && !reduce.matches) {
      window.setTimeout(paperConfetti, 380);
    }
  });

  // A page change wipes the slate: no print outlives the page it was made on.
  const wipe = new MutationObserver(() => {
    if (root.dataset.transition) {
      for (const print of document.querySelectorAll(".thumbprint")) print.remove();
    }
  });
  wipe.observe(root, { attributes: true, attributeFilter: ["data-transition"] });

  const toggle = soundToggle();
  document.body.appendChild(toggle);
  const thread = scrollThread();
  document.body.appendChild(thread);

  window.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });
  window.addEventListener("pointercancel", onUp, { passive: true });
  window.addEventListener("keydown", onKey, { passive: true });
  window.addEventListener("keyup", onKeyUp, { passive: true });
  window.addEventListener("click", onClick, { passive: true, capture: true });
  return () => {
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("click", onClick, { capture: true });
    thread.remove();
    wipe.disconnect();
    window.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("keydown", onKey);
    unsubscribe();
    toggle.remove();
  };
}
