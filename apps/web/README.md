# Pactline Web Application (`apps/web`)

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> Set `PACTLINE_PROGRAM_ID=64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`.  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

## Responsibilities
Full-stack Next.js 16 application providing:
- **Developer UI**: Marketplace discovery, model comparisons, interactive inference playground, visual workflow DAG designer, and settlement dashboard.
- **Inference Gateway**: OpenAI-compatible endpoint (`/api/inference`) proxying calls to real AI providers (Pollinations, OpenAI, Groq) with latency measurement.
- **MCP Server**: Streamable HTTP / SSE Model Context Protocol server (`/api/mcp`) allowing AI coding agents to search models, run inference, and trigger workflows.
- **Authentication**: Session cookie management supporting demo, guest, and Solana wallet sign-in (SIWS).

## Quickstart
```bash
# From workspace root
pnpm --filter @pactline/web dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.
