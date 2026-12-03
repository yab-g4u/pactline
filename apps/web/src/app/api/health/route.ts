export const dynamic = "force-dynamic";

export function GET() {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const backendConfigured = Boolean(process.env.BIDBOX_API_URL?.trim());

  return Response.json({
    status: "ok",
    service: "bidbox-web",
    mode: backendConfigured ? "connected" : "sandbox",
    geminiConfigured,
    backendConfigured,
    timestamp: new Date().toISOString(),
  });
}
