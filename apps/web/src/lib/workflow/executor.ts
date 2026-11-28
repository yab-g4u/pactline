import crypto from "node:crypto";
import { executeInference } from "../inference-service";
import { saveExecution } from "./store";
import type {
  CompareNodeConfig,
  ExecutionLogEntry,
  FinalWorkflowOutput,
  InputNodeConfig,
  McpToolNodeConfig,
  ModelCandidateResult,
  ModelNodeConfig,
  NodeExecutionResult,
  OutputNodeConfig,
  RouterNodeConfig,
  RouterPolicy,
  WorkflowDefinition,
  WorkflowExecutionEvent,
  WorkflowExecutionRecord,
  WorkflowNode,
} from "./types";
import { validateWorkflowGraph } from "./validator";

export interface ExecuteWorkflowOptions {
  onEvent?: (event: WorkflowExecutionEvent) => void;
  persist?: boolean;
}

interface ComparePayload {
  candidates: ModelCandidateResult[];
  succeededCount: number;
  failedCount: number;
  fastestNodeId?: string;
  cheapestNodeId?: string;
}

interface RouterPayload {
  selected: ModelCandidateResult;
  policy: RouterPolicy;
  reasoning: string;
  candidates: ModelCandidateResult[];
}

function interpolatePrompt(
  template: string,
  variables: Array<{ key: string; value: string }>,
): string {
  let resolved = template;
  for (const entry of variables) {
    const key = entry.key.trim();
    if (!key) continue;
    resolved = resolved.replaceAll(`{{${key}}}`, entry.value);
  }
  return resolved;
}

function pickRouterWinner(
  succeeded: ModelCandidateResult[],
  policy: RouterPolicy,
  manualNodeId: string,
): { winner: ModelCandidateResult; reasoning: string } {
  if (policy === "manual") {
    const manual = succeeded.find((item) => item.nodeId === manualNodeId);
    if (!manual) {
      throw new Error(
        `Manual policy target "${manualNodeId || "unset"}" did not produce a successful completion.`,
      );
    }
    return {
      winner: manual,
      reasoning: `Manually selected ${manual.providerName} (${manual.modelId}) · ${manual.latencyMs} ms`,
    };
  }

  if (policy === "lowest_cost") {
    const sorted = [...succeeded].sort((a, b) => {
      const costDiff = (a.costUsd ?? 0) - (b.costUsd ?? 0);
      if (Math.abs(costDiff) > 1e-12) return costDiff;
      return a.latencyMs - b.latencyMs;
    });
    const winner = sorted[0]!;
    return {
      winner,
      reasoning: `Lowest catalog cost ($${(winner.costUsd ?? 0).toFixed(6)}) via ${winner.providerName} · ${winner.latencyMs} ms`,
    };
  }

  if (policy === "highest_tokens_per_sec") {
    const tps = (c: ModelCandidateResult) => {
      const tokens = c.usage?.completionTokens || c.usage?.totalTokens || 0;
      return tokens / Math.max(c.latencyMs / 1000, 0.001);
    };
    const sorted = [...succeeded].sort((a, b) => tps(b) - tps(a));
    const winner = sorted[0]!;
    return {
      winner,
      reasoning: `Highest throughput (${tps(winner).toFixed(1)} tok/s) via ${winner.providerName} · ${winner.latencyMs} ms`,
    };
  }

  // Default: lowest_latency
  const sorted = [...succeeded].sort((a, b) => a.latencyMs - b.latencyMs);
  const winner = sorted[0]!;
  return {
    winner,
    reasoning: `Lowest measured latency (${winner.latencyMs} ms) via ${winner.providerName} (${winner.modelId})`,
  };
}

