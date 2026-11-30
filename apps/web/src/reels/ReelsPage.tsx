import { useEffect, useMemo, useState } from "react";
import {
  hasWatchChoices,
  rankForWatch,
  REEL_TOPICS,
  reelTopic,
  ROUND_SIZES,
  type WatchReason,
} from "@ourspace/core";
import { useApp } from "../store";
import { goTo } from "../navigation";
import { cloudEnabled } from "../backend/client";
import { useSession } from "../backend/session";
import { useDocumentTitle } from "../components/useDocumentTitle";
import { fetchReels, fetchWatchPool, type Author, type Reel } from "./reelsData";
import { ReelList } from "./ReelList";
import { ShareReelForm } from "./ShareReelForm";
import "./reels.css";

const SAVED = "saved";
const TOPICS = "topics";

/**
 * Watch: videos you chose. "Your mix" draws only on topics you picked, people
 * you follow and videos you saved, and each video can say why it is there. A
 * topic tab shows that topic alone, newest first. Videos come in rounds of a
 * size the viewer picks: no autoplay, no endless scroll, no counts.
 */
export function ReelsPage({ topic }: { topic?: string }) {
  const chosen = reelTopic(topic);
  const view = chosen ? chosen.id : topic === SAVED || topic === TOPICS ? topic : "mix";
  useDocumentTitle(chosen ? `${chosen.label} · Watch` : "Watch");
  const author = useAuthor();
  const [sharing, setSharing] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const hasSpace = useApp((s) => s.profile !== null);

  return (
    <div className="reels-shell">
      <nav className="site-nav reels-nav">
        <button
          type="button"
          className="wordmark wordmark-button"
          onClick={() => goTo({ name: "profile" })}
          aria-label={hasSpace ? "Back to your space" : "ourspace home"}
        >
          our<span>space</span>
          <i>★</i>
        </button>
        <div className="reels-nav-actions">
          {hasSpace && (
            <button type="button" className="nav-link" onClick={() => goTo({ name: "profile" })}>
              ← your space
            </button>
          )}
          <button
            type="button"
            className="btn small primary"
            onClick={() => (author ? setSharing(true) : goTo({ name: "profile" }))}
          >
            {author ? "+ share a video" : "sign in to share"}
          </button>
        </div>
      </nav>

      <WatchTabs view={view} />

      <main className="reels-main">
        {view !== TOPICS && <RoundPicker />}
        {chosen ? (
          <TopicFeed key={`${chosen.id}:${refresh}`} topic={chosen.id} author={author} />
        ) : view === SAVED ? (
          <SavedFeed author={author} />
        ) : view === TOPICS ? (
          <TopicPicker />
        ) : (
          <MixFeed key={refresh} author={author} />
        )}
      </main>

      {sharing && author && (
        <ShareReelForm
          author={author}
          initialTopic={chosen?.id}
          onClose={() => setSharing(false)}
          onShared={(reel) => {
            setSharing(false);
            useApp.getState().setReelTab(reel.topic, true);
            if (reel.topic === chosen?.id) setRefresh((n) => n + 1);
            else goTo({ name: "reels", topic: reel.topic });
          }}
        />
      )}
    </div>
  );
}

/** Who would be sharing: the signed-in account, or the local profile offline. */
function useAuthor(): Author | null {
  const profile = useApp((s) => s.profile);
  const ownerId = useApp((s) => s.ownerId);
  const signedOut = useApp((s) => s.signedOut);
  const userId = useSession((s) => s.userId);
  if (!profile) return null;
  if (cloudEnabled) {
    if (!userId || ownerId !== userId) return null;
    return { userId, username: profile.username, name: profile.name };
  }
  if (signedOut) return null;
  return { userId: "local", username: profile.username, name: profile.name };
}

/* ---------------------------------------------------------------- tabs */

function WatchTabs({ view }: { view: string }) {
  const tabs = useApp((s) => s.reelTabs);
  const savedCount = useApp((s) => s.savedReels.length);
  const setReelTab = useApp((s) => s.setReelTab);
  const current = reelTopic(view)?.id;
  const shown = current && !tabs.includes(current) ? [...tabs, current] : tabs;

  return (
    <div className="reel-tabs" role="tablist" aria-label="Watch">
      <button
        type="button"
        role="tab"
        aria-selected={view === "mix"}
        className={`reel-tab ${view === "mix" ? "active" : ""}`}
        onClick={() => goTo({ name: "reels" })}
      >
        your mix
      </button>
      {shown.map((id) => {
        const topic = reelTopic(id);
        if (!topic) return null;
        const active = id === current;
        return (
          <span key={id} className={`reel-tab ${active ? "active" : ""}`}>
            <button
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => goTo({ name: "reels", topic: id })}
            >
              <span aria-hidden="true">{topic.emoji}</span> {topic.label}
            </button>
            <button
              type="button"
              className="reel-tab-remove"
              aria-label={`Remove ${topic.label} from your tabs`}
              onClick={() => {
                setReelTab(id, false);
                if (active) goTo({ name: "reels" });
              }}
            >
              ×
            </button>
          </span>
        );
      })}
      {savedCount > 0 && (
        <button
          type="button"
          role="tab"
          aria-selected={view === SAVED}
          className={`reel-tab ${view === SAVED ? "active" : ""}`}
          onClick={() => goTo({ name: "reels", topic: SAVED })}
        >
          saved
        </button>
      )}
      <button
        type="button"
        className={`reel-tab add ${view === TOPICS ? "active" : ""}`}
        onClick={() => goTo({ name: "reels", topic: TOPICS })}
      >
        + topics
      </button>
    </div>
  );
}

