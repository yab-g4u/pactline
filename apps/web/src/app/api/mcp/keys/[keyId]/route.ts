import {
  createDemoSessionUser,
  getServerSessionUser,
  isSameOriginRequest,
} from "@/lib/auth";
import { revokeApiKeyForUser } from "@/lib/mcp/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ keyId: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const user = (await getServerSessionUser()) ?? createDemoSessionUser();

  const { keyId } = await context.params;
  const revoked = revokeApiKeyForUser(user.id, decodeURIComponent(keyId));
  if (!revoked) {
    return Response.json({ error: "API key not found" }, { status: 404 });
  }

  return Response.json(
    { revoked },
    { headers: { "cache-control": "no-store" } },
  );
}
