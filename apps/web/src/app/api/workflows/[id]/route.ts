import { isSameOriginRequest } from "@/lib/auth";
import { deleteWorkflow, getWorkflow, listExecutions } from "@/lib/workflow/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const workflow = getWorkflow(id);
  if (!workflow) {
    return Response.json({ error: "Workflow not found" }, { status: 404 });
  }
  const executions = listExecutions(id);
  return Response.json(
    { workflow, executions },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const { id } = await context.params;
  const result = deleteWorkflow(id);
  if (result.resetPreset) {
    return Response.json({ reset: true, workflow: result.resetPreset });
  }
  if (!result.deleted) {
    return Response.json({ error: "Workflow not found" }, { status: 404 });
  }
  return Response.json({ deleted: true, id });
}
