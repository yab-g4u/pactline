"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { appendActivity, useActivity } from "@/lib/activity";
import {
  activityStatusLabel,
  activityStatusTone,
} from "@/lib/activity-labels";
import type { ProviderView } from "@/lib/catalog";
import { DEFAULT_SETTLEMENT_FEE_USDC } from "@/lib/catalog";
import { formatDateTime, formatRelative, formatUsdc } from "@/lib/format";
import { evaluateGuarantee, type GatewaySample } from "@/lib/guarantees";
import { useGuaranteeTerms } from "@/lib/guarantee-store";
import {
  connectWallet,
  disconnectWallet,
  getSolBalance,
  getUsdcBalance,
  payUsdc,
  restoreWallet,
} from "@/lib/wallet";
import { useWorkspaceSession } from "@/components/session-context";
import { EmptyState, InlineAlert, PageHeader, Stat } from "@/components/ui";

interface PaymentConfig {
  cluster: string;
  rpcUrl: string;
  usdcMint: string;
  usdcDecimals: number;
  treasury: string | null;
  feeUsdc: number;
  feeBaseUnits: string;
  configured: boolean;
  explorerBase: string;
}

type WalletState = { address: string; name: string } | null;

interface Receipt {
  method: "usdc" | "guarantee";
  amountUsdc: number;
  signature: string | null;
  explorerUrl: string | null;
}

