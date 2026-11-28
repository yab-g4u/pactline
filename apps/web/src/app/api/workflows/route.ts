import crypto from "node:crypto";
import { isSameOriginRequest } from "@/lib/auth";
import { listWorkflows, saveWorkflow } from "@/lib/workflow/store";
import type { WorkflowDefinition } from "@/lib/workflow/types";
import { validateWorkflowGraph } from "@/lib/workflow/validator";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET() {
  const workflows = listWorkflows();
  return Response.json(
    { workflows },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  let body: Partial<WorkflowDefinition>;
  try {
    body = (await request.json()) as Partial<WorkflowDefinition>;
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  if (!Array.isArray(body.nodes) || !Array.isArray(body.edges)) {
    return Response.json(
      { error: "Workflow must include nodes and edges arrays" },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();
  const id =
    typeof body.id === "string" && body.id.trim().length > 0
      ? body.id.trim()
      : `wf_${crypto.randomUUID().slice(0, 10)}`;

  const workflow: WorkflowDefinition = {
    id,
    name: typeof body.name === "string" ? body.name : "Untitled Workflow",
    description: typeof body.description === "string" ? body.description : "",
    nodes: body.nodes,
    edges: body.edges,
    createdAt: typeof body.createdAt === "string" ? body.createdAt : now,
    updatedAt: now,
    isPreset: Boolean(body.isPreset),
  };

  const saved = saveWorkflow(workflow);
  const validation = validateWorkflowGraph(saved, { checkProviderKeys: true });

  return Response.json(
    { workflow: saved, validation },
    { headers: { "cache-control": "no-store" } },
  );
}
