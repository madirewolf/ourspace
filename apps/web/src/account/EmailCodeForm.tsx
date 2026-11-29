import { useState, type FormEvent } from "react";
import { sendCode, verifyCode } from "../backend/session";

/**
 * Passwordless sign-in: email, then the 6-digit code from the email. A code
 * (not a link) works when the email is read on a different device. New
 * emails get an account automatically; onboarding follows.
 */
export function EmailCodeForm({ intent }: { intent: "login" | "create" }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const describe = (err: unknown): string => {
    const message = err instanceof Error ? err.message : "";
    if (/rate|too many|seconds/i.test(message)) {
      return "Too many codes requested. Wait a minute, then try again.";
    }
    if (/expired|invalid|token/i.test(message)) {
      return "That code didn't work. Check it, or send a new one.";
    }
    return "Couldn't reach ourspace. Check your connection and try again.";
  };

  const submitEmail = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
      setError("That doesn't look like an email address.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await sendCode(trimmed);
      setStage("code");
    } catch (err) {
      setError(describe(err));
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      // On success the session listener takes over and the gateway closes.
      await verifyCode(email.trim(), code.trim());
    } catch (err) {
      setError(describe(err));
      setBusy(false);
    }
  };

  if (stage === "email") {
    return (
      <form onSubmit={(e) => void submitEmail(e)}>
        <div className="auth-icon">↳</div>
        <p className="eyebrow">
          {intent === "create" ? "CLAIM YOUR SPACE" : "RETURN TO YOURSPACE"}
        </p>
        <h2 id="login-title">{intent === "create" ? "First, your email" : "Log in"}</h2>
        <p className="auth-copy">
          We'll email you a sign-in link or code. No password to remember, and your space follows
          you to every device.
        </p>
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError("");
            }}
            placeholder="you@example.com"
            autoFocus
          />
        </label>
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? "Sending…" : "Email me a code ↗"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={(e) => void submitCode(e)}>
      <div className="auth-icon">✉</div>
      <p className="eyebrow">CHECK YOUR INBOX</p>
      <h2 id="login-title">Enter your code</h2>
      <p className="auth-copy">
        We emailed {email.trim()}. Open the link in that email, or type the code if it shows one. It
        works for one hour.
      </p>
      <label className="field">
        <span>Code</span>
        <input
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, "").slice(0, 10));
            setError("");
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          autoFocus
        />
      </label>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn primary" disabled={busy || code.length < 6}>
        {busy ? "Checking…" : "Enter ourspace ↗"}
      </button>
      <button
        type="button"
        className="auth-text-btn"
        onClick={() => {
          setStage("email");
          setCode("");
          setError("");
        }}
      >
        Use a different email, or send a new code
      </button>
    </form>
  );
}
