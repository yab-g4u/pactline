import assert from "node:assert/strict";
import test from "node:test";

const baseUrl = process.env.E2E_WEB_URL?.replace(/\/$/, "");

function requireBaseUrl(): string {
  if (!baseUrl) {
    throw new Error("E2E_WEB_URL is required");
  }
  return baseUrl;
}

test("Pactline landing page renders navigation, builder graph, and footer", { skip: !baseUrl }, async () => {
  const response = await fetch(requireBaseUrl());
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Pactline/);
  assert.match(html, /Compare providers by measured speed and price/);
  assert.match(html, /Pipelines, run in parallel/);
  assert.match(html, /Launch App/);
  assert.match(html, /The inference marketplace for people and agents/);
});

test("Public marketplace, product, developers, docs, and split auth pages render", { skip: !baseUrl }, async () => {
  for (const route of ["/marketplace", "/how-it-works", "/developers", "/login", "/signup"]) {
    const response = await fetch(`${requireBaseUrl()}${route}`);
    assert.equal(response.status, 200, `Expected 200 for ${route}`);
  }
  const docsResponse = await fetch(`${requireBaseUrl()}/docs`, { redirect: "follow" });
  assert.equal(docsResponse.status, 200);
});

test("Launch App opens Demo Workspace directly without requiring authentication", { skip: !baseUrl }, async () => {
  const response = await fetch(`${requireBaseUrl()}/app`, { redirect: "manual" });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Demo Workspace/);
});

test("health API reports Devnet and inference providers", { skip: !baseUrl }, async () => {
  const response = await fetch(`${requireBaseUrl()}/api/health`);
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    status?: string;
    service?: string;
    network?: string;
    inferenceProviders?: Array<{ id: string; configured: boolean }>;
  };
  assert.equal(body.status, "ok");
  assert.equal(body.service, "pactline-web");
  assert.equal(body.network, "devnet");
  assert.ok(body.inferenceProviders?.some((provider) => provider.id === "pollinations"));
});
