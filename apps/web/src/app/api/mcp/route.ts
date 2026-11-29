import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createPactlineMcpServer } from "@/lib/mcp/server";
import {
  authenticateMcpApiKey,
  recordMcpCallEvent,
  touchApiKeyUsage,
} from "@/lib/mcp/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers":
    "Content-Type, Accept, Authorization, x-api-key, mcp-session-id, mcp-protocol-version",
  "access-control-expose-headers": "mcp-session-id, mcp-protocol-version",
  "access-control-max-age": "86400",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function unauthorizedResponse() {
  return Response.json(
    {
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message:
          "Unauthorized: valid Pactline API key required via Authorization: Bearer <key> or x-api-key header.",
      },
      id: null,
    },
    {
      status: 401,
      headers: {
        ...CORS_HEADERS,
        "www-authenticate": 'Bearer realm="Pactline MCP"',
        "cache-control": "no-store",
      },
    },
  );
}

function withNormalizedMcpHeaders(request: Request): Request {
  const accept = request.headers.get("accept") ?? "";
  const hasJson = accept.includes("application/json");
  const hasSse = accept.includes("text/event-stream");
  if (hasJson && hasSse) {
    return request;
  }
  if (!accept || accept.includes("*/*") || hasJson) {
    const headers = new Headers(request.headers);
    headers.set("accept", "application/json, text/event-stream");
    return new Request(request.url, {
      method: request.method,
      headers,
    });
  }
  return request;
}

async function handleMcpPost(request: Request): Promise<Response> {
  const auth = authenticateMcpApiKey(request);
  if (!auth) {
    return unauthorizedResponse();
  }

  let parsedBody: unknown = undefined;
  let method = "unknown";
  let toolName: string | null = null;

  try {
    parsedBody = await request.json();
  } catch {
    return Response.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32700,
          message: "Parse error: request body must be valid JSON.",
        },
        id: null,
      },
      {
        status: 400,
        headers: {
          ...CORS_HEADERS,
          "cache-control": "no-store",
        },
      },
    );
  }

  if (parsedBody && typeof parsedBody === "object" && !Array.isArray(parsedBody)) {
    const msg = parsedBody as { method?: unknown; params?: { name?: unknown } };
    if (typeof msg.method === "string") {
      method = msg.method;
    }
    if (method === "tools/call" && typeof msg.params?.name === "string") {
      toolName = msg.params.name;
    }
  } else if (Array.isArray(parsedBody)) {
    method = "batch";
  }

  const startedAt = performance.now();
  let observedToolStatus: {
    toolName: string;
    ok: boolean;
    error?: string;
    requestId?: string | null;
  } | null = null;

  const server = createPactlineMcpServer(auth, {
    onToolComplete: (info) => {
      observedToolStatus = info;
    },
  });

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const normalizedRequest = withNormalizedMcpHeaders(request);
    const response = await transport.handleRequest(normalizedRequest, {
      parsedBody,
      authInfo: {
        token: auth.keyId,
        clientId: auth.userId,
        scopes: ["mcp:tools"],
      },
    });

    const latencyMs = Math.round(performance.now() - startedAt);
    const toolStatus = observedToolStatus as {
      toolName: string;
      ok: boolean;
      error?: string;
      requestId?: string | null;
    } | null;

    if (!method.startsWith("notifications/")) {
      touchApiKeyUsage(auth.keyId, toolName);
      const isOk = response.status < 400 && (toolStatus ? toolStatus.ok : true);
      recordMcpCallEvent({
        userId: auth.userId,
        apiKeyId: auth.keyId,
        apiKeyPrefix: auth.keyPrefix,
        method,
        toolName: toolStatus?.toolName ?? toolName,
        status: isOk ? "ok" : "error",
        error: toolStatus?.error ?? (response.status >= 400 ? `HTTP ${response.status}` : null),
        latencyMs,
        requestId: toolStatus?.requestId ?? null,
        timestamp: new Date().toISOString(),
      });
    }

    return withCors(response);
  } catch (cause) {
    const latencyMs = Math.round(performance.now() - startedAt);
    const message = cause instanceof Error ? cause.message : String(cause);
    touchApiKeyUsage(auth.keyId, toolName);
    recordMcpCallEvent({
      userId: auth.userId,
      apiKeyId: auth.keyId,
      apiKeyPrefix: auth.keyPrefix,
      method,
      toolName,
      status: "error",
      error: message,
      latencyMs,
      requestId: null,
      timestamp: new Date().toISOString(),
    });
    return Response.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal MCP server error",
        },
        id: null,
      },
      {
        status: 500,
        headers: {
          ...CORS_HEADERS,
          "cache-control": "no-store",
        },
      },
    );
  } finally {
    await server.close().catch(() => {});
  }
}

function methodNotAllowedResponse() {
  return Response.json(
    {
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message:
          "Method Not Allowed: Pactline MCP is a stateless Streamable HTTP endpoint. Send JSON-RPC requests via POST /api/mcp.",
      },
      id: null,
    },
    {
      status: 405,
      headers: {
        ...CORS_HEADERS,
        allow: "POST, OPTIONS",
        "cache-control": "no-store",
      },
    },
  );
}

export async function POST(request: Request) {
  return handleMcpPost(request);
}

export async function GET() {
  return methodNotAllowedResponse();
}

export async function DELETE() {
  return methodNotAllowedResponse();
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS_HEADERS,
      allow: "POST, OPTIONS",
    },
  });
}
