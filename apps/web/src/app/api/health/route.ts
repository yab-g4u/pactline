import { PROVIDERS } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({
    status: "ok",
    service: "pactline-web",
    network: process.env.NEXT_PUBLIC_SOLANA_CLUSTER ?? "devnet",
    programId: process.env.PACTLINE_PROGRAM_ID ?? null,
    inferenceProviders: PROVIDERS.map((provider) => ({
      id: provider.id,
      keyless: provider.keyless,
      configured:
        provider.keyless ||
        Boolean(
          process.env[provider.authEnvKey ?? provider.envKey ?? ""]?.trim(),
        ),
    })),
    settlementConfigured: Boolean(process.env.PACTLINE_TREASURY),
    timestamp: new Date().toISOString(),
  });
}
