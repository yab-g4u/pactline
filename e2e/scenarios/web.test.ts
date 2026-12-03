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
    groqConfigured?: boolean;
    searxngConfigured?: boolean;
    rateLimiting?: {
      enabled?: boolean;
      groqPerMinute?: number;
      geminiPerMinute?: number;
      searchPerMinute?: number;
    };
    backendConfigured?: boolean;
  };
  assert.equal(body.status, "ok");
  assert.equal(body.service, "bidbox-web");
  assert.ok(body.mode === "sandbox" || body.mode === "connected");
  assert.equal(typeof body.geminiConfigured, "boolean");
  assert.equal(typeof body.groqConfigured, "boolean");
  assert.equal(typeof body.searxngConfigured, "boolean");
  assert.equal(body.rateLimiting?.enabled, true);
  assert.equal(body.rateLimiting?.groqPerMinute, 20);
  assert.equal(body.rateLimiting?.searchPerMinute, 25);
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

test("Groq and SearXNG endpoints enforce procurement scope, honest key checks, and rate-limit headers", { skip: !baseUrl }, async () => {
  const groqStatus = await fetch(`${requireBaseUrl()}/api/bidbox/groq`);
  assert.equal(groqStatus.status, 200);
  const groqMeta = (await groqStatus.json()) as {
    scope?: string;
    rateLimit?: { requestsPerMinute?: number };
  };
  assert.equal(groqMeta.scope, "public-procurement-only");
  assert.equal(groqMeta.rateLimit?.requestsPerMinute, 20);

  const groqPost = await fetch(`${requireBaseUrl()}/api/bidbox/groq`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      caseReference: "MOE-MOH-2026-041",
      caseTitle: "Essential Medicines Tender",
      country: "ET",
      currency: "ETB",
      bidDeadline: "2026-11-15",
      subject: "ORS price outlier",
      question: "Explain why Bid #4 ORS unit price is flagged as an outlier against median.",
      evidenceSnippets: [],
      arithmeticSummary: [],
      priceOutlierSummary: [],
    }),
  });
  assert.ok(
    groqPost.status === 503 || groqPost.status === 200 || groqPost.status === 502,
    `Expected 503/200/502 from /api/bidbox/groq, got ${groqPost.status}`,
  );
  assert.ok(groqPost.headers.get("X-RateLimit-Limit"));

  const searchStatus = await fetch(`${requireBaseUrl()}/api/bidbox/search`);
  assert.equal(searchStatus.status, 200);
  const searchMeta = (await searchStatus.json()) as {
    searxngConfigured?: boolean;
    apiKeyRequired?: boolean;
  };
  assert.equal(searchMeta.searxngConfigured, true);
  assert.equal(searchMeta.apiKeyRequired, false);

  // Off-topic search query must be blocked with HTTP 400
  const offTopicSearch = await fetch(`${requireBaseUrl()}/api/bidbox/search`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      query: "write python script for sorting numbers",
    }),
  });
  assert.equal(offTopicSearch.status, 400);
  assert.ok(offTopicSearch.headers.get("X-RateLimit-Limit"));

  // Disallowed private/local SearXNG instance URL must be blocked with HTTP 400
  const blockedHostSearch = await fetch(`${requireBaseUrl()}/api/bidbox/search`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      query: "Amoxicillin 500mg reference unit price",
      instanceUrl: "http://127.0.0.1:8080",
    }),
  });
  assert.equal(blockedHostSearch.status, 400);

  // Valid procurement query works out of the box with zero API keys
  const validSearch = await fetch(`${requireBaseUrl()}/api/bidbox/search`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      query: "Amoxicillin 500mg WHO reference unit price",
      category: "reference_pricing",
    }),
  });
  assert.equal(
    validSearch.status,
    200,
    `Expected HTTP 200 from zero-key /api/bidbox/search, got ${validSearch.status}`,
  );
  assert.ok(validSearch.headers.get("X-RateLimit-Limit"));
  const validSearchBody = (await validSearch.json()) as {
    apiKeyRequired?: boolean;
    mode?: string;
    results?: unknown[];
    directSearxngLinks?: unknown[];
  };
  assert.equal(validSearchBody.apiKeyRequired, false);
  assert.ok(Array.isArray(validSearchBody.results));
  assert.ok(Array.isArray(validSearchBody.directSearxngLinks));
});
