"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Copy, Play, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { SMART_INFERENCE_ROUTE_ID } from "@/lib/workflow/presets";
import type { WorkflowDefinition } from "@/lib/workflow/types";

export function WorkflowListClient({
  initialWorkflows,
}: {
  initialWorkflows: WorkflowDefinition[];
}) {
  const router = useRouter();
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>(initialWorkflows);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return workflows;
    return workflows.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q),
    );
  }, [workflows, query]);

  async function handleDuplicate(wf: WorkflowDefinition) {
    setBusyId(wf.id);
    setError(null);
    try {
      const now = new Date().toISOString();
      const copy: WorkflowDefinition = {
        ...wf,
        id: `wf-${Math.random().toString(36).slice(2, 8)}`,
        name: `${wf.name} Copy`,
        isPreset: false,
        createdAt: now,
        updatedAt: now,
      };
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(copy),
      });
      const data = (await res.json()) as { workflow?: WorkflowDefinition; error?: string };
      if (!res.ok || !data.workflow) {
        throw new Error(data.error ?? "Could not duplicate workflow");
      }
      setWorkflows((prev) => [data.workflow!, ...prev]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteOrReset(wf: WorkflowDefinition) {
    setBusyId(wf.id);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${encodeURIComponent(wf.id)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as {
        deleted?: boolean;
        reset?: boolean;
        workflow?: WorkflowDefinition;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Action failed");
      }
      if (data.reset && data.workflow) {
        setWorkflows((prev) => prev.map((item) => (item.id === wf.id ? data.workflow! : item)));
      } else if (data.deleted) {
        setWorkflows((prev) => prev.filter((item) => item.id !== wf.id));
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Platform · Primary Workspace</span>
          <h1>Workflows</h1>
          <p className="pa-page-sub">
            Design and execute multi-provider AI inference workflows visually. All graphs persist
            as structured JSON with deterministic node and edge IDs.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/workspace/smart-inference-route" className="pa-btn accent">
            <Play size={14} />
            Open Smart Inference Route
          </Link>
          <Link href="/app/workspace/new" className="pa-btn primary">
            <Plus size={14} />
            New Workflow
          </Link>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
        <div style={{ position: "relative", maxWidth: 360, width: "100%" }}>
          <Search
            size={14}
            style={{
              position: "absolute",
              left: 11,
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--muted)",
            }}
          />
          <input
            type="search"
            className="auth-input"
            style={{ paddingLeft: 34, height: 36, borderRadius: 8 }}
            placeholder="Filter workflows by name or ID..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter workflows"
          />
        </div>
        <span className="mono small" style={{ color: "var(--muted)" }}>
          {filtered.length} workflow(s)
        </span>
      </div>

      {error ? (
        <div className="error-box" style={{ marginBottom: 16 }}>
          {error}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="pa-empty-state">
          <span className="kicker">Empty Workspace</span>
          <h2 style={{ fontSize: 20, fontWeight: 500 }}>No workflows match your filter.</h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
            Clear the search query or create a new visual inference graph from a template.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {query ? (
              <button type="button" className="pa-btn" onClick={() => setQuery("")}>
                Clear filter
              </button>
            ) : null}
            <Link href="/app/workspace/new" className="pa-btn primary">
              Create Workflow →
            </Link>
          </div>
        </div>
      ) : (
        <div className="pa-grid-2">
          {filtered.map((wf) => {
            const isPreset = wf.id === SMART_INFERENCE_ROUTE_ID;
            return (
              <article key={wf.id} className="pa-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <h2 style={{ fontSize: 18, fontWeight: 600, letterSpacing: "-0.02em" }}>
                        {wf.name}
                      </h2>
                      {isPreset ? <span className="tag measured">Preset</span> : null}
                    </div>
                    <p style={{ marginTop: 6, fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>
                      {wf.description || "Custom AI inference orchestration graph."}
                    </p>
                  </div>
                </div>

                <div className="mono small" style={{ color: "var(--muted)", display: "flex", gap: 14, flexWrap: "wrap" }}>
                  <span>{wf.nodes.length} nodes</span>
                  <span>{wf.edges.length} edges</span>
                  <span>Updated {new Date(wf.updatedAt).toISOString().slice(0, 10)}</span>
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: "auto", paddingTop: 6 }}>
                  <Link
                    href={`/app/workspace/${encodeURIComponent(wf.id)}`}
                    className="pa-btn primary"
                    style={{ flex: 1 }}
                  >
                    Open Editor →
                  </Link>
                  <button
                    type="button"
                    className="pa-btn"
                    onClick={() => handleDuplicate(wf)}
                    disabled={busyId === wf.id}
                    title="Duplicate workflow"
                  >
                    <Copy size={13} />
                    Duplicate
                  </button>
                  <button
                    type="button"
                    className="pa-btn"
                    onClick={() => handleDeleteOrReset(wf)}
                    disabled={busyId === wf.id}
                    title={isPreset ? "Reset preset to default" : "Delete workflow"}
                  >
                    {isPreset ? <RotateCcw size={13} /> : <Trash2 size={13} />}
                    {isPreset ? "Reset" : "Delete"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
