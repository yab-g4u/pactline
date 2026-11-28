import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/auth";
import { getMarketplaceSnapshot } from "@/lib/marketplace/ingest";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Cross-origin requests are not allowed." },
      { status: 403 },
    );
  }

  let discoveryQuery: string | undefined;
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { discoveryQuery?: unknown };
      if (typeof body.discoveryQuery === "string") {
        const cleaned = body.discoveryQuery.trim();
        if (cleaned.length > 0) {
          discoveryQuery = cleaned.slice(0, 160);
        }
      }
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const snapshot = await getMarketplaceSnapshot({
    refresh: true,
    discoveryQuery,
  });

  return NextResponse.json(snapshot, {
    headers: { "cache-control": "no-store" },
  });
}
