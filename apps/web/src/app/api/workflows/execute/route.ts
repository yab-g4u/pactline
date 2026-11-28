import { isSameOriginRequest } from "@/lib/auth";
import { executeWorkflow } from "@/lib/workflow/executor";
import { getWorkflow } from "@/lib/workflow/store";
import type { WorkflowDefinition, WorkflowExecutionEvent } from "@/lib/workflow/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

interface ExecuteBody {
  workflowId?: unknown;
  workflow?: Partial<WorkflowDefinition>;
  stream?: unknown;
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  let body: ExecuteBody;
  try {
    body = (await request.json()) as ExecuteBody;
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  let workflow: WorkflowDefinition | null = null;
  if (body.workflow && Array.isArray(body.workflow.nodes) && Array.isArray(body.workflow.edges)) {
    const now = new Date().toISOString();
    workflow = {
      id:
        typeof body.workflow.id === "string" && body.workflow.id.trim()
          ? body.workflow.id.trim()
          : "draft-workflow",
      name:
        typeof body.workflow.name === "string" && body.workflow.name.trim()
          ? body.workflow.name.trim()
          : "Draft Workflow",
      description:
        typeof body.workflow.description === "string" ? body.workflow.description : "",
      nodes: body.workflow.nodes,
      edges: body.workflow.edges,
      createdAt:
        typeof body.workflow.createdAt === "string" ? body.workflow.createdAt : now,
      updatedAt: now,
    };
  } else if (typeof body.workflowId === "string" && body.workflowId.trim()) {
    workflow = getWorkflow(body.workflowId.trim());
  }

  if (!workflow) {
    return Response.json(
      { error: "Provide a valid workflow object or workflowId" },
      { status: 400 },
    );
  }

  const wantsStream =
    body.stream === true ||
    request.headers.get("accept")?.includes("text/event-stream");

  if (!wantsStream) {
    const record = await executeWorkflow(workflow);
    return Response.json(record, { headers: { "cache-control": "no-store" } });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: WorkflowExecutionEvent) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
          );
        } catch {
          // Stream closed by client.
        }
      };

      try {
        await executeWorkflow(workflow!, { onEvent: send });
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        try {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: "error", error: message })}\n\n`,
            ),
          );
        } catch {
          // Stream closed.
        }
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      connection: "keep-alive",
    },
  });
}
