import { useState, type FormEvent } from "react";
import type { ProfileDoc } from "@ourspace/core";
import { isUsernameAvailable, normalizeUsername, usernameProblem } from "../backend/profiles";
import { claimLocalProfile, signOut, useSession } from "../backend/session";
import { withTransition } from "../navigation";

/**
 * Shown after sign-in when this account has no saved space yet but the
 * browser holds one: made before accounts existed, or one whose username
 * was claimed by someone else a moment before it saved.
 */
export function ClaimSpace({
  profile,
  taken,
  onStartFresh,
}: {
  profile: ProfileDoc;
  taken: boolean;
  onStartFresh: () => void;
}) {
  const userId = useSession((s) => s.userId);
  const email = useSession((s) => s.email);
  const [username, setUsername] = useState(() => normalizeUsername(profile.username));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    taken ? `@${profile.username} was just taken. Pick another.` : "",
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = usernameProblem(username);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      if (!(await isUsernameAvailable(username, userId ?? undefined))) {
        setError(`@${username} is taken. Try another.`);
        return;
      }
      withTransition(() => claimLocalProfile({ ...profile, username }));
    } catch {
      setError("Couldn't reach ourspace. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="gateway-shell">
      <div className="auth-scrim" role="presentation">
        <section
          className="auth-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="claim-title"
        >
          <div className="window-bar">
            <span>move_in.exe</span>
          </div>
          <form onSubmit={(e) => void submit(e)}>
            <div className="auth-icon">⌂</div>
            <p className="eyebrow">{email ? `SIGNED IN AS ${email.toUpperCase()}` : "SIGNED IN"}</p>
            <h2 id="claim-title">
              {taken ? "Choose a new username" : `Bring ${profile.name}'s space with you?`}
            </h2>
            <p className="auth-copy">
              {taken
                ? "Everything else is ready. Your space saves as soon as the username is yours."
                : "This browser holds a space made before accounts existed. Moving it in uploads its images, so it shows up on every device you sign in on."}
            </p>
            <label className="field">
              <span>Username</span>
              <div className="prefixed-input">
                <b>@</b>
                <input
                  value={username}
                  onChange={(e) => {
                    setUsername(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9_]/g, "")
                        .slice(0, 20),
                    );
                    setError("");
                  }}
                />
              </div>
              <small>Lowercase letters, numbers and underscores, 3 to 20.</small>
            </label>
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? "Checking…" : taken ? "Save my space ↗" : "Move it in ↗"}
            </button>
            {!taken && (
              <button type="button" className="auth-text-btn" onClick={onStartFresh}>
                Start a fresh space instead
              </button>
            )}
            <button type="button" className="auth-text-btn" onClick={() => void signOut()}>
              Log out
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
