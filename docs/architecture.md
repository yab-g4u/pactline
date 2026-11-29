# Pactline architecture

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

## Product boundaries

Pactline separates three concerns that are often blurred together:

1. **Discovery** — what providers and models exist, what they cost, and what evidence exists.
2. **Inference** — the actual prompt and response, executed off-chain against a provider API.
3. **Settlement** — a USDC transfer on Solana, verified independently from the inference call.

Inference never waits for settlement, and settlement never claims that an inference happened
without the gateway's measured response. The two are linked by the UI's request state, not by a
fabricated on-chain record.

## Components

### `apps/web`

- Server-rendered marketplace and interactive inference console.
- `POST /api/inference`: validates provider/model, calls the provider's OpenAI-compatible API,
  and returns the real text, token usage, measured latency, and catalog cost estimate.
- `GET /api/providers`: probes provider model-list endpoints with a short timeout and returns
  measured status/latency. Missing API keys are reported as `unconfigured`, never as healthy.
- `GET /api/payments/config`: exposes the devnet cluster, USDC mint, treasury public key, and
  settlement fee. Secrets stay server-side.
- `POST /api/payments/verify`: fetches a confirmed parsed transaction, checks that it succeeded,
  and verifies the treasury's USDC balance delta against the configured fee.

### `apps/monitor`

A small worker that performs explicit provider probe cycles. Probe results are marked
`source: "live"`. The outage script marks its samples `source: "simulated"` so demo data cannot
be mistaken for a measurement.

### Rust crates

- `lib/types`, `lib/errors`, `lib/config`: shared primitives and configuration.
- `network`: transport-independent probe results, metrics, incidents, and attestations.
- `sdk`: read-only client for provider, guarantee, and claim accounts.
- `solana`: RPC access, PDA derivation, account decoding, instruction encoding, and unsigned
  message compilation.
- `store`: PostgreSQL repositories and migrations for provider metrics and incidents.
- `programs/pactline`: Anchor program for collateralized guarantees, attestations, claims, and
  program-signed payouts. **Live on Devnet:** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`.

### `programs/pactline`

The Anchor program is **deployed on Solana Devnet** at
`64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` (deploy tx
`NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM`).
It owns guarantee state and SPL collateral. `create_guarantee` creates the guarantee and vault
PDAs, `fund_collateral` transfers tokens into the vault, and `resolve_claim` performs a
program-signed payout. The MVP web settlement path still uses a direct USDC `TransferChecked`
to the treasury; the program is the on-chain collateral and claim rail.

## Data flow

```text
Provider catalog (static, labeled)
        │
        ├── live probe ──────────────► measured status + latency
        │
User prompt ──► /api/inference ─────► real provider response + usage + latency
        │                                      │
        │                                      └──► session samples
        │                                                │
        │                                                ▼
        │                                      guarantee evaluator
        │                                      (p95, success rate)
        │                                                │
        ▼                                                ▼
Settlement panel ──► wallet signs USDC transfer ──► /api/payments/verify
                                                           │
                                                           ▼
                                                  confirmed receipt
```

## Evidence rules

- **Measured**: probe latency, inference latency, token usage, success/failure, Solana
  transaction signature and slot.
- **Catalog**: provider list prices and model names. The UI labels these as catalog data and
  links to the provider's pricing page.
- **Simulated**: only the explicit outage script. It is never displayed as marketplace
  reliability.
- Missing data is shown as `—` or `Not measured`, not as a zero or an invented number.

## Trust and security

- Provider API keys are read only on the server and never sent to the browser.
- The treasury public key is public; the treasury secret is not used by the web app.
- The browser builds and signs the USDC transfer. The server verifies the confirmed transaction
  and the treasury balance delta. It does not trust a client-supplied "paid" flag.
- A verified signature is cached in process memory to avoid duplicate receipts. This cache is
  not durable across server restarts.
- The UI guarantee is a demo policy evaluated from session samples. The live Devnet program
  (`64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`) is the on-chain claim and collateral path.
- No placeholder transactions, fabricated inference responses, or synthetic provider metrics are
  used in the product surface.

## Scope for the next iteration

- Persist inference requests, settlement receipts, and guarantee evaluations in PostgreSQL.
- Add an independent attestation authority and wire the Anchor program to the guarantee policy.
- Replace the process-local verification cache with durable idempotency.
- Add provider API keys through a secret manager and per-provider rate limiting.
- Add mainnet configuration only after the devnet flow has been exercised end-to-end.
