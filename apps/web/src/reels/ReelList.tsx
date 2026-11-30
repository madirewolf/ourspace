import { useCallback, useRef, useState, type ReactNode } from "react";
import { formatReelLength } from "@ourspace/core";
import { useApp } from "../store";
import { goTo } from "../navigation";
import { removeReel, type Reel } from "./reelsData";
import "./reels.css";

/**
 * A stack of videos. Only one plays at a time, nothing starts by itself, and
 * a video shared by link asks nothing of YouTube until the viewer taps play.
 */
export function ReelList({
  reels,
  viewerId,
  why,
  onRemoved,
  children,
}: {
  reels: Reel[];
  /** The signed-in viewer, so they can remove their own videos. */
  viewerId?: string | null;
  /** Plain reasons this video is here, shown under "why am I seeing this?". */
  why?: (reel: Reel) => string[];
  onRemoved?: (reel: Reel) => void;
  children?: ReactNode;
}) {
  const [activeEmbed, setActiveEmbed] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const quiet = useCallback((playing: HTMLVideoElement | null) => {
    listRef.current?.querySelectorAll("video").forEach((video) => {
      if (video !== playing) video.pause();
    });
    if (playing) setActiveEmbed(null);
  }, []);

  return (
    <div className="reel-feed" ref={listRef}>
      {reels.map((reel) => (
        <ReelCard
          key={reel.id}
          reel={reel}
          own={Boolean(viewerId) && viewerId === reel.ownerId}
          embedOpen={activeEmbed === reel.id}
          onOpenEmbed={() => {
            quiet(null);
            setActiveEmbed(reel.id);
          }}
          onPlay={quiet}
          reasons={why?.(reel)}
          onRemoved={onRemoved}
        />
      ))}
      {children}
    </div>
  );
}

function ReelCard({
  reel,
  own,
  embedOpen,
  onOpenEmbed,
  onPlay,
  reasons,
  onRemoved,
}: {
  reel: Reel;
  own: boolean;
  embedOpen: boolean;
  onOpenEmbed: () => void;
  onPlay: (video: HTMLVideoElement) => void;
  reasons?: string[];
  onRemoved?: (reel: Reel) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const ownProfile = useApp((s) => s.profile?.username);
  const saved = useApp((s) => s.savedReels.some((r) => r.id === reel.id));
  const setReelSaved = useApp((s) => s.setReelSaved);
  const openCreator = () =>
    goTo(
      reel.username === ownProfile
        ? { name: "profile" }
        : { name: "visitor", username: reel.username },
    );
  const remove = () => {
    setRemoving(true);
    removeReel(reel).then(
      () => {
        setReelSaved(reel, false);
        onRemoved?.(reel);
      },
      () => {
        setRemoving(false);
        setConfirming(false);
      },
    );
  };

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
          <button
            type="button"
            className={`reel-save${saved ? " saved" : ""}`}
            aria-pressed={saved}
            onClick={() => setReelSaved(reel, !saved)}
          >
            {saved ? "✓ saved" : "+ save"}
          </button>
          {own &&
            (confirming ? (
              <span className="reel-confirm">
                remove for good?
                <button type="button" className="nav-link" disabled={removing} onClick={remove}>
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
        {reasons && reasons.length > 0 && (
          <details className="reel-why">
            <summary>why am I seeing this?</summary>
            <ul>
              {reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            <p>Nothing here is chosen from how long you watch or what you linger on.</p>
          </details>
        )}
      </div>
    </article>
  );
}
