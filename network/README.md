# Pactline Network Service (`network`)

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> On-chain attestations target this program. [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

## Responsibilities
Crate `pactline-network` manages off-chain network evidence collection:
- `probes`: Asynchronous HTTP probing of AI provider model endpoints.
- `metrics`: Aggregation of round-trip latencies, percentiles (p50, p95, p99), and success ratios.
- `incidents`: Automated incident state tracking when failure thresholds or latency spikes are breached.
- `attestations`: SHA-256 evidence hashing for submitting verifiable execution proofs on-chain.
