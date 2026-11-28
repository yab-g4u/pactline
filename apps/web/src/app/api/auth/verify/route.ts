import {
  consumeNonce,
  isSameOriginRequest,
  setSessionCookie,
  verifyWalletSignature,
} from "@/lib/auth";
import type { Session } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface VerifyBody {
  address?: unknown;
  signature?: unknown;
  nonce?: unknown;
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  let body: VerifyBody;
  try {
    body = (await request.json()) as VerifyBody;
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  if (
    typeof body.address !== "string" ||
    typeof body.signature !== "string" ||
    typeof body.nonce !== "string"
  ) {
    return Response.json(
      { error: "address, signature and nonce are required" },
      { status: 400 },
    );
  }

  if (!(await consumeNonce(body.nonce))) {
    return Response.json(
      { error: "The sign-in challenge expired. Request a new one and try again." },
      { status: 401 },
    );
  }

  if (!verifyWalletSignature(body.address, body.signature, body.nonce)) {
    return Response.json(
      { error: "Signature verification failed for this wallet address." },
      { status: 401 },
    );
  }

  const session: Session = {
    address: body.address,
    mode: "wallet",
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
