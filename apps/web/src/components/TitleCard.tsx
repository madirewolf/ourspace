import { useEffect, useRef, useState } from "react";
import { worldTemplateOf } from "@ourspace/core";
import { useApp, type Screen } from "../store";
import { WORLD_TEMPLATES } from "../profile/worlds/registry";
import { titleFor, type TitleCardText } from "./titleCards";
import "./titleCard.css";

/**
 * A small paper intertitle that names where you just arrived, like a card
 * between scenes in a stop motion film. It shows after you move, never on
 * the first load, and leaves on its own.
 */
export function TitleCard() {
  const screen = useApp((s) => s.screen);
  const [card, setCard] = useState<(TitleCardText & { key: number }) | null>(null);
  const last = useRef<string | null>(null);

  const id = screenKey(screen);

  useEffect(() => {
    const screen = JSON.parse(id) as Screen;
    const first = last.current === null;
    if (last.current === id) return;
    last.current = id;
    if (first) return;
    const profile = useApp.getState().profile;
    const template = profile ? WORLD_TEMPLATES[worldTemplateOf(profile)] : undefined;
    const text = titleFor(screen, {
      ownNoun: template?.noun ?? "space",
      sectionTitle: (moduleId) => profile?.modules.find((m) => m.id === moduleId)?.title,
    });
    // Wait for the screen transition to finish, or the card would play out
    // underneath it, then let it hold and leave on its own.
    let frame = 0;
    let timer = 0;
    const started = performance.now();
    const show = () => {
      const moving = document.documentElement.dataset.transition !== undefined;
      if (moving && performance.now() - started < 4000) {
        frame = requestAnimationFrame(show);
        return;
      }
      setCard({ ...text, key: Date.now() });
      timer = window.setTimeout(() => setCard(null), 2600);
    };
    frame = requestAnimationFrame(show);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [id]);

  if (!card) return null;
  return (
    <div className="title-card" key={card.key} role="status" aria-live="polite">
      <small>{card.kicker}</small>
      <strong>{card.title}</strong>
    </div>
  );
}

function screenKey(screen: Screen): string {
  return JSON.stringify(screen);
}
