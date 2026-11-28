"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CheckSquare,
  ExternalLink,
  GitCompare,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Workflow,
  X,
} from "lucide-react";
import { ProviderLogoMark } from "@/components/provider-logo-mark";
import { FEATURED_PROVIDER_IDS } from "@/lib/marketplace/logos";
import type {
  CatalogSourceEngine,
  MarketplaceCatalogSnapshot,
  MarketplaceModelView,
  TaskCategory,
  VerificationStatus,
} from "@/lib/marketplace/types";

type PricingFilter = "all" | "free" | "budget" | "verified";

const TASK_TABS: Array<{ id: TaskCategory | "all"; label: string }> = [
  { id: "all", label: "All Tasks" },
  { id: "chat", label: "Chat" },
  { id: "reasoning", label: "Reasoning" },
  { id: "coding", label: "Coding" },
  { id: "vision", label: "Vision" },
  { id: "image-generation", label: "Image Gen" },
  { id: "embeddings", label: "Embeddings" },
  { id: "audio", label: "Audio" },
  { id: "tool-use", label: "Tool Use" },
  { id: "low-latency", label: "Low-Latency" },
];

const PAGE_STEP = 40;

function formatContextWindow(tokens: number | null): string {
  if (tokens === null || tokens <= 0) return "Unavailable";
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    return `${Math.round(tokens / 1_024)}K`;
  }
  return String(tokens);
}

