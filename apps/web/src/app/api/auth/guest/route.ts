import { isSameOriginRequest, setSessionCookie } from "@/lib/auth";
import type { Session } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const session: Session = {
    address: null,
    mode: "guest",
    iat: Date.now(),
  };
  const cookieHeader = await setSessionCookie(session, request);
  return Response.json(session, {
    headers: {
      "set-cookie": cookieHeader,
      "cache-control": "no-store",
    },
  });
}
