import Link from "next/link";
import { formatLatency } from "@/lib/catalog";
import { DEFAULT_GUARANTEE, evaluateGuarantee, type GatewaySample } from "@/lib/guarantees";
import { getProviderSnapshots } from "@/lib/provider-probe";
import { listExecutions } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default async function IntelligencePage() {
  const [{ snapshots, checkedAt }, executions] = await Promise.all([
    getProviderSnapshots(false),
    Promise.resolve(listExecutions()),
  ]);

  const samplesByProvider: Record<string, GatewaySample[]> = {};
  for (const run of executions) {
    for (const nr of Object.values(run.nodeResults)) {
      if (nr.nodeType === "model" && nr.metrics?.providerId) {
        const list = samplesByProvider[nr.metrics.providerId] ?? [];
        list.push({
          latencyMs: nr.metrics.latencyMs ?? nr.durationMs ?? 0,
          ok: nr.status === "completed",
          at: nr.completedAt ?? nr.startedAt,
        });
        samplesByProvider[nr.metrics.providerId] = list;
      }
    }
  }

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Platform · Intelligence</span>
          <h1>Measured Performance</h1>
          <p className="pa-page-sub">
            Live probe latencies and session SLA guarantee evaluations computed exclusively from
            real executed workflow samples.
          </p>
        </div>
        <Link href="/app/workspace/smart-inference-route" className="pa-btn primary">
          Collect More Samples →
        </Link>
      </div>

      <span className="micro" style={{ marginBottom: 14 }}>
        Live endpoint probe · {new Date(checkedAt).toISOString().slice(11, 19)} UTC · Policy:{" "}
        {DEFAULT_GUARANTEE.maxP95LatencyMs} ms p95 /{" "}
        {(DEFAULT_GUARANTEE.minSuccessRate * 100).toFixed(0)}% success (min{" "}
        {DEFAULT_GUARANTEE.minSamples} samples)
      </span>

      <div className="pa-grid-3">
        {snapshots.map(({ provider, probe }) => {
          const samples = samplesByProvider[provider.id] ?? [];
          const evaluation = evaluateGuarantee(samples);

          return (
            <article key={provider.id} className="pa-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2 style={{ fontSize: 18, fontWeight: 600 }}>{provider.name}</h2>
                <span
                  className={`tag ${
                    evaluation.status === "eligible"
                      ? "ok"
                      : evaluation.status === "within-terms"
                        ? "measured"
                        : "muted"
                  }`}
                >
                  {evaluation.status}
                </span>
              </div>

              <div className="data-list" style={{ marginTop: 4 }}>
                <div>
                  <span>Live Probe Latency</span>
                  <span className="mono small">{formatLatency(probe.latencyMs)}</span>
                </div>
                <div>
                  <span>Recorded Samples</span>
                  <span className="mono small">{evaluation.sampleCount}</span>
                </div>
                <div>
                  <span>Measured Success Rate</span>
                  <span className="mono small">
                    {evaluation.sampleCount === 0
                      ? "—"
                      : `${(evaluation.successRate * 100).toFixed(1)}%`}
                  </span>
                </div>
                <div>
                  <span>Measured p95 Latency</span>
                  <span className="mono small">
                    {evaluation.p95LatencyMs === null
                      ? "—"
                      : `${evaluation.p95LatencyMs} ms`}
                  </span>
                </div>
              </div>

              {evaluation.sampleCount < DEFAULT_GUARANTEE.minSamples ? (
                <p style={{ fontSize: 12.5, color: "var(--muted)" }}>
                  {DEFAULT_GUARANTEE.minSamples - evaluation.sampleCount} more measured run(s)
                  needed before SLA guarantee evaluation triggers.
                </p>
              ) : evaluation.reasons.length > 0 ? (
                <p style={{ fontSize: 12.5, color: "var(--warn)" }}>
                  {evaluation.reasons.join(". ")}.
                </p>
              ) : (
                <p style={{ fontSize: 12.5, color: "var(--ok)" }}>
                  All measured runs are within guarantee terms.
                </p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
