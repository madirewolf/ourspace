import { useMemo, useRef, useState } from "react";
import {
  MAX_WALL_PHOTOS,
  PHOTO_PROMPTS,
  TIME_SLOTS,
  assignRoles,
  getInterest,
  guessCards,
  planOptions,
  samplePlanVote,
  sampleWarmupAnswer,
  tallyPlan,
  warmupQuestionFor,
  warmupStage,
  type Circle,
  type Mixer,
} from "@ourspace/core";
import { fileToDataUrl } from "../imageUtils";
import { makeId } from "../ids";
import { sampleArt } from "../sampleArt";
import { useApp } from "../store";

export interface SpaceMember {
  id: string;
  name: string;
  /** Practice neighbours answer for themselves; you and your friends don't. */
  practice: boolean;
}

/**
 * Everything a circle does together before meeting. It all happens in the
 * group: there is nothing here that lets one person reach one other person.
 */
export function CircleSpace({
  circle,
  round,
  meId,
  members,
  mixer,
  mixerWith,
}: {
  circle: Circle;
  round: number;
  meId: string;
  members: SpaceMember[];
  mixer: Mixer | null;
  mixerWith: { label: string; names: string[] } | null;
}) {
  const warmup = useApp((s) => s.circleWarmup);
  const update = useApp((s) => s.updateCircleWarmup);
  const photos = useApp((s) => s.circlePhotos);

  const options = useMemo(() => planOptions(circle), [circle]);
  const planVotes = useMemo(() => {
    const votes: Record<string, string> = {};
    for (const m of members) if (m.practice) votes[m.id] = samplePlanVote(options, m.id);
    if (warmup.planVote) votes[meId] = warmup.planVote;
    return votes;
  }, [members, options, warmup.planVote, meId]);
  const tally = tallyPlan(planVotes, members.length);

  const stage = warmupStage({
    answered: warmup.answer.trim() !== "",
    photosDone: warmup.photosDone || photos.length > 0,
    planChosen: warmup.planVote !== undefined && tally.winner !== undefined,
  });
  const reached = (target: "photos" | "plan" | "ready") =>
    ["question", "photos", "plan", "ready"].indexOf(stage) >=
    ["question", "photos", "plan", "ready"].indexOf(target);

  return (
    <>
      <QuestionCard circle={circle} round={round} meId={meId} members={members} />
      {reached("photos") ? (
        <PhotoWall members={members} meId={meId} onSkip={() => update({ photosDone: true })} />
      ) : (
        <Locked step={2} title="The photo wall" opens="Opens when you've answered the question." />
      )}
      {reached("plan") ? (
        <PlanCard
          circle={circle}
          meId={meId}
          members={members}
          myVote={warmup.planVote}
          counts={tally.counts}
          winner={tally.winner}
          onVote={(planVote) => update({ planVote })}
        />
      ) : (
        <Locked
          step={3}
          title="Pick the plan together"
          opens="Opens after the photo wall. No rush."
        />
      )}
      {reached("ready") && mixer && mixerWith && (
        <MixerCard
          mixer={mixer}
          other={mixerWith}
          answer={warmup.mixer}
          onAnswer={(value) => update({ mixer: value })}
        />
      )}
    </>
  );
}