export async function executeWorkflow(
  workflow: WorkflowDefinition,
  options: ExecuteWorkflowOptions = {},
): Promise<WorkflowExecutionRecord> {
  const executionId = `exec_${crypto.randomUUID().slice(0, 12)}`;
  const startedAt = new Date().toISOString();
  const startedPerf = performance.now();
  const logs: ExecutionLogEntry[] = [];
  const nodeResults: Record<string, NodeExecutionResult> = {};

  function emit(event: WorkflowExecutionEvent): void {
    options.onEvent?.(event);
  }

  function log(
    level: ExecutionLogEntry["level"],
    message: string,
    node?: WorkflowNode,
    meta?: Record<string, unknown>,
  ): void {
    const entry: ExecutionLogEntry = {
      id: `log_${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      level,
      nodeId: node?.id,
      nodeLabel: node?.data.label,
      message,
      meta,
    };
    logs.push(entry);
    emit({ type: "log", entry });
  }

  const validation = validateWorkflowGraph(workflow, { checkProviderKeys: true });
  if (!validation.valid) {
    const errorMsg = validation.issues
      .filter((i) => i.severity === "error")
      .map((i) => i.message)
      .join(" ");
    log("error", `Validation failed: ${errorMsg}`);
    const failedRecord: WorkflowExecutionRecord = {
      id: executionId,
      workflowId: workflow.id,
      workflowName: workflow.name,
      status: "failed",
      startedAt,
      completedAt: new Date().toISOString(),
      totalDurationMs: Math.round(performance.now() - startedPerf),
      totalTokens: 0,
      totalCostUsd: 0,
      nodeResults,
      logs,
      finalOutput: null,
    };
    if (options.persist !== false) {
      saveExecution(failedRecord);
    }
    emit({ type: "execution:complete", record: failedRecord });
    return failedRecord;
  }

  const nodeMap = new Map(workflow.nodes.map((node) => [node.id, node]));
  const parentsMap = new Map<string, string[]>();
  for (const node of workflow.nodes) {
    parentsMap.set(node.id, []);
  }
  for (const edge of workflow.edges) {
    parentsMap.get(edge.target)?.push(edge.source);
  }

  // Initialize queued states
  for (const node of workflow.nodes) {
    nodeResults[node.id] = {
      nodeId: node.id,
      nodeType: node.type,
      label: node.data.label,
      status: "queued",
      startedAt,
      completedAt: null,
      durationMs: null,
    };
  }

  emit({
    type: "execution:start",
    executionId,
    workflowId: workflow.id,
    waves: validation.executionOrder,
  });
  log(
    "info",
    `Starting "${workflow.name}" (${workflow.nodes.length} nodes across ${validation.executionOrder.length} execution waves).`,
  );

  for (const warn of validation.issues.filter((i) => i.severity === "warning")) {
    log("warn", warn.message, warn.nodeId ? nodeMap.get(warn.nodeId) : undefined);
  }

  const candidateStore = new Map<string, ModelCandidateResult>();
  let anyModelFailed = false;
  let finalOutput: FinalWorkflowOutput | null = null;

  for (const wave of validation.executionOrder) {
    if (wave.length > 1) {
      const labels = wave.map((id) => nodeMap.get(id)?.data.label ?? id).join(", ");
      log("info", `Executing parallel wave (${wave.length} nodes): ${labels}`);
    }

    await Promise.all(
      wave.map(async (nodeId) => {
        const node = nodeMap.get(nodeId);
        if (!node) return;

        const nodeStartIso = new Date().toISOString();
        const nodeStartPerf = performance.now();
        nodeResults[nodeId] = {
          ...nodeResults[nodeId]!,
          status: "running",
          startedAt: nodeStartIso,
        };
        emit({
          type: "node:status",
          nodeId,
          status: "running",
          result: nodeResults[nodeId],
        });

        const parentIds = parentsMap.get(nodeId) ?? [];
        const parentResults = parentIds
          .map((pid) => nodeResults[pid])
          .filter((r): r is NodeExecutionResult => Boolean(r));

        const completeNode = (
          patch: Partial<NodeExecutionResult> & { status: "completed" | "failed" | "skipped" },
        ) => {
          const completedAt = new Date().toISOString();
          const durationMs = Math.round(performance.now() - nodeStartPerf);
          const finalized: NodeExecutionResult = {
            ...nodeResults[nodeId]!,
            ...patch,
            completedAt,
            durationMs,
          };
          nodeResults[nodeId] = finalized;
          emit({
            type: "node:status",
            nodeId,
            status: finalized.status,
            result: finalized,
          });
        };

        try {
          if (node.type === "input") {
            const cfg = node.data.config as InputNodeConfig;
            const resolvedPrompt = interpolatePrompt(cfg.prompt, cfg.variables ?? []);
            log("info", `Prepared prompt (${resolvedPrompt.length} chars).`, node);
            completeNode({
              status: "completed",
              output: { prompt: resolvedPrompt, variables: cfg.variables ?? [] },
            });
            return;
          }

          if (node.type === "model") {
            const cfg = node.data.config as ModelNodeConfig;
            const promptParent = parentResults.find(
              (p) => p.status === "completed" && p.output && typeof p.output === "object",
            );
            let promptText = "";
            if (promptParent && promptParent.output && typeof promptParent.output === "object") {
              const out = promptParent.output as Record<string, unknown>;
              if (typeof out.prompt === "string") {
                promptText = out.prompt;
              } else if (typeof out.text === "string") {
                promptText = out.text;
              }
            }

            if (!promptText) {
              const msg = "No completed upstream prompt available for model inference.";
              anyModelFailed = true;
              log("error", msg, node);
              completeNode({ status: "failed", error: msg });
              return;
            }

            log(
              "info",
              `Calling ${cfg.providerId}/${cfg.modelId} via Pactline gateway…`,
              node,
            );

            const outcome = await executeInference({
              providerId: cfg.providerId,
              modelId: cfg.modelId,
              prompt: promptText,
              systemPrompt: cfg.systemPrompt,
              temperature: cfg.temperature,
              maxTokens: cfg.maxTokens,
            });

            if (!outcome.ok) {
              anyModelFailed = true;
              const failCandidate: ModelCandidateResult = {
                nodeId: node.id,
                nodeLabel: node.data.label,
                providerId: cfg.providerId,
                providerName: cfg.providerId,
                modelId: cfg.modelId,
                status: "failed",
                error: outcome.error,
                latencyMs: outcome.latencyMs,
                receivedAt: new Date().toISOString(),
                evidence: "measured",
              };
              candidateStore.set(node.id, failCandidate);
              log("error", `${outcome.error} (${outcome.latencyMs} ms)`, node);
              completeNode({
                status: "failed",
                error: outcome.error,
                metrics: {
                  providerId: cfg.providerId,
                  modelId: cfg.modelId,
                  latencyMs: outcome.latencyMs,
                  evidence: "measured",
                },
              });
              return;
            }

            const candidate: ModelCandidateResult = {
              nodeId: node.id,
              nodeLabel: node.data.label,
              providerId: outcome.providerId,
              providerName: outcome.providerName,
              modelId: outcome.modelId,
              upstreamModel: outcome.upstreamModel,
              status: "completed",
              text: outcome.text,
              latencyMs: outcome.latencyMs,
              usage: outcome.usage,
              costUsd: outcome.cost.totalUsd,
              receivedAt: outcome.receivedAt,
              evidence: "measured",
            };
            candidateStore.set(node.id, candidate);
            log(
              "success",
              `${outcome.providerName} (${outcome.upstreamModel}) responded in ${outcome.latencyMs} ms · ${outcome.usage.totalTokens} tok · $${outcome.cost.totalUsd.toFixed(6)}`,
              node,
            );
            completeNode({
              status: "completed",
              output: candidate,
              metrics: {
                providerId: outcome.providerId,
                providerName: outcome.providerName,
                modelId: outcome.modelId,
                upstreamModel: outcome.upstreamModel,
                latencyMs: outcome.latencyMs,
                promptTokens: outcome.usage.promptTokens,
                completionTokens: outcome.usage.completionTokens,
                totalTokens: outcome.usage.totalTokens,
                costUsd: outcome.cost.totalUsd,
                evidence: "measured",
              },
            });
            return;
          }

          if (node.type === "compare") {
            const cfg = node.data.config as CompareNodeConfig;
            const candidates: ModelCandidateResult[] = [];

            for (const pid of parentIds) {
              const cand = candidateStore.get(pid);
              if (cand) {
                candidates.push(cand);
              } else {
                const parentOut = nodeResults[pid]?.output as
                  | { passthroughCandidate?: ModelCandidateResult }
                  | undefined;
                if (parentOut?.passthroughCandidate) {
                  candidates.push(parentOut.passthroughCandidate);
                }
              }
            }

            const succeeded = candidates.filter((c) => c.status === "completed");
            const failed = candidates.filter((c) => c.status === "failed");

            if (candidates.length === 0) {
              const msg = "Compare node received zero upstream model candidates.";
              log("error", msg, node);
              completeNode({ status: "failed", error: msg });
              return;
            }

            if (cfg.requireAllSuccess && failed.length > 0) {
              const msg = `Strict compare failed: ${failed.length} of ${candidates.length} branches failed.`;
              log("error", msg, node);
              completeNode({
                status: "failed",
                error: msg,
                output: {
                  candidates,
                  succeededCount: succeeded.length,
                  failedCount: failed.length,
                } satisfies ComparePayload,
              });
              return;
            }

            if (succeeded.length === 0) {
              const msg = `All ${failed.length} parallel model branches failed.`;
              log("error", msg, node);
              completeNode({
                status: "failed",
                error: msg,
                output: {
                  candidates,
                  succeededCount: 0,
                  failedCount: failed.length,
                } satisfies ComparePayload,
              });
              return;
            }

            const fastest = [...succeeded].sort((a, b) => a.latencyMs - b.latencyMs)[0];
            const cheapest = [...succeeded].sort(
              (a, b) => (a.costUsd ?? 0) - (b.costUsd ?? 0),
            )[0];
            const payload: ComparePayload = {
              candidates,
              succeededCount: succeeded.length,
              failedCount: failed.length,
              fastestNodeId: fastest?.nodeId,
              cheapestNodeId: cheapest?.nodeId,
            };

            log(
              failed.length > 0 ? "warn" : "success",
              `Compared ${candidates.length} branches (${succeeded.length} succeeded, ${failed.length} failed). Fastest: ${fastest?.providerName} (${fastest?.latencyMs} ms).`,
              node,
            );
            completeNode({ status: "completed", output: payload });
            return;
          }

          if (node.type === "router") {
            const cfg = node.data.config as RouterNodeConfig;
            const candidates: ModelCandidateResult[] = [];

            for (const p of parentResults) {
              if (p.nodeType === "compare" && p.output && typeof p.output === "object") {
                const cp = p.output as ComparePayload;
                if (Array.isArray(cp.candidates)) {
                  candidates.push(...cp.candidates);
                }
              } else if (p.nodeType === "model") {
                const cand = candidateStore.get(p.nodeId);
                if (cand) candidates.push(cand);
              } else if (p.output && typeof p.output === "object") {
                const out = p.output as { candidates?: ModelCandidateResult[] };
                if (Array.isArray(out.candidates)) {
                  candidates.push(...out.candidates);
                }
              }
            }

            const succeeded = candidates.filter((c) => c.status === "completed");
            const failedCount = candidates.filter((c) => c.status === "failed").length;

            if (!cfg.fallbackOnPartialFailure && failedCount > 0) {
              const msg = `${failedCount} upstream branch(es) failed and fallbackOnPartialFailure is disabled.`;
              log("error", msg, node);
              completeNode({ status: "failed", error: msg });
              return;
            }

            if (succeeded.length === 0) {
              const msg = "No successful upstream model completions available to route.";
              log("error", msg, node);
              completeNode({ status: "failed", error: msg });
              return;
            }

            const { winner, reasoning } = pickRouterWinner(
              succeeded,
              cfg.policy,
              cfg.manualNodeId,
            );
            const finalReason =
              failedCount > 0
                ? `${reasoning} (fallback after ${failedCount} failed branch${failedCount > 1 ? "es" : ""})`
                : reasoning;

            const routerOut: RouterPayload = {
              selected: winner,
              policy: cfg.policy,
              reasoning: finalReason,
              candidates,
            };

            log("success", `Routed via ${cfg.policy}: ${finalReason}`, node);
            completeNode({
              status: "completed",
              output: routerOut,
              metrics: {
                providerId: winner.providerId,
                providerName: winner.providerName,
                modelId: winner.modelId,
                latencyMs: winner.latencyMs,
                totalTokens: winner.usage?.totalTokens,
                costUsd: winner.costUsd,
                evidence: "measured",
              },
            });
            return;
          }

          if (node.type === "mcp_tool") {
            const cfg = node.data.config as McpToolNodeConfig;
            let parsedArgs: unknown = {};
            if (cfg.argumentsJson?.trim()) {
              parsedArgs = JSON.parse(cfg.argumentsJson);
            }

            // Pass through upstream prompt or candidates cleanly without fabricating MCP client output.
            const firstCompleted = parentResults.find((p) => p.status === "completed");
            const upstreamObj =
              firstCompleted?.output && typeof firstCompleted.output === "object"
                ? (firstCompleted.output as Record<string, unknown>)
                : {};

            log(
              "info",
              `MCP Tool interface (${cfg.serverName}.${cfg.toolName}) validated; passing context through.`,
              node,
            );
            completeNode({
              status: "completed",
              output: {
                ...upstreamObj,
                mcpInterface: {
                  interfaceOnly: true,
                  serverName: cfg.serverName,
                  toolName: cfg.toolName,
                  arguments: parsedArgs,
                  note: "MCP tool node contract prepared; external MCP client execution is deferred.",
                },
              },
              metrics: { evidence: "interface" },
            });
            return;
          }

          if (node.type === "output") {
            const cfg = node.data.config as OutputNodeConfig;
            const upstream = parentResults.find((p) => p.status === "completed");

            if (!upstream || !upstream.output || typeof upstream.output !== "object") {
              const firstErr =
                parentResults.find((p) => p.error)?.error ??
                "No completed upstream result reached Output.";
              log("error", firstErr, node);
              completeNode({ status: "failed", error: firstErr });
              return;
            }

            const outObj = upstream.output as Partial<RouterPayload> &
              Partial<ComparePayload> &
              Partial<ModelCandidateResult>;

            let selected: ModelCandidateResult | undefined;
            let candidates: ModelCandidateResult[] = [];
            let policy: RouterPolicy | undefined;
            let reasoning: string | undefined;

            if (outObj.selected) {
              selected = outObj.selected;
              candidates = outObj.candidates ?? [outObj.selected];
              policy = outObj.policy;
              reasoning = outObj.reasoning;
            } else if (Array.isArray(outObj.candidates)) {
              candidates = outObj.candidates;
              selected = outObj.candidates.find((c) => c.status === "completed");
              reasoning = "Direct Compare passthrough (first successful candidate)";
            } else if (typeof outObj.text === "string" && outObj.providerName) {
              selected = outObj as ModelCandidateResult;
              candidates = [selected];
              reasoning = "Direct Model output";
            }

            if (!selected || !selected.text) {
              const msg = "Upstream produced no response text for Output.";
              log("error", msg, node);
              completeNode({ status: "failed", error: msg });
              return;
            }

            let formattedText = selected.text;
            if (cfg.format === "json") {
              formattedText = JSON.stringify(
                {
                  selectedProvider: selected.providerName,
                  selectedModel: selected.upstreamModel ?? selected.modelId,
                  policy,
                  reasoning,
                  text: selected.text,
                  latencyMs: selected.latencyMs,
                  usage: selected.usage,
                  costUsd: selected.costUsd,
                },
                null,
                2,
              );
            } else if (cfg.format === "markdown") {
              formattedText = `### ${selected.providerName} (${selected.upstreamModel ?? selected.modelId})\n\n${selected.text}`;
            }

            finalOutput = {
              text: formattedText,
              format: cfg.format,
              selectedNodeId: selected.nodeId,
              selectedProvider: selected.providerName,
              selectedModel: selected.upstreamModel ?? selected.modelId,
              policy,
              reasoning,
              comparisons: candidates,
            };

            log(
              "success",
              `Final output ready from ${selected.providerName} (${selected.latencyMs} ms).`,
              node,
            );
            completeNode({
              status: "completed",
              output: finalOutput,
              metrics: {
                providerId: selected.providerId,
                providerName: selected.providerName,
                modelId: selected.modelId,
                latencyMs: selected.latencyMs,
                totalTokens: selected.usage?.totalTokens,
                costUsd: selected.costUsd,
                evidence: "measured",
              },
            });
          }
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : String(cause);
          log("error", message, node);
          completeNode({ status: "failed", error: message });
        }
      }),
    );
  }

  const allNodes = Object.values(nodeResults);
  const totalTokens = allNodes.reduce(
    (sum, item) =>
      sum + (item.nodeType === "model" ? (item.metrics?.totalTokens ?? 0) : 0),
    0,
  );
  const totalCostUsd = allNodes.reduce(
    (sum, item) =>
      sum + (item.nodeType === "model" ? (item.metrics?.costUsd ?? 0) : 0),
    0,
  );

  const outputSucceeded = workflow.nodes
    .filter((n) => n.type === "output")
    .some((n) => nodeResults[n.id]?.status === "completed");

  const status: WorkflowExecutionRecord["status"] = !outputSucceeded
    ? "failed"
    : anyModelFailed
      ? "partial"
      : "completed";

  const totalDurationMs = Math.round(performance.now() - startedPerf);
  log(
    status === "completed" ? "success" : status === "partial" ? "warn" : "error",
    `Execution finished with status "${status}" in ${totalDurationMs} ms · ${totalTokens} total tokens · $${totalCostUsd.toFixed(6)}.`,
  );

  const record: WorkflowExecutionRecord = {
    id: executionId,
    workflowId: workflow.id,
    workflowName: workflow.name,
    status,
    startedAt,
    completedAt: new Date().toISOString(),
    totalDurationMs,
    totalTokens,
    totalCostUsd,
    nodeResults,
    logs,
    finalOutput,
  };

  if (options.persist !== false) {
    saveExecution(record);
  }
  emit({ type: "execution:complete", record });
  return record;
}
