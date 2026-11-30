import type { TransitionKind } from "./kinds";

/**
 * Small, quiet sounds for paper, clay and cloth, made on the spot with the Web
 * Audio API so there are no files to download.
 *
 * Sound is OFF until the person turns it on (the little button from feel.ts),
 * and the choice stays on their device. Nothing here ever plays on its own:
 * every sound answers something the person just did.
 */

const KEY = "ourspace-feel";
type Listener = (on: boolean) => void;

let enabled = readSaved();
let context: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
const listeners = new Set<Listener>();

function readSaved(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "sound";
  } catch {
    return false;
  }
}

export function soundOn(): boolean {
  return enabled;
}

export function onSoundChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Call from a click or key press: browsers only start audio on a gesture. */
export function setSound(on: boolean) {
  enabled = on;
  try {
    if (on) window.localStorage.setItem(KEY, "sound");
    else window.localStorage.removeItem(KEY);
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
  if (on) play("hello");
  else void context?.suspend();
  for (const listener of listeners) listener(on);
}

function audio(): { ctx: AudioContext; out: GainNode; noise: AudioBuffer } | null {
  if (!enabled || document.hidden) return null;
  const Ctor = window.AudioContext;
  if (typeof Ctor !== "function") return null;
  if (!context) {
    try {
      context = new Ctor();
    } catch {
      return null;
    }
    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);
    // One second of white noise, reused for every rustle.
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (context.state === "suspended") void context.resume();
  if (!master || !noise) return null;
  return { ctx: context, out: master, noise };
}

/** One short grain of filtered noise: the building block of every paper sound. */
function grain(
  a: { ctx: AudioContext; out: GainNode; noise: AudioBuffer },
  at: number,
  length: number,
  frequency: number,
  volume: number,
  type: BiquadFilterType = "bandpass",
) {
  const source = a.ctx.createBufferSource();
  source.buffer = a.noise;
  const filter = a.ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = 0.9;
  const gain = a.ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(a.out);
  source.start(at, Math.random() * 0.8, length + 0.02);
}

/** A soft pitched thump: a thumb going into clay. */
function thump(
  a: { ctx: AudioContext; out: GainNode },
  at: number,
  from: number,
  to: number,
  length: number,
  volume: number,
) {
  const osc = a.ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  const gain = a.ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(a.out);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

export type Sound =
  | "press"
  | "release"
  | "tick"
  | "tear"
  | "crumple"
  | "unfold"
  | "whoosh"
  | "stamp"
  | "flip"
  | "poke"
  | "hello";

export function play(sound: Sound) {
  const a = audio();
  if (!a) return;
  const now = a.ctx.currentTime + 0.005;
  switch (sound) {
    case "press":
      thump(a, now, 190, 92, 0.09, 0.16);
      grain(a, now, 0.03, 900, 0.03, "lowpass");
      break;
    case "release":
      thump(a, now, 300, 430, 0.06, 0.05);
      break;
    case "tick":
      grain(a, now, 0.018, 3200 + Math.random() * 1200, 0.025, "highpass");
      break;
    case "tear":
      // Nine short rips, one for each step the torn edge takes across the page.
      for (let i = 0; i < 9; i++) {
        grain(a, now + i * 0.05, 0.045, 1700 + i * 260 + Math.random() * 300, 0.07);
      }
      break;
    case "crumple":
      for (let i = 0; i < 14; i++) {
        const t = now + Math.random() * 0.5;
        grain(a, t, 0.02 + Math.random() * 0.04, 2400 + Math.random() * 3600, 0.06, "highpass");
      }
      thump(a, now + 0.52, 140, 70, 0.1, 0.08);
      break;
    case "unfold":
      thump(a, now, 120, 80, 0.08, 0.07);
      for (let i = 0; i < 10; i++) {
        const t = now + 0.06 + (i / 10) ** 1.6 * 0.5;
        grain(a, t, 0.03 + Math.random() * 0.03, 1500 + Math.random() * 2600, 0.055);
      }
      break;
    case "whoosh":
      for (let i = 0; i < 12; i++) {
        grain(a, now + i * 0.07, 0.09, 400 + i * 190, 0.035);
      }
      break;
    case "stamp":
      thump(a, now, 150, 60, 0.12, 0.2);
      grain(a, now, 0.05, 1200, 0.06, "lowpass");
      break;
    case "flip":
      grain(a, now, 0.12, 700, 0.07, "lowpass");
      grain(a, now + 0.26, 0.06, 2400, 0.06);
      thump(a, now + 0.3, 130, 80, 0.07, 0.07);
      break;
    case "poke":
      thump(a, now, 120, 70, 0.08, 0.07);
      break;
    case "hello":
      thump(a, now, 392, 392, 0.16, 0.08);
      thump(a, now + 0.11, 523, 523, 0.22, 0.08);
      break;
  }
}

const TRANSITION_SOUND: Record<TransitionKind, Sound> = {
  fade: "tear",
  back: "tear",
  crumple: "crumple",
  unfold: "unfold",
  orbit: "whoosh",
  flip: "flip",
};

export function playTransition(kind: TransitionKind) {
  play(TRANSITION_SOUND[kind]);
}
