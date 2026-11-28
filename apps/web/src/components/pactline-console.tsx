"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_GUARANTEE,
  evaluateGuarantee,
  type GatewaySample,
  type GuaranteeEvaluation,
} from "@/lib/guarantees";
import {
  PROVIDERS,
  formatLatency,
  formatUsd,
  type ModelCatalogEntry,
  type ProviderId,
  type ProviderProbe,
  type TokenUsage,
} from "@/lib/catalog";
import {
  connectWallet,
  disconnectWallet,
  payUsdc,
  restoreWallet,
} from "@/lib/wallet";

type ProviderView = {
  id: ProviderId;
  name: string;
  description: string;
  models: ModelCatalogEntry[];
  keyless: boolean;
  pricingSourceUrl: string;
  docsUrl: string;
  probe: ProviderProbe;
};

type InferenceResult = {
  providerId: ProviderId;
  providerName: string;
  modelId: string;
  upstreamModel: string;
  text: string;
  usage: TokenUsage;
  latencyMs: number;
  receivedAt: string;
  upstreamId: string | null;
  cost: { inputUsd: number; outputUsd: number; totalUsd: number };
};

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

type SettlementReceipt = {
  signature: string | null;
  explorerUrl: string | null;
  amountUsdc: number;
  method: "usdc" | "guarantee";
  slot?: number;
};

type WalletState = { address: string; name: string } | null;

const INITIAL_PROVIDERS: ProviderView[] = PROVIDERS.map((provider) => ({
  id: provider.id,
  name: provider.name,
  description: provider.description,
  models: provider.models,
  keyless: provider.keyless,
  pricingSourceUrl: provider.pricingSourceUrl,
  docsUrl: provider.docsUrl,
  probe: {
    providerId: provider.id,
    configured: provider.keyless,
    measured: false,
    status: "unconfigured",
    latencyMs: null,
    checkedAt: null,
    error: null,
  },
}));

const EMPTY_SAMPLES: GatewaySample[] = [];

