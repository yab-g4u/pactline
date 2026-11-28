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
  Square,
  Workflow,
  X,
} from "lucide-react";
import {
  formatLatency,
  type ModelCatalogEntry,
  type ProviderCatalogEntry,
  type ProviderProbe,
  type ProviderSnapshot,
} from "@/lib/catalog";

interface FlattenedModelRow {
  key: string;
  provider: ProviderCatalogEntry;
  probe: ProviderProbe;
  model: ModelCatalogEntry;
  blendedUsd: number;
}

type PricingTier = "all" | "free" | "budget" | "standard";

function statusTone(status: string): string {
  if (status === "ok") return "ok";
  if (status === "degraded") return "warn";
  if (status === "error") return "bad";
  return "";
}

function statusLabel(probe: ProviderProbe): string {
  if (probe.status === "ok") return "Available";
  if (probe.status === "degraded") return "Degraded";
  if (probe.status === "error") return "Unreachable";
  return probe.configured ? "Configured" : "Key required";
}

function formatRate(usdPerMillion: number): string {
  if (usdPerMillion === 0) return "$0.00";
  return `$${usdPerMillion.toFixed(2)}`;
}

export function MarketplaceClient({
  initialSnapshots,
  initialCheckedAt,
}: {
  initialSnapshots: ProviderSnapshot[];
  initialCheckedAt: string;
}) {
  const [snapshots, setSnapshots] = useState<ProviderSnapshot[]>(initialSnapshots);
  const [checkedAt, setCheckedAt] = useState(initialCheckedAt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [capabilityFilter, setCapabilityFilter] = useState<string>("all");
  const [pricingTier, setPricingTier] = useState<PricingTier>("all");
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const [selectedCompareKeys, setSelectedCompareKeys] = useState<string[]>([
    "pollinations:openai-fast",
    "groq:llama-3.3-70b-versatile",
  ]);
  const [showCompareMatrix, setShowCompareMatrix] = useState(false);
  const [inspectedKey, setInspectedKey] = useState<string | null>(null);

  async function refresh() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/providers?refresh=1");
      const data = (await res.json()) as {
        checkedAt?: string;
        providers?: Array<
          ProviderSnapshot["provider"] & { probe: ProviderSnapshot["probe"] }
        >;
      };
      if (!res.ok || !Array.isArray(data.providers)) {
        throw new Error("Live probe failed");
      }
      setSnapshots(
        data.providers.map((item) => ({
          provider: item,
          probe: item.probe,
        })),
      );
      setCheckedAt(data.checkedAt ?? new Date().toISOString());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  const allRows = useMemo<FlattenedModelRow[]>(() => {
    const rows: FlattenedModelRow[] = [];
    for (const { provider, probe } of snapshots) {
      for (const model of provider.models) {
        rows.push({
          key: `${provider.id}:${model.id}`,
          provider,
          probe,
          model,
          blendedUsd: (model.inputPerMillionUsd + model.outputPerMillionUsd) / 2,
        });
      }
    }
    return rows;
  }, [snapshots]);

  const capabilities = useMemo(() => {
    const set = new Set<string>();
    for (const row of allRows) {
      for (const cap of row.model.capabilities) set.add(cap);
    }
    return Array.from(set).sort();
  }, [allRows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows.filter((row) => {
      if (providerFilter !== "all" && row.provider.id !== providerFilter) return false;
      if (capabilityFilter !== "all" && !row.model.capabilities.includes(capabilityFilter)) {
        return false;
      }
      if (pricingTier === "free" && row.blendedUsd > 0) return false;
      if (pricingTier === "budget" && (row.blendedUsd === 0 || row.blendedUsd > 1)) return false;
      if (pricingTier === "standard" && row.blendedUsd <= 1) return false;
      if (onlyAvailable && !row.probe.configured && row.probe.status !== "ok") return false;
      if (!q) return true;
      return (
        row.model.id.toLowerCase().includes(q) ||
        row.model.label.toLowerCase().includes(q) ||
        row.provider.name.toLowerCase().includes(q) ||
        row.provider.description.toLowerCase().includes(q) ||
        row.model.capabilities.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [allRows, capabilityFilter, onlyAvailable, pricingTier, providerFilter, query]);

  const compareRows = useMemo(
    () => allRows.filter((row) => selectedCompareKeys.includes(row.key)).slice(0, 3),
    [allRows, selectedCompareKeys],
  );

  const inspectedRow = useMemo(
    () => allRows.find((row) => row.key === inspectedKey) ?? null,
    [allRows, inspectedKey],
  );

  function toggleCompare(key: string) {
    setSelectedCompareKeys((prev) => {
      if (prev.includes(key)) {
        return prev.filter((item) => item !== key);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), key];
      }
      return [...prev, key];
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="pa-page-head" style={{ marginBottom: 4 }}>
        <div>
          <span className="pa-kicker">Marketplace · Model &amp; Provider Catalog</span>
          <h1>Discover &amp; Compare Models</h1>
          <p className="pa-page-sub">
            Search verified inference models, filter by capability or catalog pricing, inspect live
            probe latency, and launch models directly into Playground or Visual Workflows.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Link href="/app/marketplace/compare" className="pa-btn">
            <GitCompare size={13} />
            Full Matrix
          </Link>
          <button type="button" className="pa-btn primary" onClick={refresh} disabled={busy}>
            <RefreshCw size={13} className={busy ? "pw-spinner" : undefined} />
            {busy ? "Probing…" : "Run Live Probe"}
          </button>
        </div>
      </div>

      {/* Search & Faceted Filters */}
      <section className="pa-card" aria-label="Filter models">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(220px, 1.8fr) repeat(3, minmax(135px, 1fr)) auto",
            gap: 10,
            alignItems: "end",
          }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Search Models or Capabilities</span>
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
                placeholder="Filter by llama, gpt-4.1, coding, keyless…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Provider</span>
            <select
              className="pa-select"
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
            >
              <option value="all">All providers ({snapshots.length})</option>
              {snapshots.map(({ provider }) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Capability</span>
            <select
              className="pa-select"
              value={capabilityFilter}
              onChange={(e) => setCapabilityFilter(e.target.value)}
            >
              <option value="all">All capabilities</option>
              {capabilities.map((cap) => (
                <option key={cap} value={cap}>
                  {cap}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="micro">Catalog Pricing</span>
            <select
              className="pa-select"
              value={pricingTier}
              onChange={(e) => setPricingTier(e.target.value as PricingTier)}
            >
              <option value="all">All tiers</option>
              <option value="free">Free / Keyless ($0)</option>
              <option value="budget">Budget (≤ $1 / 1M)</option>
              <option value="standard">Standard (&gt; $1 / 1M)</option>
            </select>
          </label>

          <button
            type="button"
            className={`pa-btn${onlyAvailable ? " primary" : ""}`}
            style={{ height: 36 }}
            onClick={() => setOnlyAvailable((v) => !v)}
          >
            {onlyAvailable ? "Configured Only: On" : "Configured Only"}
          </button>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            paddingTop: 4,
            borderTop: "1px solid var(--pa-line)",
          }}
        >
          <span className="micro">
            Showing {filteredRows.length} of {allRows.length} catalog models · Last probed{" "}
            {new Date(checkedAt).toISOString().slice(11, 19)} UTC
          </span>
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
              disabled={compareRows.length < 2}
            >
              <GitCompare size={12} />
              {showCompareMatrix
                ? "Hide Comparison"
                : `Compare Selected (${compareRows.length}/3)`}
            </button>
          </div>
        </div>
      </section>

      {/* Side-by-side comparison matrix */}
      {showCompareMatrix && compareRows.length >= 2 ? (
        <section className="pa-card" aria-label="Side-by-side model comparison">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div>
              <span className="pa-kicker">Side-by-Side Comparison</span>
              <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 4 }}>
                Comparing {compareRows.length} Selected Models
              </h2>
            </div>
            <button
              type="button"
              className="pa-btn small"
              onClick={() => setShowCompareMatrix(false)}
            >
              <X size={12} />
              Close
            </button>
          </div>

          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Attribute</th>
                  {compareRows.map((item) => (
                    <th key={item.key}>
                      {item.model.label} ({item.provider.name})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Probe Status</td>
                  {compareRows.map((item) => (
                    <td key={item.key}>
                      <span className={`pa-badge ${statusTone(item.probe.status)}`}>
                        {statusLabel(item.probe)}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Measured Latency</td>
                  {compareRows.map((item) => (
                    <td key={item.key} className="pa-num">
                      {formatLatency(item.probe.latencyMs)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Catalog Input / 1M</td>
                  {compareRows.map((item) => (
                    <td key={item.key} className="pa-num">
                      {formatRate(item.model.inputPerMillionUsd)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Catalog Output / 1M</td>
                  {compareRows.map((item) => (
                    <td key={item.key} className="pa-num">
                      {formatRate(item.model.outputPerMillionUsd)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Auth Requirement</td>
                  {compareRows.map((item) => (
                    <td key={item.key} className="mono small">
                      {item.provider.keyless ? "Keyless" : item.provider.envKey}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Capabilities</td>
                  {compareRows.map((item) => (
                    <td key={item.key}>
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                        {item.model.capabilities.map((cap) => (
                          <span key={cap} className="pa-badge">
                            {cap}
                          </span>
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Launch</td>
                  {compareRows.map((item) => (
                    <td key={item.key}>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <Link
                          href={`/app/playground?provider=${encodeURIComponent(item.provider.id)}&model=${encodeURIComponent(item.model.id)}`}
                          className="pa-btn small primary"
                        >
                          Playground
                        </Link>
                        <Link
                          href={`/app/workspace?provider=${encodeURIComponent(item.provider.id)}&model=${encodeURIComponent(item.model.id)}`}
                          className="pa-btn small"
                        >
                          Workflow
                        </Link>
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Main Model Catalog Table + Optional Inline Inspector */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: inspectedRow ? "minmax(0, 1.55fr) minmax(300px, 0.95fr)" : "1fr",
          gap: 16,
          alignItems: "start",
        }}
      >
        {filteredRows.length === 0 ? (
          <div className="pa-empty-state">
            <span className="micro">No Matching Models</span>
            <p style={{ color: "var(--pa-t2)", fontSize: 13.5 }}>
              No catalog models match your current search or filter combination.
            </p>
            <button
              type="button"
              className="pa-btn small"
              onClick={() => {
                setQuery("");
                setProviderFilter("all");
                setCapabilityFilter("all");
                setPricingTier("all");
                setOnlyAvailable(false);
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="pa-table-wrap">
            <table className="pa-table">
              <thead>
                <tr>
                  <th>Compare</th>
                  <th>Model</th>
                  <th>Provider</th>
                  <th>Capabilities</th>
                  <th>Input / 1M</th>
                  <th>Output / 1M</th>
                  <th>Status</th>
                  <th>Probe Latency</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => {
                  const isCompared = selectedCompareKeys.includes(row.key);
                  const isInspected = inspectedKey === row.key;
                  return (
                    <tr
                      key={row.key}
                      style={{
                        background: isInspected ? "var(--pa-ac-soft)" : undefined,
                      }}
                    >
                      <td>
                        <button
                          type="button"
                          onClick={() => toggleCompare(row.key)}
                          aria-label={
                            isCompared
                              ? `Remove ${row.model.label} from comparison`
                              : `Add ${row.model.label} to comparison`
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
                        <button
                          type="button"
                          onClick={() =>
                            setInspectedKey((cur) => (cur === row.key ? null : row.key))
                          }
                          style={{
                            textAlign: "left",
                            fontWeight: 600,
                            color: "var(--pa-fg)",
                            fontFamily: "var(--pa-mono)",
                            fontSize: 12.5,
                          }}
                        >
                          {row.model.label}
                        </button>
                      </td>
                      <td>
                        <Link
                          href={`/app/marketplace/providers/${encodeURIComponent(row.provider.id)}`}
                          style={{ fontWeight: 500, color: "var(--pa-t1)" }}
                        >
                          {row.provider.name}
                        </Link>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", maxWidth: 220 }}>
                          {row.model.capabilities.map((cap) => (
                            <span key={cap} className="pa-badge">
                              {cap}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="pa-num">{formatRate(row.model.inputPerMillionUsd)}</td>
                      <td className="pa-num">{formatRate(row.model.outputPerMillionUsd)}</td>
                      <td>
                        <span className={`pa-badge ${statusTone(row.probe.status)}`}>
                          {statusLabel(row.probe)}
                        </span>
                      </td>
                      <td className="pa-num">{formatLatency(row.probe.latencyMs)}</td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "nowrap" }}>
                          <button
                            type="button"
                            className="pa-btn small"
                            onClick={() =>
                              setInspectedKey((cur) => (cur === row.key ? null : row.key))
                            }
                          >
                            {isInspected ? "Hide" : "Specs"}
                          </button>
                          <Link
                            href={`/app/playground?provider=${encodeURIComponent(row.provider.id)}&model=${encodeURIComponent(row.model.id)}`}
                            className="pa-btn small primary"
                            title="Test in Inference Playground"
                          >
                            <Play size={11} />
                            Test
                          </Link>
                          <Link
                            href={`/app/workspace?provider=${encodeURIComponent(row.provider.id)}&model=${encodeURIComponent(row.model.id)}`}
                            className="pa-btn small"
                            title="Open in Visual Workflow"
                          >
                            <Workflow size={11} />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {inspectedRow ? (
          <aside className="pa-card" aria-label="Model specification inspector">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
              <div>
                <span className="pa-kicker">{inspectedRow.provider.name}</span>
                <h2
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    fontFamily: "var(--pa-mono)",
                    marginTop: 4,
                  }}
                >
                  {inspectedRow.model.label}
                </h2>
              </div>
              <button
                type="button"
                className="pa-btn small"
                onClick={() => setInspectedKey(null)}
                aria-label="Close model inspector"
              >
                <X size={13} />
              </button>
            </div>

            <p style={{ fontSize: 13, color: "var(--pa-t2)", lineHeight: 1.55 }}>
              {inspectedRow.provider.description}
            </p>

            <div className="data-list" style={{ marginTop: 0 }}>
              <div>
                <span>Status</span>
                <span className={`pa-badge ${statusTone(inspectedRow.probe.status)}`}>
                  {statusLabel(inspectedRow.probe)}
                </span>
              </div>
              <div>
                <span>Measured Latency</span>
                <span className="pa-num">{formatLatency(inspectedRow.probe.latencyMs)}</span>
              </div>
              <div>
                <span>Catalog Input / 1M</span>
                <span className="pa-num">
                  {formatRate(inspectedRow.model.inputPerMillionUsd)}
                </span>
              </div>
              <div>
                <span>Catalog Output / 1M</span>
                <span className="pa-num">
                  {formatRate(inspectedRow.model.outputPerMillionUsd)}
                </span>
              </div>
              <div>
                <span>Auth Mode</span>
                <span className="mono small">
                  {inspectedRow.provider.keyless
                    ? "Keyless public gateway"
                    : `Server env: ${inspectedRow.provider.envKey}`}
                </span>
              </div>
              <div>
                <span>Endpoint</span>
                <span className="mono small" style={{ wordBreak: "break-all" }}>
                  {inspectedRow.provider.inferenceEndpoint}
                </span>
              </div>
            </div>

            {inspectedRow.probe.error ? (
              <p className="inline-error" style={{ marginTop: 0 }}>
                {inspectedRow.probe.error}
              </p>
            ) : null}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
              <Link
                href={`/app/playground?provider=${encodeURIComponent(inspectedRow.provider.id)}&model=${encodeURIComponent(inspectedRow.model.id)}`}
                className="pa-btn primary"
                style={{ flex: 1 }}
              >
                <Play size={13} />
                Test in Playground
              </Link>
              <Link
                href={`/app/workspace?provider=${encodeURIComponent(inspectedRow.provider.id)}&model=${encodeURIComponent(inspectedRow.model.id)}`}
                className="pa-btn"
                style={{ flex: 1 }}
              >
                <Workflow size={13} />
                Use in Workflow
              </Link>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, paddingTop: 6, borderTop: "1px solid var(--pa-line)" }}>
              <Link
                href={`/app/marketplace/models/${encodeURIComponent(inspectedRow.model.id)}`}
                className="mono small"
                style={{ color: "var(--pa-ac)" }}
              >
                Full Model Page →
              </Link>
              <a
                href={inspectedRow.provider.pricingSourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mono small"
                style={{ color: "var(--pa-t2)", display: "inline-flex", alignItems: "center", gap: 4 }}
              >
                Pricing Source <ExternalLink size={11} />
              </a>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
