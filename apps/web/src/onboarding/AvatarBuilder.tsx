import { useEffect, useRef, useState } from "react";
import { createRng, type AvatarDoc } from "@ourspace/core";
import {
  ACCENT_COLORS,
  ACCESSORIES,
  BUILDS,
  CHEEKS,
  DEFAULT_ACCENT,
  EYE_COLORS,
  EYE_STYLES,
  FACIAL_HAIR,
  HAIR_COLORS,
  HAIR_STYLES,
  HELD,
  MOUTHS,
  OUTFITS,
  OUTFIT_COLORS,
  PATTERNS,
  randomAvatar,
  SKIN_TONES,
  type CatalogEntry,
} from "@ourspace/avatar";
import { LazyAvatarStage as AvatarStage } from "../components/LazyAvatarStage";
import { renderThumb, type ThumbFrame } from "./avatarThumbs";
import "./builder.css";

type Tab = "body" | "face" | "hair" | "outfit" | "extras";

const TABS: { id: Tab; label: string }[] = [
  { id: "body", label: "Body" },
  { id: "face", label: "Face" },
  { id: "hair", label: "Hair" },
  { id: "outfit", label: "Outfit" },
  { id: "extras", label: "Extras" },
];

/** Fields whose value is a catalog id, with what a missing value means. */
const DEFAULTS = {
  build: "classic",
  mouth: "smile",
  eyeStyle: "round",
  cheeks: "blush",
  facialHair: "none",
  pattern: "buttons",
  outfit: "jumper",
  held: "none",
  hairStyle: "none",
  accessory: "none",
} as const;
type ChoiceField = keyof typeof DEFAULTS;
type ColorField = "skin" | "hairColor" | "eyeColor" | "top" | "bottom" | "shoes" | "accent";

const thumbCache = new Map<string, string | null>();

