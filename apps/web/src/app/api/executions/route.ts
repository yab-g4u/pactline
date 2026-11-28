import { listExecutions } from "@/lib/workflow/store";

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