export function PaymentsPanel({ providers }: { providers: ProviderView[] }) {
  const { scope, session } = useWorkspaceSession();
  const events = useActivity(scope);
  const { terms, save, reset } = useGuaranteeTerms(scope);

  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [wallet, setWallet] = useState<WalletState>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [balances, setBalances] = useState<{
    usdc: number | null;
    sol: number | null;
  } | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [saved, setSaved] = useState(false);
  const [guaranteeProvider, setGuaranteeProvider] = useState("all");
  const [draft, setDraft] = useState({
    maxP95LatencyMs: String(terms.maxP95LatencyMs),
    minSuccessRate: (terms.minSuccessRate * 100).toString(),
    minSamples: String(terms.minSamples),
    compensationUsdc: String(terms.compensationUsdc),
  });

  useEffect(() => {
    setDraft({
      maxP95LatencyMs: String(terms.maxP95LatencyMs),
      minSuccessRate: (terms.minSuccessRate * 100).toString(),
      minSamples: String(terms.minSamples),
      compensationUsdc: String(terms.compensationUsdc),
    });
  }, [terms]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/payments/config", { cache: "no-store" })
      .then((response) => response.json())
      .then((body: PaymentConfig) => {
        if (!cancelled) setConfig(body);
      })
      .catch(() => {
        if (!cancelled) setConfigError("Payment configuration failed to load.");
      });

    restoreWallet()
      .then((restored) => {
        if (!cancelled && restored) setWallet(restored);
      })
      .catch(() => {
        // Silent reconnection may be declined by the wallet.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const owner = wallet?.address ?? (session.mode === "wallet" ? session.address : null);

  useEffect(() => {
    let cancelled = false;
    if (!config || !owner) {
      setBalances(null);
      return;
    }
    Promise.all([
      getUsdcBalance({
        rpcUrl: config.rpcUrl,
        usdcMint: config.usdcMint,
        owner,
      }),
      getSolBalance({ rpcUrl: config.rpcUrl, owner }),
    ])
      .then(([usdc, sol]) => {
        if (!cancelled) {
          setBalances({ usdc: usdc?.amount ?? null, sol });
        }
      })
      .catch(() => {
        if (!cancelled) setBalances(null);
      });
    return () => {
      cancelled = true;
    };
  }, [config, owner]);

  const inferenceEvents = useMemo(
    () => events.filter((event) => event.kind === "inference"),
    [events],
  );

  const samples = useMemo<GatewaySample[]>(
    () =>
      inferenceEvents
        .filter(
          (event) =>
            guaranteeProvider === "all" || event.providerId === guaranteeProvider,
        )
        .slice(0, 20)
        .map((event) => ({
          latencyMs: event.latencyMs ?? 0,
          ok: event.status === "success",
          at: event.at,
        })),
    [inferenceEvents, guaranteeProvider],
  );

  const guarantee = useMemo(
    () => evaluateGuarantee(samples, terms),
    [samples, terms],
  );

  const paymentEvents = events.filter(
    (event) => event.kind === "payment" || event.kind === "guarantee",
  );
  const verifiedPayments = paymentEvents.filter(
    (event) => event.kind === "payment" && event.status === "verified",
  );
  const settledTotal = verifiedPayments.reduce(
    (total, event) => total + (event.amountUsdc ?? 0),
    0,
  );
  const feeUsdc = config?.feeUsdc ?? DEFAULT_SETTLEMENT_FEE_USDC;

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
      setBalances(null);
    }
  }

  async function refreshBalances() {
    if (!config || !owner) return;
    const [usdc, sol] = await Promise.all([
      getUsdcBalance({
        rpcUrl: config.rpcUrl,
        usdcMint: config.usdcMint,
        owner,
      }),
      getSolBalance({ rpcUrl: config.rpcUrl, owner }),
    ]);
    setBalances({ usdc: usdc?.amount ?? null, sol });
  }

  async function settle() {
    setError(null);
    setReceipt(null);

    if (guarantee.status === "eligible") {
      appendActivity(scope, {
        kind: "guarantee",
        status: "waived",
        amountUsdc: 0,
        detail: guarantee.reasons.join(". "),
      });
      setReceipt({
        method: "guarantee",
        amountUsdc: 0,
        signature: null,
        explorerUrl: null,
      });
      return;
    }

    if (!config?.configured || !config.treasury) {
      setError("PACTLINE_TREASURY is not configured on this server.");
      return;
    }
    if (!wallet) {
      setError("Connect a Solana wallet before paying the settlement fee.");
      return;
    }

    setPaying(true);
    try {
      const payment = await payUsdc({
        rpcUrl: config.rpcUrl,
        usdcMint: config.usdcMint,
        treasury: config.treasury,
        amountUsdc: feeUsdc,
      });
      const response = await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ signature: payment.signature, payer: payment.payer }),
      });
      const body = (await response.json()) as {
        verified?: boolean;
        error?: string;
        explorerUrl?: string;
        amountBaseUnits?: string;
      };
      if (!response.ok || !body.verified) {
        throw new Error(body.error ?? "Payment verification failed.");
      }

      const amountUsdc = Number(body.amountBaseUnits ?? "0") / 1_000_000;
      appendActivity(scope, {
        kind: "payment",
        status: "verified",
        amountUsdc,
        signature: payment.signature,
        explorerUrl: body.explorerUrl,
        detail: "USDC settlement verified on Solana devnet",
      });
      setReceipt({
        method: "usdc",
        amountUsdc,
        signature: payment.signature,
        explorerUrl: body.explorerUrl ?? null,
      });
      await refreshBalances();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPaying(false);
    }
  }

  function saveTerms() {
    save({
      maxP95LatencyMs: Number(draft.maxP95LatencyMs),
      minSuccessRate: Number(draft.minSuccessRate) / 100,
      minSamples: Number(draft.minSamples),
      compensationUsdc: Number(draft.compensationUsdc),
    });
    setSaved(true);
  }

  function resetTerms() {
    reset();
    setSaved(false);
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Manage"
        title="Payments & Guarantees"
        description="Connect a Solana wallet, settle in devnet USDC, and configure the measurable service policy. Inference and settlement remain separate steps."
        actions={
          <span className="tag tag-muted">
            {config?.cluster ?? "devnet"} · off-chain inference
          </span>
        }
      />

      <div className="stat-grid">
        <Stat
          label="Wallet USDC"
          value={owner ? formatUsdc(balances?.usdc) : "Not connected"}
          hint={owner ? "Devnet associated token account" : "Connect a wallet to read balance"}
        />
        <Stat
          label="Settlement fee"
          value={`${feeUsdc.toFixed(2)} USDC`}
          hint="Configured per settlement"
        />
        <Stat
          label="Verified settlements"
          value={verifiedPayments.length}
          hint={`${settledTotal.toFixed(2)} USDC received on devnet`}
        />
        <Stat
          label="Guarantee status"
          value={
            guarantee.status === "eligible"
              ? "Waiver eligible"
              : guarantee.status === "within-terms"
                ? "Within terms"
                : "Collecting evidence"
          }
          hint={`${guarantee.sampleCount} measured sample(s)`}
        />
      </div>

      <div className="pay-grid">
        <section className="card">
          <div className="card-head">
            <div>
              <span className="micro">Settlement</span>
              <h2>Pay the service fee</h2>
            </div>
            <span className={`tag tag-${config?.configured ? "ok" : "warn"}`}>
              {config?.configured ? "Treasury configured" : "Treasury missing"}
            </span>
          </div>

          <div className="wallet-block">
            <div>
              <span className="micro">Wallet</span>
              <strong>
                {wallet
                  ? `${wallet.name} · ${wallet.address.slice(0, 4)}…${wallet.address.slice(-4)}`
                  : session.mode === "wallet" && session.address
                    ? `Session wallet · ${session.address.slice(0, 4)}…${session.address.slice(-4)}`
                    : "No wallet connected"}
              </strong>
              <span className="wallet-meta">
                {balances
                  ? `${formatUsdc(balances.usdc)} · ${balances.sol === null ? "—" : `${balances.sol.toFixed(4)} SOL`}`
                  : owner
                    ? "Reading devnet balances…"
                    : "The session address is shown after wallet sign-in."}
              </span>
            </div>
            <div className="wallet-actions">
              {wallet ? (
                <button
                  className="btn btn-ghost btn-sm"
                  type="button"
                  onClick={handleDisconnect}
                >
                  Disconnect
                </button>
              ) : (
                <button
                  className="btn btn-ghost btn-sm"
                  type="button"
                  onClick={handleConnect}
                  disabled={walletBusy}
                >
                  {walletBusy ? "Connecting…" : "Connect wallet"}
                </button>
              )}
              {owner ? (
                <button
                  className="btn btn-ghost btn-sm"
                  type="button"
                  onClick={refreshBalances}
                >
                  Refresh balance
                </button>
              ) : null}
            </div>
          </div>

          <div className="settle-amount">
            <span className="micro">Settlement amount</span>
            <strong>
              {guarantee.status === "eligible" ? "0.00" : feeUsdc.toFixed(2)}
            </strong>
            <span>USDC</span>
          </div>

          <p className="card-note">
            {guarantee.status === "eligible"
              ? "The measured policy is eligible for a waiver. Recording the waiver does not create an on-chain transaction."
              : "The client builds and signs a USDC TransferChecked transaction. The server verifies the confirmed treasury balance change before a receipt is shown."}
          </p>

          <div className="settle-actions">
            <button
              className="btn btn-primary"
              type="button"
              onClick={settle}
              disabled={
                paying || (!config?.configured && guarantee.status !== "eligible")
              }
            >
              {paying
                ? "Confirming on devnet…"
                : guarantee.status === "eligible"
                  ? "Record guarantee waiver"
                  : `Pay ${feeUsdc.toFixed(2)} USDC`}
            </button>
            <Link className="btn btn-ghost" href="/app/gateway/playground">
              Run a request first
            </Link>
          </div>

          {configError ? (
            <InlineAlert tone="error" title="Configuration">
              {configError}
            </InlineAlert>
          ) : null}
          {!config?.configured && config ? (
            <InlineAlert tone="warning" title="Settlement disabled">
              Set <code>PACTLINE_TREASURY</code> on the server to enable devnet USDC
              settlement. Inference remains available without it.
            </InlineAlert>
          ) : null}
          {error ? (
            <InlineAlert tone="error" title="Settlement failed">
              {error}
            </InlineAlert>
          ) : null}
          {receipt ? (
            <div className="receipt">
              <span className="tag tag-ok">Recorded</span>
              <div>
                <strong>
                  {receipt.method === "guarantee"
                    ? "Settlement waived by guarantee policy"
                    : `${receipt.amountUsdc.toFixed(2)} USDC verified on devnet`}
                </strong>
                {receipt.explorerUrl ? (
                  <a href={receipt.explorerUrl} target="_blank" rel="noreferrer">
                    View transaction on Solana Explorer ↗
                  </a>
                ) : (
                  <span className="mono small">
                    No on-chain transaction for this waiver
                  </span>
                )}
              </div>
            </div>
          ) : null}

          <div className="kv-list">
            <div>
              <span>Network</span>
              <strong>{config?.cluster ?? "devnet"}</strong>
            </div>
            <div>
              <span>Recipient</span>
              <strong className="mono break">
                {config?.treasury ?? "Not configured"}
              </strong>
            </div>
            <div>
              <span>USDC mint</span>
              <strong className="mono break">{config?.usdcMint ?? "—"}</strong>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <span className="micro">Service guarantee</span>
              <h2>Configure the policy</h2>
            </div>
            <span
              className={`tag tag-${
                guarantee.status === "eligible"
                  ? "ok"
                  : guarantee.status === "within-terms"
                    ? "muted"
                    : "warn"
              }`}
            >
              {guarantee.status === "eligible"
                ? "Waiver eligible"
                : guarantee.status === "within-terms"
                  ? "Within terms"
                  : "Collecting evidence"}
            </span>
          </div>

          <label className="select-field">
            <span className="micro">Evaluate samples from</span>
            <select
              value={guaranteeProvider}
              onChange={(event) => setGuaranteeProvider(event.target.value)}
            >
              <option value="all">All providers</option>
              {providers.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
          </label>

          <div className="terms-grid">
            <label>
              <span className="micro">p95 latency ceiling (ms)</span>
              <input
                type="number"
                min={100}
                step={100}
                value={draft.maxP95LatencyMs}
                onChange={(event) =>
                  setDraft({ ...draft, maxP95LatencyMs: event.target.value })
                }
              />
            </label>
            <label>
              <span className="micro">Success floor (%)</span>
              <input
                type="number"
                min={1}
                max={100}
                step={1}
                value={draft.minSuccessRate}
                onChange={(event) =>
                  setDraft({ ...draft, minSuccessRate: event.target.value })
                }
              />
            </label>
            <label>
              <span className="micro">Minimum samples</span>
              <input
                type="number"
                min={1}
                max={100}
                step={1}
                value={draft.minSamples}
                onChange={(event) =>
                  setDraft({ ...draft, minSamples: event.target.value })
                }
              />
            </label>
            <label>
              <span className="micro">Waiver value (USDC)</span>
              <input
                type="number"
                min={0}
                step={0.01}
                value={draft.compensationUsdc}
                onChange={(event) =>
                  setDraft({ ...draft, compensationUsdc: event.target.value })
                }
              />
            </label>
          </div>

          <div className="form-actions">
            <button className="btn btn-primary btn-sm" type="button" onClick={saveTerms}>
              Save policy
            </button>
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              onClick={resetTerms}
            >
              Reset defaults
            </button>
            {saved ? <span className="save-note">Saved in this browser</span> : null}
          </div>

          <div className="metric-row">
            <div>
              <span className="micro">Samples</span>
              <strong>{guarantee.sampleCount}</strong>
            </div>
            <div>
              <span className="micro">Success</span>
              <strong>
                {guarantee.sampleCount === 0
                  ? "—"
                  : `${(guarantee.successRate * 100).toFixed(1)}%`}
              </strong>
            </div>
            <div>
              <span className="micro">p95</span>
              <strong>
                {guarantee.p95LatencyMs === null ? "—" : `${guarantee.p95LatencyMs} ms`}
              </strong>
            </div>
          </div>

          {guarantee.reasons.length > 0 ? (
            <ul className="reason-list">
              {guarantee.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}

          <p className="fine-print">
            This policy is evaluated in the browser over measured gateway samples. A
            waiver is an off-chain fee waiver, not an on-chain claim or collateral
            movement. Terms are browser-local to this workspace.
          </p>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <div>
            <span className="micro">Records</span>
            <h2>Payment and settlement history</h2>
          </div>
          <Link className="text-link" href="/app/activity">
            Open activity →
          </Link>
        </div>
        {paymentEvents.length === 0 ? (
          <EmptyState title="No payments or waivers recorded">
            Settle a fee or record a guarantee waiver. Entries are stored in this
            browser and scoped to this workspace.
          </EmptyState>
        ) : (
          <div className="table-wrap flat">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Amount</th>
                  <th>Reference</th>
                </tr>
              </thead>
              <tbody>
                {paymentEvents.map((event) => (
                  <tr key={event.id}>
                    <td className="mono">{formatDateTime(event.at)}</td>
                    <td>{event.kind === "payment" ? "USDC settlement" : "Guarantee waiver"}</td>
                    <td>
                      <span className={`tag tag-${activityStatusTone(event.status)}`}>
                        {activityStatusLabel(event.status)}
                      </span>
                    </td>
                    <td className="mono">
                      {event.kind === "payment"
                        ? formatUsdc(event.amountUsdc)
                        : "0.00 USDC"}
                    </td>
                    <td>
                      {event.explorerUrl ? (
                        <a
                          className="mono small"
                          href={event.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {event.signature?.slice(0, 8)}… ↗
                        </a>
                      ) : (
                        <span className="mono small">
                          Off-chain · {formatRelative(event.at)}
                        </span>
                      )}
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
