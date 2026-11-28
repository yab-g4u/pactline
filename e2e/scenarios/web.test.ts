import assert from "node:assert/strict";
import test from "node:test";

const baseUrl = process.env.E2E_WEB_URL?.replace(/\/$/, "");

function requireBaseUrl(): string {
  if (!baseUrl) {
    throw new Error("E2E_WEB_URL is required");
  }
  return baseUrl;
}

test("Pactline marketplace renders", { skip: !baseUrl }, async () => {
  const response = await fetch(requireBaseUrl());
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Pactline/);
  assert.match(html, /The trust and settlement layer/);
  assert.match(html, /Providers, with evidence attached/);
  assert.match(html, /Real inference/);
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
