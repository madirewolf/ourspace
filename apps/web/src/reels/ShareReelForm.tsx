import { useEffect, useId, useState } from "react";
import {
  parseYouTubeId,
  REEL_LIMITS,
  REEL_TOPICS,
  reelDraftProblems,
  reelLinkProblems,
} from "@ourspace/core";
import {
  DuplicateReelError,
  readVideoDuration,
  shareLinkReel,
  shareReel,
  type Author,
  type Reel,
} from "./reelsData";

interface Picked {
  file: File;
  preview: string;
  seconds: number;
}

export function ShareReelForm({
  author,
  initialTopic,
  onClose,
  onShared,
}: {
  author: Author;
  initialTopic?: string;
  onClose: () => void;
  onShared: (reel: Reel) => void;
}) {
  const ids = useId();
  const [mode, setMode] = useState<"upload" | "link">("upload");
  const [link, setLink] = useState("");
  const [credit, setCredit] = useState("");
  const [duplicate, setDuplicate] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [topic, setTopic] = useState(initialTopic ?? "");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(
    () => () => {
      if (picked) URL.revokeObjectURL(picked.preview);
    },
    [picked],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, sending]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    const seconds = await readVideoDuration(file);
    setPicked({ file, preview: URL.createObjectURL(file), seconds });
  };

  const problems = reelDraftProblems({
    topic,
    title,
    note,
    fileType: picked?.file.type ?? "",
    fileBytes: picked?.file.size ?? 0,
    durationSeconds: picked?.seconds,
  });
  // Before the first try, only complain about the video itself.
  const fileProblems = picked
    ? reelDraftProblems({
        topic: REEL_TOPICS[0]?.id ?? "",
        title: "x",
        note: "",
        fileType: picked.file.type,
        fileBytes: picked.file.size,
        durationSeconds: picked.seconds,
      })
    : [];
  const linkProblems = reelLinkProblems({ topic, title, note, credit, link });
  const shown =
    mode === "link"
      ? tried
        ? linkProblems
        : []
      : tried
        ? picked
          ? problems
          : ["Choose a video."]
        : fileProblems;

  const submit = async () => {
    setTried(true);
    setDuplicate(false);
    const youtubeId = parseYouTubeId(link);
    if (mode === "link" ? linkProblems.length > 0 || !youtubeId : !picked || problems.length > 0) {
      return;
    }
    setSending(true);
    setFailed(false);
    try {
      const reel =
        mode === "link" && youtubeId
          ? await shareLinkReel(author, { topic, title, note, credit, youtubeId })
          : picked
            ? await shareReel(author, {
                topic,
                title,
                note,
                durationSeconds: picked.seconds,
                file: picked.file,
              })
            : null;
      if (reel) onShared(reel);
    } catch (error) {
      if (error instanceof DuplicateReelError) setDuplicate(true);
      else setFailed(true);
      setSending(false);
    }
  };

  return (
    <div className="reel-modal-backdrop" onClick={() => !sending && onClose()}>
      <form
        className="reel-modal card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${ids}-title`}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h2 id={`${ids}-title`}>Share a reel</h2>
        <div className="reel-mode">
          <button type="button" aria-pressed={mode === "upload"} onClick={() => setMode("upload")}>
            my own video
          </button>
          <button type="button" aria-pressed={mode === "link"} onClick={() => setMode("link")}>
            a YouTube link
          </button>
        </div>

        {mode === "upload" ? (
          <>
            <p className="reel-modal-hint">
              Up to 3 minutes and 50 MB. Teach one thing, show one process, share one moment.
            </p>
            <label className="reel-file">
              {picked ? (
                <video src={picked.preview} controls playsInline preload="metadata" />
              ) : (
                <span>choose a video</span>
              )}
              <input
                type="file"
                accept={REEL_LIMITS.types.join(",")}
                onChange={(e) => void choose(e.target.files?.[0])}
              />
            </label>
          </>
        ) : (
          <>
            <p className="reel-modal-hint">
              Found something worth learning from? It stays on YouTube and its maker keeps the
              credit. Short ones work best.
            </p>
            <label htmlFor={`${ids}-link`}>YouTube link</label>
            <input
              id={`${ids}-link`}
              value={link}
              inputMode="url"
              placeholder="https://www.youtube.com/shorts/…"
              onChange={(e) => setLink(e.target.value)}
            />
            <label htmlFor={`${ids}-credit`}>Who made it? (optional)</label>
            <input
              id={`${ids}-credit`}
              value={credit}
              maxLength={REEL_LIMITS.titleMax}
              placeholder="the channel's name"
              onChange={(e) => setCredit(e.target.value)}
            />
          </>
        )}

        <label htmlFor={`${ids}-topic`}>Topic</label>
        <select id={`${ids}-topic`} value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">pick one…</option>
          {REEL_TOPICS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.emoji} {t.label}
            </option>
          ))}
        </select>

        <label htmlFor={`${ids}-name`}>Title</label>
        <input
          id={`${ids}-name`}
          value={title}
          maxLength={REEL_LIMITS.titleMax}
          placeholder="e.g. Folding dumplings, three ways"
          onChange={(e) => setTitle(e.target.value)}
        />

        <label htmlFor={`${ids}-note`}>What will someone learn or feel? (optional)</label>
        <textarea
          id={`${ids}-note`}
          value={note}
          rows={3}
          maxLength={REEL_LIMITS.noteMax}
          onChange={(e) => setNote(e.target.value)}
        />

        {shown.length > 0 && (
          <ul className="reel-problems" role="alert">
            {shown.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        {duplicate && (
          <p className="reel-problems" role="alert">
            That video is already in this topic.
          </p>
        )}
        {failed && (
          <p className="reel-problems" role="alert">
            Couldn't share it just now. Check your connection and try again.
          </p>
        )}

        <div className="reel-modal-actions">
          <button type="button" className="btn small" disabled={sending} onClick={onClose}>
            cancel
          </button>
          <button type="submit" className="btn small primary" disabled={sending}>
            {sending ? "sharing…" : "share"}
          </button>
        </div>
      </form>
    </div>
  );
}
