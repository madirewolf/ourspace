import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { Avatar } from "@ourspace/avatar";
import {
  createRng,
  shade,
  type MoodboardModule,
  type MusicModule,
  type PhotosModule,
  type ProfileDoc,
  type TextModule,
} from "@ourspace/core";
import { clayRoom, type RoomPalette } from "../../art/palette";
import { Prewarm } from "../../components/Prewarm";
import { glowTexture } from "../../components/glowTexture";
import { plasterTexture } from "../../gallery/roomTextures";
import { box, merge, place, unindexed } from "../../components/geometry";
import {
  imageTexture,
  noteTexture,
  pageTexture,
  weaveTexture,
  rugTexture,
  signTexture,
} from "./roomArt";
import { ROOM, overviewCamera, type Placement, type Slot, type Vec3 } from "./roomLayout";

/**
 * A person's profile as a little room: a cut-away corner diorama, lit and
 * colored from their own work, with every module standing in it as an object.
 * Hover an object and it glows; click and the camera walks up to it.
 */

const H = ROOM.half;

export interface ProfileRoomProps {
  profile: ProfileDoc;
  palette: RoomPalette;
  placed: Placement[];
  hovered: string | null;
  focused: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
  /** False while the room is scrolled out of view: rendering stops. */
  active: boolean;
  reducedMotion: boolean;
  /** Called once the first frame is on screen. */
  onShown?: () => void;
}

export function ProfileRoom(props: ProfileRoomProps) {
  const { profile, placed, focused, active, reducedMotion } = props;
  const palette = useMemo(() => clayRoom(props.palette), [props.palette]);
  const [warm, setWarm] = useState(false);
  const handleWarm = useCallback(() => setWarm(true), []);
  const focusSlot = placed.find((entry) => entry.module.id === focused)?.slot ?? null;
  const initial = overviewCamera(1.6);

  return (
    <Canvas
      camera={{ fov: initial.fov, position: initial.eye }}
      dpr={[1, 1.75]}
      frameloop={warm && active ? "always" : "never"}
      gl={{ alpha: true, antialias: true }}
      onPointerMissed={() => props.onSelect(null)}
    >
      {/* Fixed light set (Prewarm needs it): key from the work's warm light, a rim in its accent. */}
      <hemisphereLight args={[palette.light, palette.floor, 1.7]} />
      <directionalLight position={[5, 9, 7]} intensity={1.7} color={palette.light} />
      <directionalLight position={[-7, 4, 6]} intensity={0.45} color={palette.accent} />
      <directionalLight position={[7, 3, -3]} intensity={0.35} color="#cfe0ff" />

      <RoomShell palette={palette} />
      <NameSign handle={`@${profile.username}`} accent={palette.accent} />
      <Plant position={[3.35, 0, -3.4]} />
      {placed.map((entry) => (
        <Furnishing key={entry.module.id} {...props} palette={palette} entry={entry} />
      ))}
      <RoomAvatar profile={profile} placed={placed} hovered={props.hovered} focused={focused} />
      <CameraRig focusSlot={focusSlot} reducedMotion={reducedMotion} />
      <Prewarm onReady={handleWarm} onShown={props.onShown} />
    </Canvas>
  );
}

/* ------------------------------------------------------------------ */
/* Shell                                                               */
/* ------------------------------------------------------------------ */

