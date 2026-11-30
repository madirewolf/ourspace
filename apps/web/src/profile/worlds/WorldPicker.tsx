import {
  WORLD_TEMPLATE_IDS,
  worldTemplateOf,
  type ProfileDoc,
  type WorldTemplateId,
} from "@ourspace/core";
import { WORLD_TEMPLATES } from "./registry";

/**
 * Choose how your profile is staged. Every world shows the same things
 * (works, sounds, moodboards, writing); only the place changes.
 */
export function WorldPicker({
  profile,
  onChoose,
  note,
}: {
  profile: ProfileDoc;
  onChoose: (template: WorldTemplateId) => void;
  /** A caveat under the tiles, such as where the choice is saved. */
  note?: string;
}) {
  const current = worldTemplateOf(profile);
  return (
    <section className="card world-picker" id="world-picker">
      <div>
        <span className="builder-label">your template</span>
        <p>Where visitors meet your work. Same things inside, a different place around them.</p>
      </div>
      <div className="world-tiles" role="radiogroup" aria-label="Your template">
        {WORLD_TEMPLATE_IDS.map((id) => {
          const world = WORLD_TEMPLATES[id];
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={current === id}
              className={`world-tile world-tile-${id}${current === id ? " chosen" : ""}`}
              onClick={() => onChoose(id)}
            >
              <b aria-hidden="true">{world.mark}</b>
              <strong>{world.name}</strong>
              <span>{world.line}</span>
            </button>
          );
        })}
        <div className="world-tile world-tile-soon" aria-hidden="true">
          <b>✂</b>
          <strong>More soon</strong>
          <span>Borrow a look you love, describe one, or build your own.</span>
        </div>
      </div>
      {note && <small className="world-note">{note}</small>}
    </section>
  );
}
