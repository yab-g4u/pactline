import crypto from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  estimateCostUsd,
  findCatalogModel,
} from "../catalog";
import { executeInference } from "../inference-service";
import { getProviderSnapshots } from "../provider-probe";
import {
  type AuthenticatedApiKey,
  getMeasuredModelStats,
  listUsageForUser,
  recordUsageEntry,
} from "./store";

export interface McpToolObserver {
  onToolComplete?: (info: {
    toolName: string;
    ok: boolean;
    error?: string;
    requestId?: string | null;
  }) => void;
}

function jsonToolResult(payload: unknown, isError = false) {
  return {
    ...(isError ? { isError: true } : {}),
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

export function createPactlineMcpServer(
  auth: AuthenticatedApiKey,
  observer?: McpToolObserver,
): McpServer {
  const server = new McpServer({
    name: "pactline-mcp",
    version: "1.0.0",
  });

  server.registerTool(
    "search_providers",
    {
      title: "Search Providers & Models",
      description:
        "Discover real Pactline AI providers and models. Filter by capability, provider ID, max token pricing, and live availability. Returns model IDs, capabilities, catalog pricing, and probe status.",
      inputSchema: {
        capability: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .optional()
          .describe("Filter models by capability (e.g. chat, coding, reasoning, low-latency, keyless, cost-efficient)"),
        provider: z
          .enum(["pollinations", "openai", "groq"])
          .optional()
          .describe("Filter to a specific Pactline provider ID"),
        maxInputPerMillionUsd: z
          .number()
          .min(0)
          .optional()
          .describe("Maximum input token price in USD per 1M tokens"),
        maxOutputPerMillionUsd: z
          .number()
          .min(0)
          .optional()
          .describe("Maximum output token price in USD per 1M tokens"),
        onlyAvailable: z
          .boolean()
          .optional()
          .describe("When true, include only providers currently configured and reachable"),
        refreshProbes: z
          .boolean()
          .optional()
          .describe("When true, bypass 20s probe cache and run fresh HTTP availability checks"),
      },
    },
    async (args) => {
      try {
        const { checkedAt, snapshots } = await getProviderSnapshots(
          Boolean(args.refreshProbes),
        );
        const capFilter = args.capability?.trim().toLowerCase();
        const providerFilter = args.provider?.trim().toLowerCase();

        const results: Array<{
          modelId: string;
          label: string;
          providerId: string;
          providerName: string;
          capabilities: readonly string[];
          pricing: {
            inputPerMillionUsd: number;
            outputPerMillionUsd: number;
            pricingSourceUrl: string;
          };
          availability: {
            configured: boolean;
            status: string;
            measured: boolean;
            liveProbeLatencyMs: number | null;
            checkedAt: string | null;
            error: string | null;
          };
        }> = [];

        for (const { provider, probe } of snapshots) {
          if (providerFilter && provider.id !== providerFilter) {
            continue;
          }
          const isAvailable = probe.configured && probe.status === "ok";
          if (args.onlyAvailable && !isAvailable) {
            continue;
          }

          for (const model of provider.models) {
            if (
              capFilter &&
              !model.capabilities.some((c) => c.toLowerCase().includes(capFilter))
            ) {
              continue;
            }
            if (
              typeof args.maxInputPerMillionUsd === "number" &&
              model.inputPerMillionUsd > args.maxInputPerMillionUsd
            ) {
              continue;
            }
            if (
              typeof args.maxOutputPerMillionUsd === "number" &&
              model.outputPerMillionUsd > args.maxOutputPerMillionUsd
            ) {
              continue;
            }

            results.push({
              modelId: model.id,
              label: model.label,
              providerId: provider.id,
              providerName: provider.name,
              capabilities: model.capabilities,
              pricing: {
                inputPerMillionUsd: model.inputPerMillionUsd,
                outputPerMillionUsd: model.outputPerMillionUsd,
                pricingSourceUrl: provider.pricingSourceUrl,
              },
              availability: {
                configured: probe.configured,
                status: probe.status,
                measured: probe.measured,
                liveProbeLatencyMs: probe.latencyMs,
                checkedAt: probe.checkedAt,
                error: probe.error,
              },
            });
          }
        }

        observer?.onToolComplete?.({ toolName: "search_providers", ok: true });
        return jsonToolResult({
          checkedAt,
          count: results.length,
          models: results,
        });
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        observer?.onToolComplete?.({
          toolName: "search_providers",
          ok: false,
          error: message,
        });
        return jsonToolResult(
          { error: "provider_search_failed", message },
          true,
        );
      }
    },
  );

  server.registerTool(
    "compare_models",
    {
      title: "Compare Models",
      description:
        "Compare selected Pactline models using actual catalog pricing, live endpoint probe availability, and real measured historical execution latencies when recorded. Never fabricates latencies or quality scores.",
      inputSchema: {
        modelIds: z
          .array(z.string().trim().min(1))
          .min(1, "Provide at least one modelId to compare")
          .max(10)
          .describe("Model IDs to compare (e.g. ['openai-fast', 'gpt-4.1-mini', 'llama-3.1-8b-instant'])"),
        promptTokens: z
          .number()
          .int()
          .min(0)
          .max(1_000_000)
          .optional()
          .describe("Optional sample prompt token count to estimate input cost"),
        completionTokens: z
          .number()
          .int()
          .min(0)
          .max(1_000_000)
          .optional()
          .describe("Optional sample completion token count to estimate output cost"),
        refreshProbes: z
          .boolean()
          .optional()
          .describe("When true, run fresh live HTTP probe checks before comparing"),
      },
    },
    async (args) => {
      try {
        const { checkedAt, snapshots } = await getProviderSnapshots(
          Boolean(args.refreshProbes),
        );
        const snapshotMap = new Map(
          snapshots.map((item) => [item.provider.id, item]),
        );

        const comparisons = [];
        const unknownModels: string[] = [];

        const sampleUsage =
          typeof args.promptTokens === "number" ||
          typeof args.completionTokens === "number"
            ? {
                promptTokens: args.promptTokens ?? 0,
                completionTokens: args.completionTokens ?? 0,
                totalTokens:
                  (args.promptTokens ?? 0) + (args.completionTokens ?? 0),
              }
            : null;

        for (const requestedId of args.modelIds) {
          const found = findCatalogModel(requestedId);
          if (!found) {
            unknownModels.push(requestedId);
            continue;
          }
          const { provider, model } = found;
          const probe = snapshotMap.get(provider.id)?.probe;
          const measured = getMeasuredModelStats(model.id, provider.id);
          const estimatedSampleCost = sampleUsage
            ? estimateCostUsd(provider, model.id, sampleUsage)
            : null;

          comparisons.push({
            modelId: model.id,
            providerId: provider.id,
            providerName: provider.name,
            capabilities: model.capabilities,
            pricing: {
              inputPerMillionUsd: model.inputPerMillionUsd,
              outputPerMillionUsd: model.outputPerMillionUsd,
              pricingSourceUrl: provider.pricingSourceUrl,
              estimatedSampleCostUsd: estimatedSampleCost
                ? Number(estimatedSampleCost.totalUsd.toFixed(8))
                : null,
            },
            availability: {
              configured: probe?.configured ?? false,
              probeStatus: probe?.status ?? "unconfigured",
              liveProbeLatencyMs: probe?.latencyMs ?? null,
              checkedAt: probe?.checkedAt ?? null,
            },
            measuredExecutions: {
              ...measured,
              note:
                measured.sampleCount === 0
                  ? "No completed Pactline gateway executions recorded for this model yet."
                  : `Computed from ${measured.sampleCount} completed Pactline gateway execution(s).`,
            },
          });
        }

        if (comparisons.length === 0) {
          const message = `None of the requested models were found in Pactline's catalog: ${unknownModels.join(", ")}`;
          observer?.onToolComplete?.({
            toolName: "compare_models",
            ok: false,
            error: message,
          });
          return jsonToolResult(
            {
              error: "unknown_models",
              message,
              unknownModels,
            },
            true,
          );
        }

        observer?.onToolComplete?.({ toolName: "compare_models", ok: true });
        return jsonToolResult({
          checkedAt,
          sampleTokens: sampleUsage,
          comparisons,
          ...(unknownModels.length > 0 ? { unknownModels } : {}),
        });
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        observer?.onToolComplete?.({
          toolName: "compare_models",
          ok: false,
          error: message,
        });
        return jsonToolResult({ error: "compare_failed", message }, true);
      }
    },
  );

  server.registerTool(
    "run_inference",
    {
      title: "Run Gateway Inference",
      description:
        "Execute real AI inference through Pactline's gateway. Returns the actual model response, request ID, provider, measured latency, token usage, and calculated cost, and persists a user-scoped usage record.",
      inputSchema: {
        modelId: z
          .string()
          .trim()
          .min(1)
          .describe("Target model ID (e.g. 'openai-fast', 'gpt-4.1-mini', or 'groq/llama-3.1-8b-instant')"),
        prompt: z
          .string()
          .trim()
          .min(1, "prompt must be non-empty")
          .max(4000, "prompt must be at most 4000 characters")
          .describe("User prompt sent to the model"),
        providerId: z
          .enum(["pollinations", "openai", "groq"])
          .optional()
          .describe("Optional provider ID override"),
        systemPrompt: z
          .string()
          .trim()
          .max(2000)
          .optional()
          .describe("Optional system prompt instruction"),
        temperature: z
          .number()
          .min(0)
          .max(2)
          .optional()
          .describe("Sampling temperature (0 to 2)"),
        maxTokens: z
          .number()
          .int()
          .min(16)
          .max(2048)
          .optional()
          .describe("Maximum completion tokens (16 to 2048)"),
      },
    },
    async (args) => {
      const requestId = `req_${crypto.randomUUID().slice(0, 12)}`;
      const resolved = findCatalogModel(args.modelId, args.providerId);
      if (!resolved) {
        const message = `Unknown model "${args.modelId}"${args.providerId ? ` for provider "${args.providerId}"` : ""}. Call search_providers to inspect available model IDs.`;
        observer?.onToolComplete?.({
          toolName: "run_inference",
          ok: false,
          error: message,
          requestId,
        });
        return jsonToolResult(
          {
            error: "unknown_model",
            requestId,
            message,
          },
          true,
        );
      }

      const outcome = await executeInference({
        providerId: resolved.provider.id,
        modelId: resolved.model.id,
        prompt: args.prompt,
        systemPrompt: args.systemPrompt,
        temperature: args.temperature,
        maxTokens: args.maxTokens,
      });

      if (!outcome.ok) {
        recordUsageEntry({
          requestId,
          userId: auth.userId,
          apiKeyId: auth.keyId,
          source: "mcp",
          providerId: resolved.provider.id,
          providerName: resolved.provider.name,
          modelId: resolved.model.id,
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

        observer?.onToolComplete?.({
          toolName: "run_inference",
          ok: false,
          error: outcome.error,
          requestId,
        });

        return jsonToolResult(
          {
            error: outcome.code ?? "inference_failed",
            message: outcome.error,
            requestId,
            providerId: resolved.provider.id,
            providerName: resolved.provider.name,
            modelId: resolved.model.id,
            latencyMs: outcome.latencyMs,
          },
          true,
        );
      }

      recordUsageEntry({
        requestId,
        userId: auth.userId,
        apiKeyId: auth.keyId,
        source: "mcp",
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

      observer?.onToolComplete?.({
        toolName: "run_inference",
        ok: true,
        requestId,
      });

      return jsonToolResult({
        requestId,
        providerId: outcome.providerId,
        providerName: outcome.providerName,
        modelId: outcome.modelId,
        upstreamModel: outcome.upstreamModel,
        response: outcome.text,
        latencyMs: outcome.latencyMs,
        usage: outcome.usage,
        cost: outcome.cost,
        receivedAt: outcome.receivedAt,
        evidence: outcome.evidence,
      });
    },
  );

  server.registerTool(
    "get_usage",
    {
      title: "Get Developer Usage",
      description:
        "Retrieve persisted Pactline inference usage records for the authenticated developer account only. Returns request IDs, models, providers, timestamps, token counts, costs, and statuses.",
      inputSchema: {
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Maximum number of usage records to return (1 to 100, default 25)"),
        modelId: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe("Optional model ID filter"),
        providerId: z
          .enum(["pollinations", "openai", "groq"])
          .optional()
          .describe("Optional provider ID filter"),
        status: z
          .enum(["completed", "failed"])
          .optional()
          .describe("Optional execution status filter"),
      },
    },
    async (args) => {
      try {
        const result = listUsageForUser(auth.userId, {
          limit: args.limit,
          modelId: args.modelId,
          providerId: args.providerId,
          status: args.status,
        });

        observer?.onToolComplete?.({ toolName: "get_usage", ok: true });
        return jsonToolResult({
          userId: auth.userId,
          summary: result.summary,
          records: result.records.map((rec) => ({
            requestId: rec.requestId,
            modelId: rec.modelId,
            providerId: rec.providerId,
            providerName: rec.providerName,
            timestamp: rec.createdAt,
            tokens: {
              promptTokens: rec.promptTokens,
              completionTokens: rec.completionTokens,
              totalTokens: rec.totalTokens,
            },
            costUsd: rec.costUsd,
            status: rec.status,
            latencyMs: rec.latencyMs,
            source: rec.source,
            ...(rec.error ? { error: rec.error } : {}),
          })),
        });
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        observer?.onToolComplete?.({
          toolName: "get_usage",
          ok: false,
          error: message,
        });
        return jsonToolResult({ error: "usage_lookup_failed", message }, true);
      }
    },
  );

  return server;
}