function RoomShell({ palette }: { palette: RoomPalette }) {
  const surfaces = useMemo(() => ({ plaster: plasterTexture(), planks: weaveTexture() }), []);
  const rug = useMemo(
    () => rugTexture(palette.accent, palette.wall, palette.trim),
    [palette.accent, palette.wall, palette.trim],
  );
  useEffect(
    () => () => Object.values(surfaces).forEach((texture) => texture.dispose()),
    [surfaces],
  );
  useEffect(() => () => rug.dispose(), [rug]);
  const shadow = useMemo(() => glowTexture(), []);

  const geometry = useMemo(() => {
    const t = ROOM.wallThickness;
    const h = ROOM.wallHeight;
    const span = H * 2;
    surfaces.plaster.repeat.set(2, 1.4);
    surfaces.planks.repeat.set(7, 7);
    return {
      walls: merge([
        box([span + t, h, t], [-t / 2, h / 2, -H - t / 2]),
        box([t, h, span], [-H - t / 2, h / 2, 0]),
      ]),
      // The cut edges and skirting: the diorama reads as a model on a table.
      trim: merge([
        box([span + t + 0.02, 0.06, t + 0.04], [-t / 2, h + 0.03, -H - t / 2]),
        box([t + 0.04, 0.06, span + 0.02], [-H - t / 2, h + 0.03, 0]),
        box([span, 0.14, 0.04], [0, 0.07, -H + 0.02]),
        box([0.04, 0.14, span], [-H + 0.02, 0.07, 0]),
      ]),
      slab: box([span + t, ROOM.slab, span + t], [-t / 2, -ROOM.slab / 2, -t / 2]),
      floor: place(new THREE.PlaneGeometry(span, span), [0, 0.001, 0], [-Math.PI / 2, 0, 0]),
      rug: place(new THREE.PlaneGeometry(3.6, 3.6), [0.35, 0.012, 0.1], [-Math.PI / 2, 0, 0]),
      // Soft contact shadow where walls meet floor.
      corner: merge([
        place(new THREE.PlaneGeometry(span, 1.1), [0, 0.006, -H + 0.3], [-Math.PI / 2, 0, 0]),
        place(new THREE.PlaneGeometry(1.1, span), [-H + 0.3, 0.007, 0], [-Math.PI / 2, 0, 0]),
      ]),
    };
  }, [surfaces]);
  useEffect(() => () => Object.values(geometry).forEach((value) => value.dispose()), [geometry]);

  return (
    <group>
      <mesh geometry={geometry.walls}>
        <meshStandardMaterial map={surfaces.plaster} color={palette.wall} roughness={0.95} />
      </mesh>
      <mesh geometry={geometry.trim}>
        <meshStandardMaterial color={palette.trim} roughness={1} />
      </mesh>
      <mesh geometry={geometry.slab}>
        <meshStandardMaterial color={palette.trim} roughness={0.7} flatShading />
      </mesh>
      <mesh geometry={geometry.floor}>
        <meshStandardMaterial map={surfaces.planks} color={palette.floor} roughness={1} />
      </mesh>
      <mesh geometry={geometry.rug}>
        <meshStandardMaterial map={rug} transparent alphaTest={0.5} roughness={1} />
      </mesh>
      <mesh geometry={geometry.corner} renderOrder={1}>
        <meshBasicMaterial color="#000" map={shadow} transparent opacity={0.1} depthWrite={false} />
      </mesh>
    </group>
  );
}

