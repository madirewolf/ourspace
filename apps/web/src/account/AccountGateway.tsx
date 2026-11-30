import { useState, type FormEvent } from "react";
import type { ProfileDoc } from "@ourspace/core";
import { useApp } from "../store";
import { withTransition } from "../navigation";
import { cloudEnabled } from "../backend/client";
import { EmailCodeForm } from "./EmailCodeForm";
import { isNativeApp } from "../native/platform";

interface AccountGatewayProps {
  profile: ProfileDoc | null;
  onCreate: () => void;
}

export function AccountGateway({ profile, onCreate }: AccountGatewayProps) {
  const signIn = useApp((s) => s.signIn);
  const [showLogin, setShowLogin] = useState(!cloudEnabled && profile !== null);
  const [intent, setIntent] = useState<"login" | "create">("login");
  // Cloud mode: everyone signs in first; onboarding follows for new accounts.
  const create = cloudEnabled
    ? () => {
        setIntent("create");
        setShowLogin(true);
      }
    : onCreate;
  const openLogin = () => {
    setIntent("login");
    setShowLogin(true);
  };
  const [username, setUsername] = useState(profile?.username ?? "");
  const [error, setError] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!profile) {
      setError("No local account lives on this device yet. Create one first.");
      return;
    }
    if (username.trim().toLowerCase() !== profile.username.toLowerCase()) {
      setError(`This device only knows @${profile.username}.`);
      return;
    }
    withTransition(signIn);
  };

  return (
    <main className="gateway-shell">
      <nav className="site-nav" aria-label="Main navigation">
        <a className="wordmark" href="#top" aria-label="ourspace home">
          our<span>space</span>
          <i>★</i>
        </a>
        <div className="nav-status">
          <span /> {cloudEnabled ? "doors open" : "saved on this device"}
        </div>
      </nav>

      <section className="gateway-hero" id="top">
        <div className="hero-copy">
          <div className="eyebrow">a handmade home for the things you make</div>
          <h1>
            Your work.
            <br />
            Your world.
            <br />
            <em>Your space.</em>
          </h1>
          <p>
            Build a tiny digital home for everything you make. No feed to please. Just your avatar,
            your rooms, and the people who came to see your work.
          </p>
          <div className="hero-actions">
            <button className="btn primary gateway-cta" type="button" onClick={create}>
              {profile && !cloudEnabled ? "Create a different space" : "Create your space"}{" "}
              <span>↗</span>
            </button>
            <button className="btn ghost" type="button" onClick={openLogin}>
              Log in
            </button>
            {isNativeApp && (
              // In the app: walk around a sample space without an account.
              <button
                className="btn ghost"
                type="button"
                onClick={() => window.location.assign("/?demo=1")}
              >
                Look around first
              </button>
            )}
          </div>
          <div className="hero-proof">
            <span>✦ profile-first</span>
            <span>✦ no algorithm</span>
            <span>✦ built for artists</span>
          </div>
        </div>

        <div className="portal-stack" aria-label="Preview of an ourspace profile">
          <div className="portal-orbit orbit-one" />
          <div className="portal-orbit orbit-two" />
          <div className="portal-window">
            <div className="window-bar">
              <span>ourspace://you</span>
              <div>
                <i />
                <i />
                <i />
              </div>
            </div>
            <div className="portal-screen">
              <div className="pixel-person" aria-hidden="true">
                <span className="pixel-hair" />
                <span className="pixel-head" />
                <span className="pixel-arm left" />
                <span className="pixel-arm right" />
                <span className="pixel-body" />
                <span className="pixel-leg left" />
                <span className="pixel-leg right" />
              </div>
              <div className="portal-copy">
                <small>now visiting</small>
                <strong>@yourname</strong>
                <div className="mini-module">
                  01 / WORKS <b>walk in →</b>
                </div>
                <div className="mini-module hot">
                  02 / SOUNDS <b>play ▶</b>
                </div>
              </div>
            </div>
          </div>
          <span className="sticker sticker-a">
            MAKE
            <br />
            IT
            <br />
            YOURS
          </span>
          <span className="sticker sticker-b">WWW.</span>
        </div>
      </section>

      <section className="gateway-ticker" aria-label="Platform features">
        <div>
          AVATAR BUILDER ✦ WALKABLE GALLERIES ✦ PROFILE SOUNDTRACKS ✦ CREATOR MOODBOARDS ✦ YOUR WORK
          IS THE POINT ✦
        </div>
      </section>

      <section className="gateway-values">
        <article>
          <svg className="value-art" viewBox="0 0 96 80" aria-hidden="true">
            <path d="M14 20 70 12l8 50-58 8z" fill="#7fd6b8" />
            <path d="M20 14 78 16l-2 50-58-2z" fill="#ffc2d4" />
            <path d="M26 10 84 20l-10 50-56-10z" fill="#fff8ef" />
            <path d="M50 52c-14-9-12-22-3-20 3 .6 4 3 4 3s2-3 6-2c8 2 6 13-7 19z" fill="#ff5c8a" />
          </svg>
          <span>01</span>
          <h2>A page, not a feed.</h2>
          <p>Curate a place people choose to visit. Nothing gets buried by an algorithm.</p>
        </article>
        <article>
          <svg className="value-art" viewBox="0 0 96 80" aria-hidden="true">
            <ellipse cx="48" cy="72" rx="30" ry="6" fill="#ffc2d4" />
            <path d="M30 70c-2-18 4-28 18-28s20 10 18 28z" fill="#8f6cf0" />
            <path d="M32 26c0-12 7-18 16-18s16 6 16 18-7 18-16 18-16-6-16-18z" fill="#ffd36e" />
            <circle cx="42" cy="26" r="2.6" fill="#4a1f2b" />
            <circle cx="54" cy="26" r="2.6" fill="#4a1f2b" />
            <path
              d="M43 33c3 3 7 3 10 0"
              stroke="#4a1f2b"
              strokeWidth="2.4"
              fill="none"
              strokeLinecap="round"
            />
          </svg>
          <span>02</span>
          <h2>Sculpt a little you.</h2>
          <p>
            Make a clay you, then walk through galleries of your work and late-night sound rooms.
          </p>
        </article>
        <article>
          <svg className="value-art" viewBox="0 0 96 80" aria-hidden="true">
            <path d="M10 14 74 8l6 60-66 6z" fill="#cdbdff" />
            <circle cx="52" cy="40" r="30" fill="#4a1f2b" />
            <circle cx="52" cy="40" r="21" fill="none" stroke="#7a4560" strokeWidth="2" />
            <circle cx="52" cy="40" r="11" fill="#ff5c8a" />
            <circle cx="52" cy="40" r="3" fill="#fff8ef" />
          </svg>
          <span>03</span>
          <h2>Press play.</h2>
          <p>Pin a favorite song to your profile or take a whole playlist into your sound room.</p>
        </article>
      </section>

      <section className="gateway-promise" aria-labelledby="promise-title">
        <div className="promise-note">
          <span className="promise-pin" aria-hidden="true" />
          <h2 id="promise-title">What we promise</h2>
          <ul>
            <li>You choose what you see. Nothing is pushed at you.</li>
            <li>No endless feed and no tricks to keep you scrolling.</li>
            <li>We do not sell or mine what you make or who you are.</li>
            <li>The goal is real friends, the kind you meet in person.</li>
          </ul>
          <p className="promise-sign">made by hand, for people who make things</p>
        </div>
        <div className="promise-cta">
          <h2>Your corner is waiting.</h2>
          <p>It takes about two minutes, and every part can be changed later.</p>
          <button className="btn primary gateway-cta" type="button" onClick={create}>
            Create your space <span>↗</span>
          </button>
        </div>
      </section>

      {showLogin && (
        <div className="auth-scrim" role="presentation" onMouseDown={() => setShowLogin(false)}>
          <section
            className="auth-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="window-bar">
              <span>the front door</span>
              <button type="button" onClick={() => setShowLogin(false)} aria-label="Close">
                ×
              </button>
            </div>
            {cloudEnabled ? (
              <EmailCodeForm key={intent} intent={intent} />
            ) : (
              <form onSubmit={submit}>
                <div className="auth-icon">♥</div>
                <p className="eyebrow">welcome back</p>
                <h2 id="login-title">Come back in</h2>
                <p className="auth-copy">
                  For now your space is saved only in this browser. Accounts that follow you between
                  devices are on the way.
                </p>
                <label className="field">
                  <span>Username</span>
                  <input
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError("");
                    }}
                    placeholder="yourname"
                    autoFocus
                  />
                </label>
                {error && (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                )}
                <button type="submit" className="btn primary">
                  Enter ourspace ↗
                </button>
                <button type="button" className="auth-text-btn" onClick={onCreate}>
                  {profile ? "Create a different local account" : "No account? Create your space."}
                </button>
                {profile && (
                  <p className="auth-copy">
                    Completing setup replaces @{profile.username} on this browser. You can exit
                    setup before the final step without changing anything.
                  </p>
                )}
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
