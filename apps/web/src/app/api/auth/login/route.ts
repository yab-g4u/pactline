import {
  authenticateUser,
  buildSessionCookieHeader,
  isSameOriginRequest,
  signSessionToken,
} from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  if (typeof body.email !== "string" || typeof body.password !== "string") {
    return Response.json({ error: "Email and password are required." }, { status: 400 });
  }

  const user = authenticateUser(body.email, body.password);
  if (!user) {
    return Response.json(
      { error: "Invalid email or password." },
      { status: 401 },
    );
  }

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
