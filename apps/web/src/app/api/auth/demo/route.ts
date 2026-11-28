import {
  buildSessionCookieHeader,
  createDemoSessionUser,
  isSameOriginRequest,
  signSessionToken,
} from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const user = createDemoSessionUser();
  const token = signSessionToken(user);
  return Response.json(
    { user },
    {
      headers: {
        "set-cookie": buildSessionCookieHeader(request, token),
        "cache-control": "no-store",
      },
    },
  );
}