function NameSign({ handle, accent }: { handle: string; accent: string }) {
  // Redraw once the display font has loaded, so the sign is never in a fallback face.
  const [fontReady, setFontReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void document.fonts?.load("124px 'Bagel Fat One'").then(() => alive && setFontReady(true));
    return () => {
      alive = false;
    };
  }, []);
  const texture = useMemo(
    () => signTexture(handle, accent),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [handle, accent, fontReady],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group position={[0.55, 3.08, -H + 0.03]}>
      <mesh>
        <planeGeometry args={[2.4, 0.6]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Plant({ position }: { position: Vec3 }) {
  const geometry = useMemo(() => {
    const pot = merge([
      place(new THREE.CylinderGeometry(0.24, 0.18, 0.46, 7), [0, 0.23, 0]),
      place(new THREE.CylinderGeometry(0.28, 0.26, 0.07, 7), [0, 0.47, 0]),
    ]);
    const parts = [place(new THREE.CylinderGeometry(0.02, 0.03, 0.9, 5), [0, 0.9, 0])];
    for (const [x, y, z, r] of [
      [0, 1.5, 0, 0.36],
      [0.22, 1.24, 0.06, 0.26],
      [-0.2, 1.3, -0.05, 0.28],
      [0.04, 1.78, 0.08, 0.22],
    ] as const) {
      parts.push(place(new THREE.IcosahedronGeometry(r, 0), [x, y, z], [x * 4, y, z * 3]));
    }
    return { pot, leaves: merge(parts.map(unindexed)) };
  }, []);
  useEffect(() => () => Object.values(geometry).forEach((value) => value.dispose()), [geometry]);
  return (
    <group position={position}>
      <mesh geometry={geometry.pot}>
        <meshStandardMaterial color="#b0613c" roughness={0.85} flatShading />
      </mesh>
      <mesh geometry={geometry.leaves}>
        <meshStandardMaterial color="#5b8048" roughness={0.75} flatShading />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Interactive furnishings                                             */
/* ------------------------------------------------------------------ */

type FurnishingProps = ProfileRoomProps & { entry: Placement; palette: RoomPalette };

function Furnishing(props: FurnishingProps) {
  const { entry, palette } = props;
  const module = entry.module;
  let body: ReactNode;
  let size: [number, number];
  let labelY: number;
  switch (module.kind) {
    case "photos":
      body = <PhotoWall module={module} palette={palette} />;
      size = [2.8, 2.0];
      labelY = 1.15;
      break;
    case "moodboard":
      body = <Pinboard module={module} palette={palette} />;
      size = [2.6, 1.9];
      labelY = 1.05;
      break;
    case "music":
      if (entry.slot.id === "floorBackRight") {
        body = <RecordPlayer module={module} palette={palette} />;
        size = [3.0, 1.4];
        labelY = 1.5;
      } else {
        body = <Boombox module={module} palette={palette} />;
        size = [1.4, 1.1];
        labelY = 1.25;
      }
      break;
    case "text":
      body = <WritingDesk module={module} palette={palette} />;
      size = [1.9, 1.3];
      labelY = 1.75;
      break;
  }
  return (
    <Interactive {...props} size={size} labelY={labelY}>
      {body}
    </Interactive>
  );
}

function Interactive({
  entry,
  palette,
  hovered,
  focused,
  onHover,
  onSelect,
  reducedMotion,
  size,
  labelY,
  children,
}: FurnishingProps & { size: [number, number]; labelY: number; children: ReactNode }) {
  const id = entry.module.id;
  const slot = entry.slot;
  const lit = hovered === id || focused === id;
  const inner = useRef<THREE.Group>(null);
  const glowMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const glow = useMemo(() => glowTexture(), []);
  const level = useRef(0);

  useFrame((_, delta) => {
    const goal = lit ? 1 : 0;
    level.current = reducedMotion
      ? goal
      : level.current + (goal - level.current) * (1 - Math.exp(-9 * delta));
    if (inner.current) inner.current.scale.setScalar(1 + level.current * 0.03);
    if (glowMaterial.current) glowMaterial.current.opacity = 0.12 + level.current * 0.5;
  });

  const over = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    onHover(id);
    document.body.style.cursor = "pointer";
  };
  const out = () => {
    onHover(null);
    document.body.style.cursor = "";
  };
  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const wall = slot.mount === "wall";
  return (
    <group position={slot.position} rotation={[0, slot.rotY, 0]}>
      {/* A pool of the accent: on the wall behind hung things, on the floor under standing ones. */}
      <mesh
        position={wall ? [0, 0, 0.01] : [0, 0.02, 0]}
        rotation={wall ? [0, 0, 0] : [-Math.PI / 2, 0, 0]}
        renderOrder={2}
      >
        <planeGeometry args={[size[0] * 1.5, size[1] * 1.6]} />
        <meshBasicMaterial
          ref={glowMaterial}
          map={glow}
          color={palette.accent}
          transparent
          opacity={0.12}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <group
        ref={inner}
        onPointerOver={over}
        onPointerOut={out}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(id);
        }}
      >
        {children}
      </group>
      <Html
        position={[0, labelY, wall ? 0.2 : 0]}
        center
        zIndexRange={[20, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div className={`room-tag${lit ? " lit" : ""}`}>
          <b>{entry.module.title || entry.module.kind}</b>
          <span>{tagLine(entry)}</span>
        </div>
      </Html>
    </group>
  );
}

function tagLine({ module }: Placement): string {
  switch (module.kind) {
    case "photos":
      return `${module.items.length} ${module.items.length === 1 ? "work" : "works"}`;
    case "music":
      return `${module.tracks.length} ${module.tracks.length === 1 ? "track" : "tracks"}`;
    case "moodboard":
      return `${module.items.length} pinned`;
    case "text": {
      const words = module.body.trim() ? module.body.trim().split(/\s+/).length : 0;
      return `${words} ${words === 1 ? "word" : "words"}`;
    }
  }
}

/** Load images as textures; disposes them when the list changes or unmounts. */
function useImageTextures(srcs: string[], width: number, height: number) {
  const key = srcs.join("|");
  const [textures, setTextures] = useState<{ key: string; list: (THREE.Texture | null)[] }>({
    key: "",
    list: [],
  });
  useEffect(() => {
    let alive = true;
    let made: (THREE.Texture | null)[] = [];
    const list = key ? key.split("|") : [];
    void Promise.all(list.map((src) => imageTexture(src, width, height).catch(() => null))).then(
      (result) => {
        made = result;
        if (alive) setTextures({ key, list: result });
        else result.forEach((texture) => texture?.dispose());
      },
    );
    return () => {
      alive = false;
      made.forEach((texture) => texture?.dispose());
    };
  }, [key, width, height]);
  return textures.key === key ? textures.list : [];
}

const MATTE = "#f6f2ea";

function PhotoWall({ module, palette }: { module: PhotosModule; palette: RoomPalette }) {
  const items = module.items.slice(0, 3);
  const textures = useImageTextures(
    items.map((item) => item.src),
    512,
    400,
  );
  const layout: Array<{ w: number; h: number; x: number; y: number }> =
    items.length <= 1
      ? [{ w: 1.7, h: 1.3, x: 0, y: 0 }]
      : items.length === 2
        ? [
            { w: 1.2, h: 0.95, x: -0.7, y: 0 },
            { w: 1.2, h: 0.95, x: 0.7, y: 0 },
          ]
        : [
            { w: 1.45, h: 1.12, x: -0.5, y: 0 },
            { w: 0.72, h: 0.54, x: 0.78, y: 0.3 },
            { w: 0.72, h: 0.54, x: 0.78, y: -0.31 },
          ];
  return (
    <group>
      {layout.map((cell, index) => (
        <group key={index} position={[cell.x, cell.y, 0]}>
          <ClothPiece w={cell.w} h={cell.h} texture={textures[index] ?? null} phase={index * 1.9} />
          {/* clay pins holding the cloth to the wall */}
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * (cell.w / 2 - 0.07), cell.h / 2 - 0.06, 0.07]}>
              <sphereGeometry args={[0.055, 10, 8]} />
              <meshStandardMaterial color={palette.accent} roughness={1} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/**
 * A work printed on cloth and pinned by its top edge. It sways in stop-motion
 * steps (12 a second), more at the hem than at the pins.
 */
function ClothPiece({
  w,
  h,
  texture,
  phase,
}: {
  w: number;
  h: number;
  texture: THREE.Texture | null;
  phase: number;
}) {
  const geometry = useMemo(() => new THREE.PlaneGeometry(w, h, 10, 8), [w, h]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const rest = useMemo(
    () => Float32Array.from(geometry.attributes.position?.array ?? []),
    [geometry],
  );
  const tick = useRef(-1);
  useFrame(({ clock }) => {
    const now = Math.floor(clock.elapsedTime * 12);
    if (now === tick.current) return;
    tick.current = now;
    const t = now / 12;
    const position = geometry.attributes.position;
    if (!position) return;
    for (let i = 0; i < position.count; i++) {
      const x = rest[i * 3] ?? 0;
      const y = rest[i * 3 + 1] ?? 0;
      const hang = (h / 2 - y) / h; // 0 at the pins, 1 at the hem
      const sway =
        0.06 * Math.sin(x * 3.1 + t * 1.7 + phase) +
        0.035 * Math.sin(y * 4.3 - t * 1.1 + phase * 2);
      position.setZ(i, 0.05 + hang * (0.04 + sway));
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  });
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial
        map={texture}
        color={texture ? "#ffffff" : MATTE}
        roughness={1}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function Pinboard({ module, palette }: { module: MoodboardModule; palette: RoomPalette }) {
  const items = module.items.slice(0, 6);
  const imageItems = items.filter((item) => item.kind === "image");
  const textures = useImageTextures(
    imageItems.map((item) => (item.kind === "image" ? item.src : "")),
    256,
    256,
  );
  // Keyed by the note texts, so editing a color never repaints the notes.
  const noteKey = items
    .map((item) => (item.kind === "note" ? item.text || " " : ""))
    .join("\u0000");
  const notes = useMemo(
    () => noteKey.split("\u0000").map((text) => (text ? noteTexture(text) : null)),
    [noteKey],
  );
  useEffect(() => () => notes.forEach((texture) => texture?.dispose()), [notes]);

  const cells = items.length > 0 ? items : [null, null, null];
  const columns = 3;
  return (
    <group>
      <mesh position={[0, 0, 0.03]}>
        <boxGeometry args={[2.3, 1.6, 0.06]} />
        <meshStandardMaterial color={palette.trim} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.062]}>
        <planeGeometry args={[2.16, 1.46]} />
        <meshStandardMaterial color="#b98d5c" roughness={1} />
      </mesh>
      {cells.map((item, index) => {
        const rng = createRng(item ? item.id : `blank-${index}`);
        const x = -0.7 + (index % columns) * 0.7 + (rng() - 0.5) * 0.08;
        const y = 0.36 - Math.floor(index / columns) * 0.68 + (rng() - 0.5) * 0.06;
        const tilt = (rng() - 0.5) * 0.24;
        const imageIndex = item?.kind === "image" ? imageItems.indexOf(item) : -1;
        return (
          <group key={item?.id ?? index} position={[x, y, 0.07]} rotation={[0, 0, tilt]}>
            {item?.kind === "image" ? (
              <>
                <mesh>
                  <planeGeometry args={[0.5, 0.58]} />
                  <meshStandardMaterial color="#fbf8f2" roughness={0.9} />
                </mesh>
                {textures[imageIndex] && (
                  <mesh position={[0, 0.04, 0.002]}>
                    <planeGeometry args={[0.42, 0.42]} />
                    <meshBasicMaterial map={textures[imageIndex]} toneMapped={false} />
                  </mesh>
                )}
              </>
            ) : item?.kind === "color" ? (
              <mesh>
                <planeGeometry args={[0.46, 0.46]} />
                <meshStandardMaterial color={item.value} roughness={0.85} />
              </mesh>
            ) : (
              <mesh>
                <planeGeometry args={[0.48, 0.48]} />
                <meshStandardMaterial
                  map={notes[index] ?? null}
                  color={notes[index] ? "#fff" : "#f1ead8"}
                  roughness={0.95}
                />
              </mesh>
            )}
            <mesh position={[0, 0.24, 0.02]}>
              <sphereGeometry args={[0.03, 6, 4]} />
              <meshStandardMaterial color={palette.accent} roughness={0.4} flatShading />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function RecordPlayer({ module, palette }: { module: MusicModule; palette: RoomPalette }) {
  const spinning = Boolean(module.favoriteTrackId) || module.tracks.length > 0;
  const record = useRef<THREE.Group>(null);
  const cones = useRef<THREE.Group[]>([]);
  useFrame((state, delta) => {
    if (record.current && spinning) record.current.rotation.y -= delta * 3.5;
    if (spinning) {
      const beat = Math.max(0, Math.sin(state.clock.elapsedTime * 7.6)) ** 6;
      for (const cone of cones.current) cone?.scale.setScalar(1 + beat * 0.08);
    }
  });
  const cabinet = shade(palette.trim, 0.18);
  return (
    <group>
      <mesh position={[0, 0.32, 0]}>
        <boxGeometry args={[1.5, 0.64, 0.56]} />
        <meshStandardMaterial color={cabinet} roughness={0.55} flatShading />
      </mesh>
      {/* Records in the cabinet's open shelf. */}
      {Array.from({ length: Math.min(8, Math.max(2, module.tracks.length + 2)) }, (_, index) => (
        <mesh key={index} position={[0.25 + index * 0.05, 0.3, 0.12]}>
          <boxGeometry args={[0.025, 0.42, 0.42]} />
          <meshStandardMaterial
            color={index % 2 ? palette.accent : shade(palette.wall, -0.15)}
            roughness={0.8}
          />
        </mesh>
      ))}
      <mesh position={[-0.3, 0.68, 0]}>
        <boxGeometry args={[0.66, 0.08, 0.5]} />
        <meshStandardMaterial color="#6a2c3a" roughness={0.5} />
      </mesh>
      <group ref={record} position={[-0.36, 0.73, 0]}>
        <mesh>
          <cylinderGeometry args={[0.21, 0.21, 0.014, 20]} />
          <meshStandardMaterial color="#4a1f2b" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.009, 0]}>
          <cylinderGeometry args={[0.075, 0.075, 0.004, 14]} />
          <meshBasicMaterial color={palette.accent} toneMapped={false} />
        </mesh>
        <mesh position={[0.05, 0.012, 0]}>
          <boxGeometry args={[0.03, 0.002, 0.012]} />
          <meshBasicMaterial color="#fff" />
        </mesh>
      </group>
      <mesh position={[-0.06, 0.76, -0.1]} rotation={[0, 0.5, 0]}>
        <boxGeometry args={[0.02, 0.02, 0.32]} />
        <meshStandardMaterial color="#fff3e8" roughness={0.3} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 1.02, 0, 0]}>
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[0.44, 1.1, 0.4]} />
            <meshStandardMaterial color="#5a2433" roughness={0.6} flatShading />
          </mesh>
          {[
            [0.34, 0.15],
            [0.8, 0.07],
          ].map(([y, r], index) => (
            <group
              key={index}
              position={[0, y, 0.205]}
              ref={(node) => {
                if (node) cones.current[(side + 1) * 2 + index] = node;
              }}
            >
              <mesh>
                <circleGeometry args={[r, 12]} />
                <meshStandardMaterial color="#8a4a5a" roughness={0.9} />
              </mesh>
              <mesh position={[0, 0, 0.002]}>
                <ringGeometry args={[r * 0.86, r, 12]} />
                <meshBasicMaterial color={palette.accent} toneMapped={false} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/** A second sound room: a boombox on a milk crate of records. */
function Boombox({ module, palette }: { module: MusicModule; palette: RoomPalette }) {
  const playing = module.tracks.length > 0;
  const cones = useRef<THREE.Group[]>([]);
  useFrame((state) => {
    if (!playing) return;
    const beat = Math.max(0, Math.sin(state.clock.elapsedTime * 6.4 + 1)) ** 6;
    for (const cone of cones.current) cone?.scale.setScalar(1 + beat * 0.1);
  });
  return (
    <group>
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[0.7, 0.4, 0.46]} />
        <meshStandardMaterial color={palette.accent} roughness={0.75} flatShading />
      </mesh>
      {Array.from({ length: 6 }, (_, index) => (
        <mesh key={index} position={[-0.27 + index * 0.1, 0.34, 0]}>
          <boxGeometry args={[0.02, 0.3, 0.32]} />
          <meshStandardMaterial
            color={index % 2 ? "#6a2c3a" : shade(palette.wall, -0.2)}
            roughness={0.8}
          />
        </mesh>
      ))}
      <mesh position={[0, 0.66, 0]}>
        <boxGeometry args={[0.86, 0.46, 0.26]} />
        <meshStandardMaterial color="#6a2c3a" roughness={0.45} flatShading />
      </mesh>
      <mesh position={[0, 0.95, -0.02]}>
        <boxGeometry args={[0.6, 0.04, 0.04]} />
        <meshStandardMaterial color="#fff3e8" roughness={0.35} />
      </mesh>
      {[-0.25, 0.25].map((x, index) => (
        <group
          key={x}
          position={[x, 0.64, 0.132]}
          ref={(node) => {
            if (node) cones.current[index] = node;
          }}
        >
          <mesh>
            <circleGeometry args={[0.14, 12]} />
            <meshStandardMaterial color="#8a4a5a" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0, 0.002]}>
            <ringGeometry args={[0.12, 0.14, 12]} />
            <meshBasicMaterial color={palette.accent} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.8, 0.132]}>
        <planeGeometry args={[0.2, 0.08]} />
        <meshBasicMaterial color={playing ? "#9dffcf" : "#c9a39a"} toneMapped={false} />
      </mesh>
    </group>
  );
}

function WritingDesk({ module, palette }: { module: TextModule; palette: RoomPalette }) {
  const pages = useMemo(() => pageTexture(module.body || " "), [module.body]);
  useEffect(() => () => pages.dispose(), [pages]);
  const glow = useMemo(() => glowTexture(), []);
  const wood = shade(palette.trim, 0.22);
  return (
    <group>
      <mesh position={[0, 0.76, 0]}>
        <boxGeometry args={[1.4, 0.06, 0.72]} />
        <meshStandardMaterial color={wood} roughness={0.55} flatShading />
      </mesh>
      {[
        [-0.64, -0.3],
        [0.64, -0.3],
        [-0.64, 0.3],
        [0.64, 0.3],
      ].map(([x, z], index) => (
        <mesh key={index} position={[x, 0.37, z]}>
          <boxGeometry args={[0.05, 0.74, 0.05]} />
          <meshStandardMaterial color={wood} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[-0.08, 0.8, 0.06]} rotation={[0, 0.12, 0]}>
        <boxGeometry args={[0.74, 0.02, 0.52]} />
        <meshStandardMaterial color={palette.accent} roughness={0.7} />
      </mesh>
      <mesh position={[-0.08, 0.812, 0.06]} rotation={[-Math.PI / 2, 0, 0.12]}>
        <planeGeometry args={[0.7, 0.49]} />
        <meshStandardMaterial map={pages} roughness={0.95} />
      </mesh>
      {/* Desk lamp: a little pool of warm light, no real light added. */}
      <group position={[0.5, 0.79, -0.18]}>
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.1, 0.12, 0.04, 8]} />
          <meshStandardMaterial color="#7a3a4a" roughness={0.5} />
        </mesh>
        <mesh position={[-0.06, 0.24, 0]} rotation={[0, 0, 0.35]}>
          <cylinderGeometry args={[0.012, 0.012, 0.46, 5]} />
          <meshStandardMaterial color="#7a3a4a" roughness={0.5} />
        </mesh>
        <mesh position={[-0.18, 0.44, 0.02]} rotation={[0, 0, -0.9]}>
          <coneGeometry args={[0.12, 0.18, 8, 1, true]} />
          <meshStandardMaterial
            color={palette.accent}
            roughness={0.5}
            side={THREE.DoubleSide}
            flatShading
          />
        </mesh>
        <mesh position={[-0.22, 0.4, 0.02]}>
          <sphereGeometry args={[0.04, 8, 6]} />
          <meshBasicMaterial color="#fff2cf" toneMapped={false} />
        </mesh>
      </group>
      <mesh position={[0.05, 0.795, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[1.3, 0.9]} />
        <meshBasicMaterial
          map={glow}
          color="#ffcf8a"
          transparent
          opacity={0.45}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* Stool */}
      <mesh position={[0, 0.46, 0.62]}>
        <cylinderGeometry args={[0.2, 0.2, 0.06, 8]} />
        <meshStandardMaterial color={palette.accent} roughness={0.7} flatShading />
      </mesh>
      <mesh position={[0, 0.22, 0.62]}>
        <cylinderGeometry args={[0.04, 0.06, 0.44, 6]} />
        <meshStandardMaterial color="#7a3a4a" roughness={0.6} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* The owner, and the camera                                           */
/* ------------------------------------------------------------------ */

const AVATAR_AT: Vec3 = [0.45, 0, 0.35];

function RoomAvatar({
  profile,
  placed,
  hovered,
  focused,
}: {
  profile: ProfileDoc;
  placed: Placement[];
  hovered: string | null;
  focused: string | null;
}) {
  const group = useRef<THREE.Group>(null);
  const shadow = useMemo(() => glowTexture(), []);
  const camera = useThree((state) => state.camera);
  const lookId = hovered ?? focused;
  const lookAt = placed.find((entry) => entry.module.id === lookId)?.slot.position ?? null;

  useFrame((_, delta) => {
    const node = group.current;
    if (!node) return;
    const [tx, , tz] = lookAt ?? [camera.position.x, 0, camera.position.z];
    const goal = Math.atan2(tx - AVATAR_AT[0], tz - AVATAR_AT[2]);
    let diff = goal - node.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    node.rotation.y += diff * (1 - Math.exp(-5 * delta));
  });

  return (
    <group position={AVATAR_AT}>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <planeGeometry args={[1.3, 1.3]} />
        <meshBasicMaterial
          color="#000"
          map={shadow}
          transparent
          opacity={0.45}
          depthWrite={false}
        />
      </mesh>
      <group ref={group} rotation={[0, 0.7, 0]}>
        <Avatar doc={profile.avatar} />
      </group>
    </group>
  );
}

const scratch = {
  eye: new THREE.Vector3(),
  target: new THREE.Vector3(),
  dir: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0),
};

function CameraRig({
  focusSlot,
  reducedMotion,
}: {
  focusSlot: Slot | null;
  reducedMotion: boolean;
}) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const size = useThree((state) => state.size);
  const look = useRef(new THREE.Vector3(...overviewCamera(1.6).target));
  const first = useRef(true);

  useFrame((state, delta) => {
    const aspect = size.width / Math.max(1, size.height);
    const overview = overviewCamera(aspect);
    const { eye, target } = scratch;
    if (camera.fov !== overview.fov) {
      camera.fov = overview.fov;
      camera.updateProjectionMatrix();
    }
    if (focusSlot) {
      eye.set(...focusSlot.view.eye);
      target.set(...focusSlot.view.target);
      // Back off for standing things and on narrow screens, so the whole object fits.
      const lens =
        Math.tan(THREE.MathUtils.degToRad(16)) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const pull = (focusSlot.mount === "floor" ? 1.25 : 1) * Math.max(1, (1.2 / aspect) * lens);
      eye.sub(target).multiplyScalar(pull).add(target);
      // On portrait screens the sheet covers the bottom: lift the object up.
      if (aspect < 1) {
        const distance = eye.distanceTo(target);
        const lift = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.42;
        eye.y -= lift;
        target.y -= lift;
      }
      // On wide screens the detail sheet covers the right: shift the object left.
      if (aspect > 1.15) {
        scratch.dir.copy(target).sub(eye).normalize();
        scratch.right.crossVectors(scratch.dir, scratch.up).normalize();
        const distance = eye.distanceTo(target);
        const shift = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect * 0.26;
        eye.addScaledVector(scratch.right, shift);
        target.addScaledVector(scratch.right, shift);
      }
    } else {
      eye.set(...overview.eye);
      target.set(...overview.target);
      // Wide screens: the name sits top-left, so the room sits right of centre.
      if (aspect > 1.15) {
        scratch.dir.copy(target).sub(eye).normalize();
        scratch.right.crossVectors(scratch.dir, scratch.up).normalize();
        const distance = eye.distanceTo(target);
        const shift =
          distance *
          Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) *
          aspect *
          Math.min(0.11, (aspect - 1.15) * 0.25);
        eye.addScaledVector(scratch.right, -shift);
        target.addScaledVector(scratch.right, -shift);
      }
      if (!reducedMotion) {
        // A breath of parallax with the pointer, so the diorama feels physical.
        eye.x += state.pointer.x * 0.7;
        eye.y += state.pointer.y * 0.35;
      }
    }
    const k = reducedMotion || first.current ? 1 : 1 - Math.exp(-3 * delta);
    first.current = false;
    camera.position.lerp(eye, k);
    look.current.lerp(target, k);
    camera.lookAt(look.current);
  });
  return null;
}
