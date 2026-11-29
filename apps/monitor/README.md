# Pactline Monitor Service (`apps/monitor`)

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

## Responsibilities
Standalone Node.js/TypeScript service for continuous AI provider health checks.
- Pings configured model endpoints periodically.
- Classifies responses into `healthy`, `degraded`, or `unavailable`.
- Calculates round-trip latencies and generates incident reports for SLA enforcement.

## Usage
```bash
# Execute monitoring cycle
pnpm --filter @pactline/monitor start
```
By default, monitors Pollinations AI endpoints. Target URLs can be customized via the `PROVIDER_URLS` environment variable.
