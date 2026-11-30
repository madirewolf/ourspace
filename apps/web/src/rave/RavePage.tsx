import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import {
  lerp,
  smoothstep,
  type MusicModule,
  type ProfileDoc,
  type TrackItem,
} from "@ourspace/core";
import { useApp, type Screen } from "../store";
import { Prewarm } from "../components/Prewarm";
import { useArtPalette } from "../art/useArtPalette";
import { clayRoom } from "../art/palette";
import { useNavigate, useTransitionSettled } from "../navigation";
import { SoftSoundScene } from "./SoftRoom";
import { listenTo, markPlaying, readable, startMusicBox, stopMusicBox, wake } from "./sound";

const TARGET: [number, number, number] = [0, 2.0, -1.6];
const AZIMUTH_LIMIT = 0.8;

/** Orbit with a short dolly-in on arrival, then a slow side-to-side drift. */
function CameraRig() {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((state) => state.camera);
  // A tall phone screen sees a narrow slice, so stand further back with a wider lens.
  const tall = useThree((state) => state.size.width < state.size.height);
  const far = tall ? 11.8 : 8.8;
  const near = tall ? 10.6 : 7.6;
  useLayoutEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    camera.fov = tall ? 64 : 50;
    camera.updateProjectionMatrix();
  }, [camera, tall]);
  const start = useRef<number | null>(null);
  const touched = useRef(false);
  const direction = useRef(1);
  const speed = useRef(1);
  const spherical = useMemo(() => new THREE.Spherical(), []);
  const offset = useMemo(() => new THREE.Vector3(), []);

  const placeCamera = useCallback(
    (radius: number, polar: number, azimuth: number) => {
      spherical.set(radius, polar, azimuth);
      offset.setFromSpherical(spherical);
      camera.position.set(TARGET[0] + offset.x, TARGET[1] + offset.y, TARGET[2] + offset.z);
      camera.lookAt(...TARGET);
    },
    [camera, offset, spherical],
  );

  useLayoutEffect(() => placeCamera(far, tall ? 1.3 : 1.26, -0.42), [far, placeCamera, tall]);

  useFrame((state, delta) => {
    const orbit = controls.current;
    if (!orbit) return;
    if (start.current === null) start.current = state.clock.elapsedTime;
    const progress = Math.min(1, (state.clock.elapsedTime - start.current) / 3.4);
    if (progress < 1 && !touched.current) {
      const eased = smoothstep(0, 1, progress);
      placeCamera(
        lerp(far, near, eased),
        lerp(tall ? 1.3 : 1.26, tall ? 1.36 : 1.38, eased),
        lerp(-0.42, 0, eased),
      );
      orbit.autoRotate = false;
      orbit.update();
      return;
    }
    orbit.autoRotate = true;
    // A positive autoRotateSpeed lowers the azimuth; turn round softly at the limits.
    const azimuth = orbit.getAzimuthalAngle();
    if (azimuth > AZIMUTH_LIMIT) direction.current = 1;
    else if (azimuth < -AZIMUTH_LIMIT) direction.current = -1;
    speed.current += (direction.current - speed.current) * Math.min(1, delta * 0.6);
    orbit.autoRotateSpeed = 0.4 * speed.current;
  });

  return (
    <OrbitControls
      ref={controls}
      target={TARGET}
      enablePan={false}
      minDistance={5}
      maxDistance={far}
      minPolarAngle={tall ? 1.28 : 1.15}
      maxPolarAngle={1.5}
      minAzimuthAngle={-0.95}
      maxAzimuthAngle={0.95}
      onStart={() => {
        touched.current = true;
      }}
    />
  );
}

