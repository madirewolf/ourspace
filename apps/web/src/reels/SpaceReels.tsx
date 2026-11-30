import { useEffect, useState } from "react";
import { cloudEnabled } from "../backend/client";
import { useSession } from "../backend/session";
import { goTo } from "../navigation";
import { ReelList } from "./ReelList";
import { fetchReelsByMaker, type Reel } from "./reelsData";

/**
 * A maker's videos, shown on their own space: videos belong to people. A
 * visitor sees nothing here when the maker has shared none.
 */
export function SpaceReels({ username, own = false }: { username: string; own?: boolean }) {
  const [reels, setReels] = useState<Reel[] | null>(null);
  const userId = useSession((s) => s.userId);
  const viewerId = cloudEnabled ? userId : own ? "local" : null;

  useEffect(() => {
    let cancelled = false;
    fetchReelsByMaker(username).then(
      (found) => {
        if (!cancelled) setReels(found);
      },
      () => {
        if (!cancelled) setReels([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [username]);

  if (!reels || (reels.length === 0 && !own)) return null;

  return (
    <section className="card space-reels" id="space-videos">
      <div className="module-head">
        <div className="module-title-wrap">
          <h2 className="module-title">Videos</h2>
          <span className="module-kind">
            {reels.length === 0 ? "NONE YET" : `${reels.length} TO WATCH`}
          </span>
        </div>
        {own && (
          <button type="button" className="btn small" onClick={() => goTo({ name: "reels" })}>
            share one on Watch
          </button>
        )}
      </div>
      {reels.length === 0 ? (
        <p className="empty-hint">
          Videos you share show up here, on your space, as well as on Watch.
        </p>
      ) : (
        <ReelList
          reels={reels}
          viewerId={own ? viewerId : null}
          onRemoved={(gone) => setReels((list) => list?.filter((r) => r.id !== gone.id) ?? null)}
        />
      )}
    </section>
  );
}
