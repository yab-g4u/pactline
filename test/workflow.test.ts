import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { invokePactlineMcpTool, PACTLINE_MCP_WORKFLOW_TOOLS } from "../apps/web/src/lib/mcp/workflow-tools.js";
import { executeWorkflow } from "../apps/web/src/lib/workflow/executor.js";
import {
  createSmartInferenceRoutePreset,
  SMART_INFERENCE_ROUTE_ID,
} from "../apps/web/src/lib/workflow/presets.js";
import {
  deleteWorkflow,
  getWorkflow,
  listExecutions,
  listWorkflows,
  saveWorkflow,
} from "../apps/web/src/lib/workflow/store.js";
import {
  isConnectionCompatible,
  validateWorkflowGraph,
} from "../apps/web/src/lib/workflow/validator.js";

test("Smart Inference Route preset validates and schedules two parallel model nodes in wave 2", () => {
  const preset = createSmartInferenceRoutePreset();
  const validation = validateWorkflowGraph(preset);

  assert.equal(validation.valid, true);
  assert.equal(validation.issues.filter((i) => i.severity === "error").length, 0);
  assert.equal(validation.executionOrder.length, 5);
  assert.deepEqual(validation.executionOrder[0], ["node-input"]);
  assert.equal(validation.executionOrder[1]?.length, 2);
  assert.ok(validation.executionOrder[1]?.includes("node-model-a"));
  assert.ok(validation.executionOrder[1]?.includes("node-model-b"));
  assert.deepEqual(validation.executionOrder[2], ["node-compare"]);
  assert.deepEqual(validation.executionOrder[3], ["node-router"]);
  assert.deepEqual(validation.executionOrder[4], ["node-output"]);
});

test("validator rejects cycles and incompatible connections", () => {
  assert.equal(isConnectionCompatible("input", "model"), true);
  assert.equal(isConnectionCompatible("output", "input"), false);

  const preset = createSmartInferenceRoutePreset();
  const incompatible = {
    ...preset,
    edges: [
      ...preset.edges,
      { id: "bad-compat", source: "node-router", target: "node-model-a" },
    ],
  };

  const compatResult = validateWorkflowGraph(incompatible);
  assert.equal(compatResult.valid, false);
  assert.ok(compatResult.issues.some((i) => i.code === "incompatible_connection"));

  const cyclic = {
    ...preset,
    nodes: [
      ...preset.nodes,
      {
        id: "node-mcp-loop",
        type: "mcp_tool" as const,
        position: { x: 500, y: 50 },
        data: {
          label: "MCP Loop",
          config: { serverName: "pactline", toolName: "ping", argumentsJson: "{}" },
        },
      },
    ],
    edges: [
      ...preset.edges,
      { id: "loop-1", source: "node-model-a", target: "node-mcp-loop" },
      { id: "loop-2", source: "node-mcp-loop", target: "node-model-a" },
    ],
  };

  const cycleResult = validateWorkflowGraph(cyclic);
  assert.equal(cycleResult.valid, false);
  assert.ok(cycleResult.issues.some((i) => i.code === "cycle_detected"));
});

test("workflow store seeds preset, saves custom graphs, and deletes them", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pactline-test-"));
  process.env.PACTLINE_DATA_DIR = tmpDir;

  const workflows = listWorkflows();
  assert.ok(workflows.some((w) => w.id === SMART_INFERENCE_ROUTE_ID));

  const custom = {
    ...createSmartInferenceRoutePreset(),
    id: "wf-custom-test",
    name: "Custom Test Route",
    isPreset: false,
  };
  saveWorkflow(custom);
  assert.equal(getWorkflow("wf-custom-test")?.name, "Custom Test Route");

  const del = deleteWorkflow("wf-custom-test");
  assert.equal(del.deleted, true);
  assert.equal(getWorkflow("wf-custom-test"), null);
});

test("execution engine reports real unconfigured provider failures honestly without fabricating responses", async () => {
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;

  try {
    const preset = createSmartInferenceRoutePreset();
    const failingGraph = {
      ...preset,
      id: "wf-unconfigured-test",
      nodes: preset.nodes.map((n) => {
        if (n.id === "node-model-a" || n.id === "node-model-b") {
          return {
            ...n,
            data: {
              ...n.data,
              config: {
                ...(n.data.config as unknown as Record<string, unknown>),
                providerId: "openai" as const,
                modelId: "gpt-4.1-mini",
              },
            },
          };
        }
        return n;
      }),
    };

    const record = await executeWorkflow(failingGraph as typeof preset);
    assert.equal(record.status, "failed");
    assert.equal(record.finalOutput, null);
    assert.equal(record.nodeResults["node-model-a"]?.status, "failed");
    assert.match(record.nodeResults["node-model-a"]?.error ?? "", /not configured/i);
    assert.equal(record.nodeResults["node-compare"]?.status, "failed");
    assert.ok(listExecutions("wf-unconfigured-test").length >= 1);
  } finally {
    if (previousOpenAiKey !== undefined) {
      process.env.OPENAI_API_KEY = previousOpenAiKey;
    }
  }
});

test("MCP workflow tool facade exposes tool specs and validates graphs", async () => {
  assert.ok(PACTLINE_MCP_WORKFLOW_TOOLS.some((t) => t.name === "pactline_run_workflow"));
  const validation = (await invokePactlineMcpTool("pactline_validate_workflow", {
    workflow: createSmartInferenceRoutePreset(),
  })) as { valid: boolean };
  assert.equal(validation.valid, true);
});
