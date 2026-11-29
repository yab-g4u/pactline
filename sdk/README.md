# Pactline Rust SDK (`sdk`)

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

## Responsibilities
Crate `pactline-sdk` provides a developer-friendly high-level Rust interface over the lower-level `pactline-solana` and `pactline-network` crates:
- `PactlineClient`: Central gateway for initializing providers, issuing guarantees, and submitting execution attestations.
- `guarantees`: Methods for building guarantee creation and acceptance transactions.
- `claims`: Dispute opening and settlement resolution builders.
- `providers`: Provider registration and collateral management.
