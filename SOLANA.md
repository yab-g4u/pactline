# Pactline Solana Program & Settlement Layer

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet) · deploy tx [`NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM`](https://explorer.solana.com/tx/NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM?cluster=devnet)

## Overview

Pactline's on-chain settlement protocol is implemented as an Anchor smart contract in `programs/pactline`. It establishes financial collateral and programmatic Service Level Agreement (SLA) guarantees for decentralized AI inference providers.

When an AI provider registers with Pactline, it deposits collateral into a Program Derived Address (PDA) vault. Consumers can establish service guarantees against this collateral. If an inference request breaches agreed SLA terms (e.g., latency threshold or unserved requests), settlement authorities or automated monitors can attest execution results and resolve claims against the provider's collateral.

---

## Program Specifications

- **Framework**: Anchor `0.32.3` / Solana SBF (`solana-cli 2.3.0`)
- **Source Location**: `programs/pactline/`
- **Target Network**: Solana Devnet (`https://api.devnet.solana.com`)
- **Program ID (Devnet)**: `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`
- **Deployed**: yes — verified with `solana program show`
- **Deploy slot**: `527505555`
- **Upgrade authority**: `8CniW1DzyTi4ALVDphcJ27ksvwyXHpMt6b8u6BdfNaFQ`
- **Program data address**: `HWw2eEneKPJUd6zX1td7bYkT2REGDMmP6PnPzzqeJLcH`
- **Deploy transaction**: `NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM`
- **Explorer**: https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet
- **Program Keypair**: `target/deploy/pactline-keypair.json`
- **Collateral Token**: SPL Token (classic), targeted for Devnet USDC

---

## On-Chain Instructions

The Anchor program defines 8 core instructions:

| Instruction | Signers | Accounts | Description |
|---|---|---|---|
| `initialize_provider` | `provider_authority` | `provider`, `system_program` | Initializes a new provider profile account with operational flags and designated settlement authority. |
| `create_guarantee` | `provider_authority` | `provider`, `beneficiary`, `guarantee`, `vault_authority`, `mint`, `token_program`, `vault`, `system_program` | Creates a new guarantee agreement (PDA derived from provider, beneficiary, and guarantee ID) with escrow vault. |
| `accept_guarantee` | `beneficiary` | `guarantee` | Transitions a guarantee from `Pending` to `Active` once the consumer agrees to terms. |
| `fund_collateral` | `provider_authority` | `provider`, `guarantee`, `vault_authority`, `vault`, `token_program` | Transfers SPL tokens from the provider's token account into the guarantee vault PDA. |
| `attest_execution` | `settlement_authority` | `provider`, `guarantee`, `claim`, `system_program` | Submits an cryptographic attestation of SLA performance (`Passed` or `Failed`) with SHA-256 evidence hash. |
| `open_claim` | `beneficiary` | `guarantee`, `claim` | Opens a formal dispute if a guarantee SLA is breached. Transitions guarantee to `Disputed`. |
| `resolve_claim` | `settlement_authority` | `provider`, `guarantee`, `claim`, `beneficiary`, `vault_authority`, `vault`, `beneficiary_token`, `token_program` | Disburses escrowed collateral from vault to beneficiary upon validated breach, or closes claim if cleared. |
| `withdraw_collateral` | `provider_authority` | `provider`, `guarantee`, `vault_authority`, `vault`, `provider_token`, `token_program` | Reclaims excess collateral after guarantee expiry or fulfillment. |

---

## Account States & PDA Derivations

### Seeds & PDA Mapping

1. **Provider PDA**:
   - Seeds: `[b"provider", provider_authority.key().as_ref()]`
   - Holds provider status, settlement authority, active guarantees count.
2. **Guarantee PDA**:
   - Seeds: `[b"guarantee", provider_authority.key().as_ref(), beneficiary.key().as_ref(), &guarantee_id.to_le_bytes()]`
   - Stores amount, expiration timestamp, SLA thresholds, and status (`Pending`, `Active`, `Disputed`, `Claimed`, `Settled`).
3. **Vault Authority PDA**:
   - Seeds: `[b"vault", guarantee.key().as_ref()]`
   - Program PDA that acts as the authority for the Associated Token Account vault.
4. **Claim PDA**:
   - Seeds: `[b"claim", guarantee.key().as_ref()]`
   - Tracks claim status (`Open`, `Approved`, `Rejected`), evidence hash, and timestamp.

---

## Compilation & Build Instructions

### Prerequisites
- Solana CLI `v2.3.0` (Agave)
- Anchor CLI `v0.32.3`
- Rust `1.84+`

### Building the Program
Anchor 0.32.3 defaults to SBPF architecture `v3`. Because Solana Devnet clusters do not currently have SBPF v3 feature gates activated, compilation must specify `--arch v0`:

```bash
# Build the on-chain Anchor program
anchor build --arch v0
```

Build outputs:
- Program binary: `target/deploy/pactline.so` (ELF64 SBF binary, ~380 KB)
- Anchor IDL: `target/idl/pactline.json`
- Program Keypair: `target/deploy/pactline-keypair.json`

---

## Devnet Deployment Status

The program is **live on Solana Devnet**.

```text
solana program show 64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4
```

Verified result:

| Field | Value |
|---|---|
| Program Id | `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` |
| Owner | BPFLoaderUpgradeable |
| ProgramData Address | `HWw2eEneKPJUd6zX1td7bYkT2REGDMmP6PnPzzqeJLcH` |
| Authority | `8CniW1DzyTi4ALVDphcJ27ksvwyXHpMt6b8u6BdfNaFQ` |
| Last Deployed In Slot | `527505555` |
| Data Length | `388432` bytes |
| Deploy signature | `NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM` (finalized) |

Environment:

```dotenv
PACTLINE_PROGRAM_ID=64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4
PACTLINE_RPC_URL=https://api.devnet.solana.com
NEXT_PUBLIC_SOLANA_CLUSTER=devnet
```

The web app still uses a client-side guarantee store (`apps/web/src/lib/guarantee-store.ts`) for the UI settlement flow. Direct USDC fee payments go through wallet `TransferChecked` to `PACTLINE_TREASURY`. The deployed program is the on-chain collateral, attestation, and claim path.
