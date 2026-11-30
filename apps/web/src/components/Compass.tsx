import { useEffect, useRef, useState } from "react";
import { useApp } from "../store";
import { PLACES, placeOf } from "./compassPlaces";
import { goTo, withTransition } from "../navigation";
import { cloudEnabled } from "../backend/client";
import { signOut as cloudSignOut } from "../backend/session";
import { STYLES } from "../styles/registry";
import { useStyle } from "../styles/useStyle";
import "./compass.css";

/**
 * The one map you can always open. It sits in the same corner on every screen
 * once you have a space, so no world, room or flight can strand you. The
 * folded tab names where you are; unfolding it lists the places you can go.
 *
 * Destinations follow the word list in AGENTS.md: Home (your space), Wander
 * (other people's spaces), Circles. Watch joins when the video shelf lands.
 */

export function Compass() {
  const screen = useApp((s) => s.screen);
  const username = useApp((s) => s.profile?.username);
  const signOut = useApp((s) => s.signOut);
  const [open, setOpen] = useState(false);
  const style = useStyle((s) => s.style);
  const setStyle = useStyle((s) => s.setStyle);
  const root = useRef<HTMLDivElement>(null);
  const here = placeOf(screen);
  const hereLabel = PLACES.find((p) => p.id === here)?.label ?? "Map";

  // Fold the map away when the screen changes, on Escape, or on a tap outside.
  useEffect(() => setOpen(false), [screen]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const go = (place: (typeof PLACES)[number]) => {
    setOpen(false);
    if (place.id === here && screen.name === place.screen.name) return;
    goTo(place.screen);
  };
  const logOut = () => {
    setOpen(false);
    if (cloudEnabled) void cloudSignOut();
    else withTransition(signOut);
  };

  return (
    <div className="compass" ref={root} data-open={open || undefined}>
      <button
        type="button"
        className="compass-tab"
        aria-expanded={open}
        aria-controls="compass-card"
        onClick={() => setOpen((v) => !v)}
      >
        <CompassRose />
        <span className="compass-here">{hereLabel}</span>
      </button>
      {open && (
        <nav id="compass-card" className="compass-card" aria-label="Where to go">
          <ul>
            {PLACES.map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  aria-current={place.id === here ? "location" : undefined}
                  onClick={() => go(place)}
                >
                  <strong>{place.label}</strong>
                  <small>{place.line}</small>
                </button>
              </li>
            ))}
          </ul>
          <div className="compass-styles" role="radiogroup" aria-label="How the app looks to you">
            <small>look</small>
            {Object.values(STYLES)
              .filter((info) => info.listed)
              .map((info) => (
                <button
                  key={info.id}
                  type="button"
                  role="radio"
                  aria-checked={style === info.id}
                  title={info.line}
                  onClick={() => setStyle(info.id)}
                >
                  {info.name}
                </button>
              ))}
          </div>
          <div className="compass-you">
            {username && <span>@{username}</span>}
            <button type="button" onClick={logOut}>
              log out
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

function CompassRose() {
  return (
    <svg className="compass-rose" viewBox="0 0 24 24" aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeDasharray="2.4 2"
      />
      <path d="M12 4.5 14.2 12 12 19.5 9.8 12Z" fill="currentColor" opacity="0.35" />
      <path d="M12 4.5 14.2 12H9.8Z" fill="var(--compass-needle, #e8547a)" />
    </svg>
  );
}
