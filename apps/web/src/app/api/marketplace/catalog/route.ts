import { NextResponse } from "next/server";
import {
  filterMarketplaceModels,
  getMarketplaceSnapshot,
} from "@/lib/marketplace/ingest";
import type {
  CatalogSourceEngine,
  TaskCategory,
  VerificationStatus,
} from "@/lib/marketplace/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const refresh = searchParams.get("refresh") === "1";

  const snapshot = await getMarketplaceSnapshot({ refresh });

  const minContextRaw = Number(searchParams.get("minContext") ?? "0");
  const filteredModels = filterMarketplaceModels(snapshot.models, {
    q: searchParams.get("q") ?? undefined,
    provider: searchParams.get("provider") ?? "all",
    task: (searchParams.get("task") as TaskCategory | "all" | null) ?? "all",
    modality: searchParams.get("modality") ?? "all",
    source: (searchParams.get("source") as CatalogSourceEngine | "all" | null) ?? "all",
    verification:
      (searchParams.get("verification") as VerificationStatus | "all" | null) ?? "all",
    pricing:
      (searchParams.get("pricing") as "all" | "free" | "budget" | "verified" | null) ??
      "all",
    minContext: Number.isFinite(minContextRaw) && minContextRaw > 0 ? minContextRaw : 0,
    executableOnly: searchParams.get("executableOnly") === "1",
  });

  return NextResponse.json(
    {
      ...snapshot,
      models: filteredModels,
      filteredCount: filteredModels.length,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
