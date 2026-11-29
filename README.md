<div align="center">

# Pactline

**The trust and settlement layer for the AI economy.**

Discover providers. Verify performance. Run inference. Settle in USDC.

[Architecture](ARCHITECTURE.md) · [Solana Program](SOLANA.md) · [MCP Server](MCP.md) · [API Reference](API.md) · [Demo flow](docs/demo-flow.md)

![Status](https://img.shields.io/badge/status-devnet-1f5c45?style=flat-square)
![Rust](https://img.shields.io/badge/rust-stable-151612?style=flat-square&logo=rust)
![Next.js](https://img.shields.io/badge/next.js-16-151612?style=flat-square&logo=nextdotjs)
![Solana](https://img.shields.io/badge/solana-devnet-1f5c45?style=flat-square&logo=solana)
![License](https://img.shields.io/badge/license-MIT-6c6b61?style=flat-square)

</div>

---

# SOLANA DEVNET PROGRAM ID

```
64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4
```

| | |
|---|---|
| **Network** | Solana Devnet only (never Mainnet) |
| **Program ID** | `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` |
| **Upgrade authority** | `8CniW1DzyTi4ALVDphcJ27ksvwyXHpMt6b8u6BdfNaFQ` |
| **Program data** | `HWw2eEneKPJUd6zX1td7bYkT2REGDMmP6PnPzzqeJLcH` |
| **Deploy slot** | `527505555` |
| **Deploy transaction** | `NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM` |
| **Program Explorer** | [64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet) |
| **Deploy tx Explorer** | [NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM](https://explorer.solana.com/tx/NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM?cluster=devnet) |

Set `PACTLINE_PROGRAM_ID=64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` in `.env`. Full on-chain details: [SOLANA.md](SOLANA.md).

---

AI inference is becoming a commodity. Trust is not.

Developers choose between providers on incomplete information, integrate each one separately, and discover reliability problems only after production traffic arrives. Pricing is scattered across vendor pages. Latency claims are unverifiable. Settlement is disconnected from the service that was actually delivered.

Pactline is the neutral layer between AI providers and the applications that depend on them: a marketplace for discovery, a single gateway for execution, a measurement system for evidence, and a settlement rail for payment. Every provider claim in the product is either measured, labeled as catalog data, or explicitly marked as simulated.

> **Built to be infrastructure, not a demo.** The inference is real. The evidence is measured. The settlement is verified on-chain.

## The opportunity

The inference market is converging on a small number of model families, but not on a single provider. Applications need portability across providers, verifiable service levels, and a payment rail that works wherever the request is served. Today those concerns are handled with bespoke integrations, static price sheets, and trust.

Pactline sits at that intersection: neutral discovery, a normalized execution gateway, measured evidence, and settlement native to the transaction. The long-term opportunity is not another model endpoint — it is the trust and settlement layer that every endpoint needs.

## At a glance

| | |
|---|---|
| **Category** | AI inference marketplace and settlement layer |
| **Gateway** | OpenAI-compatible chat completions |
| **Providers** | Pollinations (keyless), OpenAI, Groq |
| **Models** | 5 catalog models across 3 providers |
| **Settlement** | USDC on Solana Devnet |
| **Anchor program** | `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` (Devnet, verified) |
| **Guarantees** | p95 latency and success-rate policy over measured samples |
| **Stack** | Next.js 16, TypeScript, Rust, Anchor, PostgreSQL |
| **Status** | Devnet MVP · not audited · not mainnet |

## Why Pactline

**One integration, many providers.** Applications should not rebuild provider plumbing for every model. Pactline normalizes request and response shapes behind a single gateway, so switching providers is a routing decision rather than a migration.

**Evidence instead of assertion.** Provider performance is probed directly and inference is measured at the gateway. Catalog prices are labeled as catalog prices. Missing data is shown as missing, never as a healthy zero.

**Settlement where the service is delivered.** Payment is a first-class part of the request lifecycle. The client signs a USDC transfer, and the server verifies the confirmed on-chain balance change before a receipt exists.

**Guarantees with consequences.** A measurable service policy evaluates real gateway samples. When p95 latency or success rate breaches the terms, settlement is waived by policy. The mechanism is explicit, inspectable, and separate from inference.

## Product

### 01 · Marketplace

A comparison surface for providers and models with four distinct signals:

- provider identity and supported models;
- catalog list pricing, linked to the provider's own pricing page;
- live probe status and measured latency;
- configuration state, including missing server-side keys.

Providers are selectable rows, not decorative cards. Selecting one updates the evidence strip, the inference console, the guarantee panel, and the settlement context.

### 02 · Provider intelligence

Pactline probes each configured provider's model endpoint with a short timeout and reports the observed result. A provider without a server-side key is reported as **Key required** — never as available.

The UI separates:

- **measured** latency and availability from live probes;
- **catalog** pricing and model metadata from provider documentation;
- **simulated** data, which exists only in the explicit outage drill and is never presented as marketplace reliability.

### 03 · Inference gateway

`POST /api/inference` accepts a provider, model, and prompt, then calls the provider's real API. The response includes the actual text, upstream model identifier, token usage, measured latency, and a catalog-based cost estimate.

The gateway enforces input bounds, rejects unknown providers and models, surfaces upstream errors verbatim, and times out slow requests rather than hanging the client. No response is synthesized, cached as a fake completion, or replayed as a new measurement.

### 04 · Settlement

The browser connects an injected Solana wallet and constructs a devnet USDC `TransferChecked` transaction. The client signs it; the server never holds user keys.

The server independently fetches the confirmed parsed transaction, rejects failed transactions, and verifies that the treasury's USDC balance increased by at least the configured settlement amount. Only then does the UI show a receipt and an explorer link.

### 05 · Service guarantees

A guarantee policy runs over the last 20 measured gateway samples for the selected provider:

| Term | Default |
|---|---|
| p95 latency ceiling | 2,500 ms |
| Success-rate floor | 98% |
| Minimum samples | 5 |
| Evaluation window | Last 20 samples |
| Remedy | 0.05 USDC settlement waiver |

Before the minimum sample count is reached, the panel reports **Collecting evidence** rather than guessing. Once evaluable, it reports **Within terms** or **Compensation eligible**, with the measured values that triggered the decision.

This is an off-chain policy in the MVP. It waives a fee; it does not create an on-chain claim or move Anchor collateral. That boundary is deliberate and visible in the interface.

## The request lifecycle

```text
  Discover            Inspect              Execute             Measure             Settle
 ┌─────────┐        ┌──────────┐        ┌───────────┐       ┌───────────┐       ┌──────────┐
 │ Compare │───────►│ Evidence │───────►│  Gateway  │──────►│  Samples  │──────►│  USDC    │
 │ provid- │        │  strip   │        │ /api/     │       │  p95 +    │       │ transfer │
 │ ers     │        │          │        │ inference │       │  success  │       │ verified │
 └─────────┘        └──────────┘        └───────────┘       └───────────┘       └──────────┘
                                                                   │
                                                                   ▼
                                                          ┌─────────────────┐
                                                          │   Guarantee     │
                                                          │   evaluation    │
                                                          └─────────────────┘
```

Inference and settlement are intentionally decoupled. A response can be inspected before payment. A guarantee can waive payment without pretending an on-chain transaction occurred.

## Architecture

```text
┌─────────────────────────────── Browser ───────────────────────────────┐
│  Marketplace · Inference console · Wallet · Guarantee panel           │
└───────────────┬─────────────────────────────────────┬─────────────────┘
                │ HTTPS                               │ signed transaction
                ▼                                     ▼
┌──────────────────────────────────┐        ┌──────────────────────────┐
│  Next.js application             │        │  Solana devnet           │
│                                  │        │                          │
│  GET  /api/providers             │        │  USDC mint               │
│  POST /api/inference ────────────┼───┐    │  Treasury token account  │
│  GET  /api/payments/config       │   │    │  TransferChecked         │
│  POST /api/payments/verify ◄─────┼───┼────│  Confirmed transaction   │
└──────────────┬───────────────────┘   │    └──────────────────────────┘
               │                       │
               ▼                       ▼
     ┌──────────────────┐    ┌──────────────────────────────┐
     │  Provider APIs   │    │  Pollinations · OpenAI · Groq│
     └──────────────────┘    └──────────────────────────────┘
```

### Components

| Path | Responsibility |
|---|---|
| `apps/web` | Marketplace, inference gateway, provider probes, settlement verification |
| `apps/monitor` | Provider monitoring worker with explicit `live` / `simulated` provenance |
| `network` | Rust probes, metrics, incidents, and attestations |
| `lib/types`, `lib/errors`, `lib/config` | Shared Rust primitives and configuration |
| `sdk` | Read-only Rust client for provider, guarantee, and claim accounts |
| `solana` | RPC access, PDA derivation, account decoding, instruction encoding |
| `store` | PostgreSQL repositories and migrations for metrics and incidents |
| `programs/pactline` | Anchor guarantee and claim program — **Devnet ID** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` |
| `test`, `e2e`, `scripts` | Unit tests, browser scenarios, seeding, outage simulation |

The Anchor program is **deployed and verified on Solana Devnet** at `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`. It owns guarantee state and SPL collateral, with instructions for creation, acceptance, funding, attestation, claims, resolution, and withdrawal. Direct USDC fee settlement in the web app still uses wallet `TransferChecked` to the treasury; the on-chain program is the collateral / SLA rail.

## Evidence model

| Class | Source | Examples | Presentation |
|---|---|---|---|
| **Measured** | Live probe, gateway call, Solana RPC | Latency, token usage, success/failure, signature, slot | Labeled `measured` |
| **Catalog** | Provider documentation | Model names, list prices, endpoints | Labeled `catalog`, linked to source |
| **Simulated** | Explicit outage drill only | Synthetic incident samples | Labeled `simulated`, excluded from marketplace reliability |

The rule is simple: if Pactline did not observe it, Pactline does not present it as a measurement.

## Quickstart

### Prerequisites

- Node.js 20.9+ and pnpm 11
- Rust stable and Cargo
- A Solana wallet (Phantom or Solflare) for the settlement demo
- Optional: Anchor 0.32.3 and Solana CLI for `anchor build` / `anchor test`
- Optional: PostgreSQL for the Rust `store` crate

### Install

```bash
pnpm install
cp .env.example apps/web/.env.local
```

On PowerShell:

```powershell
Copy-Item .env.example apps/web/.env.local
```

### Configure

Set at minimum:

```dotenv
PACTLINE_RPC_URL=https://api.devnet.solana.com
PACTLINE_PROGRAM_ID=64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4
PACTLINE_TREASURY=<a devnet public key you control>
PACTLINE_USDC_MINT=4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU
PACTLINE_SETTLEMENT_FEE_USDC=0.05
NEXT_PUBLIC_SOLANA_CLUSTER=devnet
```

`PACTLINE_TREASURY` receives settlement fees. Keep the treasury secret out of Git. The workspace's local `apps/web/.env.local` is gitignored and contains a generated devnet treasury for local demonstration only; replace it for any real deployment.

### Run

```bash
pnpm --filter pactline-web dev
```

Open [http://localhost:3000](http://localhost:3000).

Optional monitoring worker:

```bash
pnpm --filter pactline-monitor dev
```

### Settle on devnet

1. Switch Phantom or Solflare to **Devnet**.
2. Get devnet SOL from [faucet.solana.com](https://faucet.solana.com).
3. Get devnet USDC from [faucet.circle.com](https://faucet.circle.com) — choose **Solana Devnet**.
4. Run an inference request, connect the wallet, and settle from the panel.

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `PACTLINE_RPC_URL` | Yes | Solana RPC endpoint |
| `PACTLINE_PROGRAM_ID` | Yes for the Anchor program | Devnet program `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` |
| `PACTLINE_TREASURY` | Yes for settlement | Public key receiving USDC fees |
| `PACTLINE_USDC_MINT` | Yes | Devnet USDC mint |
| `PACTLINE_SETTLEMENT_FEE_USDC` | No | Fixed settlement fee, default `0.05` |
| `NEXT_PUBLIC_SOLANA_CLUSTER` | No | Displayed cluster, default `devnet` |
| `OPENAI_API_KEY` | No | Enables OpenAI inference |
| `GROQ_API_KEY` | No | Enables Groq inference |
| `PROVIDER_URLS` | No | Monitor targets, default Pollinations models endpoint |
| `MONITOR_INTERVAL_MS` | No | Monitor cadence, default `30000` |
| `DATABASE_URL` | No | PostgreSQL for the Rust `store` crate |
| `PORT` | No | Web server port, default `3000` |

Provider keys are read only on the server and are never exposed to the browser.

## API reference

| Method | Route | Description |
|---|---|---|
| `GET` | `/api/health` | Service, cluster, provider configuration, settlement status |
| `GET` | `/api/providers` | Provider catalog plus live probe results; `?refresh=1` bypasses cache |
| `POST` | `/api/inference` | Execute a real inference request |
| `GET` | `/api/payments/config` | Cluster, mint, treasury, fee, and configuration state |
| `POST` | `/api/payments/verify` | Verify a confirmed USDC settlement transaction |

### Inference

```bash
curl -X POST http://localhost:3000/api/inference \
  -H 'content-type: application/json' \
  -d '{
    "providerId": "pollinations",
    "modelId": "openai-fast",
    "prompt": "Explain why measurable service guarantees matter."
  }'
```

```json
{
  "providerId": "pollinations",
  "providerName": "Pollinations",
  "modelId": "openai-fast",
  "upstreamModel": "gpt-6-luna-classic",
  "text": "…",
  "usage": { "promptTokens": 255, "completionTokens": 42, "totalTokens": 297 },
  "latencyMs": 1840,
  "receivedAt": "2026-11-28T00:00:00.000Z",
  "cost": { "inputUsd": 0, "outputUsd": 0, "totalUsd": 0 },
  "evidence": "measured"
}
```

Example response only; values vary with each request.

Limits: prompt up to 4,000 characters, 512 completion tokens, 55-second upstream timeout. Unconfigured providers return `503`; upstream failures return `502` with the provider's status and body.

### Settlement verification

```bash
curl -X POST http://localhost:3000/api/payments/verify \
  -H 'content-type: application/json' \
  -d '{ "signature": "<base58 transaction signature>", "payer": "<wallet public key>" }'
```

A receipt is returned only when the transaction is confirmed, successful, and the treasury's USDC balance delta meets the configured fee.

## Security and trust boundaries

- **No custody of user keys.** The browser builds and signs the transfer. The server never receives a private key.
- **No trust in client claims.** A client-supplied "paid" flag is never accepted. The server reads the chain.
- **Server-side provider credentials.** API keys remain in the server environment.
- **Explicit provenance.** Live probes are marked `live`; the outage drill is marked `simulated`.
- **Honest failure states.** Missing configuration, upstream errors, and insufficient evidence are visible states, not hidden fallbacks.
- **Idempotency is process-local.** Verified signatures are cached in memory to prevent duplicate receipts; this cache does not survive a restart.
- **Devnet only, unaudited.** The MVP is not a mainnet deployment and has not undergone a security audit.

## Design principles

1. **Evidence over assertion.** A number is either measured, sourced, or absent.
2. **Separation of concerns.** Inference, measurement, and settlement are distinct systems with distinct failure modes.
3. **No fabricated state.** No synthetic completions, no placeholder transactions, no invented reliability scores.
4. **Developer-first surface.** Dense, legible, keyboard-friendly, and free of dashboard theater.
5. **Minimal dependency surface.** The web app adds only the Solana client libraries required to build and verify the transfer.

## Quality gates

```bash
pnpm typecheck          # TypeScript across the workspace
pnpm test               # Root and monitor test suites
pnpm --filter pactline-web build
cargo fmt --all -- --check
cargo check --workspace --all-targets
cargo test --workspace --all-targets
```

`make rust-check`, `make ts-check`, and `make anchor-check` wrap the same commands. `anchor build` and `anchor test` require the Anchor and Solana CLIs; the Anchor program is still compiled and tested as a Rust crate by Cargo.

## Repository layout

```text
apps/web                 Next.js marketplace, gateway, settlement API
apps/monitor             Provider monitoring worker
lib                      Shared Rust types, errors, configuration
network                  Probes, metrics, incidents, attestations
sdk                      Read-only Rust Pactline client
solana                   RPC, PDAs, accounts, instructions, transactions
store                    PostgreSQL persistence and migrations
programs/pactline        Anchor guarantee and claim program
e2e                      Browser-level scenarios
test                     Cross-workspace tests
scripts                  Provider seeding and outage simulation
docs                     Architecture and demo flow
```

## Roadmap

**Near term**

- Persist inference requests, settlement receipts, and guarantee evaluations in PostgreSQL.
- Replace the in-memory verification cache with durable idempotency.
- Add provider history, incident timelines, and per-provider rate limits.
- Stream inference responses and expose token-level timing.

**Protocol**

- Bind the off-chain guarantee policy to the Anchor program.
- Add an independent attestation authority and signed evidence digests.
- Support USDC-collateralized guarantees alongside the existing SOL vault.
- Introduce provider staking and settlement netting.

**Production**

- Mainnet readiness review, key management, and observability.
- Independent security audit and load testing.
- Deployment automation and multi-region gateway routing.

## Status and limitations

Pactline is a working devnet MVP. It is honest about what it has and has not demonstrated.

- **Real inference.** The gateway calls live provider APIs. The default Pollinations endpoint is a keyless community gateway and executes real completions. OpenAI and Groq work when environment keys are supplied.
- **Real probes.** Availability and latency come from live HTTP probes. Catalog pricing is list-price data, not a live quote.
- **Settlement is implemented.** Official Devnet USDC requires Circle's interactive faucet and a funded browser wallet. Transaction construction, wallet signing, and server verification are implemented.
- **The guarantee policy in the UI is still evaluated off-chain** from session samples; the live Anchor program is the on-chain collateral / claim rail.
- **The Anchor program is deployed on Devnet.** Program ID `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`, deploy tx `NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM`, verified with `solana program show`. See [SOLANA.md](SOLANA.md).
- **Not audited. Not mainnet. No fabricated transactions.**

## Contributing

Issues and pull requests are welcome. Keep the evidence model intact: label measurements, cite catalog data, mark simulations, and never present an unverified transaction as settled. Run the quality gates before opening a pull request.

## License

MIT. See [`LICENSE`](LICENSE).

---

<div align="center">

**Pactline** · Trust is infrastructure.

</div>
