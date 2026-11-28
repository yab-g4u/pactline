import Link from "next/link";
import { Workflow, Plug, Compass, ArrowRight, Terminal, Coins, Cpu, Layers } from "lucide-react";
import { PROVIDERS } from "@/lib/catalog";
import { listExecutions, listWorkflows } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";

export default function AppOverviewPage() {
  const workflows = listWorkflows();
  const executions = listExecutions();
  const recentRuns = executions.slice(0, 5);

  return (
    <div
      style={{
        position: "relative",
        minHeight: "100%",
        background: "var(--bg, #000)",
        color: "var(--fg, #fff)",
        padding: "48px 24px 80px",
        overflowX: "clip",
      }}
    >
      {/* Background Dither / Halftone Pattern matching landing page */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "repeating-linear-gradient(135deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 6px)",
          pointerEvents: "none",
          zIndex: 0,
        }}
      />

      <div style={{ maxWidth: 1192, margin: "0 auto", position: "relative", zIndex: 1, display: "flex", flexDirection: "column", gap: 48 }}>
        
        {/* Header / Onboarding Launchpad */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12, borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: 32 }}>
          <div className="mono" style={{ fontSize: 11, letterSpacing: "0.06em", textTransform: "uppercase", color: "#8d8d8d", display: "flex", alignItems: "center", gap: 8 }}>
            <span>Pactline Control Plane</span>
            <span>/</span>
            <span style={{ color: "#7480ff" }}>Onboarding Launchpad</span>
          </div>
          <h1 style={{ fontSize: "clamp(32px, 4vw, 48px)", fontWeight: 500, letterSpacing: "-0.03em", margin: 0 }}>
            What would you like to do?
          </h1>
          <p style={{ fontSize: 16, color: "#a0a0a0", maxWidth: "68ch", margin: 0, lineHeight: 1.5 }}>
            Choose how you want to work with Pactline. Design multi-provider visual pipelines, connect your AI agents via MCP, or explore benchmarked providers.
          </p>
        </div>

        {/* Three Primary Destination Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 24 }}>
          
          {/* Card 1: Visual Workspace */}
          <div
            style={{
              background: "#0b0b0b",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 14,
              padding: 32,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              position: "relative",
              boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
              transition: "border-color 0.2s ease",
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(116,128,255,0.12)", color: "#7480ff", display: "grid", placeItems: "center" }}>
                  <Workflow size={22} />
                </div>
                <span className="mono" style={{ fontSize: 11, padding: "3px 10px", borderRadius: 99, background: "rgba(255,255,255,0.06)", color: "#8d8d8d" }}>
                  01 / Canvas
                </span>
              </div>
              <h2 style={{ fontSize: 22, fontWeight: 500, letterSpacing: "-0.02em", marginBottom: 12 }}>
                Visual Workspace
              </h2>
              <p style={{ fontSize: 14, color: "#a0a0a0", lineHeight: 1.6, marginBottom: 24 }}>
                Design, execute, and compare multi-provider AI inference pipelines visually on an interactive DAG canvas with real-time token tracking.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 32, fontFamily: "var(--mono)", fontSize: 11.5, color: "#8d8d8d" }}>
                <span style={{ background: "#161616", padding: "4px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.06)" }}>Parallel inference</span>
                <span style={{ background: "#161616", padding: "4px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.06)" }}>Response diffing</span>
                <span style={{ background: "#161616", padding: "4px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.06)" }}>Cost & latency</span>
              </div>
            </div>
            <Link
              href="/app/workspace/smart-inference-route"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                background: "#7480ff",
                color: "#000",
                fontWeight: 500,
                padding: "11px 20px",
                borderRadius: 8,
                fontSize: 14,
                transition: "opacity 0.2s",
              }}
            >
              <span>Open workspace</span>
              <ArrowRight size={15} />
            </Link>
          </div>

          {/* Card 2: MCP Integration */}
          <div
            style={{
              background: "#0b0b0b",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 14,
              padding: 32,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              position: "relative",
              boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(61,220,132,0.12)", color: "#3ddc84", display: "grid", placeItems: "center" }}>
                  <Plug size={22} />
                </div>
                <span className="mono" style={{ fontSize: 11, padding: "3px 10px", borderRadius: 99, background: "rgba(255,255,255,0.06)", color: "#8d8d8d" }}>
                  02 / Agents
                </span>
              </div>
              <h2 style={{ fontSize: 22, fontWeight: 500, letterSpacing: "-0.02em", marginBottom: 12 }}>
                MCP Integration
              </h2>
              <p style={{ fontSize: 14, color: "#a0a0a0", lineHeight: 1.6, marginBottom: 24 }}>
                Connect Pactline to Claude Desktop and compatible AI agents to discover providers and execute inference through natural language.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 32, fontFamily: "var(--mono)", fontSize: 11.5, color: "#8d8d8d" }}>
                <span style={{ background: "#161616", padding: "4px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.06)" }}>MCP server</span>
                <span style={{ background: "#161616", padding: "4px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.06)" }}>Tool discovery</span>
                <span style={{ background: "#161616", padding: "4px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.06)" }}>API keys</span>
              </div>
            </div>
            <Link
              href="/app/mcp"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                background: "#161616",
                border: "1px solid rgba(255,255,255,0.2)",
                color: "#fff",
                fontWeight: 500,
                padding: "11px 20px",
                borderRadius: 8,
                fontSize: 14,
              }}
            >
              <span>Connect an agent</span>
              <ArrowRight size={15} />
            </Link>
          </div>

          {/* Card 3: Marketplace */}
          <div
            style={{
              background: "#0b0b0b",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 14,
              padding: 32,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              position: "relative",
              boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(245,165,36,0.12)", color: "#f5a524", display: "grid", placeItems: "center" }}>
                  <Compass size={22} />
                </div>
                <span className="mono" style={{ fontSize: 11, padding: "3px 10px", borderRadius: 99, background: "rgba(255,255,255,0.06)", color: "#8d8d8d" }}>
                  03 / Providers
                </span>
              </div>
              <h2 style={{ fontSize: 22, fontWeight: 500, letterSpacing: "-0.02em", marginBottom: 12 }}>
                Marketplace
              </h2>
              <p style={{ fontSize: 14, color: "#a0a0a0", lineHeight: 1.6, marginBottom: 24 }}>
                Discover decentralized inference providers, explore available models, and compare pricing and measured latency side by side.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 32, fontFamily: "var(--mono)", fontSize: 11.5, color: "#8d8d8d" }}>
                <span style={{ background: "#161616", padding: "4px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.06)" }}>Provider discovery</span>
                <span style={{ background: "#161616", padding: "4px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.06)" }}>Model comparison</span>
                <span style={{ background: "#161616", padding: "4px 10px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.06)" }}>Live probing</span>
              </div>
            </div>
            <Link
              href="/app/marketplace"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                background: "#161616",
                border: "1px solid rgba(255,255,255,0.2)",
                color: "#fff",
                fontWeight: 500,
                padding: "11px 20px",
                borderRadius: 8,
                fontSize: 14,
              }}
            >
              <span>Explore marketplace</span>
              <ArrowRight size={15} />
            </Link>
          </div>

        </div>

        {/* How Pactline Works Flow Bar */}
        <div
          style={{
            background: "#070707",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 14,
            padding: "28px 36px",
          }}
        >
          <div className="mono" style={{ fontSize: 11, color: "#8d8d8d", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 20 }}>
            Architecture & Flow
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 24 }}>
            <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
              <div style={{ background: "#7480ff", color: "#000", width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontFamily: "var(--mono)", fontWeight: 600, flexShrink: 0 }}>1</div>
              <div>
                <strong style={{ fontSize: 14, fontWeight: 500, display: "block", marginBottom: 4, color: "#fff" }}>Discover</strong>
                <span style={{ fontSize: 13, color: "#a0a0a0", lineHeight: 1.4 }}>Live probes index provider speed, cost, and availability.</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
              <div style={{ background: "#7480ff", color: "#000", width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontFamily: "var(--mono)", fontWeight: 600, flexShrink: 0 }}>2</div>
              <div>
                <strong style={{ fontSize: 14, fontWeight: 500, display: "block", marginBottom: 4, color: "#fff" }}>Build</strong>
                <span style={{ fontSize: 13, color: "#a0a0a0", lineHeight: 1.4 }}>Compose multi-model DAGs visually or invoke via MCP.</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
              <div style={{ background: "#7480ff", color: "#000", width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontFamily: "var(--mono)", fontWeight: 600, flexShrink: 0 }}>3</div>
              <div>
                <strong style={{ fontSize: 14, fontWeight: 500, display: "block", marginBottom: 4, color: "#fff" }}>Execute</strong>
                <span style={{ fontSize: 13, color: "#a0a0a0", lineHeight: 1.4 }}>Fan out prompts concurrently through the normalized gateway.</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
              <div style={{ background: "#7480ff", color: "#000", width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontFamily: "var(--mono)", fontWeight: 600, flexShrink: 0 }}>4</div>
              <div>
                <strong style={{ fontSize: 14, fontWeight: 500, display: "block", marginBottom: 4, color: "#fff" }}>Settle</strong>
                <span style={{ fontSize: 13, color: "#a0a0a0", lineHeight: 1.4 }}>Settle usage fees in SPL USDC on Solana devnet.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Returning User Saved Pipelines & Recent Executions */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 24 }}>
          
          {/* Saved Workflows */}
          <div style={{ background: "#0b0b0b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div className="mono" style={{ fontSize: 11, color: "#8d8d8d", textTransform: "uppercase" }}>Saved Pipelines</div>
                <h3 style={{ fontSize: 18, fontWeight: 500, marginTop: 2 }}>Your Workflows ({workflows.length})</h3>
              </div>
              <Link href="/app/workspace" style={{ fontSize: 13, color: "#7480ff", fontFamily: "var(--mono)" }}>
                View all →
              </Link>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {workflows.slice(0, 4).map((wf) => (
                <Link
                  key={wf.id}
                  href={`/app/workspace/${encodeURIComponent(wf.id)}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "12px 16px",
                    borderRadius: 8,
                    border: "1px solid rgba(255,255,255,0.08)",
                    background: "#111114",
                    transition: "border-color 0.15s",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 500, fontSize: 13.5, color: "#fff" }}>{wf.name}</div>
                    <div className="mono" style={{ fontSize: 11, color: "#8d8d8d", marginTop: 2 }}>
                      {wf.nodes.length} nodes · {wf.edges.length} edges
                    </div>
                  </div>
                  <span className="mono" style={{ fontSize: 12, color: "#7480ff" }}>
                    Open →
                  </span>
                </Link>
              ))}
            </div>
          </div>

          {/* Recent Executions */}
          <div style={{ background: "#0b0b0b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div className="mono" style={{ fontSize: 11, color: "#8d8d8d", textTransform: "uppercase" }}>Evidence Ledger</div>
                <h3 style={{ fontSize: 18, fontWeight: 500, marginTop: 2 }}>Recent Executions ({executions.length})</h3>
              </div>
              <Link href="/app/activity" style={{ fontSize: 13, color: "#7480ff", fontFamily: "var(--mono)" }}>
                Activity log →
              </Link>
            </div>
            {recentRuns.length === 0 ? (
              <div style={{ padding: "24px 0", textAlign: "center", color: "#8d8d8d", fontSize: 13 }}>
                <p style={{ margin: "0 0 12px" }}>No executions recorded yet. Open Smart Inference Route to run pipeline telemetry.</p>
                <Link
                  href="/app/workspace/smart-inference-route"
                  style={{
                    display: "inline-block",
                    background: "#7480ff",
                    color: "#000",
                    fontWeight: 500,
                    padding: "8px 16px",
                    borderRadius: 6,
                    fontSize: 13,
                  }}
                >
                  Run Smart Inference Route →
                </Link>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {recentRuns.map((run) => (
                  <Link
                    key={run.id}
                    href={`/app/workspace/${encodeURIComponent(run.workflowId)}/runs/${encodeURIComponent(run.id)}`}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "12px 16px",
                      borderRadius: 8,
                      border: "1px solid rgba(255,255,255,0.08)",
                      background: "#111114",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 500, fontSize: 13.5, color: "#fff" }}>{run.workflowName}</div>
                      <div className="mono" style={{ fontSize: 11, color: "#8d8d8d", marginTop: 2 }}>
                        {run.totalDurationMs ?? 0} ms · {run.totalTokens} tok · ${run.totalCostUsd.toFixed(6)}
                      </div>
                    </div>
                    <span
                      className="mono"
                      style={{
                        fontSize: 11,
                        padding: "2px 8px",
                        borderRadius: 4,
                        background: run.status === "completed" ? "rgba(61,220,132,0.12)" : "rgba(245,165,36,0.12)",
                        color: run.status === "completed" ? "#3ddc84" : "#f5a524",
                      }}
                    >
                      {run.status}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}