export function RavePage({
  moduleId,
  profileOverride,
  returnScreen,
}: {
  moduleId: string;
  profileOverride?: ProfileDoc;
  returnScreen?: Screen;
}) {
  const localProfile = useApp((s) => s.profile);
  const setScreen = useNavigate();
  const profile = profileOverride ?? localProfile;
  const [warm, setWarm] = useState(false);
  const [shown, setShown] = useState(false);
  const settled = useTransitionSettled();
  const handleWarm = useCallback(() => setWarm(true), []);
  const handleShown = useCallback(() => setShown(true), []);
  const goBack = useCallback(
    () => setScreen(returnScreen ?? { name: "profile" }),
    [returnScreen, setScreen],
  );
  const artPalette = useArtPalette(profile ?? null);
  const palette = useMemo(() => clayRoom(artPalette), [artPalette]);
  const current = useRef<{ element: HTMLAudioElement | null }>({ element: null }).current;
  const module = profile?.modules.find(
    (item): item is MusicModule => item.id === moduleId && item.kind === "music",
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") goBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goBack]);

  const guest =
    profileOverride && localProfile && localProfile.username !== profileOverride.username
      ? localProfile
      : null;
  const [boxOn, setBoxOn] = useState(false);
  const boxSeed = `${profile?.username ?? ""}:${moduleId}`;
  useEffect(() => {
    if (!boxOn) return;
    startMusicBox(boxSeed);
    return stopMusicBox;
  }, [boxOn, boxSeed]);
  const missing = !profile || !module;
  useEffect(() => {
    if (missing) goBack();
  }, [goBack, missing]);
  if (missing) return null;

  const orderedTracks = [...module.tracks].sort((a, b) =>
    a.id === module.favoriteTrackId ? -1 : b.id === module.favoriteTrackId ? 1 : 0,
  );

  return (
    <main className={`rave${shown ? " warm" : ""}`} onPointerDown={wake}>
      {settled && (
        <Canvas
          className="room-canvas"
          frameloop={warm ? "always" : "never"}
          camera={{ fov: 50, position: [0, 3.4, 6.6] }}
          dpr={[1, 1.75]}
        >
          <SoftSoundScene module={module} profile={profile} palette={palette} guest={guest} />
          <CameraRig />
          <Prewarm onReady={handleWarm} onShown={handleShown} />
        </Canvas>
      )}
      <p className="room-loading" aria-hidden={shown}>
        warming up the booth…
      </p>
      <div className="rave-ui">
        <button type="button" className="btn small rave-back" onClick={goBack}>
          ← Exit room
        </button>
        <div className="rave-now">
          <span>the sound room of @{profile.username}</span>
          <strong>{module.title}</strong>
          <small>drag to look around · tap the floor patches for notes</small>
        </div>
        <section className="rave-playlist" aria-label={`${module.title} playlist`}>
          <div className="rave-playlist-head">
            <span>on the decks</span>
            <b>
              {module.tracks.length} {module.tracks.length === 1 ? "track" : "tracks"}
            </b>
          </div>
          {orderedTracks.length ? (
            orderedTracks
              .slice(0, 5)
              .map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  favorite={track.id === module.favoriteTrackId}
                  current={current}
                />
              ))
          ) : (
            <p>The booth is waiting for a track.</p>
          )}
          {!module.tracks.some((track) => track.src) && (
            <div className={`rave-track rave-box${boxOn ? " playing" : ""}`}>
              <button
                type="button"
                className="rave-play"
                onClick={() => setBoxOn((on) => !on)}
                aria-label={boxOn ? "Stop the music box" : "Wind up the music box"}
              >
                {boxOn ? "❚❚" : "▶"}
              </button>
              <strong>Music box</strong>
              <small>{boxOn ? "a made-up tune" : "wind it up"}</small>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

/** One track on a paper slip: a clay play button, the name, and a stitched line that fills. */
function TrackRow({
  track,
  favorite,
  current,
}: {
  track: TrackItem;
  favorite: boolean;
  current: { element: HTMLAudioElement | null };
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  // Sound from another site can only be heard by the room if that site shares it.
  const [shared, setShared] = useState(true);
  const [broken, setBroken] = useState(false);
  const src = track.src;
  const own = src ? readable(src) : false;

  useEffect(() => {
    const element = audio.current;
    return () => {
      if (element) markPlaying(element, false);
    };
  }, [shared]);

  if (!src) {
    return (
      <div className="rave-track">
        <span className="rave-play idle" aria-hidden="true">
          ♪
        </span>
        <strong>{track.title}</strong>
        <small>no sound yet</small>
      </div>
    );
  }

  const toggle = () => {
    const element = audio.current;
    if (!element) return;
    if (element.paused) void element.play().catch(() => undefined);
    else element.pause();
  };

  return (
    <div className={`rave-track${favorite ? " favorite" : ""}${playing ? " playing" : ""}`}>
      <button
        type="button"
        className="rave-play"
        onClick={toggle}
        disabled={broken}
        aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`}
      >
        {playing ? "❚❚" : "▶"}
      </button>
      <strong>{track.title}</strong>
      {broken ? (
        <small>this one will not play</small>
      ) : (
        <i className="rave-thread" aria-hidden="true">
          <i style={{ width: `${progress * 100}%` }} />
        </i>
      )}
      <audio
        key={shared ? "shared" : "plain"}
        ref={audio}
        src={src}
        preload="metadata"
        crossOrigin={!own && shared ? "anonymous" : undefined}
        autoPlay={favorite}
        loop={favorite}
        onPlay={(event) => {
          const element = event.currentTarget;
          if (current.element && current.element !== element) current.element.pause();
          current.element = element;
          if (own || shared) listenTo(element);
          markPlaying(element, true);
          setPlaying(true);
        }}
        onPause={(event) => {
          markPlaying(event.currentTarget, false);
          setPlaying(false);
        }}
        onTimeUpdate={(event) => {
          const { currentTime, duration } = event.currentTarget;
          setProgress(duration > 0 ? currentTime / duration : 0);
        }}
        onError={() => {
          if (!own && shared) setShared(false);
          else setBroken(true);
        }}
      />
    </div>
  );
}
