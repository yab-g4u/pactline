# Pactline demo flow

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

The demo follows one request from discovery to settlement:

**discover a provider → inspect evidence → send a real inference request → settle in USDC on devnet.**

## 1. Start the app

```bash
pnpm install
cp .env.example apps/web/.env.local
```

Set `PACTLINE_TREASURY` to a Devnet public key you control and
`PACTLINE_PROGRAM_ID=64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`, then:

```bash
pnpm --filter pactline-web dev
```

Open <http://localhost:3000>.

The local workspace already has `apps/web/.env.local` with a generated devnet treasury. It is
ignored by Git. Replace it for a fresh clone or a different demo.

## 2. Discover a provider

The marketplace table shows:

- provider and model names;
- catalog list prices, explicitly labeled `catalog`;
- live probe latency, explicitly labeled `measured`;
- availability and configuration state.

Click a row to inspect its endpoint, pricing source, and latest probe. Use **Run live probe** to
force a fresh probe. Providers without a server-side key show **Key required** rather than a
fake healthy status.

## 3. Send a real inference request

In the playground:

1. Keep **Pollinations** selected (keyless) or select OpenAI/Groq if their keys are configured.
2. Edit the prompt.
3. Click **Send inference request**.

The response comes from the provider API. The panel shows the actual response text, measured
latency, token usage, provider cost estimate, and upstream model. If the request fails, the real
error is shown and a failed sample is recorded.

## 4. Inspect the service guarantee

The guarantee panel evaluates the last 20 gateway samples for the selected provider:

- minimum 5 samples;
- p95 latency must stay at or below 2,500 ms;
- success rate must stay at or above 98%;
- compensation is a 0.05 USDC settlement waiver.

After 5 samples, the panel reports either **Within terms** or **Compensation eligible**. This is
a demo policy over real measurements. It does not create an on-chain claim.

## 5. Settle in devnet USDC

1. Switch Phantom or Solflare to **Devnet**.
2. Get devnet SOL from <https://faucet.solana.com>.
3. Get devnet USDC from <https://faucet.circle.com> (choose Solana Devnet).
4. Click **Connect wallet**.
5. Click **Pay 0.05 USDC**.

The browser builds a `TransferChecked` instruction for the devnet USDC mint, signs it with the
wallet, and submits it. The app then asks the server to verify the confirmed transaction. A
receipt with the Solana Explorer link appears only after the treasury's USDC balance delta is at
least the configured fee.

If the guarantee is eligible, the button becomes **Settle under guarantee**. No transaction is
sent, and the receipt says **Waived by guarantee**.

## 6. Optional monitoring worker

```bash
pnpm --filter pactline-monitor dev
```

The worker probes the configured `PROVIDER_URLS` and emits measured probe results. The explicit
outage simulation is separate:

```bash
pnpm simulate:outage
```

Its output is marked `source: "simulated"` and is not shown as marketplace reliability.

## Checks

```bash
make rust-check
make ts-check
make anchor-check
```

## Known limitations in this workspace

- Official devnet USDC is only available from Circle's interactive faucet. The payment flow could
  not be exercised end-to-end here without a funded browser wallet, so it is reported as
  implemented and typechecked rather than demonstrated with a real signature.
- Pollinations is a keyless community gateway and may be slow or rate-limited.
- Anchor and Solana CLIs are not installed. `cargo check` and `cargo test` cover the Anchor
  program as a Rust crate, but `anchor build` was not run.
- Catalog prices are list prices, not live quotes.
- The Anchor collateral program settles SOL, not USDC. It is intentionally separate from the
  direct USDC settlement MVP.
