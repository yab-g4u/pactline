---
name: pactline-solana-inference
description: Integrate Pactline AI inference gateway, MCP tools, and Solana Devnet USDC SPL Token settlement verification.
compatibility: Node.js >=20.9, Next.js 16, @solana/web3.js 1.x, @solana/spl-token 0.4.x
---

# Pactline Solana Inference & USDC Settlement Skill

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

Use this skill when connecting an application or coding agent to Pactline's AI inference gateway and Solana Devnet USDC settlement endpoints.

## Architecture Boundaries

- **Off-chain**: Provider discovery (`/api/providers`), AI inference execution (`/api/inference`), live probe benchmarking, usage accounting, and visual DAG workflow orchestration (`/api/workflows/*`).
- **On-chain program**: Pactline Anchor program `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` on Devnet (`PACTLINE_PROGRAM_ID`).
- **On-chain (Solana)**: SPL Token `transferChecked` transfers for USDC (`4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` on Devnet) to the configured `PACTLINE_TREASURY` ATA.
- **Backend Verification**: `/api/payments/config` exposes cluster, mint, treasury, and configured fee (`0.05` USDC default / `50000` base units); `/api/payments/verify` inspects `getParsedTransaction(..., { commitment: "confirmed" })` token balance deltas and prevents duplicate signature reuse.
- **Boundary**: Solana does **not** verify AI model quality or inference correctness.

## Standard Integration Flow

1. Fetch settlement config via `GET /api/payments/config`.
2. Execute AI inference via `POST /api/inference` (`{ providerId, modelId, prompt }`) or MCP `run_inference`.
3. Build and sign an SPL Token `transferChecked` transaction on Solana Devnet (`6` decimals) using `@solana/web3.js` and `@solana/spl-token`.
4. Submit `{ signature, payer }` to `POST /api/payments/verify` and store the returned `explorerUrl` (`https://explorer.solana.com/tx/{signature}?cluster=devnet`).
