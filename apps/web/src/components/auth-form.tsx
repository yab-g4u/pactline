"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";

interface AuthFormProps {
  mode: "login" | "signup";
  nextPath: string;
}

export function AuthForm({ mode, nextPath }: AuthFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || demoBusy) return;
    setBusy(true);
    setError(null);

    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          mode === "signup" ? { name, email, password } : { email, password },
        ),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? "Authentication failed");
      }
      window.location.assign(nextPath);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy(false);
    }
  }

  async function handleDemoAccess() {
    if (busy || demoBusy) return;
    setDemoBusy(true);
    setError(null);
    try {
      await fetch("/api/auth/demo", {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {
      // /app/* also falls back to Demo Workspace if embedded preview cookies are restricted.
    }
    window.location.assign(nextPath);
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div>
          <span className="kicker">
            {mode === "signup" ? "Create Developer Account" : "Control Plane Access"}
          </span>
          <h1 style={{ marginTop: 10 }}>
            {mode === "signup" ? "Create your Pactline account" : "Sign in to Pactline"}
          </h1>
          <p style={{ marginTop: 8, fontSize: 13.5, color: "var(--muted)" }}>
            Access the visual workflow workspace, live provider marketplace, gateway playground,
            and Solana devnet settlement console.
          </p>
        </div>

        <button
          type="button"
          className="button primary"
          style={{ width: "100%" }}
          onClick={handleDemoAccess}
          disabled={demoBusy || busy}
        >
          {demoBusy ? <Loader2 size={14} className="pw-spinner" /> : null}
          {demoBusy ? "Opening Demo Workspace…" : "Continue with Demo Workspace →"}
        </button>

        <div
          style={{
            padding: "9px 12px",
            border: "1px solid var(--line)",
            background: "var(--paper)",
            fontSize: 12,
            color: "var(--muted)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <span>
            Demo login: <code className="mono">demo@pactline.local</code> /{" "}
            <code className="mono">pactline-demo</code>
          </span>
          {mode === "login" ? (
            <button
              type="button"
              className="mono small"
              style={{ color: "var(--accent)", textDecoration: "underline" }}
              onClick={() => {
                setEmail("demo@pactline.local");
                setPassword("pactline-demo");
              }}
            >
              Fill demo
            </button>
          ) : null}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            color: "var(--muted)",
            fontFamily: "var(--mono)",
            fontSize: 10,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
          }}
        >
          <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
          <span>or with email</span>
          <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {mode === "signup" ? (
            <label className="auth-field">
              <span className="micro">Name</span>
              <input
                type="text"
                className="auth-input"
                placeholder="Ada Lovelace"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
          ) : null}

          <label className="auth-field">
            <span className="micro">Email</span>
            <input
              type="email"
              className="auth-input"
              placeholder="developer@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="auth-field">
            <span className="micro">Password</span>
            <input
              type="password"
              className="auth-input"
              placeholder={mode === "signup" ? "Minimum 6 characters" : "Enter password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </label>

          {error ? (
            <div className="error-box" role="alert" style={{ marginTop: 0 }}>
              {error}
            </div>
          ) : null}

          <button type="submit" className="button" style={{ width: "100%" }} disabled={busy || demoBusy}>
            {busy ? <Loader2 size={14} className="pw-spinner" /> : null}
            {busy
              ? mode === "signup"
                ? "Creating account…"
                : "Signing in…"
              : mode === "signup"
                ? "Create Account"
                : "Sign In"}
          </button>
        </form>

        <div style={{ fontSize: 13, color: "var(--muted)", borderTop: "1px solid var(--line)", paddingTop: 14 }}>
          {mode === "login" ? (
            <>
              Need a developer account?{" "}
              <Link href="/signup" style={{ color: "var(--accent)", textDecoration: "underline" }}>
                Sign up
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link href="/login" style={{ color: "var(--accent)", textDecoration: "underline" }}>
                Log in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
