"use client";

import Link from "next/link";
import { useMemo, useState, type DragEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  GitCompare,
  GitFork,
  MessageSquareText,
  Plug,
  Plus,
  RotateCcw,
  Search,
  TerminalSquare,
  Trash2,
} from "lucide-react";
import { SMART_INFERENCE_ROUTE_ID } from "@/lib/workflow/presets";
import type { WorkflowDefinition, WorkflowNodeType } from "@/lib/workflow/types";

type ToolCategory = "all" | "flow" | "models" | "mcp";

interface LibraryEntry {
  type: WorkflowNodeType;
  title: string;
  subtitle: string;
  category: Exclude<ToolCategory, "all">;
  tone: "purple" | "accent" | "cyan";
}

const NODE_LIBRARY: LibraryEntry[] = [
  {
    type: "input",
    title: "Prompt Input",
    subtitle: "Prompt & vars",
    category: "flow",
    tone: "accent",
  },
  {
    type: "model",
    title: "AI Model",
    subtitle: "Provider call",
    category: "models",
    tone: "purple",
  },
  {
    type: "compare",
    title: "Compare",
    subtitle: "Parallel merge",
    category: "models",
    tone: "purple",
  },
  {
    type: "router",
    title: "Policy Router",
    subtitle: "Latency / cost",
    category: "flow",
    tone: "accent",
  },
  {
    type: "mcp_tool",
    title: "MCP Tool",
    subtitle: "External tool",
    category: "mcp",
    tone: "cyan",
  },
  {
    type: "output",
    title: "Final Output",
    subtitle: "Format result",
    category: "flow",
    tone: "accent",
  },
];

function LibraryIcon({ type }: { type: WorkflowNodeType }) {
  switch (type) {
    case "input":
      return <MessageSquareText size={18} strokeWidth={1.75} />;
    case "model":
      return <Cpu size={18} strokeWidth={1.75} />;
    case "compare":
      return <GitCompare size={18} strokeWidth={1.75} />;
    case "router":
      return <GitFork size={18} strokeWidth={1.75} />;
    case "mcp_tool":
      return <Plug size={18} strokeWidth={1.75} />;
    case "output":
      return <TerminalSquare size={18} strokeWidth={1.75} />;
  }
}

interface NodeLibraryProps {
  collapsed: boolean;
  mobileHidden?: boolean;
  onToggleCollapse: () => void;
  onAddNode: (type: WorkflowNodeType) => void;
  workflows: WorkflowDefinition[];
  activeWorkflowId: string;
  onSelectWorkflow: (workflow: WorkflowDefinition) => void;
  onCreateWorkflow: () => void;
  onDeleteOrResetWorkflow: (id: string) => void;
}

export function NodeLibrary({
  collapsed,
  mobileHidden,
  onToggleCollapse,
  onAddNode,
  workflows,
  activeWorkflowId,
  onSelectWorkflow,
  onCreateWorkflow,
  onDeleteOrResetWorkflow,
}: NodeLibraryProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ToolCategory>("all");

  const filteredNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NODE_LIBRARY.filter((item) => {
      if (category !== "all" && item.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  function handleDragStart(event: DragEvent<HTMLButtonElement>, type: WorkflowNodeType) {
    event.dataTransfer.setData("application/pactline-node-type", type);
    event.dataTransfer.effectAllowed = "move";
  }

  if (collapsed && !mobileHidden) {
    return (
      <aside className="pw-left-sidebar collapsed" aria-label="Tools collapsed">
        <div className="pw-sidebar-head" style={{ justifyContent: "center", padding: 0 }}>
          <button
            type="button"
            className="pw-icon-btn"
            onClick={onToggleCollapse}
            title="Expand tools"
            aria-label="Expand tools"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      className={`pw-left-sidebar ${mobileHidden ? "pw-mobile-hidden" : ""}`}
      aria-label="Tools library"
    >
      <div className="pw-sidebar-head">
        <span>Tools</span>
        <button
          type="button"
          className="pw-icon-btn pw-hide-mobile"
          onClick={onToggleCollapse}
          title="Collapse tools"
          aria-label="Collapse tools"
        >
          <ChevronLeft size={15} />
        </button>
      </div>

      <div className="pw-search-wrap">
        <Search size={13} className="pw-search-icon" />
        <input
          type="search"
          className="pw-search-input"
          placeholder="Search nodes..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search node types"
        />
      </div>

      <div className="pw-filter-tabs" role="tablist" aria-label="Tool categories">
        {(
          [
            ["all", "All"],
            ["flow", "Flow"],
            ["models", "AI Models"],
            ["mcp", "MCP"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={category === key}
            className={`pw-filter-tab ${category === key ? "active" : ""}`}
            onClick={() => setCategory(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="pw-sidebar-scroll">
        <div>
          <div className="pw-group-title">Click or drag to canvas</div>
          <div className="pw-tools-grid">
            {filteredNodes.map((entry) => (
              <button
                key={entry.type}
                type="button"
                className="pw-tool-tile"
                draggable
                onDragStart={(e) => handleDragStart(e, entry.type)}
                onClick={() => onAddNode(entry.type)}
                title={`Add ${entry.title} node`}
              >
                <span className={`pw-tool-icon-box ${entry.tone}`}>
                  <LibraryIcon type={entry.type} />
                </span>
                <span className="pw-tool-tile-label">{entry.title}</span>
                <span className="pw-tool-tile-sub">{entry.subtitle}</span>
              </button>
            ))}
          </div>
          {filteredNodes.length === 0 ? (
            <div style={{ fontSize: 12, color: "var(--pw-text-dim)", padding: "10px 2px" }}>
              No matching tools.
            </div>
          ) : null}
        </div>

        <div className="pw-divider" />

        <div>
          <div
            className="pw-group-title"
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
          >
            <span>Workflows ({workflows.length})</span>
            <button
              type="button"
              className="pw-icon-btn"
              onClick={onCreateWorkflow}
              title="Create blank workflow"
              aria-label="Create blank workflow"
              style={{ width: 22, height: 22 }}
            >
              <Plus size={13} />
            </button>
          </div>
          <div className="pw-wf-list">
            {workflows.map((wf) => {
              const isPreset = wf.id === SMART_INFERENCE_ROUTE_ID;
              const isActive = wf.id === activeWorkflowId;
              return (
                <div
                  key={wf.id}
                  style={{ display: "flex", alignItems: "center", gap: 4 }}
                >
                  <button
                    type="button"
                    className={`pw-wf-item ${isActive ? "active" : ""}`}
                    onClick={() => onSelectWorkflow(wf)}
                  >
                    <span
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {wf.name}
                    </span>
                    <span className="pw-mono" style={{ fontSize: 10, opacity: 0.75 }}>
                      {wf.nodes.length}n
                    </span>
                  </button>
                  <button
                    type="button"
                    className="pw-icon-btn"
                    onClick={() => onDeleteOrResetWorkflow(wf.id)}
                    title={isPreset ? "Reset preset workflow" : "Delete workflow"}
                    aria-label={isPreset ? "Reset preset workflow" : "Delete workflow"}
                  >
                    {isPreset ? <RotateCcw size={12} /> : <Trash2 size={12} />}
                  </button>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 10 }}>
            <Link
              href="/app/workspace/new"
              className="pw-btn"
              style={{ width: "100%", height: 30, fontSize: 11.5 }}
            >
              <Plus size={12} />
              New from template
            </Link>
          </div>
        </div>
      </div>
    </aside>
  );
}