function truncate(value: string, start = 6, end = 6): string {
  if (value.length <= start + end + 3) {
    return value;
  }
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

function formatTime(iso: string | null): string {
  if (!iso) {
    return "—";
  }
  return `${new Date(iso).toISOString().slice(11, 19)} UTC`;
}

function statusLabel(probe: ProviderProbe): string {
  if (probe.status === "ok") return "Available";
  if (probe.status === "degraded") return "Degraded";
  if (probe.status === "error") return "Unreachable";
  return probe.configured ? "Checking" : "Key required";
}

function statusTone(probe: ProviderProbe): string {
  if (probe.status === "ok") return "ok";
  if (probe.status === "degraded") return "warn";
  if (probe.status === "error") return "bad";
  return "muted";
}

function priceLabel(models: ModelCatalogEntry[]): string {
  const paid = models.find(
    (model) => model.inputPerMillionUsd > 0 || model.outputPerMillionUsd > 0,
  );
  if (!paid) {
    return "Free tier";
  }
  return `$${paid.inputPerMillionUsd.toFixed(2)} / $${paid.outputPerMillionUsd.toFixed(2)}`;
}

function guaranteeTone(evaluation: GuaranteeEvaluation): string {
  if (evaluation.status === "eligible") return "ok";
  if (evaluation.status === "within-terms") return "muted";
  return "warn";
}

function guaranteeLabel(evaluation: GuaranteeEvaluation): string {
  if (evaluation.status === "eligible") return "Compensation eligible";
  if (evaluation.status === "within-terms") return "Within terms";
  return "Collecting evidence";
}

export function PactlineConsole() {
  const [providers, setProviders] = useState<ProviderView[]>(INITIAL_PROVIDERS);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [probeBusy, setProbeBusy] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<ProviderId>("pollinations");
  const [selectedModelId, setSelectedModelId] = useState("openai-fast");
  const [prompt, setPrompt] = useState(
    "Explain in two sentences why an inference marketplace needs measurable service guarantees.",
  );
  const [result, setResult] = useState<InferenceResult | null>(null);
  const [inferenceError, setInferenceError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [samplesByProvider, setSamplesByProvider] = useState<Record<string, GatewaySample[]>>({});

  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [wallet, setWallet] = useState<WalletState>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [sentSignature, setSentSignature] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SettlementReceipt | null>(null);

  const selectedProvider =
    providers.find((provider) => provider.id === selectedId) ?? providers[0];
  const samples = samplesByProvider[selectedId] ?? EMPTY_SAMPLES;
  const guarantee = useMemo(() => evaluateGuarantee(samples), [samples]);
  const waived = guarantee.status === "eligible";
  const feeUsdc = paymentConfig?.feeUsdc ?? 0.05;

  useEffect(() => {
    let cancelled = false;
    fetch("/api/providers")
      .then((response) => response.json())
      .then((body: { checkedAt?: string; providers?: ProviderView[] }) => {
        if (!cancelled && Array.isArray(body.providers)) {
          setProviders(body.providers);
          setCheckedAt(body.checkedAt ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setProbeError("Live provider probe failed to load.");
        }
      });

    fetch("/api/payments/config")
      .then((response) => response.json())
      .then((body: PaymentConfig) => {
        if (!cancelled) {
          setPaymentConfig(body);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPaymentError("Payment configuration failed to load.");
        }
      });

    restoreWallet()
      .then((restored) => {
        if (!cancelled && restored) {
          setWallet(restored);
        }
      })
      .catch(() => {
        // A wallet may decline silent reconnection.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshProviders() {
    setProbeBusy(true);
    setProbeError(null);
    try {
      const response = await fetch("/api/providers?refresh=1");
      const body = (await response.json()) as {
        checkedAt?: string;
        providers?: ProviderView[];
      };
      if (!response.ok || !Array.isArray(body.providers)) {
        throw new Error("Provider probe failed");
      }
      setProviders(body.providers);
      setCheckedAt(body.checkedAt ?? null);
    } catch (cause) {
      setProbeError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setProbeBusy(false);
    }
  }

  function selectProvider(provider: ProviderView) {
    setSelectedId(provider.id);
    setSelectedModelId(provider.models[0]?.id ?? "");
    setResult(null);
    setInferenceError(null);
    setReceipt(null);
    setSentSignature(null);
    setPaymentError(null);
  }

  function selectModel(modelId: string) {
    setSelectedModelId(modelId);
    setResult(null);
    setReceipt(null);
    setSentSignature(null);
    setPaymentError(null);
  }

  function recordSample(providerId: ProviderId, sample: GatewaySample) {
    setSamplesByProvider((current) => ({
      ...current,
      [providerId]: [...(current[providerId] ?? []), sample].slice(-20),
    }));
  }

  async function runInference() {
    if (!selectedProvider || running) {
      return;
    }
    setRunning(true);
    setInferenceError(null);
    setReceipt(null);
    setSentSignature(null);
    setPaymentError(null);

    const startedAt = performance.now();
    try {
      const response = await fetch("/api/inference", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          providerId: selectedProvider.id,
          modelId: selectedModelId,
          prompt,
        }),
      });
      const body = (await response.json()) as Partial<InferenceResult> & {
        error?: string;
        latencyMs?: number;
      };
      const latencyMs = body.latencyMs ?? Math.round(performance.now() - startedAt);

      if (!response.ok || !body.text) {
        recordSample(selectedProvider.id, {
          latencyMs,
          ok: false,
          at: new Date().toISOString(),
        });
        throw new Error(body.error ?? "Inference request failed");
      }

      const nextResult = body as InferenceResult;
      setResult(nextResult);
      recordSample(selectedProvider.id, {
        latencyMs: nextResult.latencyMs,
        ok: true,
        at: nextResult.receivedAt,
      });
    } catch (cause) {
      setInferenceError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRunning(false);
    }
  }

  async function handleConnect() {
    setWalletBusy(true);
    setPaymentError(null);
    try {
      setWallet(await connectWallet());
    } catch (cause) {
      setPaymentError(cause instanceof Error ? cause.message : String(cause));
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

  async function settle() {
    if (!result) {
      setPaymentError("Run an inference request before settling it.");
      return;
    }
    if (waived) {
      setReceipt({
        signature: null,
        explorerUrl: null,
        amountUsdc: 0,
        method: "guarantee",
      });
      setPaymentError(null);
      return;
    }
    if (!paymentConfig?.configured || !paymentConfig.treasury) {
      setPaymentError("PACTLINE_TREASURY is not configured on this server.");
      return;
    }

    setPaymentBusy(true);
    setPaymentError(null);
    setSentSignature(null);
    try {
      const payment = await payUsdc({
        rpcUrl: paymentConfig.rpcUrl,
        usdcMint: paymentConfig.usdcMint,
        treasury: paymentConfig.treasury,
        amountUsdc: feeUsdc,
      });
      setSentSignature(payment.signature);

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
        slot?: number;
      };
      if (!response.ok || !body.verified) {
        throw new Error(body.error ?? "Payment verification failed");
      }

      setReceipt({
        signature: payment.signature,
        explorerUrl: body.explorerUrl ?? null,
        amountUsdc: Number(body.amountBaseUnits ?? "0") / 1_000_000,
        method: "usdc",
        slot: body.slot,
      });
    } catch (cause) {
      setPaymentError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPaymentBusy(false);
    }
  }

  if (!selectedProvider) {
    return null;
  }

  return (
    <div className="console">
      <section className="section" id="marketplace" aria-labelledby="marketplace-title">
        <div className="section-head">
          <div>
            <span className="kicker">01 / Marketplace</span>
            <h2 id="marketplace-title">Providers, with evidence attached.</h2>
          </div>
          <div className="section-head-actions">
            <span className="micro">
              Probed {formatTime(checkedAt)}
            </span>
            <button
              className="button ghost"
              type="button"
              onClick={refreshProviders}
              disabled={probeBusy}
            >
              {probeBusy ? "Probing…" : "Run live probe"}
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="market-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Models</th>
                <th>List price / 1M</th>
                <th>Latency</th>
                <th>Evidence</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {providers.map((provider) => {
                const selected = provider.id === selectedId;
                return (
                  <tr
                    key={provider.id}
                    className={selected ? "selected" : undefined}
                    onClick={() => selectProvider(provider)}
                  >
                    <td>
                      <div className="provider-cell">
                        <span className="provider-name">{provider.name}</span>
                        <span className="provider-desc">{provider.description}</span>
                      </div>
                    </td>
                    <td>
                      <div className="model-cell">
                        {provider.models.map((model) => (
                          <span className="model-chip" key={model.id}>
                            {model.id}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className="mono">{priceLabel(provider.models)}</span>
                      <span className="cell-note">catalog</span>
                    </td>
                    <td>
                      <span className="mono">{formatLatency(provider.probe.latencyMs)}</span>
                      <span className="cell-note">
                        {provider.probe.measured ? "measured" : "not measured"}
                      </span>
                    </td>
                    <td>
                      <span className={`tag ${statusTone(provider.probe)}`}>
                        {provider.probe.measured ? "Live probe" : "No probe"}
                      </span>
                    </td>
                    <td>
                      <span className={`status ${statusTone(provider.probe)}`}>
                        <i />
                        {statusLabel(provider.probe)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="evidence-strip">
          <div>
            <span className="micro">Selected provider</span>
            <strong>{selectedProvider.name}</strong>
          </div>
          <div>
            <span className="micro">Endpoint</span>
            <span className="mono small">
              {selectedProvider.id === "pollinations"
                ? "text.pollinations.ai/openai"
                : selectedProvider.id === "openai"
                  ? "api.openai.com/v1/chat/completions"
                  : "api.groq.com/openai/v1/chat/completions"}
            </span>
          </div>
          <div>
            <span className="micro">Pricing source</span>
            <a href={selectedProvider.pricingSourceUrl} target="_blank" rel="noreferrer">
              Catalog · verify ↗
            </a>
          </div>
          <div>
            <span className="micro">Last live probe</span>
            <span className="mono small">
              {selectedProvider.probe.measured
                ? `${formatLatency(selectedProvider.probe.latencyMs)} · ${formatTime(selectedProvider.probe.checkedAt)}`
                : "Not measured"}
            </span>
          </div>
        </div>
        {probeError ? <p className="inline-error">{probeError}</p> : null}
        {selectedProvider.probe.error ? (
          <p className="inline-error">
            {selectedProvider.name}: {selectedProvider.probe.error}
          </p>
        ) : null}
      </section>

      <section className="section" id="playground" aria-labelledby="playground-title">
        <div className="section-head">
          <div>
            <span className="kicker">02 / Inference playground</span>
            <h2 id="playground-title">Send a prompt. Measure the response.</h2>
          </div>
          <span className="micro">
            Off-chain inference · separate from settlement
          </span>
        </div>

        <div className="playground-grid">
          <div className="panel console-panel">
            <div className="panel-head">
              <div className="field-row">
                <label>
                  <span className="micro">Provider</span>
                  <select
                    value={selectedId}
                    disabled={running}
                    onChange={(event) => {
                      const provider = providers.find(
                        (item) => item.id === event.target.value,
                      );
                      if (provider) {
                        selectProvider(provider);
                      }
                    }}
                  >
                    {providers.map((provider) => (
                      <option key={provider.id} value={provider.id}>
                        {provider.name}
                        {provider.probe.configured ? "" : " · key required"}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="micro">Model</span>
                  <select
                    value={selectedModelId}
                    disabled={running}
                    onChange={(event) => selectModel(event.target.value)}
                  >
                    {selectedProvider.models.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <span className="tag measured">Real inference</span>
            </div>

            <label className="prompt-field">
              <span className="micro">Prompt</span>
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={4}
                maxLength={4000}
              />
            </label>

            <div className="console-actions">
              <button
                className="button primary"
                type="button"
                onClick={runInference}
                disabled={running || prompt.trim().length === 0}
              >
                {running ? "Waiting for provider…" : "Send inference request →"}
              </button>
              <span className="micro">{prompt.length} / 4000</span>
            </div>

            {inferenceError ? (
              <div className="error-box" role="alert">
                <strong>Request failed.</strong> {inferenceError}
              </div>
            ) : null}

            <div className={`response-box ${result ? "has-result" : ""}`}>
              {result ? (
                <>
                  <div className="response-meta">
                    <span className="tag measured">Measured response</span>
                    <span className="mono small">
                      {result.providerName} · {result.upstreamModel}
                    </span>
                  </div>
                  <p className="response-text">{result.text}</p>
                  <div className="response-stats">
                    <span>
                      <b>{result.latencyMs} ms</b> latency
                    </span>
                    <span>
                      <b>{result.usage.totalTokens}</b> tokens
                    </span>
                    <span>
                      <b>{formatUsd(result.cost.totalUsd)}</b> provider cost
                    </span>
                    <span>
                      <b>{formatTime(result.receivedAt)}</b> received
                    </span>
                  </div>
                </>
              ) : (
                <div className="response-empty">
                  <span className="micro">Response</span>
                  <p>
                    A real response from {selectedProvider.name} will appear here. No
                    canned output, no simulated metrics.
                  </p>
                </div>
              )}
            </div>

            <div className="sample-log">
              <div className="sample-log-head">
                <span className="micro">Gateway samples · this session</span>
                <span className="mono small">
                  {samples.length} / {DEFAULT_GUARANTEE.minSamples} required
                </span>
              </div>
              {samples.length === 0 ? (
                <p className="sample-empty">
                  No samples yet. Each inference request adds one measured sample.
                </p>
              ) : (
                <div className="sample-list">
                  {samples
                    .slice()
                    .reverse()
                    .slice(0, 5)
                    .map((sample, index) => (
                      <div className="sample-row" key={`${sample.at}-${index}`}>
                        <span className={`dot ${sample.ok ? "ok" : "bad"}`} />
                        <span className="mono">{sample.latencyMs} ms</span>
                        <span>{sample.ok ? "success" : "failure"}</span>
                        <span className="mono small">{formatTime(sample.at)}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          <aside className="side-stack">
            <div className="panel settlement-panel">
              <div className="panel-head">
                <div>
                  <span className="micro">03 / Settlement</span>
                  <h3>Pay for this request</h3>
                </div>
                <span className="tag devnet">
                  {paymentConfig?.cluster ?? "devnet"}
                </span>
              </div>

              <div className="settlement-amount">
                <strong>{waived ? "0.00" : feeUsdc.toFixed(2)}</strong>
                <span>USDC</span>
              </div>
              <p className="settlement-note">
                {waived
                  ? "The service guarantee is eligible. This settlement is waived by policy."
                  : "A fixed Pactline settlement fee. Inference and payment are separate steps."}
              </p>

              <div className="data-list">
                <div>
                  <span>Recipient</span>
                  <span className="mono small">
                    {paymentConfig?.treasury
                      ? truncate(paymentConfig.treasury, 5, 5)
                      : "not configured"}
                  </span>
                </div>
                <div>
                  <span>Network</span>
                  <span className="mono small">Solana devnet</span>
                </div>
                <div>
                  <span>Mint</span>
                  <span className="mono small">
                    {paymentConfig?.usdcMint
                      ? truncate(paymentConfig.usdcMint, 5, 5)
                      : "—"}
                  </span>
                </div>
                <div>
                  <span>Wallet</span>
                  <span className="mono small">
                    {wallet ? `${wallet.name} · ${truncate(wallet.address, 4, 4)}` : "not connected"}
                  </span>
                </div>
              </div>

              <div className="settlement-actions">
                {wallet ? (
                  <button className="button ghost small" type="button" onClick={handleDisconnect}>
                    Disconnect
                  </button>
                ) : (
                  <button
                    className="button ghost small"
                    type="button"
                    onClick={handleConnect}
                    disabled={walletBusy}
                  >
                    {walletBusy ? "Connecting…" : "Connect wallet"}
                  </button>
                )}
                <button
                  className="button primary"
                  type="button"
                  onClick={settle}
                  disabled={!result || paymentBusy || (!waived && !paymentConfig?.configured)}
                >
                  {paymentBusy
                    ? "Confirming…"
                    : waived
                      ? "Settle under guarantee"
                      : `Pay ${feeUsdc.toFixed(2)} USDC`}
                </button>
              </div>

              {!paymentConfig?.configured ? (
                <p className="inline-warning">
                  Set <code>PACTLINE_TREASURY</code> to enable devnet USDC settlement.
                </p>
              ) : null}

              {paymentError ? (
                <div className="error-box" role="alert">
                  {paymentError}
                </div>
              ) : null}

              {sentSignature && !receipt ? (
                <a
                  className="tx-link"
                  href={`https://explorer.solana.com/tx/${sentSignature}?cluster=devnet`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Transaction sent · verify on explorer ↗
                </a>
              ) : null}

              {receipt ? (
                <div className="receipt" role="status">
                  <span className="tag ok">Settled</span>
                  <div>
                    <strong>
                      {receipt.method === "guarantee"
                        ? "Waived by guarantee"
                        : `${receipt.amountUsdc.toFixed(2)} USDC received`}
                    </strong>
                    {receipt.explorerUrl ? (
                      <a href={receipt.explorerUrl} target="_blank" rel="noreferrer">
                        View on Solana Explorer ↗
                      </a>
                    ) : (
                      <span className="mono small">No on-chain transaction</span>
                    )}
                  </div>
                </div>
              ) : null}

              <p className="fine-print">
                The client builds and signs a USDC transfer. The server verifies the
                confirmed token balance change before showing a receipt.
              </p>
            </div>

            <div className="panel guarantee-panel">
              <div className="panel-head">
                <div>
                  <span className="micro">04 / Service guarantee</span>
                  <h3>Measured, not asserted.</h3>
                </div>
                <span className={`tag ${guaranteeTone(guarantee)}`}>
                  {guaranteeLabel(guarantee)}
                </span>
              </div>

              <div className="data-list">
                <div>
                  <span>p95 latency limit</span>
                  <span className="mono small">{DEFAULT_GUARANTEE.maxP95LatencyMs} ms</span>
                </div>
                <div>
                  <span>Success floor</span>
                  <span className="mono small">
                    {(DEFAULT_GUARANTEE.minSuccessRate * 100).toFixed(0)}%
                  </span>
                </div>
                <div>
                  <span>Minimum samples</span>
                  <span className="mono small">{DEFAULT_GUARANTEE.minSamples}</span>
                </div>
                <div>
                  <span>Compensation</span>
                  <span className="mono small">
                    {DEFAULT_GUARANTEE.compensationUsdc.toFixed(2)} USDC
                  </span>
                </div>
              </div>

              <div className="guarantee-stats">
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
                    {guarantee.p95LatencyMs === null
                      ? "—"
                      : `${guarantee.p95LatencyMs} ms`}
                  </strong>
                </div>
              </div>

              {guarantee.status === "insufficient-evidence" ? (
                <p className="guarantee-copy">
                  {DEFAULT_GUARANTEE.minSamples - guarantee.sampleCount} more measured
                  sample(s) needed before the policy can be evaluated.
                </p>
              ) : guarantee.status === "eligible" ? (
                <div className="guarantee-result eligible">
                  <strong>Conditional settlement triggered.</strong>
                  <p>{guarantee.reasons.join(". ")}.</p>
                </div>
              ) : (
                <p className="guarantee-copy">
                  The measured samples are inside the demo policy. No compensation is
                  triggered.
                </p>
              )}

              <p className="fine-print">
                Demo policy evaluated from real gateway samples in this session. It does
                not create an on-chain claim or move collateral.
              </p>
            </div>
          </aside>
        </div>
      </section>

      <section className="section explainer" id="how" aria-labelledby="how-title">
        <div className="section-head">
          <div>
            <span className="kicker">05 / The flow</span>
            <h2 id="how-title">Discover. Measure. Settle.</h2>
          </div>
          <span className="micro">Three boundaries, kept honest</span>
        </div>
        <div className="flow">
          <div>
            <span className="flow-index">01</span>
            <h3>Discover</h3>
            <p>
              Compare providers, models, catalog pricing and live probe results. Catalog
              data is labeled; latency is measured.
            </p>
          </div>
          <div>
            <span className="flow-index">02</span>
            <h3>Measure</h3>
            <p>
              Send a real prompt through the gateway. The response, token usage and
              latency come from the provider API.
            </p>
          </div>
          <div>
            <span className="flow-index">03</span>
            <h3>Settle</h3>
            <p>
              Pay the settlement fee in devnet USDC, or let a measurable guarantee waive
              it. Verification reads the confirmed Solana transaction.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