/** How many videos make a round. The viewer sets it; it stays on this device. */
function RoundPicker() {
  const round = useApp((s) => s.reelRound);
  const setReelRound = useApp((s) => s.setReelRound);
  return (
    <div className="reel-round" role="group" aria-label="Videos per round">
      <span>videos per round</span>
      {ROUND_SIZES.map((size) => (
        <button
          key={size}
          type="button"
          aria-pressed={round === size}
          onClick={() => setReelRound(size)}
        >
          {size}
        </button>
      ))}
    </div>
  );
}

function TopicPicker({ lede }: { lede?: string }) {
  const tabs = useApp((s) => s.reelTabs);
  const setReelTab = useApp((s) => s.setReelTab);
  return (
    <section className="reel-picker">
      <h1 className="display">What do you want to watch?</h1>
      <p className="reel-picker-lede">
        {lede ??
          "Pick a topic and you'll see only that. Newest first, a few at a time. Nothing here decides for you, and nothing tracks what you watch."}
      </p>
      <div className="reel-topic-grid">
        {REEL_TOPICS.map((topic) => (
          <button
            key={topic.id}
            type="button"
            className={`reel-topic-card ${tabs.includes(topic.id) ? "kept" : ""}`}
            onClick={() => {
              setReelTab(topic.id, true);
              goTo({ name: "reels", topic: topic.id });
            }}
          >
            <span className="reel-topic-emoji" aria-hidden="true">
              {topic.emoji}
            </span>
            <strong>{topic.label}</strong>
            <span>{topic.blurb}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- feeds */

function Waiting({ children }: { children: string }) {
  return (
    <div className="reel-empty" role="status">
      {children}
    </div>
  );
}

function Unreachable() {
  return (
    <div className="reel-empty" role="alert">
      Couldn't reach ourspace just now. Try again in a moment.
    </div>
  );
}

function reasonText(reason: WatchReason): string {
  switch (reason.kind) {
    case "follow":
      return `You follow @${reason.username}.`;
    case "topic":
      return `You picked ${reelTopic(reason.topic)?.label ?? reason.topic} as a topic.`;
    case "savedMaker":
      return `You saved another video by ${reason.maker}.`;
  }
}

/** Your mix: ranked only from topics, follows and saves. */
function MixFeed({ author }: { author: Author | null }) {
  const topics = useApp((s) => s.reelTabs);
  const follows = useApp((s) => s.orbit);
  const saved = useApp((s) => s.savedReels);
  const round = useApp((s) => s.reelRound);
  const [pool, setPool] = useState<Reel[] | "error" | null>(null);
  const [rounds, setRounds] = useState(1);
  const chose = hasWatchChoices({ topics, follows, saved });

  useEffect(() => {
    if (!chose) return;
    let cancelled = false;
    fetchWatchPool(topics, follows).then(
      (found) => {
        if (!cancelled) setPool(found);
      },
      () => {
        if (!cancelled) setPool("error");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [chose, topics, follows]);

  // Saving a video mid-round shouldn't reshuffle what is on screen, so the
  // order is fixed from the saves as they stood when the videos arrived.
  const [savedAtLoad, setSavedAtLoad] = useState(saved);
  const [rankedFor, setRankedFor] = useState(pool);
  if (rankedFor !== pool) {
    setRankedFor(pool);
    setSavedAtLoad(saved);
  }
  const ranked = useMemo(() => {
    if (!Array.isArray(pool)) return [];
    const byId = new Map(pool.map((reel) => [reel.id, reel]));
    return rankForWatch(pool, { topics, follows, saved: savedAtLoad }).flatMap((pick) => {
      const reel = byId.get(pick.id);
      return reel ? [{ reel, reasons: pick.reasons.map(reasonText) }] : [];
    });
  }, [pool, topics, follows, savedAtLoad]);

  if (!chose) {
    return (
      <TopicPicker lede="Your mix is built only from what you choose: topics you pick, people you follow and videos you save. Pick a topic to start. Nothing here watches how long you look." />
    );
  }
  if (pool === null) return <Waiting>gathering your mix…</Waiting>;
  if (pool === "error") return <Unreachable />;
  if (ranked.length === 0) {
    return (
      <div className="reel-empty">
        <strong>Nothing in your mix yet.</strong>
        <span>Your topics and the people you follow have no videos so far.</span>
        <div className="reel-stop-actions">
          <button
            type="button"
            className="btn small"
            onClick={() => goTo({ name: "reels", topic: TOPICS })}
          >
            pick more topics
          </button>
        </div>
      </div>
    );
  }

  const shown = ranked.slice(0, rounds * round);
  const reasons = new Map(shown.map((entry) => [entry.reel.id, entry.reasons]));
  return (
    <>
      <header className="reel-mix-head">
        <h1 className="display">Your mix</h1>
        <p>
          From your topics, the people you follow and what you saved. Open "why am I seeing this?"
          on any video.
        </p>
      </header>
      <ReelList
        reels={shown.map((entry) => entry.reel)}
        viewerId={author?.userId}
        why={(reel) => reasons.get(reel.id) ?? []}
        onRemoved={(gone) =>
          setPool((list) => (Array.isArray(list) ? list.filter((r) => r.id !== gone.id) : list))
        }
      >
        <StoppingPoint
          what="videos from your mix"
          seen={shown.length}
          more={shown.length < ranked.length}
          onMore={() => setRounds((n) => n + 1)}
        />
      </ReelList>
    </>
  );
}

type FeedState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; reels: Reel[]; cursor: string | null };

/** One topic and nothing else, newest first. */
function TopicFeed({ topic, author }: { topic: string; author: Author | null }) {
  const label = reelTopic(topic)?.label ?? topic;
  const round = useApp((s) => s.reelRound);
  const [state, setState] = useState<FeedState>({ status: "loading" });
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // The round size as it stood on arrival; changing it applies to the next round.
    fetchReels(topic, null, useApp.getState().reelRound).then(
      (page) => {
        if (!cancelled) setState({ status: "ready", ...page });
      },
      () => {
        if (!cancelled) setState({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [topic]);

  const loadMore = async () => {
    if (state.status !== "ready" || !state.cursor) return;
    setLoadingMore(true);
    try {
      const page = await fetchReels(topic, state.cursor, round);
      setState({
        status: "ready",
        reels: [...state.reels, ...page.reels],
        cursor: page.cursor,
      });
    } catch {
      setState({ status: "error" });
    } finally {
      setLoadingMore(false);
    }
  };

  if (state.status === "loading")
    return <Waiting>{`finding ${label.toLowerCase()} videos…`}</Waiting>;
  if (state.status === "error") return <Unreachable />;
  if (state.reels.length === 0) {
    return (
      <div className="reel-empty">
        <strong>No {label.toLowerCase()} videos yet.</strong>
        <span>Know how to do something? Teach it in three minutes or less.</span>
      </div>
    );
  }

  return (
    <ReelList
      reels={state.reels}
      viewerId={author?.userId}
      why={() => [`You opened ${label}. This tab shows only ${label}, newest first.`]}
      onRemoved={(gone) =>
        setState((s) =>
          s.status === "ready" ? { ...s, reels: s.reels.filter((r) => r.id !== gone.id) } : s,
        )
      }
    >
      <StoppingPoint
        what={`${label.toLowerCase()} videos`}
        seen={state.reels.length}
        more={state.cursor !== null}
        loading={loadingMore}
        onMore={() => void loadMore()}
      />
    </ReelList>
  );
}

/** Videos the viewer saved, kept on this device. */
function SavedFeed({ author }: { author: Author | null }) {
  const saved = useApp((s) => s.savedReels);
  const round = useApp((s) => s.reelRound);
  const [rounds, setRounds] = useState(1);
  // Unsaving shouldn't make a card vanish mid-watch; it goes on the next visit.
  const [list] = useState(saved);

  if (list.length === 0) {
    return (
      <div className="reel-empty">
        <strong>Nothing saved yet.</strong>
        <span>Tap "+ save" on a video to keep it here.</span>
      </div>
    );
  }
  const shown = list.slice(0, rounds * round);
  return (
    <ReelList reels={shown} viewerId={author?.userId} why={() => ["You saved this video."]}>
      <StoppingPoint
        what="saved videos"
        seen={shown.length}
        more={shown.length < list.length}
        onMore={() => setRounds((n) => n + 1)}
      />
    </ReelList>
  );
}

function StoppingPoint({
  what,
  seen,
  more,
  loading = false,
  onMore,
}: {
  what: string;
  seen: number;
  more: boolean;
  loading?: boolean;
  onMore: () => void;
}) {
  const hasSpace = useApp((s) => s.profile !== null);
  return (
    <section className="reel-stop" aria-label="Stopping point">
      {more ? (
        <>
          <strong>
            That's {seen} {what}.
          </strong>
          <span>End of the round. A good place to pause; keep going only if you want to.</span>
        </>
      ) : (
        <>
          <strong>You've seen all the {what}.</strong>
          <span>That's the end. Nothing more is hiding below.</span>
        </>
      )}
      <div className="reel-stop-actions">
        {more && (
          <button type="button" className="btn small" disabled={loading} onClick={onMore}>
            {loading ? "loading…" : "another round"}
          </button>
        )}
        <button
          type="button"
          className="btn small"
          onClick={() => goTo({ name: "reels", topic: TOPICS })}
        >
          pick another topic
        </button>
        {hasSpace && (
          <button type="button" className="btn small" onClick={() => goTo({ name: "profile" })}>
            back to your space
          </button>
        )}
      </div>
    </section>
  );
}
