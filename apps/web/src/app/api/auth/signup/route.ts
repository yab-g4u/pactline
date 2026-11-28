import {
  buildSessionCookieHeader,
  createUserAccount,
  isSameOriginRequest,
  signSessionToken,
} from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  let body: { name?: unknown; email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { name?: unknown; email?: unknown; password?: unknown };
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  if (typeof body.email !== "string" || typeof body.password !== "string") {
    return Response.json({ error: "Email and password are required." }, { status: 400 });
  }

  try {
    const user = createUserAccount({
      name: typeof body.name === "string" ? body.name : "",
      email: body.email,
      password: body.password,
    });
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
  } catch (cause) {
    return Response.json(
      { error: cause instanceof Error ? cause.message : "Signup failed" },
      { status: 400 },
    );
  }
}
