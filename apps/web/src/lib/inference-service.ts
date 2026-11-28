import {
  estimateCostUsd,
  getModel,
  getProvider,
  type ProviderId,
  type TokenUsage,
} from "./catalog";
import { isProviderConfigured, providerKey } from "./provider-probe";

export interface InferenceRequestInput {
  providerId: string;
  modelId: string;
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface InferenceSuccess {
  ok: true;
  providerId: ProviderId;
  providerName: string;
  modelId: string;
  upstreamModel: string;
  text: string;
  usage: TokenUsage;
  latencyMs: number;
  receivedAt: string;
  upstreamId: string | null;
  cost: { inputUsd: number; outputUsd: number; totalUsd: number };
  evidence: "measured";
}

export interface InferenceFailure {
  ok: false;
  status: number;
  error: string;
  code?: string;
  envKey?: string | null;
  upstreamStatus?: number;
  upstreamBody?: string;
  latencyMs: number;
  providerId?: string;
  modelId?: string;
}

export type InferenceExecutionOutcome = InferenceSuccess | InferenceFailure;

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

export async function executeInference(
  input: InferenceRequestInput,
): Promise<InferenceExecutionOutcome> {
  if (typeof input.providerId !== "string" || typeof input.modelId !== "string") {
    return {
      ok: false,
      status: 400,
      error: "providerId and modelId are required",
      latencyMs: 0,
    };
  }
  if (typeof input.prompt !== "string" || input.prompt.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      error: "prompt must be a non-empty string",
      latencyMs: 0,
    };
  }
  if (input.prompt.length > 4_000) {
    return {
      ok: false,
      status: 400,
      error: "prompt must be at most 4000 characters",
      latencyMs: 0,
    };
  }

  const provider = getProvider(input.providerId);
  if (!provider) {
    return {
      ok: false,
      status: 404,
      error: `Unknown provider: ${input.providerId}`,
      latencyMs: 0,
      providerId: input.providerId,
      modelId: input.modelId,
    };
  }

  const model = getModel(provider, input.modelId);
  if (!model) {
    return {
      ok: false,
      status: 404,
      error: `Unknown model ${input.modelId} for provider ${provider.name}`,
      latencyMs: 0,
      providerId: provider.id,
      modelId: input.modelId,
    };
  }

  if (!isProviderConfigured(provider)) {
    return {
      ok: false,
      status: 503,
      error: `${provider.name} is not configured on this server`,
      code: "provider_unconfigured",
      envKey: provider.envKey,
      latencyMs: 0,
      providerId: provider.id,
      modelId: model.id,
    };
  }

  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
  };
  const key = providerKey(provider);
  if (key) {
    headers.authorization = `Bearer ${key}`;
  }

  const temperature =
    typeof input.temperature === "number" && Number.isFinite(input.temperature)
      ? Math.min(2, Math.max(0, input.temperature))
      : 0.6;
  const maxTokens =
    typeof input.maxTokens === "number" && Number.isFinite(input.maxTokens)
      ? Math.min(2048, Math.max(16, Math.round(input.maxTokens)))
      : 512;
  const timeoutMs = input.timeoutMs ?? 55_000;

  const systemContent =
    input.systemPrompt?.trim() ||
    "You are responding through Pactline's inference gateway. Answer the developer's prompt directly and concisely.";

  const startedAt = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstream = await fetch(provider.inferenceEndpoint, {
      method: "POST",
      headers,
      cache: "no-store",
      signal: controller.signal,
      body: JSON.stringify({
        model: model.id,
        messages: [
          { role: "system", content: systemContent },
          { role: "user", content: input.prompt },
        ],
        temperature,
        max_tokens: maxTokens,
      }),
    });
    const latencyMs = Math.round(performance.now() - startedAt);

    if (!upstream.ok) {
      const errorBody = (await upstream.text()).slice(0, 600);
      return {
        ok: false,
        status: 502,
        error: `${provider.name} returned HTTP ${upstream.status}`,
        upstreamStatus: upstream.status,
        upstreamBody: errorBody,
        latencyMs,
        providerId: provider.id,
        modelId: model.id,
      };
    }

    const data = (await upstream.json()) as UpstreamResponse;
    const text = readText(data).trim();
    if (!text) {
      return {
        ok: false,
        status: 502,
        error: `${provider.name} returned an empty response`,
        latencyMs,
        providerId: provider.id,
        modelId: model.id,
      };
    }

    const usage = readUsage(data.usage);
    return {
      ok: true,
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
    };
  } catch (cause) {
    const latencyMs = Math.round(performance.now() - startedAt);
    const message =
      cause instanceof Error && cause.name === "AbortError"
        ? `${provider.name} timed out after ${Math.round(timeoutMs / 1000)} seconds`
        : cause instanceof Error
          ? cause.message
          : String(cause);
    return {
      ok: false,
      status: 502,
      error: message,
      latencyMs,
      providerId: provider.id,
      modelId: model.id,
    };
  } finally {
    clearTimeout(timeout);
  }
}
