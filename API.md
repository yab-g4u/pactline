# Pactline HTTP API Reference

> **Devnet Program ID (live):** `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4`  
> [Explorer](https://explorer.solana.com/address/64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4?cluster=devnet)

The Pactline web application exposes RESTful HTTP endpoints for authentication, AI gateway inference, provider probing, workflow orchestration, and settlement management.

**Base URL**: `http://localhost:3000` (or configured host)

---

## 1. Authentication Endpoints

Pactline uses a session cookie-based mechanism for browser interactions, supporting demo accounts, guest sessions, and Solana wallet signatures.

### `POST /api/auth/demo`
Logs in as a preset demo user (`demo-evaluator`).
- **Headers**: `Content-Type: application/json`
- **Response**: `200 OK`
  ```json
  { "ok": true, "user": { "id": "demo-evaluator", "role": "developer" } }
  ```

### `POST /api/auth/guest`
Creates an ephemeral anonymous guest session.
- **Response**: `200 OK` with session cookie.

### `GET /api/auth/session`
Returns current authenticated session user and wallet details.
- **Response**: `200 OK`
  ```json
  {
    "user": {
      "id": "usr_...",
      "walletAddress": "8CniW1DzyTi4ALVDphcJ27ksvwyXHpMt6b8u6BdfNaFQ",
      "tier": "pro"
    }
  }
  ```

### `POST /api/auth/nonce` & `POST /api/auth/verify`
Standard Solana Sign-In (SIWS) authentication flow.
- Generates a cryptographic nonce for a wallet address, validates the ed25519 signature, and establishes a verified session.

### `POST /api/auth/logout`
Clears session cookies and terminates session.

---

## 2. Inference Gateway

### `POST /api/inference`
OpenAI-compatible chat completion proxy with latency benchmarking and SLA recording.

- **Headers**:
  - `Content-Type: application/json`
  - Optional `Authorization: Bearer <key>` (supports session cookie as fallback)
- **Request Body**:
  ```json
  {
    "model": "pollinations/openai",
    "messages": [
      { "role": "system", "content": "You are a concise assistant." },
      { "role": "user", "content": "Explain zero-knowledge rollups in one sentence." }
    ],
    "temperature": 0.7,
    "max_tokens": 150
  }
  ```
- **Response**: `200 OK`
  ```json
  {
    "id": "inf_01JA...",
    "object": "chat.completion",
    "created": 1732860000,
    "model": "pollinations/openai",
    "choices": [
      {
        "index": 0,
        "message": { "role": "assistant", "content": "ZK-rollups bundle transactions..." },
        "finish_reason": "stop"
      }
    ],
    "usage": {
      "prompt_tokens": 24,
      "completion_tokens": 18,
      "total_tokens": 42
    },
    "pactline": {
      "provider": "pollinations",
      "latency_ms": 482,
      "estimated_cost_usd": 0.0000084,
      "guarantee_id": null
    }
  }
  ```

---

## 3. Provider Probes & Monitoring

### `GET /api/providers`
Returns real-time status and health probe metrics for all registered AI providers.

- **Response**: `200 OK`
  ```json
  {
    "providers": [
      {
        "id": "pollinations",
        "name": "Pollinations AI",
        "status": "operational",
        "p95_latency_ms": 520,
        "success_rate_24h": 0.994,
        "probed_at": "2026-11-29T09:40:00Z"
      },
      {
        "id": "openai",
        "name": "OpenAI",
        "status": "operational",
        "p95_latency_ms": 680,
        "success_rate_24h": 0.999,
        "probed_at": "2026-11-29T09:40:00Z"
      }
    ]
  }
  ```

---

## 4. Visual Workflow Orchestration

### `GET /api/workflows`
Lists all saved visual inference DAG workflows.

### `POST /api/workflows`
Creates or updates a visual workflow graph.
- **Request Body**:
  ```json
  {
    "name": "Code Review Pipeline",
    "nodes": [
      { "id": "input-1", "type": "input", "data": { "prompt": "..." } },
      { "id": "llm-1", "type": "model", "data": { "model": "pollinations/openai" } }
    ],
    "edges": [
      { "id": "e1-2", "source": "input-1", "target": "llm-1" }
    ]
  }
  ```

### `POST /api/workflows/validate`
Validates node topology, detects cycles, and evaluates wave parallelism.

### `POST /api/workflows/execute`
Executes a workflow either by `workflowId` or inline graph specification.
- Executes real inference across graph nodes and streams/returns execution steps.

### `GET /api/executions`
Retrieves past execution logs and step breakdown.

---

## 5. Payments & Settlement (Simulation & Devnet)

Anchor program on Devnet: `64FTsmy3wHoRryXzYQbbWdmqnWq7jts8VdvJdaAD7FB4` (`PACTLINE_PROGRAM_ID`). Direct USDC fee settlement uses wallet `TransferChecked` to `PACTLINE_TREASURY`.

### `GET /api/payments/config`
Fetches active settlement configuration (Devnet cluster, USDC mint address, recipient treasury, program ID when configured).

### `POST /api/payments`
Creates or simulates a payment intent or escrow commitment.

### `POST /api/payments/verify`
Validates a settlement transaction on Solana Devnet.

---

## 6. MCP Protocol Endpoint

### `POST /api/mcp`
Handles JSON-RPC 2.0 tool discovery, inspections, and executions over Model Context Protocol.

### `GET /api/mcp`
Initializes Server-Sent Events (SSE) stream for real-time tool notifications.

---

## 7. System Health

### `GET /api/health`
Returns system component statuses (Gateway, Probes, Database connection).
- **Response**: `200 OK`
  ```json
  {
    "status": "healthy",
    "version": "0.1.0",
    "timestamp": "2026-11-29T09:45:00Z"
  }
  ```
