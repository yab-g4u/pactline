import { isSameOriginRequest } from "@/lib/auth";
import { listExecutions, saveExecution } from "@/lib/workflow/store";
import type { WorkflowExecutionRecord } from "@/lib/workflow/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(request: Request) {
  const workflowId = new URL(request.url).searchParams.get("workflowId") ?? undefined;
  const executions = listExecutions(workflowId);
  return Response.json(
    { executions },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  let body: Partial<WorkflowExecutionRecord>;
  try {
    body = (await request.json()) as Partial<WorkflowExecutionRecord>;
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  if (
    typeof body.id !== "string" ||
    !body.id.trim() ||
    typeof body.workflowId !== "string" ||
    !body.workflowId.trim()
  ) {
    return Response.json(
      { error: "Execution record must include id and workflowId" },
      { status: 400 },
    );
  }

  const record: WorkflowExecutionRecord = {
    id: body.id.trim(),
    workflowId: body.workflowId.trim(),
    workflowName:
      typeof body.workflowName === "string" && body.workflowName.trim()
        ? body.workflowName.trim()
        : "Untitled workflow",
    status:
      body.status === "running" ||
      body.status === "completed" ||
      body.status === "partial" ||
      body.status === "failed"
        ? body.status
        : "completed",
    startedAt:
      typeof body.startedAt === "string" ? body.startedAt : new Date().toISOString(),
    completedAt: typeof body.completedAt === "string" ? body.completedAt : null,
    totalDurationMs:
      typeof body.totalDurationMs === "number" ? body.totalDurationMs : null,
    totalTokens: typeof body.totalTokens === "number" ? body.totalTokens : 0,
    totalCostUsd: typeof body.totalCostUsd === "number" ? body.totalCostUsd : 0,
    nodeResults:
      body.nodeResults && typeof body.nodeResults === "object" ? body.nodeResults : {},
    logs: Array.isArray(body.logs) ? body.logs : [],
    finalOutput: body.finalOutput ?? null,
  };

  const saved = saveExecution(record);
  return Response.json(
    { execution: saved },
    { headers: { "cache-control": "no-store" } },
  );
}
