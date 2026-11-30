import { useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { clayRoom, type RoomPalette } from "../../../art/palette";
import { weaveTexture } from "../../room/roomArt";
import { PlaceSpot, useDisposable } from "../Landmarks";
import { TourWorld, type TourStop } from "../TourWorld";
import type { WorldSceneProps } from "../types";
import type { WorldPlace } from "../places";

/**
 * The pop-up book: a giant book open on a felt table. Each spread is one part
 * of the profile: its name hand-lettered on the left page, and on the right a
 * little scene that unfolds upward as the page lands. The owner stands on the
 * cover to welcome you, then waits by the book while you read.
 */

const PAGE_W = 4.2;
const PAGE_D = 5.6;
const LINES = ["turn the page:", "this spread is", "here's", "and on this page,"];

export default function BookWorld(props: WorldSceneProps) {
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const count = props.places.length;
  const stops = useMemo(() => {
    const list: TourStop[] = [];
    for (let k = 0; k <= count; k++) {
      list.push({
        eye: [Math.sin(k * 0.9) * 0.6, 7.4, 6.6],
        target: [0.4, 0.7, -0.3],
        host: k === 0 ? [PAGE_W / 2, 0.42, 0.2] : [PAGE_W + 1.4, 0, 1.4],
      });
    }
    return list;
  }, [count]);

  return (
    <TourWorld
      {...props}
      palette={palette}
      className="book-scene"
      stops={stops}
      clear
      fov={50}
      pace={2}
      linger={5500}
      hostScale={0.75}
      verbs={{
        next: "turn the page →",
        back: "← back",
        again: "close the book ↺",
        start: "the cover",
        unit: "page",
      }}
      say={(stop, here, name) =>
        here
          ? `${LINES[(stop - 1) % LINES.length]} ${here.title}`
          : `hi, I'm ${name}. I made this book about me. have a read.`
      }
    >
      {(tour) => (
        <>
          <Table palette={palette} />
          <Book
            palette={palette}
            places={props.places}
            stop={tour.stop}
            name={props.profile.name}
            still={props.reducedMotion}
          />
          {props.places.map((entry, index) => (
            <PopUp key={entry.id} open={tour.stop === index + 1} still={props.reducedMotion}>
              <PlaceSpot
                place={entry}
                palette={palette}
                lit={props.hovered === entry.id || props.focused === entry.id}
                labelY={3}
                showTag={false}
                reducedMotion={props.reducedMotion}
                onHover={props.onHover}
                onSelect={props.onSelect}
              />
            </PopUp>
          ))}
        </>
      )}
    </TourWorld>
  );
}

function Table({ palette }: { palette: RoomPalette }) {
  const felt = useDisposable(() => {
    const made = weaveTexture();
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.repeat.set(10, 10);
    return made;
  }, []);
  return (
    <mesh position={[0, -0.15, 0]}>
      <cylinderGeometry args={[11, 11, 0.3, 40]} />
      <meshStandardMaterial color={palette.floor} map={felt} roughness={1} />
    </mesh>
  );
}

/** The left page's lettering, drawn on paper. */
function pageTexture(
  kicker: string,
  title: string,
  line: string,
  accent: string,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 680;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#fbf4e8";
    context.fillRect(0, 0, 512, 680);
    // Ruled lines, like a notebook.
    context.strokeStyle = "rgba(120, 150, 200, 0.25)";
    context.lineWidth = 2;
    for (let y = 120; y < 680; y += 42) {
      context.beginPath();
      context.moveTo(40, y);
      context.lineTo(472, y);
      context.stroke();
    }
    context.fillStyle = accent;
    context.font = "700 26px Nunito, sans-serif";
    context.fillText(kicker.toUpperCase(), 52, 150);
    context.fillStyle = "#4a1f2b";
    context.font = "64px 'Gochi Hand', cursive";
    const words = title.split(/\s+/);
    let row = "";
    let y = 240;
    for (const word of words) {
      const next = row ? `${row} ${word}` : word;
      if (context.measureText(next).width > 410 && row) {
        context.fillText(row, 52, y);
        row = word;
        y += 72;
      } else {
        row = next;
      }
    }
    if (row) context.fillText(row, 52, y);
    context.font = "36px 'Gochi Hand', cursive";
    context.fillStyle = "#8a6a70";
    context.fillText(line, 52, y + 70);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function label(place: WorldPlace | null): string {
  if (!place) return "a book about";
  if (place.extra) return place.extra.label;
  return place.kind === "music"
    ? "sounds"
    : place.kind === "photos"
      ? "works"
      : place.kind === "moodboard"
        ? "pinned things"
        : "writing";
}

function Book({
  palette,
  places,
  stop,
  name,
  still,
}: {
  palette: RoomPalette;
  places: WorldPlace[];
  stop: number;
  name: string;
  still: boolean;
}) {
  const here = stop > 0 ? (places[stop - 1] ?? null) : null;
  const left = useDisposable(
    () =>
      pageTexture(
        label(here),
        here ? here.title : name,
        here ? here.line : "a pop-up book",
        palette.accent,
      ),
    [here, name, palette.accent],
  );
  const turning = useRef<THREE.Group>(null);
  const flip = useRef({ last: stop, angle: -1, forward: true });
  useFrame((_, delta) => {
    const node = turning.current;
    if (!node) return;
    const state = flip.current;
    if (state.last !== stop) {
      state.forward = stop > state.last;
      state.angle = state.forward ? 0.001 : Math.PI - 0.001;
      state.last = stop;
    }
    if (still || state.angle < 0) {
      node.visible = false;
      return;
    }
    node.visible = true;
    state.angle += (state.forward ? 1 : -1) * Math.min(delta, 0.05) * 3.4;
    node.rotation.z = state.angle;
    if (state.angle >= Math.PI || state.angle <= 0) {
      state.angle = -1;
      node.visible = false;
    }
  });
  return (
    <group>
      {/* Covers */}
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[PAGE_W * 2 + 0.4, 0.24, PAGE_D + 0.4]} />
        <meshStandardMaterial color={palette.accent} roughness={1} flatShading />
      </mesh>
      {/* Page blocks */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[(side * PAGE_W) / 2, 0.32, 0]}>
          <boxGeometry args={[PAGE_W - 0.05, 0.16, PAGE_D]} />
          <meshStandardMaterial color="#f3ead9" roughness={1} />
        </mesh>
      ))}
      <mesh position={[-PAGE_W / 2, 0.405, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[PAGE_W - 0.1, PAGE_D - 0.1]} />
        <meshStandardMaterial map={left} roughness={1} />
      </mesh>
      <mesh position={[PAGE_W / 2, 0.405, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[PAGE_W - 0.1, PAGE_D - 0.1]} />
        <meshStandardMaterial color="#fbf4e8" roughness={1} />
      </mesh>
      {/* The page in mid-turn, hinged at the spine */}
      <group ref={turning} position={[0, 0.42, 0]} visible={false}>
        <mesh position={[PAGE_W / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[PAGE_W - 0.1, PAGE_D - 0.1]} />
          <meshStandardMaterial color="#f7efdf" roughness={1} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/** A scene that folds up out of the right page when its spread is open. */
function PopUp({ open, still, children }: { open: boolean; still: boolean; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const level = useRef(open ? 1 : 0);
  useFrame((_, delta) => {
    const node = group.current;
    if (!node) return;
    const goal = open ? 1 : 0;
    level.current = still
      ? goal
      : level.current + (goal - level.current) * (1 - Math.exp(-6 * Math.min(delta, 0.05)));
    node.visible = level.current > 0.02;
    // Unfold from flat: rotate up off the page, with a little overshoot.
    const t = level.current;
    node.rotation.x = ((1 - t) * -Math.PI) / 2;
    node.scale.setScalar(0.72 * (0.4 + 0.6 * t));
  });
  return (
    <group position={[PAGE_W / 2, 0.42, 0.9]}>
      <group ref={group}>{children}</group>
    </group>
  );
}
