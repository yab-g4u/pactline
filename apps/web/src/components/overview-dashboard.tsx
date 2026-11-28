"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useActivity } from "@/lib/activity";
import {
  activityKindLabel,
  activityStatusLabel,
  activityStatusTone,
} from "@/lib/activity-labels";
import type { ProviderView } from "@/lib/catalog";
import { formatUsd } from "@/lib/catalog";
import { formatRelative } from "@/lib/format";
import { probeLabel, probeTone } from "@/lib/probe-status";
import { useWorkspaceSession } from "@/components/session-context";
import { EmptyState, PageHeader, Stat } from "@/components/ui";

export function OverviewDashboard({
  providers,
  checkedAt,
}: {
  providers: ProviderView[];
  checkedAt: string;
}) {
  const { scope, session } = useWorkspaceSession();
  const events = useActivity(scope);
  const [refreshing, setRefreshing] = useState(false);
  const [liveProviders, setLiveProviders] = useState(providers);
  const [liveCheckedAt, setLiveCheckedAt] = useState(checkedAt);
  const [probeError, setProbeError] = useState<string | null>(null);

  const inference = useMemo(
    () => events.filter((event) => event.kind === "inference"),
    [events],
  );
  const payments = useMemo(
    () => events.filter((event) => event.kind === "payment" && event.status === "verified"),
    [events],
  );
  const waivers = useMemo(
    () => events.filter((event) => event.kind === "guarantee" && event.status === "waived"),
    [events],
  );

  const successCount = inference.filter((event) => event.status === "success").length;
  const successRate = inference.length === 0 ? null : successCount / inference.length;
  const estimatedSpend = inference
    .filter((event) => event.status === "success")
    .reduce((total, event) => total + (event.costUsd ?? 0), 0);
  const settledUsdc = payments.reduce(
    (total, event) => total + (event.amountUsdc ?? 0),
    0,
  );
  const recent = events.slice(0, 6);

  async function refresh() {
    setRefreshing(true);
    setProbeError(null);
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
        setLiveProviders(body.providers);
        setLiveCheckedAt(body.checkedAt ?? new Date().toISOString());
      }
    } catch (cause) {
      setProbeError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Workspace"
        title="Overview"
        description={`A summary of this workspace${
          session.mode === "wallet" ? " for the connected wallet" : " in guest mode"
        }. Metrics come from real requests stored in this browser.`}
        actions={
          <>
            <Link className="btn btn-ghost btn-sm" href="/app/activity">
              View activity
            </Link>
            <Link className="btn btn-primary btn-sm" href="/app/gateway/playground">
              Open playground
            </Link>
          </>
        }
      />

      <div className="stat-grid">
        <Stat
          label="Inference requests"
          value={inference.length}
          hint={`${successCount} succeeded · ${inference.length - successCount} failed`}
        />
        <Stat
          label="Success rate"
          value={successRate === null ? "—" : `${(successRate * 100).toFixed(1)}%`}
          hint="Measured gateway outcomes"
        />
        <Stat
          label="Estimated inference cost"
          value={formatUsd(estimatedSpend)}
          hint="From catalog prices and measured tokens"
        />
        <Stat
          label="Settled on devnet"
          value={`${settledUsdc.toFixed(2)} USDC`}
          hint={
            waivers.length > 0
              ? `${payments.length} verified · ${waivers.length} waived`
              : `${payments.length} verified settlement${payments.length === 1 ? "" : "s"}`
          }
        />
      </div>

      <div className="overview-grid">
        <section className="card">
          <div className="card-head">
            <div>
              <span className="micro">Recent activity</span>
              <h2>Requests, payments, and service events</h2>
            </div>
            <Link className="text-link" href="/app/activity">
              All activity →
            </Link>
          </div>
          {recent.length === 0 ? (
            <EmptyState
              title="No activity in this workspace yet"
              action={
                <Link className="btn btn-primary btn-sm" href="/app/gateway/playground">
                  Run your first request
                </Link>
              }
            >
              Run an inference request in the playground. Requests, costs, and
              settlements will appear here.
            </EmptyState>
          ) : (
            <div className="activity-mini">
              {recent.map((event) => (
                <div className="activity-mini-row" key={event.id}>
                  <span className={`tag tag-${activityStatusTone(event.status)}`}>
                    {activityStatusLabel(event.status)}
                  </span>
                  <div className="activity-mini-body">
                    <strong>
                      {event.providerName ?? activityKindLabel(event.kind)}
                      {event.modelId ? ` · ${event.modelId}` : ""}
                    </strong>
                    <span>
                      {event.kind === "payment"
                        ? `${event.amountUsdc?.toFixed(2) ?? "0.00"} USDC settlement`
                        : event.kind === "guarantee"
                          ? "Guarantee evaluation"
                          : event.detail ?? `${event.latencyMs ?? 0} ms measured latency`}
                    </span>
                  </div>
                  <span className="activity-mini-time">{formatRelative(event.at)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <span className="micro">Provider availability</span>
              <h2>Live probe results</h2>
            </div>
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              onClick={refresh}
              disabled={refreshing}
            >
              {refreshing ? "Probing…" : "Refresh"}
            </button>
          </div>
          <p className="card-note">
            Latency is measured from the provider&apos;s models endpoint. Probed{" "}
            {formatRelative(liveCheckedAt)}.
          </p>
          {probeError ? <p className="inline-error">{probeError}</p> : null}
          <div className="availability-list">
            {liveProviders.map((provider) => (
              <Link
                className="availability-row"
                key={provider.id}
                href={`/app/marketplace/providers/${encodeURIComponent(provider.id)}`}
              >
                <div>
                  <strong>{provider.name}</strong>
                  <span>
                    {provider.kind === "local" ? "Local runtime" : "Cloud"} ·{" "}
                    {provider.models.length} model{provider.models.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="availability-meta">
                  <span className={`status status-${probeTone(provider.probe)}`}>
                    <i />
                    {probeLabel(provider.probe)}
                  </span>
                  <span className="mono">
                    {provider.probe.latencyMs === null
                      ? "—"
                      : `${provider.probe.latencyMs} ms`}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <section className="quick-grid">
        <Link className="quick-card" href="/app/marketplace">
          <span className="micro">Discover</span>
          <strong>Compare providers and models</strong>
          <span>Search the catalog, inspect live evidence, and open provider profiles.</span>
        </Link>
        <Link className="quick-card" href="/app/gateway/playground">
          <span className="micro">Test</span>
          <strong>Run a real inference request</strong>
          <span>Send a prompt through one gateway and inspect the measured response.</span>
        </Link>
        <Link className="quick-card" href="/app/settlement">
          <span className="micro">Manage</span>
          <strong>Review settlement and guarantees</strong>
          <span>Connect a wallet, settle in USDC, and configure the guarantee policy.</span>
        </Link>
      </section>
    </div>
  );
}
