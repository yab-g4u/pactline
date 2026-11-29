# Pactline Architecture Specification

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

## System Vision

Pactline is a trust, discovery, execution, and settlement infrastructure for AI inference. Instead of forcing developers to write bespoke integrations for every model provider, Pactline decouples application logic from provider quirks by introducing:
1. **Neutral Gateway**: OpenAI-compatible routing with normalized latency measurement.
2. **Evidence Engine**: Continuous probing and SLA verification over live endpoints.
3. **Model Context Protocol (MCP)**: Native integration with modern AI coding assistants.
4. **On-Chain Settlement**: Cryptographic collateral escrows and programmatic claim resolution on Solana.

---

## Architectural Diagram

```mermaid
flowchart TD
    subgraph Clients["Clients & Agents"]
        WebUI["Web Application (Next.js 16)"]
        AIAgents["AI Agents (Claude / Cursor / IDEs)"]
        SDKClient["Rust / REST Clients"]
    end

    subgraph GatewayLayer["Pactline Gateway & Services"]
        MCPRoute["/api/mcp (Streamable HTTP / SSE)"]
        InferenceRoute["/api/inference (Chat Gateway)"]
        WorkflowEngine["Workflow DAG Orchestrator"]
        ProbeService["Active Probe Monitor"]
    end

    subgraph InferenceProviders["Upstream AI Providers"]
        Pollinations["Pollinations AI (Keyless)"]
        OpenAI["OpenAI (API Key)"]
        Groq["Groq (API Key)"]
    end

    subgraph StateAndSettlement["State & Settlement Rails"]
        LocalStore["In-Memory & SQLite/Postgres Store"]
        AnchorProgram["Solana Anchor Program (programs/pactline)"]
        DevnetVault["PDA Collateral Vault (Devnet USDC)"]
    end

    WebUI -->|HTTP / React| InferenceRoute
    WebUI -->|Visual DAG| WorkflowEngine
    AIAgents -->|JSON-RPC 2.0 / MCP| MCPRoute
    SDKClient -->|REST| InferenceRoute

    MCPRoute --> WorkflowEngine
    MCPRoute --> InferenceRoute

    InferenceRoute -->|Real Inference| Pollinations
    InferenceRoute -->|Real Inference| OpenAI
    InferenceRoute -->|Real Inference| Groq
    ProbeService -->|Periodic Health Pings| Pollinations

    InferenceRoute -.->|Latency / Evidence| LocalStore
    LocalStore -.->|Dispute Attestation| AnchorProgram
    AnchorProgram -.->|Collateral Escrow| DevnetVault
```

---

## Component Breakdown

### 1. Web Application (`apps/web`)
- **Technology**: Next.js 16 (App Router), React 19, TypeScript, TailwindCSS.
- **Modules**:
  - `components/landing/`: Marketing and protocol introduction.
  - `components/workspace/`: Visual node-based workflow editor for multi-model inference pipelines.
  - `components/playground.tsx`: Live interactive chat tester against real models.
  - `components/settlement-client.tsx`: Guarantee inspection and escrow dashboard.
  - `app/api/`: Full backend API route suite (Auth, Gateway, Probes, MCP, Payments).

### 2. Standalone Monitor (`apps/monitor`)
- **Technology**: Node.js, TypeScript.
- **Role**: Lightweight automated probing utility that pings AI provider model endpoints, computes p95 response times, logs error rates, and identifies SLA incidents.

### 3. Core Rust Crates
- `programs/pactline`: The Anchor smart contract managing provider collateral, guarantees, attestation verification, and claim resolution. **Deployed on Devnet** as `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`.
- `solana` (`pactline-solana`): Rust client library compiling unsigned transactions, deriving PDAs, and interacting with Solana RPC.
- `sdk` (`pactline-sdk`): High-level Rust client for Rust applications needing to interface with Pactline services.
- `network` (`pactline-network`): Network probe runner and metric aggregator written in Rust.
- `store` (`pactline-store`): Persistent PostgreSQL storage schema and SQLx migrations for metric storage.
- `lib/types`, `lib/errors`, `lib/config`: Common domain types, shared error variants, and configuration parsers.

---

## Implementation Truth Matrix (Real vs Simulated)

| Component | Status | Source Implementation | Notes |
|---|---|---|---|
| **AI Inference Gateway** | **REAL** | `apps/web/src/lib/inference-service.ts` | Calls live endpoints (Pollinations works out-of-the-box; OpenAI/Groq work when keys are supplied). Measures exact latency. |
| **Model Context Protocol** | **REAL** | `apps/web/src/lib/mcp/server.ts` | Full `@modelcontextprotocol/sdk` Streamable HTTP / SSE implementation. Tested and functional with Claude / Cursor. |
| **Visual Workflow DAG** | **REAL** | `apps/web/src/lib/workflow/executor.ts` | Topological sorting, wave parallelism, and node-by-node execution are fully functional. |
| **Health Probing** | **REAL** | `apps/web/src/lib/provider-probe.ts`, `apps/monitor/` | Executes HTTP probes against live upstream AI provider hosts. |
| **Anchor Program Logic** | **IMPLEMENTED** | `programs/pactline/src/` | 8 instructions, unit tested, compiles cleanly with `--arch v0`. |
| **Devnet On-Chain Deployment** | **DEPLOYED** | `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` | Verified with `solana program show`. Deploy tx `NMZHNtzfmuy2uyeyhdkSxLNgcPoA4sS7p1p4YVUSqCtFu6JMu6iPUmZmNX45feUvQ7qYkBWmFR88Y3cncA1mLMM`. |
| **Web UI Settlement Tab** | **CLIENT + ON-CHAIN** | `apps/web/src/lib/guarantee-store.ts` + Devnet program | UI guarantee store remains client-side; the Anchor program is live on Devnet for collateral and claims. |
| **API Key Storage** | **IN-MEMORY** | `apps/web/src/lib/mcp/store.ts` | Ephemeral server state; persists until server process restart. |
