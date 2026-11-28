import type { WorkflowDefinition } from "@/lib/workflow/types";
import { validateWorkflowGraph } from "@/lib/workflow/validator";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: Partial<WorkflowDefinition>;
  try {
    body = (await request.json()) as Partial<WorkflowDefinition>;
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  if (!Array.isArray(body.nodes) || !Array.isArray(body.edges)) {
    return Response.json(
      { error: "nodes and edges arrays are required" },
      { status: 400 },
    );
  }

  const validation = validateWorkflowGraph(
    { nodes: body.nodes, edges: body.edges },
    { checkProviderKeys: true },
  );
  return Response.json(validation, { headers: { "cache-control": "no-store" } });
}
