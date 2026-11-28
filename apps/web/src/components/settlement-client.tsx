"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Coins, RefreshCw, ShieldCheck, Wallet } from "lucide-react";
import {
  connectWallet,
  disconnectWallet,
  getSolBalance,
  getUsdcBalance,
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
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<number | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);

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
        setRecentReceipts(body.receipts.slice(0, 8));
      }
    } catch {
      // Optional refresh; history page displays authoritative state.
    }
  }, []);

  const refreshBalances = useCallback(
    async (address: string, cfg: PaymentConfig | null) => {
      if (!cfg) return;
      setBalanceLoading(true);
      try {
        const [sol, usdc] = await Promise.all([
          getSolBalance({ rpcUrl: cfg.rpcUrl, owner: address }),
          getUsdcBalance({
            rpcUrl: cfg.rpcUrl,
            usdcMint: cfg.usdcMint,
            owner: address,
          }),
        ]);
        setSolBalance(sol);
        setUsdcBalance(usdc ? usdc.amount : null);
      } finally {
        setBalanceLoading(false);
      }
    },
    [],
  );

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

  useEffect(() => {
    if (wallet && config) {
      void refreshBalances(wallet.address, config);
    } else {
      setSolBalance(null);
      setUsdcBalance(null);
    }
  }, [config, refreshBalances, wallet]);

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
      await Promise.all([
        loadReceipts(),
        wallet ? refreshBalances(wallet.address, config) : Promise.resolve(),
      ]);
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
  const cluster = config?.cluster ?? "devnet";
  const isMainnet = cluster.toLowerCase().includes("mainnet");

  const stageStep = verifiedReceipt ? 4 : paymentBusy ? 3 : wallet ? 2 : 1;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Network & Payment Lifecycle Bar */}
      <section className="pa-card" aria-label="Settlement lifecycle">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Coins size={15} style={{ color: "var(--pa-ac)" }} />
            <strong style={{ fontSize: 13.5 }}>Payment Lifecycle</strong>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className={`pa-badge ${isMainnet ? "ok" : "accent"}`}>
              Cluster: {cluster}
            </span>
            <span className="pa-badge">
              {isMainnet ? "Production Mainnet-Beta" : "Test Devnet SPL USDC"}
            </span>
          </div>
        </div>

        <div className="pa-grid-4">
          {[
            { num: 1, title: "Connect Wallet", sub: wallet ? wallet.name : "Phantom / Solflare" },
            { num: 2, title: "Sign SPL Transfer", sub: `${feeUsdc.toFixed(2)} USDC to treasury` },
            { num: 3, title: "Verify Balance Delta", sub: "Server RPC check" },
            { num: 4, title: "Ledger Recorded", sub: "Solana Explorer receipt" },
          ].map((step) => {
            const done = stageStep > step.num || (step.num === 4 && Boolean(verifiedReceipt));
            const current = stageStep === step.num && !done;
            return (
              <div
                key={step.num}
                style={{
                  padding: "10px 12px",
                  borderRadius: 5,
                  border: `1px solid ${done ? "var(--pa-ok)" : current ? "var(--pa-ac)" : "var(--pa-line)"}`,
                  background: done
                    ? "var(--pa-ok-soft)"
                    : current
                      ? "var(--pa-ac-soft)"
                      : "var(--pa-bg)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="micro">Step 0{step.num}</span>
                  {done ? <CheckCircle2 size={13} style={{ color: "var(--pa-ok)" }} /> : null}
                </div>
                <strong style={{ fontSize: 13 }}>{step.title}</strong>
                <span className="mono small" style={{ color: "var(--pa-t2)" }}>
                  {step.sub}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Wallet + Transfer & Signature Verifier */}
      <div className="pa-grid-2">
        <section className="pa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <span className="pa-kicker">Wallet &amp; Transfer</span>
              <h2 style={{ marginTop: 4, fontSize: 19, fontWeight: 500 }}>
                Settle {feeUsdc.toFixed(2)} USDC
              </h2>
            </div>
            {wallet ? (
              <button
                type="button"
                className="pa-btn small"
                onClick={() => void refreshBalances(wallet.address, config)}
                disabled={balanceLoading}
              >
                <RefreshCw size={12} className={balanceLoading ? "pw-spinner" : undefined} />
                Balances
              </button>
            ) : null}
          </div>

          <div className="pa-grid-2">
            <div className="pa-card" style={{ padding: 12, gap: 4, background: "var(--pa-bg)" }}>
              <span className="micro">Devnet SOL Balance</span>
              <strong className="pa-num" style={{ fontSize: 20 }}>
                {wallet
                  ? solBalance !== null
                    ? `${solBalance.toFixed(4)} SOL`
                    : balanceLoading
                      ? "Loading…"
                      : "Unavailable"
                  : "—"}
              </strong>
            </div>
            <div className="pa-card" style={{ padding: 12, gap: 4, background: "var(--pa-bg)" }}>
              <span className="micro">Devnet SPL USDC</span>
              <strong className="pa-num" style={{ fontSize: 20 }}>
                {wallet
                  ? usdcBalance !== null
                    ? `${usdcBalance.toFixed(2)} USDC`
                    : balanceLoading
                      ? "Loading…"
                      : "0.00 / No ATA"
                  : "—"}
              </strong>
            </div>
          </div>

          <div className="data-list" style={{ marginTop: 0 }}>
            <div>
              <span>Connected Wallet</span>
              <span className="mono small">
                {wallet ? `${wallet.name} · ${truncate(wallet.address, 5, 5)}` : "Not connected"}
              </span>
            </div>
            <div>
              <span>Treasury Destination</span>
              <span className="mono small">
                {config?.treasury ? truncate(config.treasury) : "Not configured"}
              </span>
            </div>
            <div>
              <span>SPL USDC Mint ({cluster})</span>
              <span className="mono small">
                {config?.usdcMint ? truncate(config.usdcMint) : "—"}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {wallet ? (
              <button type="button" className="pa-btn" onClick={handleDisconnect}>
                <Wallet size={13} />
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                className="pa-btn"
                onClick={handleConnect}
                disabled={walletBusy}
              >
                <Wallet size={13} />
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
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={15} style={{ color: "var(--pa-ac)" }} />
            <span className="pa-kicker">On-Chain Signature Verification</span>
          </div>
          <h2 style={{ fontSize: 19, fontWeight: 500 }}>Verify Confirmed Transaction</h2>
          <p style={{ fontSize: 13.5, color: "var(--pa-t2)", lineHeight: 1.55 }}>
            Paste any confirmed Solana {cluster} USDC transfer signature to audit treasury token
            balance deltas server-side and record a verified settlement receipt.
          </p>

          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="micro">Transaction Signature</span>
            <input
              type="text"
              className="pa-input mono"
              placeholder="Paste Solana tx signature..."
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
            <button
              type="button"
              className="pa-btn primary"
              onClick={handleManualVerify}
              disabled={!lookupSig.trim() || verifyBusy || !config?.configured}
            >
              {verifyBusy ? "Verifying…" : "Verify On-Chain"}
            </button>
            {lookupSig.trim() ? (
              <Link
                href={`/app/settlement/payments/${encodeURIComponent(lookupSig.trim())}`}
                className="pa-btn"
              >
                Inspect Payment →
              </Link>
            ) : null}
          </div>

          <p className="micro" style={{ marginTop: "auto", lineHeight: 1.6 }}>
            Notice: Devnet SPL tokens hold zero real-world monetary value. Mainnet-Beta settlement
            requires production RPC and treasury configuration.
          </p>
        </section>
      </div>

      {/* Verified Transaction Ledger */}
      <section className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div>
            <span className="pa-kicker">Verified Ledger</span>
            <h2 style={{ marginTop: 4, fontSize: 18, fontWeight: 500 }}>
              Recent Verified Settlements
            </h2>
          </div>
          <Link href="/app/settlement/history" className="pa-btn small">
            Full Payment History →
          </Link>
        </div>

        {recentReceipts.length === 0 ? (
          <div className="pa-empty-state">
            <span className="micro">No Receipts Yet</span>
            <p style={{ fontSize: 13.5, color: "var(--pa-t2)" }}>
              No on-chain settlements verified in this workspace yet. Connect a wallet to submit a
              devnet transfer or verify an existing signature above.
            </p>
          </div>
        ) : (
          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Amount</th>
                  <th>Slot</th>
                  <th>Payer</th>
                  <th>Verified At</th>
                  <th>Signature</th>
                  <th>Explorer</th>
                </tr>
              </thead>
              <tbody>
                {recentReceipts.map((item) => (
                  <tr key={item.signature}>
                    <td className="pa-num" style={{ color: "var(--pa-fg)", fontWeight: 500 }}>
                      {item.amountUsdc.toFixed(4)} USDC
                    </td>
                    <td className="pa-num">{item.slot}</td>
                    <td className="mono small">{item.payer ? truncate(item.payer, 4, 4) : "—"}</td>
                    <td className="pa-num">{item.verifiedAt.slice(0, 19).replace("T", " ")} UTC</td>
                    <td>
                      <Link
                        href={`/app/settlement/payments/${encodeURIComponent(item.signature)}`}
                        className="mono small"
                        style={{ color: "var(--pa-ac)" }}
                      >
                        {truncate(item.signature, 6, 6)} →
                      </Link>
                    </td>
                    <td>
                      <a
                        href={item.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mono small"
                        style={{ color: "var(--pa-t2)" }}
                      >
                        Explorer ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
