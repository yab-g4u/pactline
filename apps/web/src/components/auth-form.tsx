"use client";

import "./auth-split.css";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { BrandMark } from "./brand-mark";

interface AuthFormProps {
  mode: "login" | "signup";
  nextPath: string;
}

export function AuthForm({ mode, nextPath }: AuthFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAnyBusy = busy || demoBusy;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isAnyBusy) return;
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

  async function handleSandboxWorkspace() {
    if (isAnyBusy) return;
    setDemoBusy(true);
    setError(null);
    try {
      await fetch("/api/auth/demo", {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {
      // Sandbox works directly at nextPath even without a cookie.
    }
    window.location.assign(nextPath);
  }

  return (
    <div className="pl-auth-page">
      <div className="pl-auth-shell">
        <section className="pl-auth-hero" aria-label="BidBox procurement review overview">
          <div className="pl-auth-hero-top">
            <Link href="/" className="pl-auth-back">
              <ArrowLeft size={14} />
              Back to Home
            </Link>
            <Link href="/how-it-works" className="pl-auth-back">
              How it works
            </Link>
          </div>

          <div className="pl-auth-hero-body">
            <div className="pl-auth-brand">
              <BrandMark />
              <span>BidBox</span>
            </div>

            <h2>
              {mode === "signup"
                ? "Prepare cited tender review files"
                : "Welcome back to BidBox"}
            </h2>
            <p className="pl-auth-hero-sub">
              BidBox prepares a cited, evidence-backed review file for human procurement
              committees. People always make the award decision.
            </p>

            <div className="pl-auth-steps">
              <div className="pl-auth-step active">
                <span className="pl-auth-step-num">1</span>
                <span>Open Sandbox or sign in as a review officer</span>
              </div>
              <div className="pl-auth-step">
                <span className="pl-auth-step-num">2</span>
                <span>Extract &amp; lock tender rules before bid review</span>
              </div>
              <div className="pl-auth-step">
                <span className="pl-auth-step-num">3</span>
                <span>Inspect quotes, deterministic math &amp; audit trail</span>
              </div>
            </div>
          </div>
        </section>

        <section className="pl-auth-panel">
          <div className="pl-auth-form-box">
            <div className="pl-auth-head">
              <h1>{mode === "signup" ? "Create Officer Account" : "Sign In to BidBox"}</h1>
              <p>
                {mode === "signup"
                  ? "Create an officer profile or open the Sandbox immediately."
                  : "Sign in with officer credentials or inspect the preloaded Sandbox."}
              </p>
            </div>

            <div className="pl-auth-quick-grid" style={{ gridTemplateColumns: "1fr" }}>
              <button
                type="button"
                className="pl-auth-quick-btn"
                onClick={handleSandboxWorkspace}
                disabled={isAnyBusy}
              >
                {demoBusy ? <Loader2 size={14} className="pw-spinner" /> : <Sparkles size={14} />}
                <span>
                  {demoBusy
                    ? "Opening Sandbox…"
                    : "Open Committee Sandbox (Synthetic ETH & KEN Tenders)"}
                </span>
              </button>
            </div>

            <div className="pl-auth-divider">
              <span />
              <span>Or sign in with officer credentials</span>
              <span />
            </div>

            <form onSubmit={handleSubmit} className="pl-auth-form">
              {mode === "signup" ? (
                <label className="pl-auth-field">
                  <span className="pl-auth-label">Officer Name</span>
                  <input
                    type="text"
                    className="pl-auth-input"
                    placeholder="e.g. Selamawit Bekele"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </label>
              ) : null}

              <label className="pl-auth-field">
                <span className="pl-auth-label-row">
                  <span className="pl-auth-label">Email</span>
                  {mode === "login" ? (
                    <button
                      type="button"
                      className="pl-auth-fill-btn"
                      onClick={() => {
                        setEmail("committee@bidbox.local");
                        setPassword("bidbox-sandbox");
                      }}
                    >
                      Fill sandbox credentials
                    </button>
                  ) : null}
                </span>
                <input
                  type="email"
                  className="pl-auth-input"
                  placeholder="e.g. officer@ministry.gov.et"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>

              <label className="pl-auth-field">
                <span className="pl-auth-label">Password</span>
                <div className="pl-auth-input-wrap">
                  <input
                    type={showPassword ? "text" : "password"}
                    className="pl-auth-input"
                    style={{ paddingRight: 40 }}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={6}
                    required
                  />
                  <button
                    type="button"
                    className="pl-auth-eye-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {mode === "signup" ? (
                  <span className="pl-auth-hint">Must be at least 6 characters.</span>
                ) : null}
              </label>

              {error ? (
                <div className="pl-auth-error" role="alert">
                  {error}
                </div>
              ) : null}

              <button type="submit" className="pl-auth-submit" disabled={isAnyBusy}>
                {busy ? <Loader2 size={15} className="pw-spinner" /> : <ShieldCheck size={15} />}
                {busy
                  ? mode === "signup"
                    ? "Creating profile…"
                    : "Signing in…"
                  : mode === "signup"
                    ? "Create Officer Account"
                    : "Sign In"}
              </button>
            </form>

            <div className="pl-auth-footer">
              {mode === "login" ? (
                <>
                  Need an officer profile?{" "}
                  <Link
                    href={
                      nextPath && nextPath !== "/app"
                        ? `/signup?next=${encodeURIComponent(nextPath)}`
                        : "/signup"
                    }
                  >
                    Create account
                  </Link>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <Link
                    href={
                      nextPath && nextPath !== "/app"
                        ? `/login?next=${encodeURIComponent(nextPath)}`
                        : "/login"
                    }
                  >
                    Log in
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
