"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ProviderView } from "@/lib/catalog";
import { formatPricePerMillion } from "@/lib/catalog";
import { formatRelative } from "@/lib/format";
import { probeLabel, probeTone } from "@/lib/probe-status";
import { EmptyState, PageHeader } from "@/components/ui";

type SortKey = "recommended" | "name" | "latency" | "price";

function minInput(provider: ProviderView): number {
  return Math.min(...provider.models.map((model) => model.inputPerMillionUsd));
}

function maxOutput(provider: ProviderView): number {
  return Math.max(...provider.models.map((model) => model.outputPerMillionUsd));
}

export function MarketplaceExplorer({
  providers,
  checkedAt,
}: {
  providers: ProviderView[];
  checkedAt: string;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [availability, setAvailability] = useState("all");
  const [sort, setSort] = useState<SortKey>("recommended");
  const [items, setItems] = useState(providers);
  const [probedAt, setProbedAt] = useState(checkedAt);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const next = items.filter((provider) => {
      if (kind !== "all" && provider.kind !== kind) {
        return false;
      }
      if (availability === "available" && provider.probe.status !== "ok") {
        return false;
      }
      if (availability === "needs-key" && provider.probe.configured) {
        return false;
      }
      if (availability === "unreachable" && provider.probe.status !== "error") {
        return false;
      }
      if (!needle) {
        return true;
      }
      return (
        provider.name.toLowerCase().includes(needle) ||
        provider.description.toLowerCase().includes(needle) ||
        provider.models.some(
          (model) =>
            model.id.toLowerCase().includes(needle) ||
            model.label.toLowerCase().includes(needle),
        )
      );
    });

    return [...next].sort((left, right) => {
      if (sort === "name") {
        return left.name.localeCompare(right.name);
      }
      if (sort === "price") {
        return minInput(left) - minInput(right);
      }
      if (sort === "latency") {
        const leftLatency = left.probe.latencyMs ?? Number.POSITIVE_INFINITY;
        const rightLatency = right.probe.latencyMs ?? Number.POSITIVE_INFINITY;
        return leftLatency - rightLatency;
      }
      const rank = (provider: ProviderView) =>
        provider.probe.status === "ok" ? 0 : provider.probe.configured ? 1 : 2;
      const byRank = rank(left) - rank(right);
      return byRank !== 0 ? byRank : left.name.localeCompare(right.name);
    });
  }, [items, query, kind, availability, sort]);

  async function refresh() {
    setRefreshing(true);
    setError(null);
    try {
      const response = await fetch("/api/providers?refresh=1", { cache: "no-store" });
      if (!response.ok) {
        throw new Error("Provider probe failed");
      }
      const body = (await response.json()) as {
        checkedAt?: string;
        providers?: ProviderView[];
      };
      if (Array.isArray(body.providers)) {
        setItems(body.providers);
        setProbedAt(body.checkedAt ?? new Date().toISOString());
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Discover"
        title="Marketplace"
        description="Compare providers, models, catalog pricing, and live availability evidence. Open a profile for details or go straight to the playground."
        actions={
          <>
            <span className="probe-stamp">Probed {formatRelative(probedAt)}</span>
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              onClick={refresh}
              disabled={refreshing}
            >
              {refreshing ? "Probing…" : "Refresh evidence"}
            </button>
          </>
        }
      />

      <div className="toolbar">
        <label className="search-field">
          <span className="micro">Search</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Provider or model name"
          />
        </label>
        <label className="select-field">
          <span className="micro">Runtime</span>
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="all">All providers</option>
            <option value="local">Local</option>
            <option value="cloud">Cloud</option>
          </select>
        </label>
        <label className="select-field">
          <span className="micro">Availability</span>
          <select
            value={availability}
            onChange={(event) => setAvailability(event.target.value)}
          >
            <option value="all">Any status</option>
            <option value="available">Available</option>
            <option value="needs-key">Needs server key</option>
            <option value="unreachable">Unreachable</option>
          </select>
        </label>
        <label className="select-field">
          <span className="micro">Sort</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
          >
            <option value="recommended">Recommended</option>
            <option value="name">Name</option>
            <option value="latency">Measured latency</option>
            <option value="price">Input price</option>
          </select>
        </label>
      </div>

      {error ? <p className="inline-error">{error}</p> : null}

      <div className="table-wrap">
        <table className="data-table market-table">
          <thead>
            <tr>
              <th>Provider</th>
              <th>Models</th>
              <th>Catalog price / 1M</th>
              <th>Measured latency</th>
              <th>Availability</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((provider) => (
              <tr key={provider.id}>
                <td>
                  <div className="provider-cell">
                    <Link
                      className="provider-name"
                      href={`/app/marketplace/providers/${encodeURIComponent(provider.id)}`}
                    >
                      {provider.name}
                    </Link>
                    <span className="provider-desc">{provider.description}</span>
                    <div className="cell-tags">
                      <span className="tag tag-muted">
                        {provider.kind === "local" ? "Local" : "Cloud"}
                      </span>
                      {provider.keyless ? (
                        <span className="tag tag-muted">Keyless</span>
                      ) : (
                        <span className="tag tag-warn">Server key</span>
                      )}
                    </div>
                  </div>
                </td>
                <td>
                  <div className="model-cell">
                    {provider.models.map((model) => (
                      <span className="model-chip" key={model.id}>
                        {model.id}
                      </span>
                    ))}
                  </div>
                </td>
                <td>
                  <span className="mono">
                    {formatPricePerMillion(minInput(provider))} /{" "}
                    {formatPricePerMillion(maxOutput(provider))}
                  </span>
                  <span className="cell-note">in / out · catalog</span>
                </td>
                <td>
                  <span className="mono">
                    {provider.probe.latencyMs === null
                      ? "—"
                      : `${provider.probe.latencyMs} ms`}
                  </span>
                  <span className="cell-note">
                    {provider.probe.measured ? "measured probe" : "not measured"}
                  </span>
                </td>
                <td>
                  <span className={`status status-${probeTone(provider.probe)}`}>
                    <i />
                    {probeLabel(provider.probe)}
                  </span>
                  {provider.probe.error ? (
                    <span className="cell-error" title={provider.probe.error}>
                      {provider.probe.error.slice(0, 46)}
                      {provider.probe.error.length > 46 ? "…" : ""}
                    </span>
                  ) : null}
                </td>
                <td>
                  <div className="row-actions">
                    <Link
                      className="btn btn-ghost btn-xs"
                      href={`/app/marketplace/providers/${encodeURIComponent(provider.id)}`}
                    >
                      Profile
                    </Link>
                    <Link
                      className="btn btn-primary btn-xs"
                      href={`/app/gateway/playground?provider=${encodeURIComponent(provider.id)}&model=${encodeURIComponent(
                        provider.models[0]?.id ?? "",
                      )}`}
                    >
                      Test
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No providers match these filters"
          action={
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              onClick={() => {
                setQuery("");
                setKind("all");
                setAvailability("all");
              }}
            >
              Reset filters
            </button>
          }
        >
          Adjust the search term or filters to see the rest of the catalog.
        </EmptyState>
      ) : (
        <p className="table-foot">
          {filtered.length} of {items.length} providers · Prices are catalog data
          linked from each profile. Latency is measured from a live models-endpoint
          probe.
        </p>
      )}
    </div>
  );
}
