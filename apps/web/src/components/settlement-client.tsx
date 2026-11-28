"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  connectWallet,
  disconnectWallet,
  payUsdc,
  restoreWallet,
} from "@/lib/wallet";

type PaymentConfig = {
  cluster: string;
  rpcUrl: string;
  usdcMint: string;
  usdcDecimals: number;
  treasury: string | null;
  feeUsdc: number;
  feeBaseUnits: string;
  configured: boolean;
  explorerBase: string;
};

type PaymentReceiptSummary = {
  signature: string;
  payer: string | null;
  amountUsdc: number;
  slot: number;
  verifiedAt: string;
  explorerUrl: string;
};

type WalletState = { address: string; name: string } | null;

function truncate(value: string, start = 5, end = 5): string {
  if (value.length <= start + end + 3) return value;
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

export function SettlementClient() {
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [wallet, setWallet] = useState<WalletState>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedReceipt, setVerifiedReceipt] = useState<{
    signature: string;
    explorerUrl: string | null;
    amountUsdc: number;
    slot?: number;
  } | null>(null);
  const [lookupSig, setLookupSig] = useState("");
  const [recentReceipts, setRecentReceipts] = useState<PaymentReceiptSummary[]>([]);

  const loadReceipts = useCallback(async () => {
    try {
      const res = await fetch("/api/payments");
      if (!res.ok) return;
      const body = (await res.json()) as { receipts?: PaymentReceiptSummary[] };
      if (Array.isArray(body.receipts)) {
        setRecentReceipts(body.receipts.slice(0, 5));
      }
    } catch {
      // Optional refresh; history page displays authoritative state.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/payments/config")
      .then((res) => res.json())
      .then((body: PaymentConfig) => {
        if (!cancelled) setConfig(body);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load payment configuration.");
      });

    void loadReceipts();

    restoreWallet()
      .then((restored) => {
        if (!cancelled && restored) setWallet(restored);
      })
      .catch(() => {
        // Silent reconnect optional.
      });

    return () => {
      cancelled = true;
    };
  }, [loadReceipts]);

  async function handleConnect() {
    setWalletBusy(true);
    setError(null);
    try {
      setWallet(await connectWallet());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setWalletBusy(false);
    }
  }

  async function handleDisconnect() {
    try {
      await disconnectWallet();
    } finally {
      setWallet(null);
    }
  }

  async function handleSettle() {
    if (!config?.configured || !config.treasury) {
      setError("PACTLINE_TREASURY is not configured on this server.");
      return;
    }
    setPaymentBusy(true);
    setError(null);
    try {
      const payment = await payUsdc({
        rpcUrl: config.rpcUrl,
        usdcMint: config.usdcMint,
        treasury: config.treasury,
        amountUsdc: config.feeUsdc,
      });
      const res = await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ signature: payment.signature, payer: payment.payer }),
      });
      const body = (await res.json()) as {
        verified?: boolean;
        error?: string;
        explorerUrl?: string;
        amountBaseUnits?: string;
        slot?: number;
      };
      if (!res.ok || !body.verified) {
        throw new Error(body.error ?? "Payment verification failed");
      }
      setVerifiedReceipt({
        signature: payment.signature,
        explorerUrl: body.explorerUrl ?? null,
        amountUsdc: Number(body.amountBaseUnits ?? "0") / 1_000_000,
        slot: body.slot,
      });
      await loadReceipts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPaymentBusy(false);
    }
  }

  async function handleManualVerify() {
    const signature = lookupSig.trim();
    if (!signature) return;
    setVerifyBusy(true);
    setVerifyError(null);
    try {
      const res = await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          signature,
          payer: wallet?.address ?? undefined,
        }),
      });
      const body = (await res.json()) as {
        verified?: boolean;
        error?: string;
        explorerUrl?: string;
        amountBaseUnits?: string;
        slot?: number;
      };
      if (!res.ok || !body.verified) {
        throw new Error(body.error ?? "On-chain verification failed");
      }
      setVerifiedReceipt({
        signature,
        explorerUrl: body.explorerUrl ?? null,
        amountUsdc: Number(body.amountBaseUnits ?? "0") / 1_000_000,
        slot: body.slot,
      });
      await loadReceipts();
    } catch (cause) {
      setVerifyError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setVerifyBusy(false);
    }
  }

  const feeUsdc = config?.feeUsdc ?? 0.05;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="pa-grid-2">
        <section className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <span className="micro">Solana Devnet Settlement</span>
              <h2 style={{ marginTop: 4, fontSize: 20, fontWeight: 500 }}>Pay Settlement Fee</h2>
            </div>
            <span className="tag devnet">{config?.cluster ?? "devnet"}</span>
          </div>

          <div className="settlement-amount">
            <strong>{feeUsdc.toFixed(2)}</strong>
            <span>USDC</span>
          </div>

          <div className="data-list" style={{ marginTop: 4 }}>
            <div>
              <span>Treasury</span>
              <span className="mono small">
                {config?.treasury ? truncate(config.treasury) : "not configured"}
              </span>
            </div>
            <div>
              <span>USDC Mint</span>
              <span className="mono small">
                {config?.usdcMint ? truncate(config.usdcMint) : "—"}
              </span>
            </div>
            <div>
              <span>Connected Wallet</span>
              <span className="mono small">
                {wallet ? `${wallet.name} · ${truncate(wallet.address, 4, 4)}` : "not connected"}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {wallet ? (
              <button type="button" className="pa-btn" onClick={handleDisconnect}>
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                className="pa-btn"
                onClick={handleConnect}
                disabled={walletBusy}
              >
                {walletBusy ? "Connecting…" : "Connect Wallet"}
              </button>
            )}

            <button
              type="button"
              className="pa-btn primary"
              style={{ flex: 1 }}
              onClick={handleSettle}
              disabled={paymentBusy || !config?.configured}
            >
              {paymentBusy ? "Verifying on-chain…" : `Pay ${feeUsdc.toFixed(2)} USDC`}
            </button>
          </div>

          {!config?.configured ? (
            <p className="inline-warning" style={{ marginTop: 0 }}>
              Set <code>PACTLINE_TREASURY</code> on the server to enable devnet USDC transfers.
            </p>
          ) : null}

          {error ? (
            <div className="error-box" style={{ marginTop: 0 }}>
              {error}
            </div>
          ) : null}

          {verifiedReceipt ? (
            <div className="receipt" style={{ marginTop: 0 }}>
              <span className="tag ok">Verified</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <strong>{verifiedReceipt.amountUsdc.toFixed(4)} USDC settled</strong>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <Link href={`/app/settlement/payments/${encodeURIComponent(verifiedReceipt.signature)}`}>
                    Inspect payment record →
                  </Link>
                  {verifiedReceipt.explorerUrl ? (
                    <a href={verifiedReceipt.explorerUrl} target="_blank" rel="noreferrer">
                      Solana Explorer ↗
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </section>

        <section className="pa-card">
          <span className="micro">Payment Verification & Inspection</span>
          <h2 style={{ fontSize: 20, fontWeight: 500 }}>Verify or Inspect Signature</h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)", lineHeight: 1.55 }}>
            Verify a confirmed Solana devnet USDC transfer against the treasury account or open its
            receipt inspection page.
          </p>

          <label className="auth-field">
            <span className="micro">Transaction Signature</span>
            <input
              type="text"
              className="auth-input mono"
              placeholder="Paste Solana devnet tx signature..."
              value={lookupSig}
              onChange={(e) => setLookupSig(e.target.value)}
            />
          </label>

          {verifyError ? (
            <div className="error-box" style={{ marginTop: 0 }}>
              {verifyError}
            </div>
          ) : null}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {lookupSig.trim() ? (
              <>
                <button
                  type="button"
                  className="pa-btn primary"
                  onClick={handleManualVerify}
                  disabled={verifyBusy || !config?.configured}
                >
                  {verifyBusy ? "Verifying…" : "Verify On-Chain"}
                </button>
                <Link
                  href={`/app/settlement/payments/${encodeURIComponent(lookupSig.trim())}`}
                  className="pa-btn"
                >
                  Inspect Payment →
                </Link>
              </>
            ) : (
              <span className="mono small" style={{ color: "var(--muted)" }}>
                Enter a confirmed signature above to verify or view its inspection page.
              </span>
            )}
          </div>
        </section>
      </div>

      <section className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div>
            <span className="micro">Verified Ledger</span>
            <h2 style={{ marginTop: 4, fontSize: 18, fontWeight: 500 }}>Recent Verified Settlements</h2>
          </div>
          <Link href="/app/settlement/history" className="pa-btn">
            Full Payment History →
          </Link>
        </div>

        {recentReceipts.length === 0 ? (
          <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
            No on-chain settlements verified in this workspace yet. Complete a devnet USDC transfer
            or verify a signature above to record a receipt.
          </p>
        ) : (
          <div className="data-list" style={{ marginTop: 0 }}>
            {recentReceipts.map((item) => (
              <div key={item.signature}>
                <span className="mono small">
                  {item.amountUsdc.toFixed(4)} USDC · slot {item.slot}
                </span>
                <span style={{ display: "inline-flex", gap: 12 }}>
                  <Link
                    href={`/app/settlement/payments/${encodeURIComponent(item.signature)}`}
                    className="mono small"
                    style={{ color: "var(--accent)", textDecoration: "underline" }}
                  >
                    {truncate(item.signature, 6, 6)} →
                  </Link>
                  <a
                    href={item.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mono small"
                    style={{ color: "var(--muted)", textDecoration: "underline" }}
                  >
                    Explorer ↗
                  </a>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
