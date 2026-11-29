import { useState, type FormEvent } from "react";
import { api } from "./api";
import type { StaffUser } from "./types";

type Props = {
  message?: string;
  onSignedIn: (user: StaffUser) => void;
};

export function StaffLogin({ message = "", onSignedIn }: Props) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSigningIn(true);
    setError("");
    try {
      const session = await api.login({ username, password });
      setPassword("");
      onSignedIn(session.user);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    } finally {
      setSigningIn(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Glassworks home">
          <span className="brand-mark">G</span>
          <span>Glassworks <small>ORDER MANAGEMENT</small></span>
        </a>
        <span className="topbar-label">STAFF SIGN-IN</span>
      </header>
      <main className="login-page">
        <section className="panel login-panel">
          <p className="eyebrow">STAFF WORKSPACE</p>
          <h1>Sign in to continue.</h1>
          <p className="intro-copy">Use the username and password provided by your account manager.</p>
          {message && <div className="alert error" role="alert">{message}</div>}
          {error && <div className="alert error" role="alert">{error}</div>}
          <form className="form-stack" onSubmit={(event) => void submit(event)}>
            <label>Username<input autoComplete="username" required maxLength={64} value={username} onChange={(event) => setUsername(event.target.value)} /></label>
            <label>Password<input autoComplete="current-password" required type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <button className="primary-button" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}<span>→</span></button>
          </form>
        </section>
      </main>
    </div>
  );
}