function Locked({ step, title, opens }: { step: number; title: string; opens: string }) {
  return (
    <section className="circles-card card circles-locked" aria-disabled="true">
      <span className="module-code">step {step} of 3</span>
      <h2>{title}</h2>
      <p className="circles-fine">{opens}</p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Step 1: one easy question, then "who said that?"                    */
/* ------------------------------------------------------------------ */

function QuestionCard({
  circle,
  round,
  meId,
  members,
}: {
  circle: Circle;
  round: number;
  meId: string;
  members: SpaceMember[];
}) {
  const warmup = useApp((s) => s.circleWarmup);
  const update = useApp((s) => s.updateCircleWarmup);
  const [draft, setDraft] = useState("");
  const question = warmupQuestionFor(circle.id, round);
  const others = members.filter((m) => m.id !== meId && m.practice);

  const cards = useMemo(() => {
    const answers: Record<string, string> = { [meId]: warmup.answer };
    // Practice answers: keep them different from each other within a circle.
    const used = new Set<string>();
    for (const m of others) {
      let text = sampleWarmupAnswer(question, m.id);
      if (used.has(text)) text = question.samples.find((sample) => !used.has(sample)) ?? text;
      used.add(text);
      answers[m.id] = text;
    }
    return guessCards(answers, meId, `${circle.id}:${round}`);
    // `others` is derived from members; question from circle and round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warmup.answer, members, circle.id, round, meId]);

  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "?";
  const answered = warmup.answer.trim() !== "";
  const allGuessed = cards.length > 0 && cards.every((c) => warmup.guesses[c.slot] !== undefined);
  const right = cards.filter((c) => warmup.guesses[c.slot] === c.writerId).length;

  return (
    <section className="circles-card card">
      <span className="module-code">step 1 of 3: one easy question</span>
      <h2>{question.text}</h2>
      {!answered ? (
        <form
          className="circles-answer"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) update({ answer: draft.trim() });
          }}
        >
          <input
            value={draft}
            maxLength={140}
            placeholder="One line is plenty"
            aria-label="Your answer"
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="btn small primary" disabled={!draft.trim()}>
            Share with the circle
          </button>
          <p className="circles-fine">
            Everyone's answers stay sealed until you share yours. Fair is fair.
          </p>
        </form>
      ) : (
        <>
          <p className="circles-mine">
            <strong>You:</strong> {warmup.answer}
          </p>
          <h3>Who said that?</h3>
          <p className="circles-fine">
            {warmup.guessesShown
              ? `You matched ${right} of ${cards.length}. Now you know a little about everyone.`
              : "Guess who wrote each one. Nothing to win, it's just a reason to read each other."}
          </p>
          <ul className="circles-cards">
            {cards.map((card) => (
              <li key={card.slot} className="circles-quote">
                <p>“{card.text}”</p>
                {warmup.guessesShown ? (
                  <span className="circles-fine">
                    {nameOf(card.writerId)}
                    {warmup.guesses[card.slot] === card.writerId ? " ✓" : ""}
                  </span>
                ) : (
                  <div className="circles-row" role="group" aria-label="Who wrote this?">
                    {others.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className={`btn tiny${warmup.guesses[card.slot] === m.id ? " primary" : ""}`}
                        aria-pressed={warmup.guesses[card.slot] === m.id}
                        onClick={() =>
                          update({ guesses: { ...warmup.guesses, [card.slot]: m.id } })
                        }
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {!warmup.guessesShown && (
            <div className="circles-footer">
              <span />
              <button
                type="button"
                className="btn small primary"
                onClick={() => update({ guessesShown: true })}
              >
                {allGuessed ? "Show who said what" : "Just show me"}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Step 2: the shared photo wall                                       */
/* ------------------------------------------------------------------ */

function PhotoWall({
  members,
  meId,
  onSkip,
}: {
  members: SpaceMember[];
  meId: string;
  onSkip: () => void;
}) {
  const photos = useApp((s) => s.circlePhotos);
  const add = useApp((s) => s.addCirclePhoto);
  const remove = useApp((s) => s.removeCirclePhoto);
  const skipped = useApp((s) => s.circleWarmup.photosDone);
  const [promptId, setPromptId] = useState(PHOTO_PROMPTS[0]?.id ?? "made");
  const [caption, setCaption] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Practice neighbours pin one or two seeded pictures each.
  const theirs = useMemo(
    () =>
      members
        .filter((m) => m.practice)
        .flatMap((m, index) =>
          PHOTO_PROMPTS.slice(index % 3, (index % 3) + 1 + (index % 2)).map((prompt) => ({
            key: `${m.id}:${prompt.id}`,
            name: m.name,
            prompt: prompt.text,
            src: sampleArt(`wall:${m.id}:${prompt.id}`),
          })),
        ),
    [members],
  );
  const opened = photos.length > 0 || skipped;
  const promptText = (id: string) => PHOTO_PROMPTS.find((p) => p.id === id)?.text ?? "";

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    setBusy(true);
    try {
      const src = await fileToDataUrl(file, 900, 120_000);
      add({ id: makeId(), src, promptId, caption: caption.trim().slice(0, 80) });
      setCaption("");
    } catch {
      setProblem("That file couldn't be read as a picture. Try a JPEG or PNG.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <section className="circles-card card">
      <span className="module-code">step 2 of 3: the photo wall</span>
      <h2>Show the circle a bit of your world</h2>
      <p className="circles-fine">
        Up to {MAX_WALL_PHOTOS} photos, seen only by this circle. The prompts point at your life,
        not your face, so nobody gets picked by looks.
      </p>

      {photos.length < MAX_WALL_PHOTOS && (
        <div className="circles-pin">
          <div className="circles-row" role="group" aria-label="Photo prompt">
            {PHOTO_PROMPTS.map((prompt) => (
              <button
                key={prompt.id}
                type="button"
                className={`btn tiny${promptId === prompt.id ? " primary" : ""}`}
                aria-pressed={promptId === prompt.id}
                onClick={() => setPromptId(prompt.id)}
              >
                {prompt.text}
              </button>
            ))}
          </div>
          <input
            value={caption}
            maxLength={80}
            placeholder="A few words about it (optional)"
            aria-label="Caption"
            onChange={(e) => setCaption(e.target.value)}
          />
          <div className="circles-row">
            <input
              ref={input}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <button
              type="button"
              className="btn small primary"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              {busy ? "Pinning…" : "Pin a photo"}
            </button>
            {!opened && (
              <button type="button" className="btn small ghost" onClick={onSkip}>
                Skip for now
              </button>
            )}
          </div>
          {problem && (
            <p className="circles-fine" role="alert">
              {problem}
            </p>
          )}
        </div>
      )}

      <ul className="circles-wall">
        {photos.map((photo) => (
          <li key={photo.id}>
            <img src={photo.src} alt={photo.caption || promptText(photo.promptId)} />
            <span>
              <strong>You</strong> · {promptText(photo.promptId)}
              {photo.caption ? `: ${photo.caption}` : ""}
            </span>
            <button type="button" className="btn tiny" onClick={() => remove(photo.id)}>
              Take down
            </button>
          </li>
        ))}
        {opened &&
          theirs.map((photo) => (
            <li key={photo.key}>
              <img src={photo.src} alt={`${photo.name}: ${photo.prompt}`} />
              <span>
                <strong>{photo.name}</strong> · {photo.prompt}
              </span>
            </li>
          ))}
      </ul>
      {!opened && (
        <p className="circles-fine">
          {members.filter((m) => m.id !== meId).length} people have pinned photos. They appear when
          you pin one or skip.
        </p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Step 3: choose the plan, get a small job                            */
/* ------------------------------------------------------------------ */

function PlanCard({
  circle,
  meId,
  members,
  myVote,
  counts,
  winner,
  onVote,
}: {
  circle: Circle;
  meId: string;
  members: SpaceMember[];
  myVote: string | undefined;
  counts: Record<string, number>;
  winner: string | undefined;
  onVote: (optionId: string) => void;
}) {
  const options = planOptions(circle);
  const slot = TIME_SLOTS.find((t) => t.id === circle.slot)?.label ?? circle.slot;
  const roles = useMemo(
    () =>
      assignRoles(
        members.map((m) => m.id),
        circle.id,
      ),
    [members, circle.id],
  );
  const settled = myVote !== undefined && winner !== undefined;
  const plan = options.find((o) => o.id === winner);

  return (
    <section className="circles-card card">
      <span className="module-code">step 3 of 3: pick the plan together</span>
      {!settled ? (
        <>
          <h2>What should the first meetup be?</h2>
          <p className="circles-fine">
            {slot}, somewhere public. The plan is set when more than half of you agree.
          </p>
          <div className="circles-choices">
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`circles-choice${myVote === option.id ? " picked" : ""}`}
                aria-pressed={myVote === option.id}
                onClick={() => onVote(option.id)}
              >
                <span aria-hidden="true">{option.emoji}</span>
                <span className="circles-choice-text">{capitalise(option.text)}</span>
                {myVote !== undefined && (
                  <small>
                    {counts[option.id] ?? 0}/{members.length}
                  </small>
                )}
              </button>
            ))}
          </div>
          {myVote !== undefined && winner === undefined && (
            <p className="circles-fine">
              No majority yet. Try another idea, or wait for the others.
            </p>
          )}
        </>
      ) : (
        <>
          <h2>
            <span aria-hidden="true">{plan?.emoji}</span> It's a plan
          </h2>
          <p className="circles-plan">
            {capitalise(plan?.text ?? getInterest(circle.anchor)?.activity ?? "")}. {slot},
            somewhere public. {counts[winner] ?? 0} of {members.length} chose it.
          </p>
          <h3>Everyone gets one small job</h3>
          <ul className="circles-roles">
            {members.map((m) => (
              <li key={m.id} className={m.id === meId ? "you" : ""}>
                <span aria-hidden="true">{roles[m.id]?.emoji}</span>
                <strong>{m.id === meId ? "You" : m.name}</strong> {lowerFirst(roles[m.id]?.text)}
              </li>
            ))}
          </ul>
          <p className="circles-fine">
            Small jobs mean nobody arrives empty-handed or wondering what to say.
          </p>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Circles meeting circles                                             */
/* ------------------------------------------------------------------ */

function MixerCard({
  mixer,
  other,
  answer,
  onAnswer,
}: {
  mixer: Mixer;
  other: { label: string; names: string[] };
  answer: boolean | undefined;
  onAnswer: (value: boolean | undefined) => void;
}) {
  return (
    <section className="circles-card card">
      <span className="module-code">circles meeting circles</span>
      <h2>
        {answer === true
          ? `You're joining up: ${mixer.headcount} people`
          : `The ${other.label} circle is free at the same time`}
      </h2>
      <p className="circles-plan">
        {answer === true
          ? `Your circle and ${listNames(other.names)} share one outing. After it, each circle carries on as before.`
          : `${listNames(other.names)} like things close to yours. Join up for one outing? It only happens if both circles say yes, and your own circle stays your circle.`}
      </p>
      <div className="circles-row">
        <button
          type="button"
          className={`btn small${answer === true ? " primary" : ""}`}
          aria-pressed={answer === true}
          onClick={() => onAnswer(answer === true ? undefined : true)}
        >
          Yes, the more the merrier
        </button>
        <button
          type="button"
          className={`btn small${answer === false ? " primary" : " ghost"}`}
          aria-pressed={answer === false}
          onClick={() => onAnswer(answer === false ? undefined : false)}
        >
          Keep it small this time
        </button>
      </div>
      <p className="circles-fine">
        Practice mode: the other circle and your circle-mates say yes when you do.
      </p>
    </section>
  );
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
function lowerFirst(text: string | undefined): string {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : "";
}
function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
