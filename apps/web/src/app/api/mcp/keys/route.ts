import {
  createDemoSessionUser,
  getServerSessionUser,
  isSameOriginRequest,
} from "@/lib/auth";
import {
  createApiKeyForUser,
  getMcpConnectionSummaryForUser,
  listApiKeysForUser,
  listUsageForUser,
} from "@/lib/mcp/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const sessionUser = await getServerSessionUser();
  if (!sessionUser && !isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const user = sessionUser ?? createDemoSessionUser();
  const keys = listApiKeysForUser(user.id);
  const status = getMcpConnectionSummaryForUser(user.id);
  const usage = listUsageForUser(user.id, { limit: 10 });

  return Response.json(
    {
      user: { id: user.id, email: user.email, role: user.role },
      keys,
      status,
      usageSummary: usage.summary,
    },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const user = (await getServerSessionUser()) ?? createDemoSessionUser();

  let body: { name?: unknown };
  try {
    body = (await request.json()) as { name?: unknown };
  } catch {
    body = {};
  }
  const keyName =
    typeof body.name === "string" && body.name.trim()
      ? body.name.trim()
      : "MCP Client Key";

  const { keyRecord, plaintextKey } = createApiKeyForUser(user.id, keyName);

  return Response.json(
    {
      keyRecord,
      plaintextKey,
    },
    { status: 201, headers: { "cache-control": "no-store" } },
  );
}
