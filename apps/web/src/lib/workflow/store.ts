import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSmartInferenceRoutePreset, SMART_INFERENCE_ROUTE_ID } from "./presets";
import type { WorkflowDefinition, WorkflowExecutionRecord } from "./types";

const MAX_EXECUTIONS = 50;

interface StoreState {
  workflows: Map<string, WorkflowDefinition>;
  executions: WorkflowExecutionRecord[];
  loaded: boolean;
}

const state: StoreState = {
  workflows: new Map(),
  executions: [],
  loaded: false,
};

function resolveDataDir(): string {
  return process.env.PACTLINE_DATA_DIR?.trim() || path.join(os.tmpdir(), "pactline-workspace-data");
}

function workflowsFilePath(): string {
  return path.join(resolveDataDir(), "workflows.json");
}

function executionsFilePath(): string {
  return path.join(resolveDataDir(), "executions.json");
}

function ensureLoaded(): void {
  if (state.loaded) {
    return;
  }
  state.loaded = true;

  try {
    const wfPath = workflowsFilePath();
    if (fs.existsSync(wfPath)) {
      const raw = JSON.parse(fs.readFileSync(wfPath, "utf8")) as WorkflowDefinition[];
      if (Array.isArray(raw)) {
        for (const wf of raw) {
          if (wf && typeof wf.id === "string") {
            state.workflows.set(wf.id, wf);
          }
        }
      }
    }
  } catch {
    // Fall back to in-memory seed below if disk state is unavailable or malformed.
  }

  if (!state.workflows.has(SMART_INFERENCE_ROUTE_ID)) {
    const preset = createSmartInferenceRoutePreset();
    state.workflows.set(preset.id, preset);
    persistWorkflows();
  }

  try {
    const exPath = executionsFilePath();
    if (fs.existsSync(exPath)) {
      const raw = JSON.parse(fs.readFileSync(exPath, "utf8")) as WorkflowExecutionRecord[];
      if (Array.isArray(raw)) {
        state.executions = raw.slice(0, MAX_EXECUTIONS);
      }
    }
  } catch {
    state.executions = [];
  }
}

function persistWorkflows(): void {
  try {
    const dir = resolveDataDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      workflowsFilePath(),
      JSON.stringify(Array.from(state.workflows.values()), null, 2),
      "utf8",
    );
  } catch {
    // Non-fatal in ephemeral or read-only containers; in-memory state remains active.
  }
}

function persistExecutions(): void {
  try {
    const dir = resolveDataDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(executionsFilePath(), JSON.stringify(state.executions, null, 2), "utf8");
  } catch {
    // Non-fatal in ephemeral or read-only containers.
  }
}

export function listWorkflows(): WorkflowDefinition[] {
  ensureLoaded();
  return Array.from(state.workflows.values()).sort((a, b) => {
    if (a.id === SMART_INFERENCE_ROUTE_ID) return -1;
    if (b.id === SMART_INFERENCE_ROUTE_ID) return 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function getWorkflow(id: string): WorkflowDefinition | null {
  ensureLoaded();
  return state.workflows.get(id) ?? null;
}

export function saveWorkflow(workflow: WorkflowDefinition): WorkflowDefinition {
  ensureLoaded();
  const existing = state.workflows.get(workflow.id);
  const now = new Date().toISOString();
  const normalized: WorkflowDefinition = {
    ...workflow,
    name: workflow.name.trim() || "Untitled Workflow",
    description: workflow.description?.trim() ?? "",
    createdAt: existing?.createdAt ?? workflow.createdAt ?? now,
    updatedAt: now,
  };
  state.workflows.set(normalized.id, normalized);
  persistWorkflows();
  return normalized;
}

export function deleteWorkflow(id: string): { deleted: boolean; resetPreset?: WorkflowDefinition } {
  ensureLoaded();
  if (id === SMART_INFERENCE_ROUTE_ID) {
    const reset = createSmartInferenceRoutePreset();
    state.workflows.set(reset.id, reset);
    persistWorkflows();
    return { deleted: false, resetPreset: reset };
  }
  const deleted = state.workflows.delete(id);
  if (deleted) {
    persistWorkflows();
  }
  return { deleted };
}

export function saveExecution(record: WorkflowExecutionRecord): WorkflowExecutionRecord {
  ensureLoaded();
  const idx = state.executions.findIndex((item) => item.id === record.id);
  if (idx >= 0) {
    state.executions[idx] = record;
  } else {
    state.executions.unshift(record);
    if (state.executions.length > MAX_EXECUTIONS) {
      state.executions.length = MAX_EXECUTIONS;
    }
  }
  persistExecutions();
  return record;
}

export function listExecutions(workflowId?: string): WorkflowExecutionRecord[] {
  ensureLoaded();
  if (!workflowId) {
    return [...state.executions];
  }
  return state.executions.filter((item) => item.workflowId === workflowId);
}

export function getExecution(id: string): WorkflowExecutionRecord | null {
  ensureLoaded();
  return state.executions.find((item) => item.id === id) ?? null;
}
