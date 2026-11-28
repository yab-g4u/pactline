import crypto from "node:crypto";
import { createDemoSessionUser, getServerSessionUser, isSameOriginRequest } from "@/lib/auth";
import { getProvider } from "@/lib/catalog";
import { executeInference } from "@/lib/inference-service";
import { recordUsageEntry } from "@/lib/mcp/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

interface InferenceBody {
  providerId?: unknown;
  modelId?: unknown;
  prompt?: unknown;
  systemPrompt?: unknown;
  temperature?: unknown;
  maxTokens?: unknown;
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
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

  const user = (await getServerSessionUser()) ?? createDemoSessionUser();
  const requestId = `req_${crypto.randomUUID().slice(0, 12)}`;

  const outcome = await executeInference({
    providerId: body.providerId,
    modelId: body.modelId,
    prompt: body.prompt,
    systemPrompt: typeof body.systemPrompt === "string" ? body.systemPrompt : undefined,
    temperature: typeof body.temperature === "number" ? body.temperature : undefined,
    maxTokens: typeof body.maxTokens === "number" ? body.maxTokens : undefined,
  });

  if (!outcome.ok) {
    const provider = outcome.providerId ? getProvider(outcome.providerId) : undefined;
    if (provider && outcome.modelId) {
      recordUsageEntry({
        requestId,
        userId: user.id,
        apiKeyId: null,
        source: "gateway",
        providerId: provider.id,
        providerName: provider.name,
        modelId: outcome.modelId,
        upstreamModel: null,
        status: "failed",
        error: outcome.error,
        latencyMs: outcome.latencyMs,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        costUsd: 0,
        createdAt: new Date().toISOString(),
      });
    }
    return Response.json(
      {
        requestId,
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

  recordUsageEntry({
    requestId,
    userId: user.id,
    apiKeyId: null,
    source: "gateway",
    providerId: outcome.providerId,
    providerName: outcome.providerName,
    modelId: outcome.modelId,
    upstreamModel: outcome.upstreamModel,
    status: "completed",
    error: null,
    latencyMs: outcome.latencyMs,
    promptTokens: outcome.usage.promptTokens,
    completionTokens: outcome.usage.completionTokens,
    totalTokens: outcome.usage.totalTokens,
    costUsd: outcome.cost.totalUsd,
    createdAt: outcome.receivedAt,
  });

  return Response.json(
    {
      requestId,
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
