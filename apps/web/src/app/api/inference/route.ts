import {
  estimateCostUsd,
  getModel,
  getProvider,
  type TokenUsage,
} from "@/lib/catalog";
import { isProviderConfigured, providerKey } from "@/lib/provider-probe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

interface InferenceBody {
  providerId?: unknown;
  modelId?: unknown;
  prompt?: unknown;
}

interface UpstreamChoice {
  message?: {
    content?: unknown;
  };
}

interface UpstreamResponse {
  id?: string;
  model?: string;
  choices?: UpstreamChoice[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

function readUsage(value: UpstreamResponse["usage"]): TokenUsage {
  const promptTokens = value?.prompt_tokens ?? 0;
  const completionTokens = value?.completion_tokens ?? 0;
  return {
    promptTokens,
    completionTokens,
    totalTokens: value?.total_tokens ?? promptTokens + completionTokens,
  };
}

function readText(value: UpstreamResponse): string {
  const content = value.choices?.[0]?.message?.content;
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }
        if (part && typeof part === "object" && "text" in part && typeof part.text === "string") {
          return part.text;
        }
        return "";
      })
      .join("");
  }
  return "";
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

  const provider = getProvider(body.providerId);
  if (!provider) {
    return Response.json({ error: "Unknown provider" }, { status: 404 });
  }
  const model = getModel(provider, body.modelId);
  if (!model) {
    return Response.json({ error: "Unknown model for this provider" }, { status: 404 });
  }
  if (!isProviderConfigured(provider)) {
    return Response.json(
      {
        error: `${provider.name} is not configured on this server`,
        code: "provider_unconfigured",
        envKey: provider.envKey,
      },
      { status: 503 },
    );
  }

  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
  };
  const key = providerKey(provider);
  if (key) {
    headers.authorization = `Bearer ${key}`;
  }

  const startedAt = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55_000);

  try {
    const upstream = await fetch(provider.inferenceEndpoint, {
      method: "POST",
      headers,
      cache: "no-store",
      signal: controller.signal,
      body: JSON.stringify({
        model: model.id,
        messages: [
          {
            role: "system",
            content:
              "You are responding through Pactline's inference gateway. Answer the developer's prompt directly and concisely.",
          },
          { role: "user", content: body.prompt },
        ],
        temperature: 0.6,
        max_tokens: 512,
      }),
    });
    const latencyMs = Math.round(performance.now() - startedAt);

    if (!upstream.ok) {
      const errorBody = (await upstream.text()).slice(0, 600);
      return Response.json(
        {
          error: `${provider.name} returned HTTP ${upstream.status}`,
          upstreamStatus: upstream.status,
          upstreamBody: errorBody,
          latencyMs,
          providerId: provider.id,
          modelId: model.id,
        },
        { status: 502 },
      );
    }

    const data = (await upstream.json()) as UpstreamResponse;
    const text = readText(data).trim();
    if (!text) {
      return Response.json(
        {
          error: `${provider.name} returned an empty response`,
          latencyMs,
          providerId: provider.id,
          modelId: model.id,
        },
        { status: 502 },
      );
    }

    const usage = readUsage(data.usage);
    return Response.json(
      {
        providerId: provider.id,
        providerName: provider.name,
        modelId: model.id,
        upstreamModel: data.model ?? model.id,
        text,
        usage,
        latencyMs,
        receivedAt: new Date().toISOString(),
        upstreamId: data.id ?? null,
        cost: estimateCostUsd(provider, model.id, usage),
        evidence: "measured",
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (cause) {
    const latencyMs = Math.round(performance.now() - startedAt);
    const message =
      cause instanceof Error && cause.name === "AbortError"
        ? `${provider.name} timed out after 55 seconds`
        : cause instanceof Error
          ? cause.message
          : String(cause);
    return Response.json(
      {
        error: message,
        latencyMs,
        providerId: provider.id,
        modelId: model.id,
      },
      { status: 502 },
    );
  } finally {
    clearTimeout(timeout);
  }
}
