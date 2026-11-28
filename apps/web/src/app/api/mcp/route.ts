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
        "www-authenticate": 'Bearer realm="Pactline MCP"',
        "cache-control": "no-store",
      },
    },
  );
}

async function handleMcpRequest(request: Request): Promise<Response> {
  const auth = authenticateMcpApiKey(request);
  if (!auth) {
    return unauthorizedResponse();
  }

  let parsedBody: unknown = undefined;
  let method = request.method === "GET" ? "sse/stream" : "unknown";
  let toolName: string | null = null;

  if (request.method === "POST") {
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
        { status: 400, headers: { "cache-control": "no-store" } },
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
    }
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
    const response = await transport.handleRequest(
      request,
      parsedBody !== undefined
        ? {
            parsedBody,
            authInfo: {
              token: auth.keyId,
              clientId: auth.userId,
              scopes: ["mcp:tools"],
            },
          }
        : undefined,
    );

    const latencyMs = Math.round(performance.now() - startedAt);
    const toolStatus = observedToolStatus as {
      toolName: string;
      ok: boolean;
      error?: string;
      requestId?: string | null;
    } | null;

    if (request.method === "POST" && method !== "notifications/initialized") {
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

    return response;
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
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  } finally {
    await server.close().catch(() => {});
  }
}

export async function POST(request: Request) {
  return handleMcpRequest(request);
}

export async function GET(request: Request) {
  return handleMcpRequest(request);
}

export async function DELETE(request: Request) {
  return handleMcpRequest(request);
}