/** A still of this avatar wearing one option, drawn a moment after it is asked for. */
function useThumb(doc: AvatarDoc, frame: ThumbFrame, order: number): string | null {
  const key = `${frame}:${JSON.stringify(doc)}`;
  const [url, setUrl] = useState<string | null>(() => thumbCache.get(key) ?? null);
  useEffect(() => {
    const cached = thumbCache.get(key);
    if (cached !== undefined) {
      setUrl(cached);
      return;
    }
    // Stagger the drawing so a row of choices never blocks a tap.
    const timer = window.setTimeout(
      () => {
        if (thumbCache.size > 400) thumbCache.clear();
        const drawn = renderThumb(doc, frame);
        thumbCache.set(key, drawn);
        setUrl(drawn);
      },
      60 + order * 22,
    );
    return () => window.clearTimeout(timer);
    // The key already captures the document and the frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return url;
}

function Choice({
  doc,
  frame,
  order,
  label,
  selected,
  onPick,
}: {
  doc: AvatarDoc;
  frame: ThumbFrame;
  order: number;
  label: string;
  selected: boolean;
  onPick: () => void;
}) {
  const url = useThumb(doc, frame, order);
  return (
    <button
      type="button"
      className={`cb-choice${selected ? " selected" : ""}`}
      aria-pressed={selected}
      onClick={onPick}
    >
      <span className="cb-thumb">{url && <img src={url} alt="" draggable={false} />}</span>
      <span className="cb-choice-label">{label}</span>
    </button>
  );
}

export interface AvatarBuilderProps {
  value: AvatarDoc;
  onChange: (doc: AvatarDoc) => void;
}

export function AvatarBuilder({ value, onChange }: AvatarBuilderProps) {
  const [tab, setTab] = useState<Tab>("body");
  const [facing, setFacing] = useState(0);
  const history = useRef<AvatarDoc[]>([]);
  const [canUndo, setCanUndo] = useState(false);

  const commit = (next: AvatarDoc, faceFront = true) => {
    history.current.push(value);
    if (history.current.length > 30) history.current.shift();
    setCanUndo(true);
    onChange(next);
    if (faceFront) setFacing((n) => n + 1);
  };
  const set = (patch: Partial<AvatarDoc>) => commit({ ...value, ...patch });
  const undo = () => {
    const previous = history.current.pop();
    setCanUndo(history.current.length > 0);
    if (previous) {
      onChange(previous);
      setFacing((n) => n + 1);
    }
  };

  const choices = (
    label: string,
    field: ChoiceField,
    options: readonly CatalogEntry[],
    frame: ThumbFrame,
  ) => {
    const current = value[field] ?? DEFAULTS[field];
    return (
      <div className="cb-row">
        <span className="cb-label">{label}</span>
        <div className={`cb-choices cb-choices-${frame}`}>
          {options.map((option, index) => (
            <Choice
              key={option.id}
              doc={{ ...value, [field]: option.id }}
              frame={frame}
              order={index}
              label={option.label}
              selected={current === option.id}
              onPick={() => set({ [field]: option.id })}
            />
          ))}
        </div>
      </div>
    );
  };

  const swatches = (label: string, field: ColorField, colors: readonly string[]) => {
    const current = (value[field] ?? DEFAULT_ACCENT).toLowerCase();
    const custom = !colors.includes(current);
    return (
      <div className="cb-row">
        <span className="cb-label">{label}</span>
        <div className="cb-swatches">
          {colors.map((hex) => (
            <button
              key={hex}
              type="button"
              className={`cb-swatch${current === hex ? " selected" : ""}`}
              style={{ background: hex }}
              aria-pressed={current === hex}
              aria-label={`${label} ${hex}`}
              onClick={() => set({ [field]: hex })}
            />
          ))}
          <label
            className={`cb-swatch cb-mix${custom ? " selected" : ""}`}
            style={custom ? { background: current } : undefined}
            title="Mix your own color"
          >
            <span aria-hidden="true">{custom ? "" : "+"}</span>
            <input
              type="color"
              value={current}
              aria-label={`${label}: mix your own color`}
              onChange={(event) => commit({ ...value, [field]: event.target.value }, false)}
            />
          </label>
        </div>
      </div>
    );
  };

  const closeUp = tab === "face" || tab === "hair" || tab === "extras";

  return (
    <div className="clay-builder">
      <div className="cb-stage">
        <span className="cb-tape" aria-hidden="true">
          little you
        </span>
        <div className="cb-canvas">
          <AvatarStage doc={value} turntable zoom={closeUp ? "bust" : "full"} facing={facing} />
        </div>
        <p className="cb-hint">drag to turn me around</p>
        <div className="cb-stage-actions">
          <button
            type="button"
            className="btn small"
            onClick={() => commit(randomAvatar(createRng(crypto.randomUUID())))}
          >
            <span aria-hidden="true">⚄</span> Surprise me
          </button>
          <button type="button" className="btn small ghost" onClick={undo} disabled={!canUndo}>
            ↶ Undo
          </button>
        </div>
      </div>

      <div className="cb-bench">
        <div className="cb-tabs" role="tablist" aria-label="Parts of your avatar">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`cb-tab${tab === t.id ? " selected" : ""}`}
              onClick={() => {
                setTab(t.id);
                setFacing((n) => n + 1);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="cb-panel" role="tabpanel" key={tab}>
          {tab === "body" && (
            <>
              {choices("Shape", "build", BUILDS, "figure")}
              {swatches("Skin", "skin", SKIN_TONES)}
            </>
          )}
          {tab === "face" && (
            <>
              {choices("Eyes", "eyeStyle", EYE_STYLES, "head")}
              {swatches("Eye color", "eyeColor", EYE_COLORS)}
              {choices("Mouth", "mouth", MOUTHS, "head")}
              {choices("Cheeks", "cheeks", CHEEKS, "head")}
              {choices("Facial hair", "facialHair", FACIAL_HAIR, "head")}
            </>
          )}
          {tab === "hair" && (
            <>
              {choices("Style", "hairStyle", HAIR_STYLES, "head")}
              {swatches("Hair color", "hairColor", HAIR_COLORS)}
            </>
          )}
          {tab === "outfit" && (
            <>
              {choices("Top", "outfit", OUTFITS, "outfit")}
              {swatches("Top color", "top", OUTFIT_COLORS)}
              {choices("Decoration", "pattern", PATTERNS, "chest")}
              {swatches("Decoration color", "accent", ACCENT_COLORS)}
              {swatches("Trousers", "bottom", OUTFIT_COLORS)}
              {swatches("Shoes", "shoes", OUTFIT_COLORS)}
            </>
          )}
          {tab === "extras" && (
            <>
              {choices("Wear something", "accessory", ACCESSORIES, "head")}
              {choices("Carry something", "held", HELD, "outfit")}
              {swatches("Their color", "accent", ACCENT_COLORS)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
