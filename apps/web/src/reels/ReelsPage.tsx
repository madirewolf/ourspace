import { useCallback, useEffect, useRef, useState } from "react";
import { formatReelLength, REEL_TOPICS, reelTopic } from "@ourspace/core";
import { useApp } from "../store";
import { goTo } from "../navigation";
import { cloudEnabled } from "../backend/client";
import { useSession } from "../backend/session";
import { useDocumentTitle } from "../components/useDocumentTitle";
import { fetchReels, removeReel, type Author, type Reel } from "./reelsData";
import { ShareReelForm } from "./ShareReelForm";
import "./reels.css";

/**
 * Reels you choose. A viewer picks a topic and sees only that topic's reels,
 * newest first. Every few reels the feed stops and asks whether to go on:
 * no autoplay, no endless scroll, no ranking, no counts.
 */
export function ReelsPage({ topic }: { topic?: string }) {
  const chosen = reelTopic(topic);
  useDocumentTitle(chosen ? `${chosen.label} reels` : "Reels");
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
            {author ? "+ share a reel" : "sign in to share"}
          </button>
        </div>
      </nav>

      <TopicTabs current={chosen?.id} />

      <main className="reels-main">
        {chosen ? (
          <TopicFeed key={`${chosen.id}:${refresh}`} topic={chosen.id} author={author} />
        ) : (
          <TopicPicker />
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

function TopicTabs({ current }: { current?: string }) {
  const tabs = useApp((s) => s.reelTabs);
  const setReelTab = useApp((s) => s.setReelTab);
  const shown = current && !tabs.includes(current) ? [...tabs, current] : tabs;

  return (
    <div className="reel-tabs" role="tablist" aria-label="Your reel topics">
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
      <button
        type="button"
        className={`reel-tab add ${current ? "" : "active"}`}
        onClick={() => goTo({ name: "reels" })}
      >
        + topics
      </button>
    </div>
  );
}

function TopicPicker() {
  const tabs = useApp((s) => s.reelTabs);
  const setReelTab = useApp((s) => s.setReelTab);
  return (
    <section className="reel-picker">
      <h1 className="display">What do you want to watch?</h1>
      <p className="reel-picker-lede">
        Pick a topic and you'll see only that. Newest first, a few at a time. Nothing here decides
        for you, and nothing tracks what you watch.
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

/* ---------------------------------------------------------------- feed */

type FeedState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; reels: Reel[]; cursor: string | null; batches: number };

function TopicFeed({ topic, author }: { topic: string; author: Author | null }) {
  const label = reelTopic(topic)?.label ?? topic;
  const [state, setState] = useState<FeedState>({ status: "loading" });
  const [loadingMore, setLoadingMore] = useState(false);
  /** The one YouTube reel whose player is loaded; others stay as paper cards. */
  const [activeEmbed, setActiveEmbed] = useState<string | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchReels(topic).then(
      (page) => {
        if (!cancelled) setState({ status: "ready", ...page, batches: 1 });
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
      const page = await fetchReels(topic, state.cursor);
      setState({
        status: "ready",
        reels: [...state.reels, ...page.reels],
        cursor: page.cursor,
        batches: state.batches + 1,
      });
    } catch {
      setState({ status: "error" });
    } finally {
      setLoadingMore(false);
    }
  };

  // Only one reel plays at a time.
  const onPlay = useCallback((playing: HTMLVideoElement | null) => {
    feedRef.current?.querySelectorAll("video").forEach((video) => {
      if (video !== playing) video.pause();
    });
    if (playing) setActiveEmbed(null);
  }, []);

  const onRemove = async (reel: Reel) => {
    await removeReel(reel);
    setState((s) =>
      s.status === "ready" ? { ...s, reels: s.reels.filter((r) => r.id !== reel.id) } : s,
    );
  };

  if (state.status === "loading") {
    return (
      <div className="reel-empty" role="status">
        finding {label.toLowerCase()} reels…
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="reel-empty" role="alert">
        Couldn't reach ourspace just now. Try again in a moment.
      </div>
    );
  }
  if (state.reels.length === 0) {
    return (
      <div className="reel-empty">
        <strong>No {label.toLowerCase()} reels yet.</strong>
        <span>Know how to do something? Teach it in three minutes or less.</span>
      </div>
    );
  }

  return (
    <div className="reel-feed" ref={feedRef}>
      {state.reels.map((reel) => (
        <ReelCard
          key={reel.id}
          reel={reel}
          own={author?.userId === reel.ownerId}
          embedOpen={activeEmbed === reel.id}
          onOpenEmbed={() => {
            onPlay(null);
            setActiveEmbed(reel.id);
          }}
          onPlay={onPlay}
          onRemove={onRemove}
        />
      ))}
      <StoppingPoint
        label={label}
        seen={state.reels.length}
        more={state.cursor !== null}
        loading={loadingMore}
        onMore={() => void loadMore()}
      />
    </div>
  );
}

function ReelCard({
  reel,
  own,
  embedOpen,
  onOpenEmbed,
  onPlay,
  onRemove,
}: {
  reel: Reel;
  own: boolean;
  embedOpen: boolean;
  onOpenEmbed: () => void;
  onPlay: (video: HTMLVideoElement) => void;
  onRemove: (reel: Reel) => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const ownProfile = useApp((s) => s.profile?.username);
  const openCreator = () =>
    goTo(
      reel.username === ownProfile
        ? { name: "profile" }
        : { name: "visitor", username: reel.username },
    );

  return (
    <article className="reel-card">
      {reel.youtubeId ? (
        embedOpen ? (
          <iframe
            className="reel-video"
            src={`https://www.youtube-nocookie.com/embed/${reel.youtubeId}?autoplay=1&playsinline=1&rel=0`}
            title={reel.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          // Nothing is requested from YouTube until the viewer asks to play.
          <button type="button" className="reel-video reel-embed-cover" onClick={onOpenEmbed}>
            <span className="reel-embed-play" aria-hidden="true">
              ▶
            </span>
            <strong>{reel.title}</strong>
            <span>plays from YouTube when you tap</span>
          </button>
        )
      ) : (
        <video
          className="reel-video"
          src={reel.src}
          controls
          playsInline
          preload="metadata"
          onPlay={(e) => onPlay(e.currentTarget)}
        />
      )}
      <div className="reel-meta">
        <h2>{reel.title}</h2>
        {reel.note && <p>{reel.note}</p>}
        <div className="reel-byline">
          {reel.youtubeId && (
            <a
              className="reel-source"
              href={`https://www.youtube.com/watch?v=${reel.youtubeId}`}
              target="_blank"
              rel="noreferrer noopener"
            >
              {reel.credit ? `by ${reel.credit} on YouTube ↗` : "on YouTube ↗"}
            </a>
          )}
          {reel.username ? (
            <button type="button" className="reel-creator" onClick={openCreator}>
              {reel.youtubeId ? "picked by " : ""}@{reel.username}
            </button>
          ) : (
            <span>starter pick</span>
          )}
          {reel.durationSeconds !== null && <span>{formatReelLength(reel.durationSeconds)}</span>}
          <span>{new Date(reel.createdAt).toLocaleDateString()}</span>
          {own &&
            (confirming ? (
              <span className="reel-confirm">
                remove for good?
                <button
                  type="button"
                  className="nav-link"
                  disabled={removing}
                  onClick={() => {
                    setRemoving(true);
                    onRemove(reel).catch(() => {
                      setRemoving(false);
                      setConfirming(false);
                    });
                  }}
                >
                  yes, remove
                </button>
                <button type="button" className="nav-link" onClick={() => setConfirming(false)}>
                  keep
                </button>
              </span>
            ) : (
              <button type="button" className="nav-link" onClick={() => setConfirming(true)}>
                remove
              </button>
            ))}
        </div>
      </div>
    </article>
  );
}

function StoppingPoint({
  label,
  seen,
  more,
  loading,
  onMore,
}: {
  label: string;
  seen: number;
  more: boolean;
  loading: boolean;
  onMore: () => void;
}) {
  const hasSpace = useApp((s) => s.profile !== null);
  return (
    <section className="reel-stop" aria-label="Stopping point">
      {more ? (
        <>
          <strong>
            That's {seen} {label.toLowerCase()} reels.
          </strong>
          <span>A good place to pause. Keep going only if you want to.</span>
        </>
      ) : (
        <>
          <strong>You've seen every {label.toLowerCase()} reel.</strong>
          <span>That's the end. Nothing more is hiding below.</span>
        </>
      )}
      <div className="reel-stop-actions">
        {more && (
          <button type="button" className="btn small" disabled={loading} onClick={onMore}>
            {loading ? "loading…" : "show a few more"}
          </button>
        )}
        <button type="button" className="btn small" onClick={() => goTo({ name: "reels" })}>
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
