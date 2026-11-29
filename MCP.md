# Pactline Model Context Protocol (MCP) Integration

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

## Overview

Pactline provides a native **Model Context Protocol (MCP)** server that exposes AI provider discovery, model comparisons, real inference execution, usage tracking, and multi-node workflow orchestration directly to external AI agents and IDEs (Claude Desktop, Cursor, Antigravity, cline, etc.).

- **Specification**: Model Context Protocol (MCP) `2024-11-05`
- **Implementation**: `@modelcontextprotocol/sdk` (TypeScript / Next.js API Route)
- **Transport**: Web Standard Streamable HTTP / Server-Sent Events (SSE) and JSON-RPC 2.0
- **Endpoint**: `/api/mcp` (e.g. `http://localhost:3000/api/mcp` or `https://<deployed-url>/api/mcp`)

---

## Authentication

Every MCP request requires an authorized Pactline API key.

### Header Formats
```http
Authorization: Bearer pactline_live_...
```
or
```http
x-api-key: pactline_live_...
```

### Managing API Keys
API keys are managed via the web dashboard at `/app/settings` or via API:
- `GET /api/mcp/keys` — List active API keys (returns masked keys)
- `POST /api/mcp/keys` — Generate a new API key (name, optional expiration)
- `DELETE /api/mcp/keys/:keyId` — Revoke an API key

*Implementation note: In the web application MVP, API keys and usage events are maintained in in-memory session/server stores (`apps/web/src/lib/mcp/store.ts`).*

---

## Available MCP Tools

### 1. `search_providers`
Discovers active AI inference providers and catalog models.
- **Inputs**:
  - `capability` (string, optional): Filter by capability (`chat`, `coding`, `reasoning`, `low-latency`, `keyless`, `cost-efficient`).
  - `provider` (string, optional): Filter by provider ID (e.g. `pollinations`, `openai`, `groq`).
  - `maxPricePerMillion` (number, optional): Max combined input/output USD price per 1M tokens.
- **Output**: List of matching models with context length, token pricing, supported modalities, and live probe health.

### 2. `compare_models`
Compares 2 to 5 models across performance, SLA latency, cost, and reliability.
- **Inputs**:
  - `models` (array of strings, required): List of model IDs (e.g. `["openai/gpt-4o", "pollinations/openai"]`).
  - `projectedInputTokens` (number, default: 1000): Token volume estimation.
  - `projectedOutputTokens` (number, default: 500): Token volume estimation.
- **Output**: Side-by-side comparison including estimated query cost, p95 measured latency, provider status, and SLA ratings.

### 3. `run_inference`
Executes real AI inference through the Pactline gateway.
- **Inputs**:
  - `model` (string, required): Qualified model ID (e.g. `pollinations/openai`, `openai/gpt-4o-mini`).
  - `messages` (array of `{role, content}`, required): Chat message history.
  - `temperature` (number, optional): Sampling temperature (`0.0` - `2.0`).
  - `maxTokens` (number, optional): Maximum tokens to generate.
- **Output**: Real model completion, latency in milliseconds, token counts, and cost calculation.
- **Real vs Mock**: Inference for `pollinations/*` runs live with zero API key configuration. Inference for `openai/*` and `groq/*` executes live if respective API keys are configured in environment variables.

### 4. `get_usage`
Retrieves usage history and call metrics for the authenticated account.
- **Inputs**: None.
- **Output**: Total inference calls, aggregate token counts, estimated cumulative spend, and recent tool invocations.

### 5. `pactline_list_workflows`
Lists persisted inference orchestration workflows.
- **Inputs**: None.
- **Output**: Array of saved workflow metadata and node graphs.

### 6. `pactline_validate_workflow`
Validates a workflow Directed Acyclic Graph (DAG) before execution.
- **Inputs**:
  - `workflow` (object, required): Graph definition containing `nodes` and `edges`.
- **Output**: Validation status, topological waves, cycle detection results, and missing provider key warnings.

### 7. `pactline_run_workflow`
Executes a multi-step workflow graph sequentially or in parallel waves.
- **Inputs**:
  - `workflowId` (string, optional): ID of a saved workflow.
  - `workflow` (object, optional): Inline graph JSON definition.
- **Output**: Full execution trace, per-node outputs, step latencies, and overall status.

### 8. `pactline_get_execution`
Fetches a specific workflow execution report.
- **Inputs**:
  - `executionId` (string, required): UUID of the execution run.
- **Output**: Persisted execution log, node states, and error payloads.

---

## Agent Configuration Examples

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "pactline": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://localhost:3000/api/mcp",
        "--header",
        "Authorization: Bearer <YOUR_PACTLINE_API_KEY>"
      ]
    }
  }
}
```

### Cursor / Antigravity / Cline

Connect to SSE endpoint:
- **URL**: `http://localhost:3000/api/mcp`
- **Headers**:
  - `Authorization`: `Bearer <YOUR_PACTLINE_API_KEY>`

---

## Known Limitations & State Management

1. **Storage Tier**: In the present web deployment, API keys and audit logs are retained in memory (`apps/web/src/lib/mcp/store.ts`). A server restart resets generated test keys.
2. **Provider Key Fallback**: The keyless provider Pollinations AI works out-of-the-box. OpenAI and Groq models require the host environment to have `OPENAI_API_KEY` and `GROQ_API_KEY` configured.
