<div align="center">

# Pactline

**The trust and settlement layer for the AI economy.**

<img
  src="public/assets/aistudio/pactline-banner.png"
  alt="Pactline — The trust and settlement layer for the AI economy"
  width="100%"
/>

Discover providers. Verify performance. Run inference. Settle in USDC.

[Architecture](ARCHITECTURE.md) · [Solana Program](SOLANA.md) · [MCP Server](MCP.md) · [API Reference](API.md) · [Demo flow](docs/demo-flow.md)

</div>

[Architecture](ARCHITECTURE.md) · [Solana Program](SOLANA.md) · [MCP Integration](MCP.md) · [API Reference](API.md) · [Demo Flow](docs/demo-flow.md)

![Status](https://img.shields.io/badge/status-Devnet%20MVP-1f5c45?style=flat-square)
![Solana](https://img.shields.io/badge/Solana-Devnet-9945FF?style=flat-square&logo=solana)
![Rust](https://img.shields.io/badge/Rust-stable-151612?style=flat-square&logo=rust)
![Next.js](https://img.shields.io/badge/Next.js-16-151612?style=flat-square&logo=nextdotjs)
![License](https://img.shields.io/badge/license-MIT-6c6b61?style=flat-square)

</div>

---

## The problem

AI inference is increasingly accessible, but choosing and trusting an inference provider remains difficult.

Developers face fragmented APIs, inconsistent pricing, performance claims that are difficult to compare, and separate payment infrastructure.

They need to answer four questions:

- Which provider is right for this task?
- How does its actual performance compare?
- Can I access different providers through one integration?
- Can payment be verified independently of the provider?

## The solution

**Pactline is a unified AI inference marketplace and settlement layer.**

It connects AI model discovery, provider performance measurement, inference execution, and payment verification in one developer-oriented platform.
## Product screenshots

Explore Pactline's interface and core workflows.

### Marketplace and provider discovery

![Pactline screenshot — 03:14](public/assets/aistudio/Screenshot%202026-11-29%20031422.png)

### Product interface

![Pactline screenshot — 09:34](public/assets/aistudio/Screenshot%202026-11-29%20093438.png)

### Inference and execution

![Pactline screenshot — 09:35](public/assets/aistudio/Screenshot%202026-11-29%20093531.png)

### Settlement and platform workflow

![Pactline screenshot — 09:36](public/assets/aistudio/Screenshot%202026-11-29%20093604.png)


Its core workflow:

**Discover → Compare → Execute → Measure → Settle**

Rather than treating provider claims as facts, Pactline distinguishes between measured performance, published catalog information, and simulated data.

## Core capabilities

### 01. AI provider marketplace

Discover and compare AI providers and their available models.

- Provider and model discovery.
- Task-oriented model selection.
- Published pricing and model metadata.
- Live provider availability probes.
- Clear visibility into missing API credentials.

### 02. Provider intelligence

Evaluate providers using observable evidence.

- Live HTTP availability probes.
- Measured response latency.
- Provider configuration status.
- Catalog pricing sourced from provider information.
- Explicit separation of measured, catalog, and simulated data.

### 03. Unified inference gateway

Execute inference through a normalized API.

`POST /api/inference`

The gateway routes requests to configured provider APIs and returns the actual provider response, model information, usage data, measured latency, and an estimated cost where pricing data is available.

Current provider integrations:

- Pollinations — keyless provider access.
- OpenAI — requires a configured API key.
- Groq — requires a configured API key.

Provider availability depends on the deployed environment and upstream service status.

### 04. Solana USDC settlement

Pactline integrates wallet-authorized USDC payments on Solana Devnet.

1. The browser connects a Solana wallet.
2. A USDC `TransferChecked` transaction is constructed.
3. The user signs the transaction.
4. The transaction is submitted to Devnet.
5. The backend independently verifies the confirmed transaction and treasury balance change.
6. A settlement receipt is returned after successful verification.

Pactline does not take custody of users' private keys.

### 05. Service guarantees

Pactline includes an SLA-style evaluation mechanism based on measured inference samples.

The current policy evaluates:

| Metric | Default policy |
|---|---:|
| p95 latency ceiling | 2,500 ms |
| Success-rate floor | 98% |
| Minimum samples | 5 |
| Evaluation window | Last 20 samples |
| Settlement waiver | 0.05 USDC |

Insufficient samples produce a collecting-evidence state rather than an assumed performance result.

**Important distinction:** The current UI guarantee evaluation is off-chain. It does not automatically execute an on-chain compensation claim or transfer collateral through the Anchor program.

---

## Solana Devnet deployment

<details>
<summary><strong>Program deployment details</strong></summary>

| Property | Value |
|---|---|
| Network | Solana Devnet |
| Program ID | `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` |
| Upgrade authority | `8CniW1DzyTi4ALVDphcJ27ksvwyXHpMt6b8u6BdfNaFQ` |
| Program data account | `HWw2eEneKPJUd6zX1td7bYkT2REGDMmP6PnPzzqeJLcH` |
| Deploy slot | `527505555` |
| Deployment transaction | `NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM` |

- [View Pactline Program on Solana Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)
- [View Deployment Transaction](https://explorer.solana.com/tx/NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM?cluster=devnet)

The Anchor program is intended for guarantee and claim state management and collateral-related operations. The web application's direct USDC settlement flow uses wallet-signed SPL token transfers.

See [SOLANA.md](SOLANA.md) for program instructions, accounts, and deployment details.

</details>

---

## Architecture

```text
                    PACTLINE
                       |
          +------------+------------+
          |                         |
     Marketplace               Developer
          |                         |
    Provider discovery         Unified API
    Model comparison           MCP integration
    Performance evidence       Inference requests
          |                         |
          +------------+------------+
                       |
                Inference Gateway
                       |
          +------------+------------+
          |            |            |
       Provider A   Provider B   Provider C
          |            |            |
          +------------+------------+
                       |
                Usage & Evidence
                       |
          +------------+------------+
          |                         |
     Guarantee Policy         USDC Settlement
       (Off-chain)              (Solana)
          |                         |
          +------------+------------+
                       |
                 Verified Receipt
```

### System components

| Component | Responsibility |
|---|---|
| `apps/web` | Next.js marketplace, inference gateway, and settlement API |
| `apps/monitor` | Provider monitoring and evidence collection |
| `network` | Rust probes, metrics, incidents, and attestations |
| `lib` | Shared Rust types, errors, and configuration |
| `sdk` | Rust client functionality |
| `solana` | RPC access, PDA derivation, account decoding, and instruction construction |
| `store` | PostgreSQL repositories and migrations |
| `programs/pactline` | Anchor smart contract |
| `e2e` | End-to-end browser tests |
| `test` | Cross-workspace tests |
| `scripts` | Seeding and outage simulation |
| `docs` | Architecture and demonstration documentation |

For a deeper technical explanation, see [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Evidence and trust model

Pactline separates information into three categories.

| Type | Meaning | Example |
|---|---|---|
| Measured | Observed directly by Pactline | Request latency, success or failure, transaction confirmation |
| Catalog | Published by an external provider | Model names, list pricing, supported modalities |
| Simulated | Generated for an explicitly identified demonstration | Outage drill scenarios |

A simulated result is never presented as a live provider measurement.

A catalog price is not represented as a real-time quote.

A payment is not considered settled merely because a client reports success.

---

## Quickstart

### Requirements

- Node.js 20.9 or later
- pnpm
- Rust stable and Cargo
- A Solana-compatible browser wallet for settlement testing
- PostgreSQL if using the Rust persistence component

### Installation

```bash
pnpm install
cp .env.example apps/web/.env.local
```

### Environment configuration

Configure the required application variables:

```dotenv
PACTLINE_RPC_URL=https://api.devnet.solana.com
PACTLINE_PROGRAM_ID=64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4
PACTLINE_TREASURY=<YOUR_DEVNET_TREASURY_PUBLIC_KEY>
PACTLINE_USDC_MINT=4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU
PACTLINE_SETTLEMENT_FEE_USDC=0.05
NEXT_PUBLIC_SOLANA_CLUSTER=devnet
```

Add provider credentials when required:

```dotenv
OPENAI_API_KEY=<YOUR_OPENAI_API_KEY>
GROQ_API_KEY=<YOUR_GROQ_API_KEY>
```

Never commit real API keys, private keys, or wallet recovery phrases.

### Run locally

```bash
pnpm --filter pactline-web dev
```

Open:

`http://localhost:3000`

Optional monitoring worker:

```bash
pnpm --filter pactline-monitor dev
```

### Test Devnet settlement

1. Switch your wallet to Solana Devnet.
2. Obtain Devnet SOL for transaction fees.
3. Obtain Devnet USDC.
4. Execute an inference request.
5. Connect your wallet and initiate settlement.
6. Approve the transaction.
7. Inspect the transaction and verified receipt.

---

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Application and configuration status |
| `GET` | `/api/providers` | Provider catalog and probe information |
| `POST` | `/api/inference` | Execute inference |
| `GET` | `/api/payments/config` | Settlement configuration |
| `POST` | `/api/payments/verify` | Verify a confirmed USDC payment |

See [API.md](API.md) for request formats, responses, and error handling.

---

## Security and limitations

- User wallet signing happens client-side.
- Provider credentials are stored server-side.
- Payment verification checks on-chain transaction data.
- The guarantee evaluation currently runs off-chain.
- The Devnet program has not been independently audited.
- Devnet assets have no production monetary value.
- Provider availability depends on upstream services and configured credentials.
- Production-grade persistent idempotency, rate limiting, and security auditing remain important future work.
- MCP integration should be considered operational only after successful connection and authenticated tool-call testing.

**Pactline is a Devnet MVP, not a production-ready financial protocol.**

---

## Roadmap

- Persistent inference and settlement history.
- More provider integrations and model benchmarks.
- Durable payment idempotency.
- Streaming inference and richer performance measurements.
- On-chain guarantee and collateral integration.
- Independent evidence attestations.
- Mainnet readiness review and security audit.

---

## Repository quality

Run the relevant checks before contributing:

```bash
pnpm typecheck
pnpm test
pnpm --filter pactline-web build

cargo fmt --all -- --check
cargo check --workspace --all-targets
cargo test --workspace --all-targets
```

Some checks require configured environment variables or external services.

---

## License

MIT — see [LICENSE](LICENSE).

<div align="center">

**Pactline** · Trust is infrastructure.

</div>
