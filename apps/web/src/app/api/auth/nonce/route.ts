import { issueNonce } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const nonce = await issueNonce();
  return Response.json({ nonce }, { headers: { "cache-control": "no-store" } });
}
