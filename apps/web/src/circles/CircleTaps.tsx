import { useState } from "react";
import { useApp } from "../store";
import {
  AGE_BANDS,
  ENERGIES,
  INTERESTS,
  MAX_INTERESTS,
  MIN_INTERESTS,
  REACHES,
  SEEKING,
  TIME_SLOTS,
  answersComplete,
  interestsFromCrafts,
  roughenPoint,
  type CircleAnswers,
  type TimeSlot,
} from "@ourspace/core";

type Step = "interests" | "where" | "when" | "energy" | "seeking" | "age";
const STEPS: Step[] = ["interests", "where", "when", "energy", "seeking", "age"];

/** Why each question is asked, shown under it. Nothing is asked "just in case". */
const WHY: Record<Step, string> = {
  interests: "Circles gather around something you already like doing.",
  where:
    "So you are only matched with people you can actually meet. We keep a rough area, never your address.",
  when: "Everyone in a circle has to be free at the same time.",
  energy:
    "A calm book person and a loud dance person can be friends, but a first meetup goes better at a shared pace.",
  seeking: "Some people want close friends, some want a crew for an activity.",
  age: "Circles stay within a similar age. People under 18 only meet people under 18.",
};

const TITLES: Record<Step, string> = {
  interests: `Pick ${MIN_INTERESTS} to ${MAX_INTERESTS} things you'd happily do with new people`,
  where: "Where are you, roughly?",
  when: "When are you usually free?",
  energy: "What's your kind of hangout?",
  seeking: "What are you hoping to find?",
  age: "Your age range",
};

