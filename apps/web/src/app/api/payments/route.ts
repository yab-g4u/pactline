import { createDemoSessionUser, getServerSessionUser, isSameOriginRequest } from "@/lib/auth";
import { listPaymentReceipts } from "@/lib/payments/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const sessionUser = await getServerSessionUser();
  if (!sessionUser && !isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const user = sessionUser ?? createDemoSessionUser();
  const receipts = listPaymentReceipts(user.id);
  return Response.json({ receipts });
}
