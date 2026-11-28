"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import {
  createDefaultNodeConfig,
  createSmartInferenceRoutePreset,
} from "@/lib/workflow/presets";
import type { WorkflowDefinition } from "@/lib/workflow/types";

type TemplateChoice = "smart-route" | "direct-flow";

export default function NewWorkflowPage() {
  const router = useRouter();
  const [name, setName] = useState("Multi-Provider Route");
  const [description, setDescription] = useState(
    "Custom inference graph orchestrated in Pactline Workspace.",
  );
  const [template, setTemplate] = useState<TemplateChoice>("smart-route");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (creating) return;
    setCreating(true);
    setError(null);

    try {
      const now = new Date().toISOString();
      const id = `wf-${Math.random().toString(36).slice(2, 8)}`;

      let payload: WorkflowDefinition;
      if (template === "smart-route") {
        const preset = createSmartInferenceRoutePreset();
        payload = {
          ...preset,
          id,
          name: name.trim() || "Smart Inference Route Copy",
          description: description.trim(),
          isPreset: false,
          createdAt: now,
          updatedAt: now,
        };
      } else {
        payload = {
          id,
          name: name.trim() || "Direct Gateway Flow",
          description: description.trim(),
          isPreset: false,
          createdAt: now,
          updatedAt: now,
          nodes: [
            {
              id: "node-input-1",
              type: "input",
              position: { x: 80, y: 180 },
              data: {
                label: "Prompt Input",
                config: createDefaultNodeConfig("input"),
              },
            },
            {
              id: "node-model-1",
              type: "model",
              position: { x: 400, y: 180 },
              data: {
                label: "Pollinations Gateway",
                config: createDefaultNodeConfig("model"),
              },
            },
            {
              id: "node-compare-1",
              type: "compare",
              position: { x: 660, y: 180 },
              data: {
                label: "Parallel Compare",
                config: createDefaultNodeConfig("compare"),
              },
            },
            {
              id: "node-output-1",
              type: "output",
              position: { x: 940, y: 180 },
              data: {
                label: "Final Output",
                config: createDefaultNodeConfig("output"),
              },
            },
          ],
          edges: [
            { id: "e-1", source: "node-input-1", target: "node-model-1" },
            { id: "e-2", source: "node-model-1", target: "node-compare-1" },
            { id: "e-3", source: "node-compare-1", target: "node-output-1" },
          ],
        };
      }

      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as { workflow?: WorkflowDefinition; error?: string };
      if (!res.ok || !body.workflow) {
        throw new Error(body.error ?? "Failed to create workflow");
      }
      router.push(`/app/workspace/${encodeURIComponent(body.workflow.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setCreating(false);
    }
  }

  return (
    <div style={{ maxWidth: 720 }}>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Workspace · Create</span>
          <h1>New Workflow</h1>
          <p className="pa-page-sub">
            Start from a parallel comparison graph or a clean single-provider pipeline.
          </p>
        </div>
        <Link href="/app/workspace" className="pa-btn">
          ← Back to list
        </Link>
      </div>

      <form onSubmit={handleCreate} className="pa-card">
        <label className="auth-field">
          <span className="micro">Workflow Name</span>
          <input
            type="text"
            className="auth-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>

        <label className="auth-field">
          <span className="micro">Description</span>
          <input
            type="text"
            className="auth-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <div className="auth-field">
          <span className="micro">Starting Graph Template</span>
          <div className="pa-grid-2">
            <button
              type="button"
              onClick={() => setTemplate("smart-route")}
              className="pa-card"
              style={{
                textAlign: "left",
                borderColor: template === "smart-route" ? "var(--accent)" : "var(--line)",
                background: template === "smart-route" ? "var(--accent-soft)" : "var(--paper)",
              }}
            >
              <strong>Smart Inference Route</strong>
              <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                Input → 2 Parallel Models → Compare → Policy Router → Output
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTemplate("direct-flow")}
              className="pa-card"
              style={{
                textAlign: "left",
                borderColor: template === "direct-flow" ? "var(--accent)" : "var(--line)",
                background: template === "direct-flow" ? "var(--accent-soft)" : "var(--paper)",
              }}
            >
              <strong>Direct Gateway Pipeline</strong>
              <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                Input → Single Model → Output (minimal starting canvas)
              </span>
            </button>
          </div>
        </div>

        {error ? <div className="error-box">{error}</div> : null}

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 8 }}>
          <Link href="/app/workspace" className="pa-btn">
            Cancel
          </Link>
          <button type="submit" className="pa-btn primary" disabled={creating}>
            {creating ? <Loader2 size={14} className="pw-spinner" /> : null}
            {creating ? "Creating…" : "Create & Open Editor →"}
          </button>
        </div>
      </form>
    </div>
  );
}
