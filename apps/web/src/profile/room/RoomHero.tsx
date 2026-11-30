import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  worldTemplateOf,
  type ModuleDoc,
  type ProfileDoc,
  type WorldTemplateId,
} from "@ourspace/core";
import type { RoomPalette } from "../../art/palette";
import { furnish } from "./roomLayout";
import { withTransition } from "../../navigation";
import { WORLD_TEMPLATES } from "../worlds/registry";
import { WORLD_SCENES } from "../worlds/scenes";
import type { WorldSceneProps } from "../worlds/types";

const ProfileRoom = lazy(() => import("./ProfileRoom").then((m) => ({ default: m.ProfileRoom })));

export type ProfileView = "room" | "read";

const VIEW_KEY = "ourspace-profile-view";

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Room or read view, remembered per browser. Without WebGL it is always read. */
export function useProfileView(): [ProfileView, (view: ProfileView) => void, boolean] {
  const canRoom = useMemo(webglAvailable, []);
  const [view, setView] = useState<ProfileView>(() => {
    try {
      return window.localStorage.getItem(VIEW_KEY) === "read" ? "read" : "room";
    } catch {
      return "room";
    }
  });
  const choose = useCallback((next: ProfileView) => {
    // The page is turned over like a sheet (motion/kinds.ts).
    withTransition(() => setView(next), "flip");
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // A convenience only.
    }
  }, []);
  return [canRoom ? view : "read", choose, canRoom];
}

