import { executeInference } from "@/lib/inference-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

interface InferenceBody {
  providerId?: unknown;
  modelId?: unknown;
  prompt?: unknown;
}

export async function POST(request: Request) {
  let body: InferenceBody;
  try {
    body = (await request.json()) as InferenceBody;
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  if (typeof body.providerId !== "string" || typeof body.modelId !== "string") {
    return Response.json({ error: "providerId and modelId are required" }, { status: 400 });
  }
  if (typeof body.prompt !== "string" || body.prompt.trim().length === 0) {
    return Response.json({ error: "prompt must be a non-empty string" }, { status: 400 });
  }
  if (body.prompt.length > 4_000) {
    return Response.json({ error: "prompt must be at most 4000 characters" }, { status: 400 });
  }

  const outcome = await executeInference({
    providerId: body.providerId,
    modelId: body.modelId,
    prompt: body.prompt,
  });

  if (!outcome.ok) {
    return Response.json(
      {
        error: outcome.error,
        code: outcome.code,
        envKey: outcome.envKey,
        upstreamStatus: outcome.upstreamStatus,
        upstreamBody: outcome.upstreamBody,
        latencyMs: outcome.latencyMs,
        providerId: outcome.providerId,
        modelId: outcome.modelId,
      },
      { status: outcome.status },
    );
  }

  return Response.json(
    {
      providerId: outcome.providerId,
      providerName: outcome.providerName,
      modelId: outcome.modelId,
      upstreamModel: outcome.upstreamModel,
      text: outcome.text,
      usage: outcome.usage,
      latencyMs: outcome.latencyMs,
      receivedAt: outcome.receivedAt,
      upstreamId: outcome.upstreamId,
      cost: outcome.cost,
      evidence: outcome.evidence,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
