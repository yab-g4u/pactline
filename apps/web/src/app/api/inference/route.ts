import {
  estimateCostUsd,
  getModel,
  getProvider,
  type TokenUsage,
} from "@/lib/catalog";
import { getSession } from "@/lib/auth";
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
    reasoning?: unknown;
  };
}

interface UpstreamResponse {
  id?: string;
  model?: string;
  choices?: UpstreamChoice[];
  usage?: {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    total_tokens?: unknown;
  };
}

function tokenCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function readUsage(value: UpstreamResponse["usage"]): TokenUsage | null {
  const promptTokens = tokenCount(value?.prompt_tokens);
  const completionTokens = tokenCount(value?.completion_tokens);
  if (promptTokens === null || completionTokens === null) {
    return null;
  }
  return {
    promptTokens,
    completionTokens,
    totalTokens: tokenCount(value?.total_tokens) ?? promptTokens + completionTokens,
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
  const session = await getSession();
  if (!session) {
    return Response.json(
      { error: "Sign in to a workspace before sending inference requests", code: "authentication_required" },
      { status: 401 },
    );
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
        temperature: 0.4,
        max_tokens: provider.id === "llm7" ? 800 : 512,
      }),
    });
    const latencyMs = Math.round(performance.now() - startedAt);

    if (!upstream.ok) {
      const errorBody = (await upstream.text()).slice(0, 800);

      if (upstream.status === 402 || upstream.status === 429) {
        const retryMatch = /retry after (\d+)s/i.exec(errorBody);
        return Response.json(
          {
            error: `${provider.name} is rate-limited (HTTP ${upstream.status}). ${provider.notes ?? "Try again shortly or configure a server-side key."}`,
            code: "provider_rate_limited",
            providerId: provider.id,
            modelId: model.id,
            upstreamStatus: upstream.status,
            retryAfterSeconds: retryMatch ? Number(retryMatch[1]) : null,
            latencyMs,
          },
          { status: 429 },
        );
      }

      if (upstream.status === 401 || upstream.status === 403) {
        return Response.json(
          {
            error: `${provider.name} rejected the request (HTTP ${upstream.status}). Check its server-side credentials.`,
            code: "provider_auth",
            providerId: provider.id,
            modelId: model.id,
            upstreamStatus: upstream.status,
            latencyMs,
          },
          { status: 502 },
        );
      }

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
        providerKind: provider.kind,
        modelId: model.id,
        upstreamModel: data.model ?? model.id,
        text,
        usage,
        latencyMs,
        receivedAt: new Date().toISOString(),
        upstreamId: data.id ?? null,
        cost: usage ? estimateCostUsd(provider, model.id, usage) : null,
        evidence: "measured",
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (cause) {
    const latencyMs = Math.round(performance.now() - startedAt);
    const timedOut = cause instanceof Error && cause.name === "AbortError";
    const message = timedOut
      ? `${provider.name} timed out after 55 seconds`
      : provider.id === "local"
        ? "Local runtime is unreachable. Start Ollama on the host running Pactline and try again."
        : cause instanceof Error
          ? cause.message
          : String(cause);
    return Response.json(
      {
        error: message,
        code: provider.id === "local" ? "local_runtime_unreachable" : "provider_error",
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
