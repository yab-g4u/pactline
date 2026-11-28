<div align="center">

# Pactline

**The AI inference marketplace and workspace.**

Discover providers. Compare models. Test real inference. Manage usage and settle in USDC.

[Architecture](docs/architecture.md) · [Demo flow](docs/demo-flow.md) · [API](#api-reference) · [Quickstart](#quickstart)

![Status](https://img.shields.io/badge/status-devnet-5b3fd6?style=flat-square)
![Next.js](https://img.shields.io/badge/next.js-16-17171a?style=flat-square&logo=nextdotjs)
![Solana](https://img.shields.io/badge/solana-devnet-0f7a5f?style=flat-square&logo=solana)
![License](https://img.shields.io/badge/license-MIT-6b6b74?style=flat-square)

</div>

---

Pactline is a workspace for developers who depend on AI inference APIs. It brings provider discovery, catalog pricing, live availability evidence, a real inference playground, usage records, and USDC settlement into one product.

The core message is **Discover. Compare. Access. Manage.**

- **Discover** providers and models in a searchable marketplace.
- **Compare** catalog pricing and measured availability evidence.
- **Access** models through one OpenAI-compatible gateway.
- **Manage** requests, costs, guarantees, and devnet settlements in one activity record.

Inference is real. Evidence is measured or labeled. Settlement is verified on-chain. Nothing is fabricated.

## Product surfaces

| Page | Purpose |
|---|---|
| `/` | Product overview, inline wallet/guest sign-in, and direct workspace entry |
| `/login` | Wallet-signature sign-in or clearly labeled guest workspace, with return-path support |
| `/app` | Overview: requests, success rate, estimated cost, settlements, availability |
| `/app/marketplace` | Search, filter, sort, and compare providers and models |
| `/app/marketplace/[providerId]` | Provider profile: models, pricing, probe history, guarantee policy |
| `/app/playground` | Select a provider and model, send a real prompt, inspect the measured response |
| `/app/payments` | Wallet connection, USDC balance, settlement, guarantee terms, payment history |
| `/app/activity` | Chronological inference, payment, and guarantee events with filters and detail |

The workspace is protected. Unauthenticated visits to `/app/*` redirect to `/login`. Links from the landing page preserve the intended workspace destination, and authenticated visitors see direct workspace access instead of sign-in prompts.

## Providers and models

The default catalog contains five providers and eight models.

| Provider | Runtime | Access | Models |
|---|---|---|---|
| Local runtime (Ollama) | Local | Keyless | `llama3.2:latest` |
| LLM7 | Cloud | Keyless; optional `LLM7_API_KEY` | `gpt-oss:20b`, `mistral-Nemo-Instruct-2407` |
| Pollinations | Cloud | Keyless; optional `POLLINATIONS_API_KEY` | `openai-fast` |
| OpenAI | Cloud | `OPENAI_API_KEY` | `gpt-4.1-mini`, `gpt-4.1` |
| Groq | Cloud | `GROQ_API_KEY` | `llama-3.3-70b-versatile`, `llama-3.1-8b-instant` |

The local runtime is the default because it is reliable, free, and requires no cloud key. Start Ollama on the same host as the web app:

```bash
ollama pull llama3.2:latest
ollama serve
```

LLM7 is a keyless cloud fallback. Pollinations works without a key but its free tier is rate-limited (roughly one reply every 45 seconds per IP) and may return `HTTP 402`; add `POLLINATIONS_API_KEY` for sustained use. OpenAI and Groq appear in the marketplace but are reported as **Key required** until their server-side keys are configured.

## Evidence model

| Class | Source | Examples | Presentation |
|---|---|---|---|
| **Measured** | Live probe, gateway call, Solana RPC | Probe latency, inference latency, token usage, success/failure, signature | Labeled measured |
| **Catalog** | Provider documentation | Model names, list prices, endpoints | Labeled catalog, linked to source |
| **Browser-local** | This workspace in `localStorage` | Request history, guarantee terms, recorded waivers | Labeled browser-local |
| **Simulated** | Explicit outage drill only | Synthetic incident samples | Labeled simulated, excluded from marketplace reliability |

If Pactline did not observe it, Pactline does not present it as a measurement. Missing data is shown as missing, never as a healthy zero.

## Authentication

Two session modes are available:

1. **Wallet signature.** The client requests a one-time nonce, signs a human-readable message with Phantom or Solflare, and posts the signature. The server verifies the Ed25519 signature with `node:crypto` and sets a signed, HTTP-only session cookie. No transaction is created.
2. **Guest workspace.** A labeled demo session with no wallet. Activity is scoped to `guest` in this browser.

Sessions are HMAC-signed and expire after seven days. There is no user database. Wallet activity is keyed to the wallet address; guest activity is keyed to `guest`.

Set `PACTLINE_SESSION_SECRET` to a long random value for any shared deployment. Cookies are marked `secure` only when `PACTLINE_COOKIE_SECURE=1`.

## Inference gateway

`POST /api/inference` requires a workspace session cookie, then accepts a provider, model, and prompt and calls the provider's real API.

```bash
curl -X POST http://localhost:3000/api/inference \
  -H 'content-type: application/json' \
  -d '{
    "providerId": "local",
    "modelId": "llama3.2:latest",
    "prompt": "Explain why measurable service guarantees matter."
  }'
```

The response includes the actual text, upstream model identifier, token usage, measured latency, and a cost estimate derived from catalog prices:

```json
{
  "providerId": "local",
  "providerName": "Local runtime",
  "modelId": "llama3.2:latest",
  "upstreamModel": "llama3.2:latest",
  "text": "…",
  "usage": { "promptTokens": 33, "completionTokens": 5, "totalTokens": 38 },
  "latencyMs": 812,
  "receivedAt": "2026-11-28T00:00:00.000Z",
  "cost": { "inputUsd": 0, "outputUsd": 0, "totalUsd": 0 },
  "evidence": "measured"
}
```

Values vary with each request. If a provider does not report token usage, Pactline shows **Not reported** and leaves the cost estimate unavailable rather than inventing usage. Limits: prompt up to 4,000 characters, 512 completion tokens, 55-second upstream timeout. Unauthenticated requests return `401`; unknown providers return `404`; unconfigured providers return `503`; rate limits return `429`; upstream failures return `502` with a clear code and message. The playground surfaces actionable hints for rate limits, missing keys, and an unreachable local runtime.

## Settlement and guarantees

Inference and payment are separate. A response can be inspected before any settlement step.

- The browser connects an injected Solana wallet and builds a devnet USDC `TransferChecked` transaction.
- The client signs and sends it. The server never holds user keys.
- The server fetches the confirmed parsed transaction, rejects failed transactions, and verifies that the treasury's USDC balance increased by at least the configured fee.
- The supplied payer must also have funded at least that amount of the configured mint in the same transaction; unrelated deposits do not qualify.
- Only then is a receipt and explorer link shown.

The guarantee policy is an **off-chain settlement-fee waiver**. It evaluates the last 20 measured gateway samples for a provider against browser-local terms:

| Term | Default |
|---|---|
| p95 latency ceiling | 2,500 ms |
| Success-rate floor | 98% |
| Minimum samples | 5 |
| Evaluation window | Last 20 samples |
| Remedy | 0.05 USDC fee waiver |

Before the sample floor is reached the UI reports **Collecting evidence**. Once evaluable it reports **Within terms** or **Waiver eligible**, with the measured values that triggered the decision. A waiver records no on-chain transaction and creates no on-chain claim. The Anchor program remains separate infrastructure.

## Quickstart

### Prerequisites

- Node.js 20.9+ and pnpm 11
- Ollama with `llama3.2:latest` (recommended default provider)
- A Solana wallet (Phantom or Solflare) for wallet login and settlement
- Optional: Rust, Anchor, and Solana CLI for the on-chain program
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
PACTLINE_SESSION_SECRET=<long random value>
PACTLINE_RPC_URL=https://api.devnet.solana.com
PACTLINE_TREASURY=<a devnet public key you control>
PACTLINE_USDC_MINT=4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU
PACTLINE_SETTLEMENT_FEE_USDC=0.05
NEXT_PUBLIC_SOLANA_CLUSTER=devnet
```

`PACTLINE_TREASURY` receives settlement fees. Keep its secret out of Git. The local `apps/web/.env.local` is gitignored.

### Run

```bash
pnpm --filter pactline-web dev
```

Open [http://localhost:3000](http://localhost:3000), sign in, and open the workspace.

### Settle on devnet

1. Switch Phantom or Solflare to **Devnet**.
2. Get devnet SOL from [faucet.solana.com](https://faucet.solana.com).
3. Get devnet USDC from [faucet.circle.com](https://faucet.circle.com) — choose **Solana Devnet**.
4. Run an inference request, open **Payments & Guarantees**, connect the wallet, and settle.

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `PACTLINE_SESSION_SECRET` | Recommended | HMAC key for session cookies |
| `PACTLINE_COOKIE_SECURE` | No | Set `1` behind HTTPS |
| `PACTLINE_RPC_URL` | Yes | Solana RPC endpoint |
| `PACTLINE_TREASURY` | For settlement | Public key receiving USDC fees |
| `PACTLINE_USDC_MINT` | Yes | Devnet USDC mint |
| `PACTLINE_SETTLEMENT_FEE_USDC` | No | Fixed settlement fee, default `0.05` |
| `NEXT_PUBLIC_SOLANA_CLUSTER` | No | Displayed cluster, default `devnet` |
| `LLM7_API_KEY` | No | Optional LLM7 key |
| `POLLINATIONS_API_KEY` | No | Removes the free-tier rate limit |
| `OPENAI_API_KEY` | No | Enables OpenAI inference |
| `GROQ_API_KEY` | No | Enables Groq inference |
| `PROVIDER_URLS` | No | Monitor targets |
| `MONITOR_INTERVAL_MS` | No | Monitor cadence, default `30000` |
| `DATABASE_URL` | No | PostgreSQL for the Rust `store` crate |
| `PORT` | No | Web server port, default `3000` |

Provider keys are read only on the server and are never exposed to the browser.

## API reference

| Method | Route | Description |
|---|---|---|
| `GET` | `/api/health` | Service, cluster, provider configuration, settlement status |
| `GET` | `/api/providers` | Provider catalog plus live probe results; `?refresh=1` bypasses cache |
| `POST` | `/api/inference` | Execute a real inference request in an authenticated workspace |
| `GET` | `/api/auth/nonce` | Issue a one-time wallet sign-in challenge |
| `POST` | `/api/auth/verify` | Verify an Ed25519 signature and create a session |
| `POST` | `/api/auth/guest` | Create a labeled guest session |
| `GET` | `/api/auth/session` | Read the current session |
| `POST` | `/api/auth/logout` | Clear the session cookie |
| `GET` | `/api/payments/config` | Cluster, mint, treasury, fee, and configuration state |
| `POST` | `/api/payments/verify` | Verify a confirmed USDC settlement transaction |

## Security and trust boundaries

- **No custody of user keys.** The browser builds and signs the transfer. The server never receives a private key.
- **No trust in client claims.** A client-supplied "paid" flag is never accepted. The server reads the chain.
- **Server-side provider credentials.** API keys remain in the server environment.
- **Signed sessions.** Session cookies are HMAC-signed, HTTP-only, and same-site.
- **Explicit provenance.** Measured, catalog, browser-local, and simulated data are labeled separately.
- **Honest failure states.** Missing configuration, rate limits, upstream errors, and insufficient evidence are visible states, not hidden fallbacks.
- **Process-local verification cache.** Verified signatures are cached in memory to prevent duplicate receipts; the cache does not survive a restart.
- **Devnet only, unaudited.** The MVP is not a mainnet deployment and has not undergone a security audit.

## Quality gates

```bash
pnpm typecheck
pnpm test
pnpm --filter pactline-web build
pnpm test:e2e        # requires E2E_WEB_URL
cargo fmt --all -- --check
cargo check --workspace --all-targets
cargo test --workspace --all-targets
```

`make rust-check`, `make ts-check`, and `make anchor-check` wrap the same commands. `anchor build` and `anchor test` require the Anchor and Solana CLIs.

## Repository layout

```text
apps/web                 Next.js workspace, gateway, auth, settlement API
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
