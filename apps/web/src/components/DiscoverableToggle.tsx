import { useState } from "react";
import { setDiscoverable, useSession } from "../backend/session";

/**
 * One tap to show or hide your space in discovery. Hidden spaces still open
 * from a direct link; they just are not listed for strangers.
 */
export function DiscoverableToggle({ className = "btn small ghost" }: { className?: string }) {
  const discoverable = useSession((s) => s.discoverable);
  const [failed, setFailed] = useState(false);
  if (discoverable === null) return null;

  const toggle = async () => {
    setFailed(false);
    try {
      await setDiscoverable(!discoverable);
    } catch {
      setFailed(true);
    }
  };

  return (
    <button
      type="button"
      className={className}
      aria-pressed={discoverable}
      onClick={() => void toggle()}
      title={
        discoverable
          ? "People can find you in discovery. Tap to hide (your link still works)."
          : "Only people with your link can visit. Tap to appear in discovery."
      }
    >
      {failed
        ? "Couldn't save, try again"
        : discoverable
          ? "◎ Listed in discovery"
          : "◌ Hidden from discovery"}
    </button>
  );
}
