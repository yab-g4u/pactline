import { setSessionCookie } from "@/lib/auth";
import type { Session } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  const session: Session = {
    address: null,
    mode: "guest",
    iat: Date.now(),
  };
  await setSessionCookie(session);
  return Response.json(session);
}
