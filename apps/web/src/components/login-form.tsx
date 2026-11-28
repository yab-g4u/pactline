"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { buildAuthMessage } from "@/lib/auth-message";
import {
  connectWallet,
  getInjectedWallet,
  signAuthMessage,
} from "@/lib/wallet";
import { InlineAlert } from "@/components/ui";

type Busy = "wallet" | "guest" | null;

export function LoginForm({
  compact = false,
  nextPath = "/app",
}: {
  compact?: boolean;
  nextPath?: string;
}) {
  const router = useRouter();
  const destination =
    (nextPath === "/app" || nextPath.startsWith("/app/")) && !nextPath.startsWith("//")
      ? nextPath
      : "/app";
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [walletDetected, setWalletDetected] = useState<boolean | null>(null);

  useEffect(() => {
    setWalletDetected(Boolean(getInjectedWallet()));
  }, []);

  async function signInWithWallet() {
    setBusy("wallet");
    setError(null);
    try {
      if (!getInjectedWallet()) {
        throw new Error(
          "No Solana wallet detected. Install Phantom or Solflare, or continue as a guest.",
        );
      }
      const { address } = await connectWallet();
      const nonceResponse = await fetch("/api/auth/nonce", { cache: "no-store" });
      if (!nonceResponse.ok) {
        throw new Error("Could not start the sign-in challenge. Try again.");
      }
      const { nonce } = (await nonceResponse.json()) as { nonce?: string };
      if (!nonce) {
        throw new Error("The server returned an empty sign-in challenge.");
      }
      const message = buildAuthMessage(address, nonce);
      const signed = await signAuthMessage(message);
      const verifyResponse = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          address: signed.address,
          signature: signed.signature,
          nonce,
        }),
      });
      if (!verifyResponse.ok) {
        const body = (await verifyResponse.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(body.error ?? "Signature verification failed.");
      }
      router.push(destination);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy(null);
    }
  }

  async function continueAsGuest() {
    setBusy("guest");
    setError(null);
    try {
      const response = await fetch("/api/auth/guest", { method: "POST" });
      if (!response.ok) {
        throw new Error("Could not start a guest session. Try again.");
      }
      router.push(destination);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy(null);
    }
  }

  return (
    <div className={`auth-card${compact ? " auth-card-compact" : ""}`}>
      <div className="auth-card-head">
        <span className="micro">Workspace access</span>
        <h1>{compact ? "Workspace sign in" : "Sign in to Pactline"}</h1>
        <p>
          Use a Solana wallet signature or continue as a guest. No transaction is
          created by signing in.
        </p>
      </div>

      <div className="auth-actions">
        <button
          className="btn btn-primary btn-block"
          type="button"
          onClick={signInWithWallet}
          disabled={busy !== null}
        >
          {busy === "wallet" ? "Waiting for signature…" : "Continue with wallet"}
        </button>
        <button
          className="btn btn-ghost btn-block"
          type="button"
          onClick={continueAsGuest}
          disabled={busy !== null}
        >
          {busy === "guest" ? "Starting session…" : "Continue as guest"}
        </button>
      </div>

      {walletDetected === false ? (
        <p className="auth-hint">
          No injected wallet detected. Install{" "}
          <a href="https://phantom.app" target="_blank" rel="noreferrer">
            Phantom
          </a>{" "}
          or{" "}
          <a href="https://solflare.com" target="_blank" rel="noreferrer">
            Solflare
          </a>
          , or use the guest workspace.
        </p>
      ) : (
        <p className="auth-hint">
          The server verifies an Ed25519 signature over a one-time challenge. The
          session is stored in a signed, HTTP-only cookie.
        </p>
      )}

      {error ? (
        <InlineAlert tone="error" title="Sign-in failed">
          {error}
        </InlineAlert>
      ) : null}

      {!compact ? (
        <>
          <div className="auth-divider">
            <span>What you get</span>
          </div>
          <ul className="auth-list">
            <li>Live provider and model discovery</li>
            <li>A playground that returns real inference</li>
            <li>Request, cost, settlement, and guarantee records</li>
          </ul>
          <p className="auth-foot">
            Guest activity is stored in this browser. Wallet activity is scoped to
            the connected address. <Link href="/">Back to the site</Link>
          </p>
        </>
      ) : (
        <p className="auth-foot">
          Guest activity stays in this browser. Wallet activity is scoped to the
          connected address.
        </p>
      )}
    </div>
  );
}
