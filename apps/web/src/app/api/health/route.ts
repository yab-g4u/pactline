import { resolveSafeSearxngUrl } from "@/lib/bidbox/search-guard";

export const dynamic = "force-dynamic";

export function GET() {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const searxngConfigured = Boolean(resolveSafeSearxngUrl(process.env.SEARXNG_URL));
  const backendConfigured = Boolean(process.env.BIDBOX_API_URL?.trim());

  return Response.json({
    status: "ok",
    service: "bidbox-web",
    mode: backendConfigured ? "connected" : "sandbox",
    geminiConfigured,
    groqConfigured,
    searxngConfigured,
    backendConfigured,
    rateLimiting: {
      enabled: true,
      groqPerMinute: 20,
      geminiPerMinute: 20,
      searchPerMinute: 25,
    },
    timestamp: new Date().toISOString(),
  });
}
