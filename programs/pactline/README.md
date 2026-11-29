# Pactline Solana Anchor Program (`programs/pactline`)

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet) · deploy tx [`NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM`](https://explorer.solana.com/tx/NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM?cluster=devnet)

## Responsibilities
On-chain Solana smart contract governing collateral deposits, guarantees, attestation verification, and SLA breach claim disbursements.

## Program Details
- **Anchor Version**: `0.32.3`
- **Network**: Solana Devnet
- **Program ID (Devnet)**: `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`
- **Upgrade authority**: `8CniW1DzyTi4ALVDphcJ27ksvwyXHpMt6b8u6BdfNaFQ`
- **Deploy slot**: `527505555`
- **Deploy transaction**: `NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM`
- **Explorer**: https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet
- **Instructions**:
  - `initialize_provider`
  - `create_guarantee`
  - `accept_guarantee`
  - `fund_collateral`
  - `attest_execution`
  - `open_claim`
  - `resolve_claim`
  - `withdraw_collateral`

## Build Command
```bash
anchor build --arch v0
```
*Note: The program is deployed and verified on Devnet. Full details are in [SOLANA.md](../../SOLANA.md).*