function formatPriceUsd(usd: number | null): string {
  if (usd === null) return "Unavailable";
  if (usd === 0) return "$0.00";
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

function verificationBadge(status: VerificationStatus): {
  label: string;
  tone: "ok" | "accent" | "warn";
} {
  if (status === "gateway_verified") {
    return { label: "Gateway Verified", tone: "ok" };
  }
  if (status === "verified_api") {
    return { label: "API Verified", tone: "accent" };
  }
  return { label: "Discovered", tone: "warn" };
}

function sourceDotColor(status: string): string {
  if (status === "ok") return "var(--pa-ok)";
  if (status === "degraded") return "var(--pa-warn)";
  if (status === "error") return "var(--pa-bad)";
  return "var(--pa-mute)";
}

function formatUtcTime(iso: string | null): string {
  if (!iso) return "—";
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "—";
  return `${new Date(parsed).toISOString().slice(11, 19)} UTC`;
}

function canonicalServingMatch(
  model: MarketplaceModelView,
  providerFilter: string,
): boolean {
  if (providerFilter === "all") return true;
  const target = providerFilter.toLowerCase();
  if (model.providerId.toLowerCase() === target) return true;
  return model.inferenceProviders.some((sp) => {
    const norm = sp
      .replace(/\s*\(Pactline Gateway\)$/i, "")
      .trim()
      .toLowerCase();
    if (norm === target) return true;
    if (target === "together" && norm.includes("together")) return true;
    if (target === "fireworks" && norm.includes("fireworks")) return true;
    if (target === "mistral" && norm.includes("mistral")) return true;
    if (target === "google" && norm.includes("google")) return true;
    return false;
  });
}

export function MarketplaceClient({
  initialSnapshot,
}: {
  initialSnapshot: MarketplaceCatalogSnapshot;
}) {
  const [snapshot, setSnapshot] = useState<MarketplaceCatalogSnapshot>(initialSnapshot);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [taskFilter, setTaskFilter] = useState<TaskCategory | "all">("all");
  const [sourceFilter, setSourceFilter] = useState<CatalogSourceEngine | "all">("all");
  const [verificationFilter, setVerificationFilter] = useState<VerificationStatus | "all">("all");
  const [pricingFilter, setPricingFilter] = useState<PricingFilter>("all");
  const [minContext, setMinContext] = useState<number>(0);
  const [executableOnly, setExecutableOnly] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_STEP);

  const [showDiscoveryDrawer, setShowDiscoveryDrawer] = useState(false);
  const [discoveryQuery, setDiscoveryQuery] = useState("");

  const [selectedCompareUids, setSelectedCompareUids] = useState<string[]>(() =>
    initialSnapshot.models.slice(0, 2).map((m) => m.uid),
  );
  const [showCompareMatrix, setShowCompareMatrix] = useState(false);
  const [inspectedUid, setInspectedUid] = useState<string | null>(null);

  async function refreshCatalog(customQuery?: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/marketplace/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          customQuery?.trim() ? { discoveryQuery: customQuery.trim() } : {},
        ),
      });
      const payload = (await res.json()) as MarketplaceCatalogSnapshot & { error?: string };
      if (!res.ok || !Array.isArray(payload.models)) {
        throw new Error(payload.error || "Catalog refresh failed");
      }
      setSnapshot(payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  const featuredProviders = useMemo(() => {
    const byId = new Map(snapshot.providers.map((p) => [p.providerId, p]));
    return FEATURED_PROVIDER_IDS.map((id) => byId.get(id)).filter(
      (p): p is NonNullable<typeof p> => Boolean(p),
    );
  }, [snapshot.providers]);

  const taskCounts = useMemo(() => {
    const counts: Record<string, number> = { all: snapshot.models.length };
    for (const m of snapshot.models) {
      for (const t of m.tasks) {
        counts[t] = (counts[t] ?? 0) + 1;
      }
    }
    return counts;
  }, [snapshot.models]);

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.models.filter((m) => {
      if (!canonicalServingMatch(m, providerFilter)) return false;
      if (taskFilter !== "all" && !m.tasks.includes(taskFilter)) return false;
      if (sourceFilter !== "all" && !m.sources.some((s) => s.engine === sourceFilter)) {
        return false;
      }
      if (verificationFilter !== "all" && m.verificationStatus !== verificationFilter) {
        return false;
      }
      if (executableOnly && !m.executableInGateway) return false;
      if (minContext > 0 && (m.contextWindow === null || m.contextWindow < minContext)) {
        return false;
      }

      const inPrice = m.pricing.inputPerMillionUsd;
      const outPrice = m.pricing.outputPerMillionUsd;
      if (pricingFilter === "free") {
        if (inPrice !== 0 || (outPrice !== null && outPrice !== 0)) return false;
      } else if (pricingFilter === "budget") {
        if (inPrice === null || outPrice === null) return false;
        const blended = (inPrice + outPrice) / 2;
        if (blended <= 0 || blended > 1) return false;
      } else if (pricingFilter === "verified") {
        if (inPrice === null && outPrice === null) return false;
      }

      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.modelId.toLowerCase().includes(q) ||
        m.canonicalModelId.toLowerCase().includes(q) ||
        m.providerName.toLowerCase().includes(q) ||
        m.tasks.some((t) => t.toLowerCase().includes(q)) ||
        m.inferenceProviders.some((sp) => sp.toLowerCase().includes(q)) ||
        (m.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    executableOnly,
    minContext,
    pricingFilter,
    providerFilter,
    query,
    snapshot.models,
    sourceFilter,
    taskFilter,
    verificationFilter,
  ]);

  const visibleModels = useMemo(
    () => filteredModels.slice(0, visibleLimit),
    [filteredModels, visibleLimit],
  );

  const compareModels = useMemo(
    () =>
      snapshot.models
        .filter((m) => selectedCompareUids.includes(m.uid))
        .slice(0, 4),
    [selectedCompareUids, snapshot.models],
  );

  const inspectedModel = useMemo(
    () => snapshot.models.find((m) => m.uid === inspectedUid) ?? null,
    [inspectedUid, snapshot.models],
  );

  const providerLogoLookup = useMemo(
    () => new Map(snapshot.providers.map((p) => [p.providerId, p])),
    [snapshot.providers],
  );

  function toggleCompare(uid: string) {
    setSelectedCompareUids((prev) => {
      if (prev.includes(uid)) {
        return prev.filter((id) => id !== uid);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), uid];
      }
      return [...prev, uid];
    });
  }

  function resetFilters() {
    setQuery("");
    setProviderFilter("all");
    setTaskFilter("all");
    setSourceFilter("all");
    setVerificationFilter("all");
    setPricingFilter("all");
    setMinContext(0);
    setExecutableOnly(false);
    setVisibleLimit(PAGE_STEP);
  }

  const compareHref =
    compareModels.length >= 2
      ? `/app/marketplace/compare?models=${encodeURIComponent(compareModels.map((m) => m.uid).join(","))}`
      : "/app/marketplace/compare";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Header */}
      <div className="pa-page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="pa-kicker">Marketplace · Multi-Provider AI Catalog</span>
          <h1>Discover &amp; Compare AI Models</h1>
          <p className="pa-page-sub">
            Unified catalog ingested from structured APIs and official documentation discovery.
            Provider-published pricing and context specs are strictly separated from
            Pactline-measured gateway latency.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className={`pa-btn${showDiscoveryDrawer ? " accent" : ""}`}
            onClick={() => setShowDiscoveryDrawer((v) => !v)}
          >
            <Sparkles size={13} />
            Web Discovery
          </button>
          <Link href={compareHref} className="pa-btn">
            <GitCompare size={13} />
            Compare Matrix
          </Link>
          <button
            type="button"
            className="pa-btn primary"
            onClick={() => void refreshCatalog()}
            disabled={busy}
          >
            <RefreshCw size={13} className={busy ? "pw-spinner" : undefined} />
            {busy ? "Ingesting…" : "Refresh Catalog"}
          </button>
        </div>
      </div>

      {/* Ingestion & Source Attribution Strip */}
      <section aria-label="Catalog ingestion sources" className="pa-grid-4">
        {snapshot.sources.map((src) => (
          <div
            key={src.engine}
            className="pa-card"
            style={{ padding: "12px 14px", gap: 6 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontFamily: "var(--pa-mono)",
                  fontSize: 11,
                  fontWeight: 600,
                  color: "var(--pa-fg)",
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: sourceDotColor(src.status),
                    flexShrink: 0,
                  }}
                />
                {src.label}
              </span>
              <span className="pa-num small" style={{ color: "var(--pa-t2)" }}>
                {src.modelCount}
              </span>
            </div>
            <p style={{ fontSize: 11.5, color: "var(--pa-mute)", lineHeight: 1.45 }}>
              {src.note}
            </p>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto" }}>
              <span className="micro" style={{ fontSize: 9.5 }}>
                {src.status.toUpperCase()}
              </span>
              <span className="mono small" style={{ color: "var(--pa-mute)", fontSize: 10 }}>
                {formatUtcTime(src.lastFetchedAt)}
              </span>
            </div>
          </div>
        ))}
      </section>

      {/* Collapsible SearXNG Targeted Discovery Bar */}
      {showDiscoveryDrawer ? (
        <section className="pa-card" aria-label="Targeted documentation discovery">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div>
              <span className="pa-kicker">Secondary Discovery · SearXNG</span>
              <p style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 4 }}>
                Discovers official provider documentation pages over allowlisted HTTPS domains
                while respecting robots.txt and rate limits. Extracted records remain{" "}
                <span className="mono">discovered_unverified</span> until verified by structured APIs.
              </p>
            </div>
            <button
              type="button"
              className="pa-btn small"
              onClick={() => setShowDiscoveryDrawer(false)}
              aria-label="Close discovery drawer"
            >
              <X size={12} />
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void refreshCatalog(discoveryQuery);
            }}
            style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
          >
            <input
              type="text"
              className="pa-input"
              style={{ flex: "1 1 280px" }}
              placeholder="Query official docs (e.g. site:docs.mistral.ai codestral pricing)"
              value={discoveryQuery}
              onChange={(e) => setDiscoveryQuery(e.target.value)}
            />
            <button type="submit" className="pa-btn primary" disabled={busy}>
              <Search size={13} />
              {busy ? "Searching…" : "Run Discovery"}
            </button>
          </form>
        </section>
      ) : null}

      {/* Provider Logo Strip (All 12 Attached Provider Logos + All) */}
      <section className="pa-card" aria-label="Filter by provider" style={{ gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <span className="micro">Providers ({snapshot.providers.length} indexed)</span>
          <span className="mono small" style={{ color: "var(--pa-mute)" }}>
            {snapshot.totalBeforeDedupe} source records → {snapshot.totalAfterDedupe} deduplicated models ·{" "}
            {snapshot.lastRefreshedAt ? `Updated ${formatUtcTime(snapshot.lastRefreshedAt)}` : "Not yet refreshed"}
          </span>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
            gap: 8,
          }}
        >
          <button
            type="button"
            onClick={() => {
              setProviderFilter("all");
              setVisibleLimit(PAGE_STEP);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: "8px 10px",
              borderRadius: 5,
              border: `1px solid ${providerFilter === "all" ? "var(--pa-ac)" : "var(--pa-line)"}`,
              background: providerFilter === "all" ? "var(--pa-ac-soft)" : "var(--pa-bg)",
              textAlign: "left",
            }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--pa-fg)" }}>
              All Providers
            </span>
            <span className="pa-num small" style={{ color: "var(--pa-t2)" }}>
              {snapshot.totalAfterDedupe}
            </span>
          </button>

          {featuredProviders.map((prov) => {
            const active = providerFilter === prov.providerId;
            return (
              <button
                key={prov.providerId}
                type="button"
                onClick={() => {
                  setProviderFilter((cur) => (cur === prov.providerId ? "all" : prov.providerId));
                  setVisibleLimit(PAGE_STEP);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "7px 10px",
                  borderRadius: 5,
                  border: `1px solid ${active ? "var(--pa-ac)" : "var(--pa-line)"}`,
                  background: active ? "var(--pa-ac-soft)" : "var(--pa-bg)",
                  textAlign: "left",
                  transition: "border-color 0.14s ease, background-color 0.14s ease",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <ProviderLogoMark
                    providerId={prov.providerId}
                    providerName={prov.providerName}
                    logoSrc={prov.logoSrc}
                    frameTone={prov.frameTone}
                    size="sm"
                  />
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      color: "var(--pa-fg)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {prov.providerName}
                  </span>
                </span>
                <span className="pa-num small" style={{ color: "var(--pa-mute)", flexShrink: 0 }}>
                  {prov.modelCount}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Task-Based Discovery Tabs + Faceted Filter Controls */}
      <section className="pa-card" aria-label="Task discovery and catalog filters" style={{ gap: 14 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {TASK_TABS.map((tab) => {
            const active = taskFilter === tab.id;
            const count = taskCounts[tab.id] ?? 0;
            return (
              <button
                key={tab.id}
                type="button"
                className={`pa-subnav-link${active ? " active" : ""}`}
                onClick={() => {
                  setTaskFilter(tab.id);
                  setVisibleLimit(PAGE_STEP);
                }}
              >
                <span>{tab.label}</span>
                <span className="pa-num" style={{ opacity: active ? 0.85 : 0.65 }}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="pa-market-filters">
          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Search Models, Serving Infra, or Tasks</span>
            <div style={{ position: "relative" }}>
              <Search
                size={14}
                style={{
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--pa-mute)",
                  pointerEvents: "none",
                }}
              />
              <input
                type="search"
                className="pa-input"
                style={{ paddingLeft: 32 }}
                placeholder="Search gpt-4.1, claude, deepseek, llama, vision…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisibleLimit(PAGE_STEP);
                }}
              />
            </div>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Provider (All)</span>
            <select
              className="pa-select"
              value={providerFilter}
              onChange={(e) => {
                setProviderFilter(e.target.value);
                setVisibleLimit(PAGE_STEP);
              }}
            >
              <option value="all">All providers ({snapshot.providers.length})</option>
              {snapshot.providers.map((p) => (
                <option key={p.providerId} value={p.providerId}>
                  {p.providerName} ({p.modelCount})
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Source Engine</span>
            <select
              className="pa-select"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value as CatalogSourceEngine | "all");
                setVisibleLimit(PAGE_STEP);
              }}
            >
              <option value="all">All sources</option>
              <option value="gateway">Pactline Gateway</option>
              <option value="openrouter">OpenRouter API</option>
              <option value="huggingface">Hugging Face Hub</option>
              <option value="searxng">SearXNG Discovery</option>
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Min Context</span>
            <select
              className="pa-select"
              value={String(minContext)}
              onChange={(e) => {
                setMinContext(Number(e.target.value));
                setVisibleLimit(PAGE_STEP);
              }}
            >
              <option value="0">Any context</option>
              <option value="32000">32K+ tokens</option>
              <option value="128000">128K+ tokens</option>
              <option value="200000">200K+ tokens</option>
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Published Rate</span>
            <select
              className="pa-select"
              value={pricingFilter}
              onChange={(e) => {
                setPricingFilter(e.target.value as PricingFilter);
                setVisibleLimit(PAGE_STEP);
              }}
            >
              <option value="all">All pricing</option>
              <option value="free">Free ($0 / 1M)</option>
              <option value="budget">Budget (≤ $1 / 1M)</option>
              <option value="verified">Published price only</option>
            </select>
          </label>

          <button
            type="button"
            className={`pa-btn${executableOnly ? " primary" : ""}`}
            style={{ height: 36 }}
            onClick={() => {
              setExecutableOnly((v) => !v);
              setVisibleLimit(PAGE_STEP);
            }}
          >
            {executableOnly ? "Gateway Only: On" : "Gateway Executable"}
          </button>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            paddingTop: 10,
            borderTop: "1px solid var(--pa-line)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span className="micro">
              Showing {visibleModels.length} of {filteredModels.length} matching models (
              {snapshot.models.length} total)
            </span>
            <select
              aria-label="Filter by verification status"
              className="pa-select"
              style={{ width: "auto", height: 28, fontSize: 11 }}
              value={verificationFilter}
              onChange={(e) =>
                setVerificationFilter(e.target.value as VerificationStatus | "all")
              }
            >
              <option value="all">All verification statuses</option>
              <option value="gateway_verified">Gateway Verified</option>
              <option value="verified_api">API Verified</option>
              <option value="discovered_unverified">Discovered (Unverified)</option>
            </select>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {error ? (
              <span className="mono small" style={{ color: "var(--pa-bad)" }}>
                {error}
              </span>
            ) : null}
            <button
              type="button"
              className={`pa-btn small${showCompareMatrix ? " primary" : ""}`}
              onClick={() => setShowCompareMatrix((v) => !v)}
              disabled={compareModels.length < 2}
            >
              <GitCompare size={12} />
              {showCompareMatrix
                ? "Hide Comparison"
                : `Compare Selected (${compareModels.length}/4)`}
            </button>
          </div>
        </div>
      </section>

      {/* Side-by-Side Comparison Matrix */}
      {showCompareMatrix && compareModels.length >= 2 ? (
        <section className="pa-card" aria-label="Side-by-side model comparison">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div>
              <span className="pa-kicker">Side-by-Side Comparison</span>
              <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 4 }}>
                Comparing {compareModels.length} Models (Published Specs vs. Measured Evidence)
              </h2>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Link href={compareHref} className="pa-btn small">
                Open Dedicated View →
              </Link>
              <button
                type="button"
                className="pa-btn small"
                onClick={() => setShowCompareMatrix(false)}
              >
                <X size={12} />
                Close
              </button>
            </div>
          </div>

          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Attribute</th>
                  {compareModels.map((item) => {
                    const pInfo = providerLogoLookup.get(item.providerId);
                    return (
                      <th key={item.uid}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          <ProviderLogoMark
                            providerId={item.providerId}
                            providerName={item.providerName}
                            logoSrc={pInfo?.logoSrc}
                            frameTone={pInfo?.frameTone}
                            size="sm"
                          />
                          <span>{item.displayName}</span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Provider &amp; Serving Infra</td>
                  {compareModels.map((item) => (
                    <td key={item.uid} style={{ fontSize: 12 }}>
                      <strong style={{ color: "var(--pa-fg)" }}>{item.providerName}</strong>
                      <div className="mono small" style={{ color: "var(--pa-mute)", marginTop: 2 }}>
                        {item.inferenceProviders.join(", ")}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Verification &amp; Primary Source</td>
                  {compareModels.map((item) => {
                    const badge = verificationBadge(item.verificationStatus);
                    return (
                      <td key={item.uid}>
                        <span className={`pa-badge ${badge.tone}`}>{badge.label}</span>
                        <div className="mono small" style={{ color: "var(--pa-mute)", marginTop: 4 }}>
                          {item.sources.map((s) => s.engine).join(" · ")}
                        </div>
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td>Tasks &amp; Modalities</td>
                  {compareModels.map((item) => (
                    <td key={item.uid} className="mono small">
                      <div>{item.tasks.length > 0 ? item.tasks.join(" · ") : "Unavailable"}</div>
                      <div style={{ color: "var(--pa-mute)", marginTop: 2 }}>
                        {item.modalities.input.join("+") || "?"} → {item.modalities.output.join("+") || "?"}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Context Window (Published)</td>
                  {compareModels.map((item) => (
                    <td key={item.uid} className="pa-num">
                      {formatContextWindow(item.contextWindow)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Published Input / 1M</td>
                  {compareModels.map((item) => (
                    <td key={item.uid} className="pa-num">
                      {formatPriceUsd(item.pricing.inputPerMillionUsd)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Published Output / 1M</td>
                  {compareModels.map((item) => (
                    <td key={item.uid} className="pa-num">
                      {formatPriceUsd(item.pricing.outputPerMillionUsd)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Pactline Probe Latency (Measured)</td>
                  {compareModels.map((item) => (
                    <td key={item.uid} className="pa-num">
                      {item.executableInGateway
                        ? item.pactlineMeasured.probeLatencyMs !== null
                          ? `${item.pactlineMeasured.probeLatencyMs} ms (${item.pactlineMeasured.probeStatus})`
                          : item.pactlineMeasured.gatewayConfigured
                            ? "Ready"
                            : "Key required"
                        : "Not measured on Pactline"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Pactline Execution Runs (Measured)</td>
                  {compareModels.map((item) => (
                    <td key={item.uid} className="pa-num">
                      {item.pactlineMeasured.sampleCount > 0
                        ? `${item.pactlineMeasured.sampleCount} runs · avg ${item.pactlineMeasured.avgLatencyMs} ms`
                        : "Unavailable (0 runs)"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Actions</td>
                  {compareModels.map((item) => (
                    <td key={item.uid}>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {item.executableInGateway && item.gatewayProviderId ? (
                          <>
                            <Link
                              href={`/app/playground?provider=${encodeURIComponent(item.gatewayProviderId)}&model=${encodeURIComponent(item.gatewayModelId ?? item.modelId)}`}
                              className="pa-btn small primary"
                            >
                              Playground
                            </Link>
                            <Link
                              href={`/app/workspace?provider=${encodeURIComponent(item.gatewayProviderId)}&model=${encodeURIComponent(item.gatewayModelId ?? item.modelId)}`}
                              className="pa-btn small"
                            >
                              Workflow
                            </Link>
                          </>
                        ) : (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="pa-btn small"
                          >
                            Source <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Main Model Table + Inline Inspector Drawer */}
      <div className={`pa-market-split${inspectedModel ? " has-drawer" : ""}`}>
        {filteredModels.length === 0 ? (
          <div className="pa-empty-state">
            <span className="micro">No Matching Models</span>
            <p style={{ color: "var(--pa-t2)", fontSize: 13.5 }}>
              No catalog models match your current search or facet filters.
            </p>
            <button type="button" className="pa-btn small" onClick={resetFilters}>
              Reset All Filters
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="pa-table-wrap">
              <table className="pa-table">
                <thead>
                  <tr>
                    <th>Cmp</th>
                    <th>Model &amp; Provider</th>
                    <th>Tasks · Modalities</th>
                    <th>Context</th>
                    <th>Published Rate (1M)</th>
                    <th>Pactline Measured</th>
                    <th>Verification &amp; Source</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleModels.map((row) => {
                    const isCompared = selectedCompareUids.includes(row.uid);
                    const isInspected = inspectedUid === row.uid;
                    const vBadge = verificationBadge(row.verificationStatus);
                    const pInfo = providerLogoLookup.get(row.providerId);

                    return (
                      <tr
                        key={row.uid}
                        style={{
                          background: isInspected ? "var(--pa-ac-soft)" : undefined,
                        }}
                      >
                        <td>
                          <button
                            type="button"
                            onClick={() => toggleCompare(row.uid)}
                            aria-label={
                              isCompared
                                ? `Remove ${row.displayName} from comparison`
                                : `Add ${row.displayName} to comparison`
                            }
                            style={{
                              color: isCompared ? "var(--pa-ac)" : "var(--pa-mute)",
                              display: "inline-flex",
                              alignItems: "center",
                            }}
                          >
                            {isCompared ? <CheckSquare size={16} /> : <Square size={16} />}
                          </button>
                        </td>

                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <ProviderLogoMark
                              providerId={row.providerId}
                              providerName={row.providerName}
                              logoSrc={pInfo?.logoSrc}
                              frameTone={pInfo?.frameTone}
                              size="sm"
                            />
                            <div style={{ minWidth: 0 }}>
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectedUid((cur) => (cur === row.uid ? null : row.uid))
                                }
                                style={{
                                  textAlign: "left",
                                  fontWeight: 600,
                                  color: "var(--pa-fg)",
                                  fontSize: 13,
                                  display: "block",
                                }}
                              >
                                {row.displayName}
                              </button>
                              <div className="mono small" style={{ color: "var(--pa-mute)" }}>
                                <Link
                                  href={`/app/marketplace/providers/${encodeURIComponent(row.providerId)}`}
                                  style={{ color: "var(--pa-t2)" }}
                                >
                                  {row.providerName}
                                </Link>
                                {" · "}
                                {row.canonicalModelId}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div className="mono small" style={{ color: "var(--pa-t1)" }}>
                            {row.tasks.length > 0
                              ? row.tasks.slice(0, 3).join(" · ")
                              : "Unavailable"}
                          </div>
                          <div className="mono small" style={{ color: "var(--pa-mute)", marginTop: 2 }}>
                            {row.modalities.input.length > 0
                              ? `${row.modalities.input.join("+")} → ${row.modalities.output.join("+") || "text"}`
                              : "Modalities unavailable"}
                          </div>
                        </td>

                        <td className="pa-num" style={{ whiteSpace: "nowrap" }}>
                          {formatContextWindow(row.contextWindow)}
                        </td>

                        <td className="pa-num" style={{ whiteSpace: "nowrap" }}>
                          {row.pricing.inputPerMillionUsd === null &&
                          row.pricing.outputPerMillionUsd === null ? (
                            <span style={{ color: "var(--pa-mute)" }}>Unavailable</span>
                          ) : (
                            <span>
                              {formatPriceUsd(row.pricing.inputPerMillionUsd)}
                              {" / "}
                              {formatPriceUsd(row.pricing.outputPerMillionUsd)}
                            </span>
                          )}
                        </td>

                        <td style={{ whiteSpace: "nowrap" }}>
                          {row.executableInGateway ? (
                            <div className="pa-num small">
                              <span style={{ color: "var(--pa-ok)", fontWeight: 500 }}>
                                {row.pactlineMeasured.probeLatencyMs !== null
                                  ? `Probe ${row.pactlineMeasured.probeLatencyMs} ms`
                                  : row.pactlineMeasured.gatewayConfigured
                                    ? "Gateway ready"
                                    : "Key required"}
                              </span>
                              <div style={{ color: "var(--pa-mute)", marginTop: 2 }}>
                                {row.pactlineMeasured.sampleCount > 0
                                  ? `${row.pactlineMeasured.sampleCount} runs · avg ${row.pactlineMeasured.avgLatencyMs} ms`
                                  : "0 gateway runs"}
                              </div>
                            </div>
                          ) : (
                            <span className="mono small" style={{ color: "var(--pa-mute)" }}>
                              Not on Gateway
                            </span>
                          )}
                        </td>

                        <td>
                          <span className={`pa-badge ${vBadge.tone}`}>{vBadge.label}</span>
                          <div className="mono small" style={{ color: "var(--pa-mute)", marginTop: 4 }}>
                            {row.sources.map((s) => s.engine).join(" + ")}
                          </div>
                        </td>

                        <td>
                          <div style={{ display: "flex", gap: 6, flexWrap: "nowrap" }}>
                            <button
                              type="button"
                              className="pa-btn small"
                              onClick={() =>
                                setInspectedUid((cur) => (cur === row.uid ? null : row.uid))
                              }
                            >
                              {isInspected ? "Hide" : "Specs"}
                            </button>

                            {row.executableInGateway && row.gatewayProviderId ? (
                              <>
                                <Link
                                  href={`/app/playground?provider=${encodeURIComponent(row.gatewayProviderId)}&model=${encodeURIComponent(row.gatewayModelId ?? row.modelId)}`}
                                  className="pa-btn small primary"
                                  title="Test in Inference Playground"
                                >
                                  <Play size={11} />
                                  Test
                                </Link>
                                <Link
                                  href={`/app/workspace?provider=${encodeURIComponent(row.gatewayProviderId)}&model=${encodeURIComponent(row.gatewayModelId ?? row.modelId)}`}
                                  className="pa-btn small"
                                  title="Open in Visual Workflow"
                                >
                                  <Workflow size={11} />
                                </Link>
                              </>
                            ) : (
                              <Link
                                href={`/app/marketplace/models/${encodeURIComponent(row.uid)}`}
                                className="pa-btn small"
                              >
                                Details →
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filteredModels.length > visibleModels.length ? (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <span className="mono small" style={{ color: "var(--pa-mute)" }}>
                  Displaying {visibleModels.length} of {filteredModels.length} filtered models
                </span>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="pa-btn small"
                    onClick={() => setVisibleLimit((v) => v + PAGE_STEP)}
                  >
                    Show +{Math.min(PAGE_STEP, filteredModels.length - visibleModels.length)} more
                  </button>
                  <button
                    type="button"
                    className="pa-btn small"
                    onClick={() => setVisibleLimit(filteredModels.length)}
                  >
                    Show All ({filteredModels.length})
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Inline Model Inspector Drawer */}
        {inspectedModel ? (
          <aside className="pa-card" aria-label="Model specification inspector">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <ProviderLogoMark
                  providerId={inspectedModel.providerId}
                  providerName={inspectedModel.providerName}
                  logoSrc={providerLogoLookup.get(inspectedModel.providerId)?.logoSrc}
                  frameTone={providerLogoLookup.get(inspectedModel.providerId)?.frameTone}
                  size="md"
                />
                <div>
                  <span className="pa-kicker">{inspectedModel.providerName}</span>
                  <h2 style={{ fontSize: 16, fontWeight: 600, marginTop: 2 }}>
                    {inspectedModel.displayName}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                className="pa-btn small"
                onClick={() => setInspectedUid(null)}
                aria-label="Close model inspector"
              >
                <X size={13} />
              </button>
            </div>

            <p style={{ fontSize: 12.5, color: "var(--pa-t2)", lineHeight: 1.55 }}>
              {inspectedModel.description || "No description published by upstream source."}
            </p>

            {/* Section 1: Provider-Published Specs */}
            <div style={{ paddingTop: 8, borderTop: "1px solid var(--pa-line)" }}>
              <span className="micro" style={{ color: "var(--pa-ac)", marginBottom: 6 }}>
                Provider-Published Information
              </span>
              <div className="data-list" style={{ marginTop: 0 }}>
                <div>
                  <span>Canonical ID</span>
                  <span className="mono small">{inspectedModel.uid}</span>
                </div>
                <div>
                  <span>Serving Infra</span>
                  <span className="mono small">
                    {inspectedModel.inferenceProviders.join(", ")}
                  </span>
                </div>
                <div>
                  <span>Context / Max Output</span>
                  <span className="pa-num small">
                    {formatContextWindow(inspectedModel.contextWindow)} /{" "}
                    {formatContextWindow(inspectedModel.maxOutputTokens)}
                  </span>
                </div>
                <div>
                  <span>Published Input / 1M</span>
                  <span className="pa-num small">
                    {formatPriceUsd(inspectedModel.pricing.inputPerMillionUsd)}
                  </span>
                </div>
                <div>
                  <span>Published Output / 1M</span>
                  <span className="pa-num small">
                    {formatPriceUsd(inspectedModel.pricing.outputPerMillionUsd)}
                  </span>
                </div>
                <div>
                  <span>Tasks</span>
                  <span className="mono small">
                    {inspectedModel.tasks.length > 0
                      ? inspectedModel.tasks.join(", ")
                      : "Unavailable"}
                  </span>
                </div>
              </div>
            </div>

            {/* Section 2: Pactline-Measured Evidence */}
            <div style={{ paddingTop: 8, borderTop: "1px solid var(--pa-line)" }}>
              <span className="micro" style={{ color: "var(--pa-ok)", marginBottom: 6 }}>
                Pactline-Measured Performance
              </span>
              <div className="data-list" style={{ marginTop: 0 }}>
                <div>
                  <span>Gateway Execution</span>
                  <span className="mono small">
                    {inspectedModel.executableInGateway
                      ? inspectedModel.pactlineMeasured.gatewayConfigured
                        ? "Configured & Executable"
                        : "Supported (Key required)"
                      : "External catalog only"}
                  </span>
                </div>
                <div>
                  <span>Live Probe Latency</span>
                  <span className="pa-num small">
                    {inspectedModel.pactlineMeasured.probeLatencyMs !== null
                      ? `${inspectedModel.pactlineMeasured.probeLatencyMs} ms (${inspectedModel.pactlineMeasured.probeStatus})`
                      : "Not measured"}
                  </span>
                </div>
                <div>
                  <span>Execution Samples</span>
                  <span className="pa-num small">
                    {inspectedModel.pactlineMeasured.sampleCount > 0
                      ? `${inspectedModel.pactlineMeasured.sampleCount} runs (avg ${inspectedModel.pactlineMeasured.avgLatencyMs} ms)`
                      : "Unavailable (0 measured runs)"}
                  </span>
                </div>
              </div>
            </div>

            {/* Section 3: Source Attribution */}
            <div style={{ paddingTop: 8, borderTop: "1px solid var(--pa-line)" }}>
              <span className="micro" style={{ marginBottom: 6 }}>
                Source Attribution ({inspectedModel.sources.length})
              </span>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {inspectedModel.sources.map((src) => (
                  <a
                    key={`${src.engine}-${src.url}`}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      padding: "6px 8px",
                      borderRadius: 4,
                      border: "1px solid var(--pa-line)",
                      background: "var(--pa-bg)",
                    }}
                  >
                    <span className="mono small" style={{ color: "var(--pa-fg)" }}>
                      {src.engine} · {src.verificationStatus}
                    </span>
                    <span className="mono small" style={{ color: "var(--pa-ac)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                      {formatUtcTime(src.retrievedAt)} <ExternalLink size={11} />
                    </span>
                  </a>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
              {inspectedModel.executableInGateway && inspectedModel.gatewayProviderId ? (
                <>
                  <Link
                    href={`/app/playground?provider=${encodeURIComponent(inspectedModel.gatewayProviderId)}&model=${encodeURIComponent(inspectedModel.gatewayModelId ?? inspectedModel.modelId)}`}
                    className="pa-btn primary"
                    style={{ flex: 1 }}
                  >
                    <Play size={13} />
                    Test in Playground
                  </Link>
                  <Link
                    href={`/app/workspace?provider=${encodeURIComponent(inspectedModel.gatewayProviderId)}&model=${encodeURIComponent(inspectedModel.gatewayModelId ?? inspectedModel.modelId)}`}
                    className="pa-btn"
                    style={{ flex: 1 }}
                  >
                    <Workflow size={13} />
                    Use in Workflow
                  </Link>
                </>
              ) : null}
              <Link
                href={`/app/marketplace/models/${encodeURIComponent(inspectedModel.uid)}`}
                className="pa-btn"
                style={{ flex: 1 }}
              >
                Full Model Page →
              </Link>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
