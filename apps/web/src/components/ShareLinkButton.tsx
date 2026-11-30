import { useEffect, useState } from "react";
import { profilePath } from "../routes";
import { publicOrigin } from "../native/platform";

/** Copies (or natively shares, on phones) the public link to a space. */
export function ShareLinkButton({
  username,
  name,
  className = "btn ghost",
}: {
  username: string;
  name: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const url = `${publicOrigin()}${profilePath(username)}`;

  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 2200);
    return () => window.clearTimeout(timer);
  }, [state]);

  const share = async () => {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches;
    if (coarse && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `${name} on ourspace`, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return (
    <button
      type="button"
      className={className}
      onClick={() => void share()}
      title={url}
      aria-live="polite"
    >
      {state === "copied" ? "✓ Link copied" : state === "failed" ? url : "⧉ Share link"}
    </button>
  );
}
