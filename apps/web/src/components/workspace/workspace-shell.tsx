"use client";

import "@xyflow/react/dist/style.css";
import "./workspace.css";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  EdgeChangeset,
  MiniMap,
  NodeChangeset,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type EdgeTypes,
  type NodeTypes,
} from "@xyflow/react";
import {
  ArrowLeft,
  Loader2,
  Maximize2,
  Play,
  Save,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { PROVIDERS } from "@/lib/catalog";
import {
  createDefaultNodeConfig,
  createSmartInferenceRoutePreset,
  defaultNodeLabel,
} from "@/lib/workflow/presets";
import type {
  ExecutionLogEntry,
  ModelNodeConfig,
  NodeExecutionResult,
  NodeExecutionStatus,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowExecutionEvent,
  WorkflowExecutionRecord,
  WorkflowNode,
  WorkflowNodeType,
} from "@/lib/workflow/types";
import {
  isConnectionCompatible,
  validateWorkflowGraph,
} from "@/lib/workflow/validator";
import { ExecutionConsole } from "./execution-console";
import { PactlineEdge, type PactlineEdgeType } from "./execution-edge";
import { NodeInspector, type ProviderOption } from "./node-inspector";
import { NodeLibrary } from "./node-library";
import { PactlineFlowNode, type PactlineNode } from "./workflow-node";

const nodeTypes: NodeTypes = {
  pactline: PactlineFlowNode,
};

const edgeTypes: EdgeTypes = {
  pactline: PactlineEdge,
};

type MobilePanel = "canvas" | "tools" | "inspector" | "console";

const INITIAL_PROVIDER_OPTIONS: ProviderOption[] = PROVIDERS.map((p) => ({
  id: p.id,
  name: p.name,
  models: p.models,
  probe: {
    providerId: p.id,
    configured: p.keyless,
    measured: false,
    status: "unconfigured",
    latencyMs: null,
    checkedAt: null,
    error: null,
  },
}));

function toReactFlowNodes(
  workflowNodes: WorkflowNode[],
  statuses: Record<string, NodeExecutionStatus>,
  results: Record<string, NodeExecutionResult>,
  providers: ProviderOption[],
  selectedNodeId: string | null,
): PactlineNode[] {
  return workflowNodes.map((n) => {
    let providerConfigured = true;
    if (n.type === "model") {
      const cfg = n.data.config as ModelNodeConfig;
      const prov = providers.find((p) => p.id === cfg.providerId);
      providerConfigured = prov ? prov.probe.configured : true;
    }
    return {
      id: n.id,
      type: "pactline",
      position: n.position,
      selected: n.id === selectedNodeId,
      data: {
        nodeType: n.type,
        label: n.data.label,
        config: n.data.config,
        status: statuses[n.id] ?? "idle",
        result: results[n.id],
        providerConfigured,
      },
    };
  });
}

function toReactFlowEdges(
  workflowEdges: WorkflowEdge[],
  statuses: Record<string, NodeExecutionStatus>,
): PactlineEdgeType[] {
  return workflowEdges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? "out",
    targetHandle: e.targetHandle ?? "in",
    type: "pactline",
    data: {
      sourceStatus: statuses[e.source] ?? "idle",
      targetStatus: statuses[e.target] ?? "idle",
    },
  }));
}

interface WorkspaceShellProps {
  initialWorkflow?: WorkflowDefinition;
  initialWorkflows?: WorkflowDefinition[];
}

