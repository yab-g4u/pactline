"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { clearActivity, useActivity, type ActivityEvent } from "@/lib/activity";
import {
  activityKindLabel,
  activityStatusLabel,
  activityStatusTone,
} from "@/lib/activity-labels";
import { formatDateTime, formatRelative, formatUsdc } from "@/lib/format";
import { formatUsd } from "@/lib/catalog";
import { useWorkspaceSession } from "@/components/session-context";
import { EmptyState, PageHeader, Stat } from "@/components/ui";

export function ActivityLog() {
  const { scope, session } = useWorkspaceSession();
  const events = useActivity(scope);
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return events.filter((event) => {
      if (kind !== "all" && event.kind !== kind) return false;
      if (status !== "all" && event.status !== status) return false;
      if (!needle) return true;
      return [
        event.providerName,
        event.providerId,
        event.modelId,
        event.detail,
        event.signature,
      ]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(needle));
    });
  }, [events, kind, status, query]);

  const selected = events.find((event) => event.id === selectedId) ?? null;
  const inferenceCount = events.filter((event) => event.kind === "inference").length;
  const verifiedCount = events.filter(
    (event) => event.kind === "payment" && event.status === "verified",
  ).length;
  const waiverCount = events.filter(
    (event) => event.kind === "guarantee" && event.status === "waived",
  ).length;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Records"
        title="Activity"
        description={`A chronological record of inference, payments, and service events in this ${
          session.mode === "wallet" ? "wallet workspace" : "guest workspace"
        }. Stored in this browser.`}
        actions={
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => {
              if (confirmClear) {
                clearActivity(scope);
                setConfirmClear(false);
                setSelectedId(null);
              } else {
                setConfirmClear(true);
              }
            }}
            disabled={events.length === 0}
          >
            {confirmClear ? "Confirm clear history" : "Clear history"}
          </button>
        }
      />

      <div className="stat-grid">
        <Stat label="Total events" value={events.length} hint="Browser-local records" />
        <Stat label="Inference requests" value={inferenceCount} hint="Successes and failures" />
        <Stat label="Verified settlements" value={verifiedCount} hint="Confirmed on devnet" />
        <Stat label="Guarantee waivers" value={waiverCount} hint="Off-chain policy decisions" />
      </div>

      <div className="toolbar">
        <label className="search-field">
          <span className="micro">Search</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Provider, model, signature, or detail"
          />
        </label>
        <label className="select-field">
          <span className="micro">Kind</span>
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="all">All events</option>
            <option value="inference">Inference</option>
            <option value="payment">Payment</option>
            <option value="guarantee">Guarantee</option>
          </select>
        </label>
        <label className="select-field">
          <span className="micro">Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">Any status</option>
            <option value="success">Success</option>
            <option value="failure">Failure</option>
            <option value="verified">Verified</option>
            <option value="waived">Waived</option>
          </select>
        </label>
      </div>

      {events.length === 0 ? (
        <EmptyState
          title="No activity recorded yet"
          action={
            <Link className="btn btn-primary btn-sm" href="/app/gateway/playground">
              Run an inference request
            </Link>
          }
        >
          Requests, settlements, and guarantee waivers appear here after you use the
          workspace.
        </EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No events match these filters"
          action={
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              onClick={() => {
                setKind("all");
                setStatus("all");
                setQuery("");
              }}
            >
              Reset filters
            </button>
          }
        >
          Adjust the search or filters to see the rest of the record.
        </EmptyState>
      ) : (
        <div className="activity-layout">
          <div className="table-wrap">
            <table className="data-table activity-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Event</th>
                  <th>Provider / model</th>
                  <th>Status</th>
                  <th>Detail</th>
                  <th aria-label="Select" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((event) => (
                  <tr
                    key={event.id}
                    className={selectedId === event.id ? "selected" : undefined}
                    onClick={() => setSelectedId(event.id)}
                  >
                    <td>
                      <span className="mono small">{formatDateTime(event.at)}</span>
                      <span className="cell-note">{formatRelative(event.at)}</span>
                    </td>
                    <td>
                      <span className="tag tag-muted">
                        {activityKindLabel(event.kind)}
                      </span>
                    </td>
                    <td>
                      <span>{event.providerName ?? "—"}</span>
                      {event.modelId ? (
                        <span className="cell-note mono">{event.modelId}</span>
                      ) : null}
                    </td>
                    <td>
                      <span className={`tag tag-${activityStatusTone(event.status)}`}>
                        {activityStatusLabel(event.status)}
                      </span>
                    </td>
                    <td>
                      <span className="activity-detail-cell">
                        {event.kind === "payment"
                          ? formatUsdc(event.amountUsdc)
                          : event.kind === "guarantee"
                            ? "Fee waiver recorded"
                            : event.detail ?? "—"}
                      </span>
                    </td>
                    <td>
                      <button
                        className="btn btn-ghost btn-xs"
                        type="button"
                        onClick={(clickEvent) => {
                          clickEvent.stopPropagation();
                          setSelectedId(event.id);
                        }}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <aside className="activity-detail card">
            {selected ? (
              <EventDetail event={selected} />
            ) : (
              <div className="activity-detail-empty">
                <span className="micro">Event detail</span>
                <p>Select a row to inspect the measured fields and references.</p>
              </div>
            )}
          </aside>
        </div>
      )}

      <p className="table-foot">
        Records are stored in <code>localStorage</code> for this workspace and are not
        synchronized to a server. On-chain settlement references point to Solana
        devnet and can be verified independently.
      </p>
    </div>
  );
}

function EventDetail({ event }: { event: ActivityEvent }) {
  const rows: Array<[string, string]> = [
    ["Event id", event.id],
    ["Kind", activityKindLabel(event.kind)],
    ["Status", activityStatusLabel(event.status)],
    ["Recorded", formatDateTime(event.at)],
  ];
  if (event.providerName) rows.push(["Provider", event.providerName]);
  if (event.providerId) rows.push(["Provider id", event.providerId]);
  if (event.modelId) rows.push(["Model", event.modelId]);
  if (event.latencyMs !== undefined) rows.push(["Latency", `${event.latencyMs} ms`]);
  if (event.tokens !== undefined) rows.push(["Tokens", String(event.tokens)]);
  if (event.costUsd !== undefined) {
    rows.push(["Estimated cost", formatUsd(event.costUsd)]);
  }
  if (event.amountUsdc !== undefined) {
    rows.push(["Amount", formatUsdc(event.amountUsdc)]);
  }
  if (event.signature) rows.push(["Signature", event.signature]);

  return (
    <>
      <div className="card-head">
        <div>
          <span className="micro">Event detail</span>
          <h2>{activityKindLabel(event.kind)}</h2>
        </div>
        <span className={`tag tag-${activityStatusTone(event.status)}`}>
          {activityStatusLabel(event.status)}
        </span>
      </div>
      <div className="kv-list">
        {rows.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong className="mono break small">{value}</strong>
          </div>
        ))}
      </div>
      {event.detail ? (
        <div className="event-detail-text">
          <span className="micro">Recorded detail</span>
          <p>{event.detail}</p>
        </div>
      ) : null}
      {event.explorerUrl ? (
        <a className="btn btn-ghost btn-sm" href={event.explorerUrl} target="_blank" rel="noreferrer">
          Verify on Solana Explorer ↗
        </a>
      ) : null}
    </>
  );
}
