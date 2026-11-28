import { buildClearSessionCookieHeader, isSameOriginRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  return Response.json(
    { ok: true },
    {
      headers: {
        "set-cookie": buildClearSessionCookieHeader(request),
        "cache-control": "no-store",
      },
    },
  );
}
