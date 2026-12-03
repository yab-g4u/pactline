import { isSameOriginRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function resolveConfiguredBackendUrl(): URL | null {
  const raw = process.env.BIDBOX_API_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function GET() {
  const backendUrl = resolveConfiguredBackendUrl();
  return Response.json({
    mode: backendUrl ? "connected" : "sandbox",
    connected: Boolean(backendUrl),
    backendConfigured: Boolean(backendUrl),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    emailIntegration: "planned",
    tenderPortalImport: "planned",
  });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const backendUrl = resolveConfiguredBackendUrl();
  if (!backendUrl) {
    return Response.json(
      {
        mode: "sandbox",
        connected: false,
        message: "BIDBOX_API_URL is not set. Case data remains local in browser Sandbox mode.",
      },
      { status: 200 },
    );
  }

  let body: { resource?: "cases" | "gates" | "report"; payload?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Request body must be JSON" }, { status: 400 });
  }

  const allowedResource =
    body.resource === "cases" || body.resource === "gates" || body.resource === "report"
      ? body.resource
      : null;
  if (!allowedResource) {
    return Response.json(
      { error: "Resource must be one of: cases, gates, report." },
      { status: 400 },
    );
  }

  const target = new URL(`/api/${allowedResource}`, backendUrl);
  try {
    const upstream = await fetch(target.toString(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body.payload ?? {}),
      signal: AbortSignal.timeout(8000),
    });
    const text = await upstream.text();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text.slice(0, 300) };
    }
    return Response.json(
      {
        mode: "connected",
        connected: upstream.ok,
        status: upstream.status,
        data: parsed,
      },
      { status: upstream.ok ? 200 : 502 },
    );
  } catch (err) {
    return Response.json(
      {
        mode: "connected",
        connected: false,
        error:
          err instanceof Error
            ? `Could not reach BIDBOX_API_URL: ${err.message}`
            : "Could not reach BIDBOX_API_URL.",
      },
      { status: 502 },
    );
  }
}
