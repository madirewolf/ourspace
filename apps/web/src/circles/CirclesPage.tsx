import { useMemo, useState } from "react";
import {
  TIME_SLOTS,
  createRng,
  explainFit,
  formCircles,
  getInterest,
  sampleNeighbours,
  type CircleAnswers,
  type MeetAgainVote,
} from "@ourspace/core";
import { randomAvatar } from "@ourspace/avatar";
import { useApp } from "../store";
import { goTo, withTransition } from "../navigation";
import { useDocumentTitle } from "../components/useDocumentTitle";
import { CircleTaps } from "./CircleTaps";

const ME = "me";
/** Practice town size. Real matching will use real people near you. */
const PRACTICE_NEIGHBOURS = 60;

export function CirclesPage() {
  useDocumentTitle("Your circle");
  const profile = useApp((s) => s.profile);
  const answers = useApp((s) => s.circleAnswers);
  const votes = useApp((s) => s.circleVotes);
  const pastVotes = useApp((s) => s.circlePastVotes);
  const round = useApp((s) => s.circleRound);
  const setAnswers = useApp((s) => s.setCircleAnswers);
  const vote = useApp((s) => s.voteMeetAgain);
  const nextRound = useApp((s) => s.nextCircleRound);
  const [editing, setEditing] = useState(false);

  const home = () => goTo({ name: "profile" });

  if (!answers || editing) {
    return (
      <div className="circles-shell">
        <CirclesNav onBack={home} />
        <main className="circles">
          <CircleTaps
            initial={answers}
            onCancel={() => (answers ? withTransition(() => setEditing(false)) : home())}
            onDone={(next) =>
              withTransition(() => {
                setAnswers(next);
                setEditing(false);
              })
            }
          />
        </main>
      </div>
    );
  }

  return (
    <div className="circles-shell">
      <CirclesNav onBack={home} />
      <main className="circles">
        <MyCircle
          answers={answers}
          myName={profile?.name ?? "You"}
          seed={profile?.username ?? "guest"}
          votes={votes}
          pastVotes={pastVotes}
          round={round}
          onVote={vote}
          onNextRound={() => withTransition(nextRound)}
        />
        <div className="circles-row circles-manage">
          <button type="button" className="btn small ghost" onClick={() => setEditing(true)}>
            Change my answers
          </button>
          <button
            type="button"
            className="btn small danger"
            onClick={() => withTransition(() => setAnswers(null))}
          >
            Delete my answers
          </button>
        </div>
      </main>
    </div>
  );
}

function CirclesNav({ onBack }: { onBack: () => void }) {
  return (
    <nav className="site-nav">
      <button type="button" className="nav-link" onClick={onBack}>
        ← my space
      </button>
    </nav>
  );
}

function MyCircle({
  answers,
  myName,
  seed,
  votes,
  pastVotes,
  round,
  onVote,
  onNextRound,
}: {
  answers: CircleAnswers;
  myName: string;
  seed: string;
  votes: Record<string, boolean>;
  pastVotes: Record<string, boolean>;
  round: number;
  onVote: (memberId: string, again: boolean | null) => void;
  onNextRound: () => void;
}) {
  const town = useMemo(
    () =>
      sampleNeighbours(PRACTICE_NEIGHBOURS, seed, {
        city: answers.city,
        ...(answers.point ? { point: answers.point } : {}),
        ageBand: answers.ageBand,
      }),
    [answers.city, answers.point, answers.ageBand, seed],
  );

  const result = useMemo(() => {
    // Practice neighbours answer "meet again?" the same way you did, so you
    // can see how mutual yeses keep people together and a "no" splits them.
    const allVotes: MeetAgainVote[] = Object.entries(pastVotes).flatMap(([id, again]) => [
      { from: ME, to: id, again },
      { from: id, to: ME, again },
    ]);
    const people = [{ id: ME, answers }, ...town];
    const { circles } = formCircles(people, { seed: `${seed}:round-${round}`, votes: allVotes });
    return circles.find((c) => c.memberIds.includes(ME)) ?? null;
  }, [answers, town, pastVotes, round, seed]);

  const names = useMemo(() => new Map(town.map((p) => [p.id, p])), [town]);

  if (!result) {
    return (
      <section className="circles-card card">
        <span className="module-code">YOUR CIRCLE // WAITING</span>
        <h1>Not enough people near you yet</h1>
        <p>
          We only put people together when everyone is close by, free at the same time and into the
          same thing. Try picking another time slot or a wider distance, or check back as more
          people join.
        </p>
      </section>
    );
  }

  const anchor = getInterest(result.anchor);
  const slot = TIME_SLOTS.find((t) => t.id === result.slot)?.label ?? result.slot;
  const others = result.memberIds.filter((id) => id !== ME);
  const voted = others.filter((id) => votes[id] !== undefined).length;

  return (
    <>
      <p className="circles-practice" role="note">
        Practice mode: these neighbours are made-up people so you can try circles before others near
        you join.
      </p>
      <section className="circles-card card">
        <span className="module-code">
          YOUR CIRCLE // ROUND {round} // {result.memberIds.length} PEOPLE
        </span>
        <h1>
          <span aria-hidden="true">{anchor?.emoji}</span> {anchor?.label ?? result.anchor} circle
        </h1>
        <p className="circles-plan">
          First idea: {anchor?.activity ?? "something you all like"}. {slot}, somewhere public.
        </p>
        {result.explorerId === ME && (
          <p className="circles-fine">
            You have this circle's wider horizons seat: {anchor?.label.toLowerCase()} sits next to
            things you picked, so it's a chance to try something a little new.
          </p>
        )}
        <ul className="circles-members">
          <li className="circles-member you">
            <Badge id={ME} name={myName} />
            <div>
              <strong>{myName}</strong> <small>(you)</small>
            </div>
          </li>
          {others.map((id) => {
            const person = names.get(id);
            if (!person) return null;
            const reasons = explainFit(answers, person.answers);
            return (
              <li key={id} className="circles-member">
                <Badge id={id} name={person.name} />
                <div className="circles-member-body">
                  <strong>{person.name}</strong>
                  {id === result.explorerId && (
                    <span className="circles-explorer" title="Someone from a neighbouring interest">
                      wider horizons seat
                    </span>
                  )}
                  <ul className="circles-reasons">
                    {reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                  <div
                    className="circles-vote"
                    role="group"
                    aria-label={`Meet ${person.name} again?`}
                  >
                    <span>After you've met: meet again?</span>
                    <button
                      type="button"
                      className={`btn tiny${votes[id] === true ? " primary" : ""}`}
                      aria-pressed={votes[id] === true}
                      onClick={() => onVote(id, votes[id] === true ? null : true)}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      className={`btn tiny${votes[id] === false ? " danger confirming" : ""}`}
                      aria-pressed={votes[id] === false}
                      onClick={() => onVote(id, votes[id] === false ? null : false)}
                    >
                      Not again
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="circles-fine">
          Your answers are private. Nobody is told how you voted. If you both say yes, you're likely
          to land in the same circle next round. One "not again" means you won't be grouped again.
        </p>
        <div className="circles-footer">
          <span className="circles-fine">
            {voted}/{others.length} answered
          </span>
          <button type="button" className="btn small primary" onClick={onNextRound}>
            Next round →
          </button>
        </div>
      </section>
    </>
  );
}

function Badge({ id, name }: { id: string; name: string }) {
  const look = randomAvatar(createRng(`circle-badge:${id}`));
  return (
    <span
      className="circles-badge"
      aria-hidden="true"
      style={{ background: look.top, color: look.hairColor, borderColor: look.skin }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