function WorkspaceInner({ initialWorkflow, initialWorkflows }: WorkspaceShellProps) {
  const reactFlow = useReactFlow();
  const router = useRouter();
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>(() =>
    initialWorkflows && initialWorkflows.length > 0
      ? initialWorkflows
      : [initialWorkflow ?? createSmartInferenceRoutePreset()],
  );
  const [workflow, setWorkflow] = useState<WorkflowDefinition>(
    () => initialWorkflow ?? createSmartInferenceRoutePreset(),
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [providers, setProviders] = useState<ProviderOption[]>(INITIAL_PROVIDER_OPTIONS);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [zoomPct, setZoomPct] = useState(100);

  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [consoleCollapsed, setConsoleCollapsed] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("canvas");

  const [running, setRunning] = useState(false);
  const [nodeStatuses, setNodeStatuses] = useState<Record<string, NodeExecutionStatus>>({});
  const [nodeResults, setNodeResults] = useState<Record<string, NodeExecutionResult>>({});
  const [logs, setLogs] = useState<ExecutionLogEntry[]>([]);
  const [execution, setExecution] = useState<WorkflowExecutionRecord | null>(null);
  const [history, setHistory] = useState<WorkflowExecutionRecord[]>([]);

  const validation = useMemo(
    () => validateWorkflowGraph(workflow, { checkProviderKeys: false }),
    [workflow],
  );

  const rfNodes = useMemo(
    () =>
      toReactFlowNodes(
        workflow.nodes,
        nodeStatuses,
        nodeResults,
        providers,
        selectedNodeId,
      ),
    [workflow.nodes, nodeStatuses, nodeResults, providers, selectedNodeId],
  );

  const rfEdges = useMemo(
    () => toReactFlowEdges(workflow.edges, nodeStatuses),
    [workflow.edges, nodeStatuses],
  );

  const selectedNode = useMemo(
    () => workflow.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [workflow.nodes, selectedNodeId],
  );

  useEffect(() => {
    let cancelled = false;

    fetch("/api/providers")
      .then((res) => res.json())
      .then((data: { providers?: ProviderOption[] }) => {
        if (!cancelled && Array.isArray(data.providers)) {
          setProviders(data.providers);
        }
      })
      .catch(() => {
        // Preserve initial catalog state cleanly.
      });

    fetch("/api/workflows")
      .then((res) => res.json())
      .then((data: { workflows?: WorkflowDefinition[] }) => {
        if (!cancelled && Array.isArray(data.workflows) && data.workflows.length > 0) {
          setWorkflows(data.workflows);
          if (!initialWorkflow) {
            setWorkflow(data.workflows[0]!);
          }
        }
      })
      .catch(() => {
        // Keep initial workflows.
      });

    return () => {
      cancelled = true;
    };
  }, [initialWorkflow]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/executions?workflowId=${encodeURIComponent(workflow.id)}`)
      .then((res) => res.json())
      .then((data: { executions?: WorkflowExecutionRecord[] }) => {
        if (!cancelled && Array.isArray(data.executions)) {
          setHistory(data.executions);
        }
      })
      .catch(() => {
        // Ignore history fetch errors cleanly.
      });
    return () => {
      cancelled = true;
    };
  }, [workflow.id]);

  useEffect(() => {
    const t = setTimeout(() => {
      reactFlow.fitView({ padding: 0.16, duration: 220 });
    }, 50);
    return () => clearTimeout(t);
  }, [workflow.id, reactFlow, mobilePanel]);

  const mutateWorkflow = useCallback(
    (updater: (prev: WorkflowDefinition) => WorkflowDefinition) => {
      setWorkflow((prev) => updater(prev));
      setDirty(true);
      setSaveNotice(null);
    },
    [],
  );

  const onNodesChange = useCallback(
    (changeset: NodeChangeset<PactlineNode>) => {
      const list = changeset.toArray();
      for (const ch of list) {
        if (ch.type === "select" && ch.selected) {
          setSelectedNodeId(ch.id);
        }
      }

      const structural = list.some((c) => c.type !== "select");
      if (!structural) return;

      setWorkflow((prev) => {
        const nextRf = changeset.applyTo(
          toReactFlowNodes(prev.nodes, {}, {}, providers, selectedNodeId),
        );
        const existingMap = new Map(prev.nodes.map((n) => [n.id, n]));
        const nextNodes: WorkflowNode[] = nextRf
          .map((rfn) => {
            const orig = existingMap.get(rfn.id);
            if (!orig) return null;
            return { ...orig, position: rfn.position };
          })
          .filter((n): n is WorkflowNode => n !== null);

        const remainingIds = new Set(nextNodes.map((n) => n.id));
        const nextEdges = prev.edges.filter(
          (e) => remainingIds.has(e.source) && remainingIds.has(e.target),
        );

        return { ...prev, nodes: nextNodes, edges: nextEdges };
      });
      setDirty(true);
      setSaveNotice(null);
    },
    [providers, selectedNodeId],
  );

  const onEdgesChange = useCallback((changeset: EdgeChangeset<PactlineEdgeType>) => {
    const list = changeset.toArray();
    const structural = list.some((c) => c.type !== "select");
    if (!structural) return;

    setWorkflow((prev) => {
      const nextRfEdges = changeset.applyTo(toReactFlowEdges(prev.edges, {}));
      const nextEdges: WorkflowEdge[] = nextRfEdges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle,
        targetHandle: e.targetHandle,
      }));
      return { ...prev, edges: nextEdges };
    });
    setDirty(true);
    setSaveNotice(null);
  }, []);

  const isValidConnection = useCallback(
    (connection: Connection | PactlineEdgeType) => {
      if (!connection.source || !connection.target) return false;
      if (connection.source === connection.target) return false;
      const src = workflow.nodes.find((n) => n.id === connection.source);
      const dst = workflow.nodes.find((n) => n.id === connection.target);
      if (!src || !dst) return false;
      if (!isConnectionCompatible(src.type, dst.type)) return false;
      const alreadyExists = workflow.edges.some(
        (e) => e.source === connection.source && e.target === connection.target,
      );
      return !alreadyExists;
    },
    [workflow.nodes, workflow.edges],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!isValidConnection(connection)) return;
      mutateWorkflow((prev) => {
        const nextRf = addEdge(
          {
            ...connection,
            id: `edge-${connection.source}-${connection.target}-${Date.now().toString(36)}`,
            type: "pactline",
          },
          toReactFlowEdges(prev.edges, {}),
        );
        return {
          ...prev,
          edges: nextRf.map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            sourceHandle: e.sourceHandle,
            targetHandle: e.targetHandle,
          })),
        };
      });
    },
    [isValidConnection, mutateWorkflow],
  );

  const addNodeAt = useCallback(
    (type: WorkflowNodeType, explicitPosition?: { x: number; y: number }) => {
      const id = `node-${type}-${Math.random().toString(36).slice(2, 7)}`;

      let position = explicitPosition;
      if (!position && canvasWrapRef.current) {
        const rect = canvasWrapRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const offset = (workflow.nodes.length % 5) * 28;
          position = reactFlow.screenToFlowPosition({
            x: rect.left + rect.width / 2 - 80 + offset,
            y: rect.top + rect.height / 2 - 50 + offset,
          });
        }
      }
      if (!position) {
        position = {
          x: 220 + (workflow.nodes.length % 4) * 70,
          y: 120 + (workflow.nodes.length % 4) * 55,
        };
      }

      const label = defaultNodeLabel(type);
      const nextNode: WorkflowNode = {
        id,
        type,
        position,
        data: {
          label,
          config: createDefaultNodeConfig(type),
        },
      };

      mutateWorkflow((prev) => ({
        ...prev,
        nodes: [...prev.nodes, nextNode],
      }));
      setSelectedNodeId(id);
      setRightCollapsed(false);
      setMobilePanel("canvas");
      setSaveNotice(`Added ${label}`);
      setTimeout(() => setSaveNotice(null), 1800);
    },
    [mutateWorkflow, reactFlow, workflow.nodes.length],
  );

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const type = event.dataTransfer.getData("application/pactline-node-type") as WorkflowNodeType;
    if (!type) return;
    const position = reactFlow.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    addNodeAt(type, position);
  }

  function handleDuplicateNode(nodeId: string) {
    const target = workflow.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const id = `node-${target.type}-${Math.random().toString(36).slice(2, 7)}`;
    const copy: WorkflowNode = {
      ...target,
      id,
      position: { x: target.position.x + 40, y: target.position.y + 44 },
      data: {
        label: `${target.data.label} Copy`,
        config: JSON.parse(JSON.stringify(target.data.config)),
      },
    };
    mutateWorkflow((prev) => ({
      ...prev,
      nodes: [...prev.nodes, copy],
    }));
    setSelectedNodeId(id);
  }

  function handleDeleteNode(nodeId: string) {
    mutateWorkflow((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => n.id !== nodeId),
      edges: prev.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
    }));
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
    }
  }

  function handleUpdateNodeLabel(nodeId: string, label: string) {
    mutateWorkflow((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, label } } : n,
      ),
    }));
  }

  function handleUpdateNodeConfig(
    nodeId: string,
    config: WorkflowNode["data"]["config"],
  ) {
    mutateWorkflow((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, config } } : n,
      ),
    }));
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setSaveNotice(null);
    try {
      const response = await fetch("/api/workflows", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(workflow),
      });
      const body = (await response.json()) as {
        workflow?: WorkflowDefinition;
        error?: string;
      };
      if (!response.ok || !body.workflow) {
        throw new Error(body.error ?? "Failed to save workflow");
      }
      const saved = body.workflow;
      setWorkflow(saved);
      setWorkflows((prev) => {
        const idx = prev.findIndex((w) => w.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
      setDirty(false);
      setSaveNotice("Saved");
      setTimeout(() => setSaveNotice(null), 2000);
    } catch (cause) {
      setSaveNotice(cause instanceof Error ? cause.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  function handleSelectWorkflow(next: WorkflowDefinition) {
    setWorkflow(next);
    setDirty(false);
    setSelectedNodeId(null);
    setNodeStatuses({});
    setNodeResults({});
    setLogs([]);
    setExecution(null);
    setMobilePanel("canvas");
    router.push(`/app/workspace/${encodeURIComponent(next.id)}`);
  }

  async function handleCreateWorkflow() {
    const now = new Date().toISOString();
    const id = `wf-${Math.random().toString(36).slice(2, 8)}`;
    const blank: WorkflowDefinition = {
      id,
      name: "Custom Inference Flow",
      description: "Custom inference orchestration graph.",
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
          id: "node-output-1",
          type: "output",
          position: { x: 720, y: 180 },
          data: {
            label: "Final Output",
            config: createDefaultNodeConfig("output"),
          },
        },
      ],
      edges: [
        { id: "e-1", source: "node-input-1", target: "node-model-1" },
        { id: "e-2", source: "node-model-1", target: "node-output-1" },
      ],
    };

    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(blank),
      });
      if (res.ok) {
        const body = (await res.json()) as { workflow?: WorkflowDefinition };
        if (body.workflow) {
          handleSelectWorkflow(body.workflow);
          return;
        }
      }
    } catch {
      // Fall back to local selection.
    }
    handleSelectWorkflow(blank);
  }

  async function handleDeleteOrResetWorkflow(id: string) {
    try {
      const res = await fetch(`/api/workflows/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as {
        deleted?: boolean;
        reset?: boolean;
        workflow?: WorkflowDefinition;
      };
      if (data.reset && data.workflow) {
        setWorkflows((prev) =>
          prev.map((w) => (w.id === id ? data.workflow! : w)),
        );
        if (workflow.id === id) {
          handleSelectWorkflow(data.workflow);
        }
      } else if (data.deleted) {
        setWorkflows((prev) => {
          const remaining = prev.filter((w) => w.id !== id);
          if (workflow.id === id && remaining[0]) {
            handleSelectWorkflow(remaining[0]);
          }
          return remaining;
        });
      }
    } catch {
      // Ignore deletion errors cleanly.
    }
  }

  async function handleRunWorkflow() {
    if (running || !validation.valid) return;
    setRunning(true);
    setConsoleCollapsed(false);
    setLogs([]);
    setExecution(null);

    const initialStatuses: Record<string, NodeExecutionStatus> = {};
    for (const n of workflow.nodes) {
      initialStatuses[n.id] = "queued";
    }
    setNodeStatuses(initialStatuses);
    setNodeResults({});

    try {
      const response = await fetch("/api/workflows/execute", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "text/event-stream",
        },
        body: JSON.stringify({ workflow, stream: true }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Execution request failed with HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const line = frame
            .split("\n")
            .find((l) => l.startsWith("data: "));
          if (!line) continue;

          const event = JSON.parse(line.slice(6)) as WorkflowExecutionEvent;
          if (event.type === "node:status") {
            setNodeStatuses((prev) => ({ ...prev, [event.nodeId]: event.status }));
            if (event.result) {
              setNodeResults((prev) => ({
                ...prev,
                [event.nodeId]: event.result!,
              }));
            }
          } else if (event.type === "log") {
            setLogs((prev) => [...prev, event.entry]);
          } else if (event.type === "execution:complete") {
            setExecution(event.record);
            setHistory((prev) => [event.record, ...prev].slice(0, 20));
          }
        }
      }
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : String(cause);
      setLogs((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          timestamp: new Date().toISOString(),
          level: "error",
          message: msg,
        },
      ]);
    } finally {
      setRunning(false);
    }
  }

  function handleLoadExecution(record: WorkflowExecutionRecord) {
    setExecution(record);
    setLogs(record.logs);
    setNodeResults(record.nodeResults);
    const nextStatuses: Record<string, NodeExecutionStatus> = {};
    for (const [id, res] of Object.entries(record.nodeResults)) {
      nextStatuses[id] = res.status;
    }
    setNodeStatuses(nextStatuses);
    setConsoleCollapsed(false);
    setMobilePanel("console");
  }

  function handleFocusNode(nodeId: string) {
    const node = workflow.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    setSelectedNodeId(nodeId);
    setMobilePanel("canvas");
    reactFlow.setCenter(node.position.x + 88, node.position.y + 64, {
      zoom: 1,
      duration: 240,
    });
  }

  const execBadgeClass = running
    ? "running"
    : execution?.status ?? "";
  const execBadgeText = running
    ? "Running"
    : execution
      ? execution.status === "completed"
        ? "Completed"
        : execution.status === "partial"
          ? "Partial"
          : "Failed"
      : "Idle";

  return (
    <div className="pw-root">
      <div className="pw-toolbar">
        <div className="pw-pill-bar">
          <div className="pw-toolbar-left">
            <Link href="/app/workspace" className="pw-back-link" title="All workflows">
              <ArrowLeft size={13} />
              <span>Workflows</span>
            </Link>
            <input
              type="text"
              className="pw-wf-name-input"
              value={workflow.name}
              onChange={(e) =>
                mutateWorkflow((prev) => ({ ...prev, name: e.target.value }))
              }
              aria-label="Workflow name"
            />
            {dirty ? <span className="pw-dirty-mark">unsaved</span> : null}
            {saveNotice ? (
              <span className="pw-mono" style={{ fontSize: 11, color: "var(--pw-ok)" }}>
                {saveNotice}
              </span>
            ) : null}
          </div>

          <div className="pw-toolbar-right">
            <span className={`pw-status-chip ${execBadgeClass}`}>
              {running ? <Loader2 size={11} className="pw-spinner" /> : null}
              {execBadgeText}
            </span>

            <span
              className={`pw-status-chip pw-hide-mobile ${validation.valid ? "" : "invalid"}`}
            >
              {validation.valid
                ? `${workflow.nodes.length} nodes · ${workflow.edges.length} edges`
                : `${validation.issues.filter((i) => i.severity === "error").length} error(s)`}
            </span>

            <div className="pw-zoom-group">
              <button
                type="button"
                className="pw-icon-btn"
                onClick={() => reactFlow.zoomOut({ duration: 150 })}
                title="Zoom out"
                aria-label="Zoom out"
              >
                <ZoomOut size={13} />
              </button>
              <span className="pw-zoom-readout">{zoomPct}%</span>
              <button
                type="button"
                className="pw-icon-btn"
                onClick={() => reactFlow.zoomIn({ duration: 150 })}
                title="Zoom in"
                aria-label="Zoom in"
              >
                <ZoomIn size={13} />
              </button>
              <button
                type="button"
                className="pw-icon-btn"
                onClick={() => reactFlow.fitView({ padding: 0.16, duration: 200 })}
                title="Fit workflow to view"
                aria-label="Fit workflow to view"
                style={{ borderLeft: "1px solid var(--pw-border)" }}
              >
                <Maximize2 size={12} />
              </button>
            </div>

            <button
              type="button"
              className="pw-btn"
              onClick={handleRunWorkflow}
              disabled={running || !validation.valid}
            >
              {running ? <Loader2 size={13} className="pw-spinner" /> : <Play size={13} />}
              {running ? "Running…" : "Test Run"}
            </button>

            <button
              type="button"
              className="pw-btn primary"
              onClick={handleSave}
              disabled={saving}
            >
              <Save size={13} />
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile View Switcher (< 1024px) */}
      <div className="pw-mobile-switcher" role="tablist" aria-label="Workspace panels">
        {(
          [
            ["canvas", "Canvas"],
            ["tools", "Tools"],
            ["inspector", selectedNode ? "Inspector (1)" : "Inspector"],
            ["console", `Console (${logs.length})`],
          ] as const
        ).map(([panel, label]) => (
          <button
            key={panel}
            type="button"
            role="tab"
            aria-selected={mobilePanel === panel}
            className={`pw-mobile-tab ${mobilePanel === panel ? "active" : ""}`}
            onClick={() => setMobilePanel(panel)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="pw-main">
        <NodeLibrary
          collapsed={leftCollapsed}
          mobileHidden={mobilePanel !== "tools"}
          onToggleCollapse={() => setLeftCollapsed((v) => !v)}
          onAddNode={(type) => addNodeAt(type)}
          workflows={workflows}
          activeWorkflowId={workflow.id}
          onSelectWorkflow={handleSelectWorkflow}
          onCreateWorkflow={handleCreateWorkflow}
          onDeleteOrResetWorkflow={handleDeleteOrResetWorkflow}
        />

        <div
          className={`pw-center-col ${
            mobilePanel !== "canvas" && mobilePanel !== "console" ? "pw-mobile-hidden" : ""
          }`}
        >
          <div
            ref={canvasWrapRef}
            className={`pw-canvas-wrap ${mobilePanel !== "canvas" ? "pw-mobile-hidden" : ""}`}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            <ReactFlow
              nodes={rfNodes}
              edges={rfEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              isValidConnection={isValidConnection}
              onNodeClick={(_event, node) => {
                setSelectedNodeId(node.id);
                setRightCollapsed(false);
              }}
              onPaneClick={() => setSelectedNodeId(null)}
              onMoveEnd={(_event, viewport) =>
                setZoomPct(Math.round(viewport.zoom * 100))
              }
              fitView
              fitViewOptions={{ padding: 0.16 }}
              deleteKeyCode={["Backspace", "Delete"]}
              proOptions={{ hideAttribution: true }}
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={22}
                size={1.4}
                color="#cfc9b8"
              />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(node) => {
                  const t = (node.data as { nodeType?: WorkflowNodeType })?.nodeType;
                  return t === "model" || t === "compare" ? "#5b21b6" : "#1f5c45";
                }}
                maskColor="rgba(244, 242, 236, 0.72)"
              />
            </ReactFlow>
          </div>

          <ExecutionConsole
            collapsed={consoleCollapsed}
            mobileHidden={mobilePanel !== "console"}
            mobileFullscreen={mobilePanel === "console"}
            onToggleCollapse={() => setConsoleCollapsed((v) => !v)}
            logs={logs}
            execution={execution}
            workflow={workflow}
          />
        </div>

        <NodeInspector
          collapsed={rightCollapsed}
          mobileHidden={mobilePanel !== "inspector"}
          onToggleCollapse={() => setRightCollapsed((v) => !v)}
          selectedNode={selectedNode}
          allNodes={workflow.nodes}
          providers={providers}
          validation={validation}
          nodeResult={selectedNode ? nodeResults[selectedNode.id] : undefined}
          execution={execution}
          history={history}
          workflowId={workflow.id}
          running={running}
          onRunWorkflow={handleRunWorkflow}
          onUpdateNodeLabel={handleUpdateNodeLabel}
          onUpdateNodeConfig={handleUpdateNodeConfig}
          onDuplicateNode={handleDuplicateNode}
          onDeleteNode={handleDeleteNode}
          onFocusNode={handleFocusNode}
          onLoadExecution={handleLoadExecution}
        />
      </div>
    </div>
  );
}

export function WorkspaceShell({ initialWorkflow, initialWorkflows }: WorkspaceShellProps) {
  return (
    <ReactFlowProvider>
      <WorkspaceInner
        initialWorkflow={initialWorkflow}
        initialWorkflows={initialWorkflows}
      />
    </ReactFlowProvider>
  );
}
