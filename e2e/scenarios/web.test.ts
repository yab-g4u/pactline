import assert from "node:assert/strict";
import test from "node:test";

const baseUrl = process.env.E2E_WEB_URL?.replace(/\/$/, "");

function requireBaseUrl(): string {
  if (!baseUrl) {
    throw new Error("E2E_WEB_URL is required");
  }
  return baseUrl;
}

test("BidBox landing page renders light-mode procurement assistant UI with no Pactline branding", { skip: !baseUrl }, async () => {
  const response = await fetch(requireBaseUrl());
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /BidBox/);
  assert.match(html, /Cited tender review/i);
  assert.match(html, /People/);
  assert.match(html, /Information for the committee/);
  assert.match(html, /data-pl-theme="light"/);
  assert.doesNotMatch(html, /Pactline/);
});

test("Public, documentation, auth, embed, and app routes return HTTP 200", { skip: !baseUrl }, async () => {
  const routes = [
    "/how-it-works",
    "/developers",
    "/pricing",
    "/login",
    "/signup",
    "/app",
    "/app/cases",
    "/app/cases/case-et-med-2026-041",
    "/app/cases/case-post-award-2026-019",
    "/app/audit",
    "/app/integrations",
    "/app/glossary",
    "/embed/review",
  ];

  for (const route of routes) {
    const response = await fetch(`${requireBaseUrl()}${route}`);
    assert.equal(response.status, 200, `Expected HTTP 200 for ${route}`);
  }

  const docsResponse = await fetch(`${requireBaseUrl()}/docs`, { redirect: "follow" });
  assert.equal(docsResponse.status, 200);
});

test("health API reports bidbox-web and sandbox/AI configuration", { skip: !baseUrl }, async () => {
  const response = await fetch(`${requireBaseUrl()}/api/health`);
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    status?: string;
    service?: string;
    mode?: string;
    geminiConfigured?: boolean;
    backendConfigured?: boolean;
  };
  assert.equal(body.status, "ok");
  assert.equal(body.service, "bidbox-web");
  assert.ok(body.mode === "sandbox" || body.mode === "connected");
  assert.equal(typeof body.geminiConfigured, "boolean");
  assert.equal(typeof body.backendConfigured, "boolean");
});

test("AI and backend routes behave honestly based on server key configuration", { skip: !baseUrl }, async () => {
  const aiRes = await fetch(`${requireBaseUrl()}/api/bidbox/ai`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      task: "extract_requirements",
      tenderDocument: {
        id: "doc_e2e_1",
        role: "tender",
        filename: "e2e-tender.txt",
        mimeType: "text/plain",
        uploadedAt: "2026-11-16T08:00:00Z",
        redactedCount: 0,
        redactionSummary: { emails: 0, phones: 0, ids: 0, names: 0 },
        pages: [
          {
            pageNumber: 1,
            text: "Section 2.1: Bidders must submit a valid EFDA Marketing Authorization Certificate.",
            readability: "Readable",
            charCount: 84,
          },
        ],
      },
    }),
  });

  assert.ok(
    aiRes.status === 503 || aiRes.status === 502 || aiRes.status === 200,
    `Expected 503, 502, or 200 from /api/bidbox/ai, got ${aiRes.status}`,
  );
  const aiData = (await aiRes.json()) as Record<string, unknown>;
  assert.equal(typeof aiData, "object");
  if (aiRes.status !== 200) {
    assert.equal(typeof aiData.error, "string");
  }

  const backendRes = await fetch(`${requireBaseUrl()}/api/bidbox/backend`);
  assert.equal(backendRes.status, 200);
  const backendData = (await backendRes.json()) as {
    mode?: string;
    emailIntegration?: string;
  };
  assert.ok(backendData.mode === "sandbox" || backendData.mode === "connected");
  assert.equal(backendData.emailIntegration, "planned");
});
