# Pactline Store Service (`store`)

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

## Responsibilities
Crate `pactline-store` provides persistent relational storage using PostgreSQL and SQLx:
- `migrations/0001_init.sql`: SQL migration defining tables for `providers`, `probes`, `metrics`, and `incidents`.
- `repositories/`: Strongly typed repository traits for querying historical latency distributions, open incidents, and provider activity.
