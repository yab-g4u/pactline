import { getServerSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const user = await getServerSessionUser();
  return Response.json(
    { authenticated: Boolean(user), user },
    { headers: { "cache-control": "no-store" } },
  );
}