function useReducedMotion(): boolean {
  const query = useMemo(() => window.matchMedia?.("(prefers-reduced-motion: reduce)"), []);
  const [reduced, setReduced] = useState(Boolean(query?.matches));
  useEffect(() => {
    if (!query) return;
    const change = () => setReduced(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, [query]);
  return reduced;
}

export interface RoomHeroProps {
  profile: ProfileDoc;
  palette: RoomPalette;
  /** Walk into a module's own 3D room (gallery or rave). */
  onEnter: (module: ModuleDoc) => void;
  /** Scroll down to a module in the read-through below. */
  onRead: (module: ModuleDoc) => void;
  /** Name, about and actions, laid over the room's top-left. */
  children: ReactNode;
  /** Show this world instead of the profile's own choice (picker previews). */
  template?: WorldTemplateId;
}

/**
 * The top of a profile: the person's room, full width, with their name laid
 * over it. Objects in the room are the modules; a row of chips below names
 * them for keyboards, touch and screen readers.
 */
export function RoomHero({ profile, palette, onEnter, onRead, children, template }: RoomHeroProps) {
  const world = WORLD_TEMPLATES[template ?? worldTemplateOf(profile)];
  const { placed } = useMemo(() => furnish(profile.modules), [profile.modules]);
  // What this world stages: the room furnishes slots; other worlds take modules in order.
  const staged = useMemo(
    () =>
      world.id === "room"
        ? placed.map((entry) => entry.module)
        : profile.modules.slice(0, world.maxPlaces),
    [world, placed, profile.modules],
  );
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [active, setActive] = useState(true);
  const [shown, setShown] = useState(false);
  const reducedMotion = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const focusedModule = profile.modules.find((module) => module.id === focused) ?? null;
  const markShown = useCallback(() => setShown(true), []);

  // A new world fades in from scratch.
  useEffect(() => {
    setShown(false);
    setFocused(null);
  }, [world.id]);

  // Stop rendering when scrolled away: the room costs nothing while you read.
  useEffect(() => {
    const node = section.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting), {
      threshold: 0.02,
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!focused) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setFocused(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [focused]);

  // If the focused module is removed, drop back to the overview.
  useEffect(() => {
    if (focused && !focusedModule) setFocused(null);
  }, [focused, focusedModule]);

  return (
    <section
      ref={section}
      className={`room-hero world-${world.id}${shown ? " shown" : ""}${focused ? " focusing" : ""}`}
      style={{
        ["--room-haze" as string]: palette.haze,
        ["--room-accent" as string]: palette.accent,
        ["--room-wall" as string]: palette.wall,
      }}
      aria-label={`${profile.name}'s ${world.noun}`}
    >
      <div className="room-canvas">
        <Suspense fallback={null}>
          {world.id === "room" ? (
            <ProfileRoom
              profile={profile}
              palette={palette}
              placed={placed}
              hovered={hovered}
              focused={focused}
              onHover={setHovered}
              onSelect={setFocused}
              active={active}
              reducedMotion={reducedMotion}
              onShown={markShown}
            />
          ) : (
            <OtherWorld
              template={world.id}
              profile={profile}
              palette={palette}
              modules={staged}
              hovered={hovered}
              focused={focused}
              onHover={setHovered}
              onSelect={setFocused}
              active={active}
              reducedMotion={reducedMotion}
              onShown={markShown}
            />
          )}
        </Suspense>
      </div>

      <div className="room-identity">{children}</div>

      {palette.fromArt && (
        <div className="room-swatches" title="This room's colors come from the work in it">
          {palette.swatches.map((color) => (
            <i key={color} style={{ background: color }} />
          ))}
          <span>colors from the work</span>
        </div>
      )}

      <nav className="room-index" aria-label={world.places}>
        {staged.map((module) => (
          <button
            key={module.id}
            type="button"
            className={`room-chip${focused === module.id ? " active" : ""}`}
            aria-pressed={focused === module.id}
            onMouseEnter={() => setHovered(module.id)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(module.id)}
            onBlur={() => setHovered(null)}
            onClick={() => setFocused(focused === module.id ? null : module.id)}
          >
            <small>{chipMark(module)}</small>
            {module.title || module.kind}
          </button>
        ))}
        {staged.length === 0 && <span className="room-empty">{world.empty}</span>}
      </nav>

      {focusedModule && (
        <aside className="room-sheet" aria-live="polite">
          <button type="button" className="room-sheet-close" onClick={() => setFocused(null)}>
            ← back to the {world.noun}
          </button>
          <span className="module-code">{world.sheetLabel[focusedModule.kind]}</span>
          <h2>{focusedModule.title || focusedModule.kind}</h2>
          <SheetPreview module={focusedModule} />
          <div className="room-sheet-actions">
            {focusedModule.kind === "photos" || focusedModule.kind === "music" ? (
              <button type="button" className="btn primary" onClick={() => onEnter(focusedModule)}>
                {focusedModule.kind === "photos" ? "Walk this room ↗" : "Enter the sound room ↗"}
              </button>
            ) : null}
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setFocused(null);
                onRead(focusedModule);
              }}
            >
              {focusedModule.kind === "photos" || focusedModule.kind === "music"
                ? "See it on the page ↓"
                : "Read it all ↓"}
            </button>
          </div>
        </aside>
      )}
    </section>
  );
}

function OtherWorld({
  template,
  ...props
}: WorldSceneProps & { template: Exclude<WorldTemplateId, "room"> }) {
  const Scene = WORLD_SCENES[template];
  return <Scene {...props} />;
}

function chipMark(module: ModuleDoc): string {
  switch (module.kind) {
    case "photos":
      return "IMG";
    case "music":
      return "SND";
    case "moodboard":
      return "PIN";
    case "text":
      return "TXT";
  }
}

function SheetPreview({ module }: { module: ModuleDoc }) {
  switch (module.kind) {
    case "photos":
      return module.items.length === 0 ? (
        <p className="room-sheet-empty">No works hung yet.</p>
      ) : (
        <div className="room-sheet-thumbs">
          {module.items.slice(0, 6).map((item) => (
            <img key={item.id} src={item.src} alt={item.caption ?? "artwork"} />
          ))}
          <small>
            {module.items.length} {module.items.length === 1 ? "work" : "works"}
          </small>
        </div>
      );
    case "music":
      return module.tracks.length === 0 ? (
        <p className="room-sheet-empty">No records on the shelf yet.</p>
      ) : (
        <ol className="room-sheet-tracks">
          {module.tracks.slice(0, 5).map((track) => (
            <li key={track.id}>
              {track.title}
              {track.id === module.favoriteTrackId && <small> · profile song</small>}
            </li>
          ))}
        </ol>
      );
    case "moodboard":
      return module.items.length === 0 ? (
        <p className="room-sheet-empty">Nothing pinned yet.</p>
      ) : (
        <div className="room-sheet-mood">
          {module.items
            .slice(0, 6)
            .map((item) =>
              item.kind === "color" ? (
                <i key={item.id} style={{ background: item.value }} title={item.value} />
              ) : item.kind === "image" ? (
                <img key={item.id} src={item.src} alt="" />
              ) : (
                <p key={item.id}>{item.text}</p>
              ),
            )}
        </div>
      );
    case "text":
      return module.body.trim() ? (
        <p className="room-sheet-text">
          {module.body.length > 320 ? `${module.body.slice(0, 320).trimEnd()}…` : module.body}
        </p>
      ) : (
        <p className="room-sheet-empty">The notebook is still blank.</p>
      );
  }
}