export function CircleTaps({
  initial,
  onDone,
  onCancel,
}: {
  initial: CircleAnswers | null;
  onDone: (answers: CircleAnswers) => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<Step>("interests");
  // Start from what your space already says about you, so nothing is asked twice.
  const [suggested] = useState(() =>
    initial ? [] : interestsFromCrafts(useApp.getState().profile?.crafts ?? []),
  );
  const [draft, setDraft] = useState<Partial<CircleAnswers>>(
    initial ?? { version: 1, interests: suggested, slots: [], city: "", reach: 6 },
  );
  const [locating, setLocating] = useState<"idle" | "busy" | "failed">("idle");
  const index = STEPS.indexOf(step);
  const interests = draft.interests ?? [];
  const slots = draft.slots ?? [];

  const patch = (next: Partial<CircleAnswers>) => setDraft((d) => ({ ...d, ...next }));
  const advance = (next: Partial<CircleAnswers> = {}) => {
    const merged = { ...draft, ...next };
    setDraft(merged);
    const following = STEPS[index + 1];
    if (following) setStep(following);
    else if (answersComplete(merged)) onDone(merged);
  };
  const back = () => {
    const previous = STEPS[index - 1];
    if (previous) setStep(previous);
    else onCancel();
  };

  const toggleInterest = (id: string) => {
    if (interests.includes(id)) patch({ interests: interests.filter((x) => x !== id) });
    else if (interests.length < MAX_INTERESTS) patch({ interests: [...interests, id] });
  };
  const toggleSlot = (id: TimeSlot) =>
    patch({ slots: slots.includes(id) ? slots.filter((x) => x !== id) : [...slots, id] });

  const locate = () => {
    if (!navigator.geolocation) {
      setLocating("failed");
      return;
    }
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Rounded here, before it is kept anywhere: about a 2 km square.
        patch({ point: roughenPoint(position.coords.latitude, position.coords.longitude) });
        setLocating("idle");
      },
      () => setLocating("failed"),
      { enableHighAccuracy: false, maximumAge: 600000, timeout: 10000 },
    );
  };

  return (
    <section className="circles-taps card" aria-labelledby="circle-step-title">
      <div className="circles-progress" aria-label={`Question ${index + 1} of ${STEPS.length}`}>
        {STEPS.map((s, i) => (
          <i key={s} className={i <= index ? "done" : ""} />
        ))}
      </div>
      <h2 id="circle-step-title">{TITLES[step]}</h2>
      <p className="circles-why">{WHY[step]}</p>
      {step === "interests" && suggested.length > 0 && (
        <p className="circles-why">Already picked from your space. Change anything.</p>
      )}

      {step === "interests" && (
        <>
          <div className="circles-grid">
            {INTERESTS.map((interest) => (
              <button
                key={interest.id}
                type="button"
                className={`circles-tile${interests.includes(interest.id) ? " picked" : ""}`}
                aria-pressed={interests.includes(interest.id)}
                onClick={() => toggleInterest(interest.id)}
              >
                <span aria-hidden="true">{interest.emoji}</span>
                {interest.label}
              </button>
            ))}
          </div>
          <Footer
            back={back}
            backLabel="Not now"
            next={() => advance()}
            ready={interests.length >= MIN_INTERESTS}
            hint={`${interests.length} picked`}
          />
        </>
      )}

      {step === "where" && (
        <>
          <label className="circles-field">
            City or town
            <input
              value={draft.city ?? ""}
              maxLength={60}
              placeholder="e.g. Toronto"
              onChange={(e) => patch({ city: e.target.value })}
            />
          </label>
          <div className="circles-row">
            <button type="button" className="btn small ghost" onClick={locate}>
              {draft.point
                ? "Rough area saved ✓"
                : locating === "busy"
                  ? "Finding…"
                  : "Use my rough area"}
            </button>
            {draft.point && (
              <button
                type="button"
                className="btn small ghost"
                onClick={() => {
                  const { point: _drop, ...rest } = draft;
                  void _drop;
                  setDraft(rest);
                }}
              >
                Forget it
              </button>
            )}
          </div>
          <p className="circles-fine">
            {locating === "failed"
              ? "Couldn't get your location. That's fine: we'll match within your city."
              : "Optional. Without it we match anyone in the same city."}
          </p>
          <div className="circles-choices" role="group" aria-label="How far you'll go">
            {REACHES.map((reach) => (
              <button
                key={reach.km}
                type="button"
                className={`circles-choice${draft.reach === reach.km ? " picked" : ""}`}
                aria-pressed={draft.reach === reach.km}
                onClick={() => patch({ reach: reach.km })}
              >
                {reach.label}
              </button>
            ))}
          </div>
          <Footer back={back} next={() => advance()} ready={(draft.city ?? "").trim().length > 0} />
        </>
      )}

      {step === "when" && (
        <>
          <div className="circles-choices" role="group" aria-label="When you're free">
            {TIME_SLOTS.map((slot) => (
              <button
                key={slot.id}
                type="button"
                className={`circles-choice${slots.includes(slot.id) ? " picked" : ""}`}
                aria-pressed={slots.includes(slot.id)}
                onClick={() => toggleSlot(slot.id)}
              >
                {slot.label}
              </button>
            ))}
          </div>
          <Footer back={back} next={() => advance()} ready={slots.length > 0} />
        </>
      )}

      {step === "energy" && (
        <OneTap
          options={ENERGIES.map((e) => ({ id: e.id, label: e.label }))}
          current={draft.energy}
          onPick={(energy) => advance({ energy })}
          back={back}
        />
      )}
      {step === "seeking" && (
        <OneTap
          options={SEEKING.map((s) => ({ id: s.id, label: s.label }))}
          current={draft.seeking}
          onPick={(seeking) => advance({ seeking })}
          back={back}
        />
      )}
      {step === "age" && (
        <OneTap
          options={AGE_BANDS.map((band) => ({ id: band, label: band }))}
          current={draft.ageBand}
          onPick={(ageBand) => advance({ ageBand })}
          back={back}
        />
      )}
    </section>
  );
}

function OneTap<T extends string>({
  options,
  current,
  onPick,
  back,
}: {
  options: { id: T; label: string }[];
  current: T | undefined;
  onPick: (id: T) => void;
  back: () => void;
}) {
  return (
    <>
      <div className="circles-choices">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`circles-choice${current === option.id ? " picked" : ""}`}
            onClick={() => onPick(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="circles-footer">
        <button type="button" className="btn small ghost" onClick={back}>
          ← Back
        </button>
      </div>
    </>
  );
}

function Footer({
  back,
  backLabel = "← Back",
  next,
  ready,
  hint,
}: {
  back: () => void;
  backLabel?: string;
  next: () => void;
  ready: boolean;
  hint?: string;
}) {
  return (
    <div className="circles-footer">
      <button type="button" className="btn small ghost" onClick={back}>
        {backLabel}
      </button>
      {hint && <span className="circles-fine">{hint}</span>}
      <button type="button" className="btn small primary" disabled={!ready} onClick={next}>
        Next →
      </button>
    </div>
  );
}
