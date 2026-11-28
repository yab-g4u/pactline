"use client";

import "./auth-split.css";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, Loader2, Sparkles, Wallet } from "lucide-react";
import { buildAuthMessage } from "@/lib/auth-message";
import { connectWallet, getInjectedWallet, signAuthMessage } from "@/lib/wallet";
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
  const [walletBusy, setWalletBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAnyBusy = busy || demoBusy || walletBusy;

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

  async function handleDemoWorkspace() {
    if (isAnyBusy) return;
    setDemoBusy(true);
    setError(null);
    try {
      await fetch("/api/auth/demo", {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {
      // Demo Workspace works directly at nextPath even without a cookie.
    }
    window.location.assign(nextPath);
  }

  async function handleWalletSignIn() {
    if (isAnyBusy) return;
    setWalletBusy(true);
    setError(null);
    try {
      if (!getInjectedWallet()) {
        throw new Error(
          "No Solana wallet detected. Install Phantom or Solflare, or open the Demo Workspace.",
        );
      }
      const { address } = await connectWallet();
      const nonceResponse = await fetch("/api/auth/nonce", { cache: "no-store" });
      if (!nonceResponse.ok) {
        throw new Error("Could not start the wallet sign-in challenge.");
      }
      const { nonce } = (await nonceResponse.json()) as { nonce?: string };
      if (!nonce) {
        throw new Error("Empty sign-in challenge returned.");
      }
      const message = buildAuthMessage(address, nonce);
      const signed = await signAuthMessage(message);
      const verifyResponse = await fetch("/api/auth/verify", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          address: signed.address,
          signature: signed.signature,
          nonce,
        }),
      });
      const verifyBody = (await verifyResponse.json().catch(() => ({}))) as { error?: string };
      if (!verifyResponse.ok) {
        throw new Error(verifyBody.error ?? "Wallet signature verification failed.");
      }
      window.location.assign(nextPath);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setWalletBusy(false);
    }
  }

  return (
    <div className="pl-auth-page">
      <div className="pl-auth-shell">
        <section className="pl-auth-hero" aria-label="Pactline onboarding overview">
          <div className="pl-auth-hero-top">
            <Link href="/" className="pl-auth-back">
              <ArrowLeft size={14} />
              Back to Home
            </Link>
            <Link href="/marketplace" className="pl-auth-back">
              Marketplace
            </Link>
          </div>

          <div className="pl-auth-hero-body">
            <div className="pl-auth-brand">
              <BrandMark />
              <span>Pactline</span>
            </div>

            <h2>
              {mode === "signup" ? "Get Started with Pactline" : "Welcome back to Pactline"}
            </h2>
            <p className="pl-auth-hero-sub">
              {mode === "signup"
                ? "Compare inference providers, build parallel visual pipelines, and settle in USDC on Solana."
                : "Sign in with your account or wallet, or jump straight into the Demo Workspace."}
            </p>

            <div className="pl-auth-steps">
              <div className="pl-auth-step active">
                <span className="pl-auth-step-num">1</span>
                <span>
                  {mode === "signup"
                    ? "Sign up or open Demo Workspace"
                    : "Sign in or launch Demo Workspace"}
                </span>
              </div>
              <div className="pl-auth-step">
                <span className="pl-auth-step-num">2</span>
                <span>Compare models & build workflows</span>
              </div>
              <div className="pl-auth-step">
                <span className="pl-auth-step-num">3</span>
                <span>Verify USDC settlement on Solana</span>
              </div>
            </div>
          </div>
        </section>

        <section className="pl-auth-panel">
          <div className="pl-auth-form-box">
            <div className="pl-auth-head">
              <h1>{mode === "signup" ? "Sign Up Account" : "Sign In Account"}</h1>
              <p>
                {mode === "signup"
                  ? "Enter your details to create a developer workspace."
                  : "Enter your credentials or launch Demo Workspace immediately."}
              </p>
            </div>

            <div className="pl-auth-quick-grid">
              <button
                type="button"
                className="pl-auth-quick-btn"
                onClick={handleDemoWorkspace}
                disabled={isAnyBusy}
              >
                {demoBusy ? <Loader2 size={14} className="pw-spinner" /> : <Sparkles size={14} />}
                <span>{demoBusy ? "Opening…" : "Demo Workspace"}</span>
              </button>

              <button
                type="button"
                className="pl-auth-quick-btn"
                onClick={handleWalletSignIn}
                disabled={isAnyBusy}
              >
                {walletBusy ? <Loader2 size={14} className="pw-spinner" /> : <Wallet size={14} />}
                <span>{walletBusy ? "Signing…" : "Solana Wallet"}</span>
              </button>
            </div>

            <div className="pl-auth-divider">
              <span />
              <span>Or</span>
              <span />
            </div>

            <form onSubmit={handleSubmit} className="pl-auth-form">
              {mode === "signup" ? (
                <label className="pl-auth-field">
                  <span className="pl-auth-label">Name</span>
                  <input
                    type="text"
                    className="pl-auth-input"
                    placeholder="e.g. Ada Lovelace"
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
                        setEmail("demo@pactline.local");
                        setPassword("pactline-demo");
                      }}
                    >
                      Fill demo
                    </button>
                  ) : null}
                </span>
                <input
                  type="email"
                  className="pl-auth-input"
                  placeholder="e.g. developer@company.com"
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
                {busy ? <Loader2 size={15} className="pw-spinner" /> : null}
                {busy
                  ? mode === "signup"
                    ? "Creating account…"
                    : "Signing in…"
                  : mode === "signup"
                    ? "Sign Up"
                    : "Sign In"}
              </button>
            </form>

            <div className="pl-auth-footer">
              {mode === "login" ? (
                <>
                  Don&apos;t have an account?{" "}
                  <Link
                    href={
                      nextPath && nextPath !== "/app"
                        ? `/signup?next=${encodeURIComponent(nextPath)}`
                        : "/signup"
                    }
                  >
                    Sign up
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
