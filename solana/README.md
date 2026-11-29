# Pactline Solana Rust Client (`solana`)

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

## Responsibilities
Crate `pactline-solana` provides low-level Rust clients and helpers for interacting with the Pactline Anchor program:
- Compiling unsigned Solana instructions and versioned transaction messages.
- Deriving Program Derived Addresses (PDAs): `provider_pda`, `guarantee_pda`, `vault_pda`, `claim_pda`, and associated token addresses.
- Encoding Anchor instruction discriminators using SHA-256 (`global:<instruction_name>`).
- Devnet RPC query client for account and balance retrieval.
