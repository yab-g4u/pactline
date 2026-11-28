import assert from "node:assert/strict";
import test from "node:test";

const baseUrl = process.env.E2E_WEB_URL?.replace(/\/$/, "");

function requireBaseUrl(): string {
  if (!baseUrl) {
    throw new Error("E2E_WEB_URL is required");
  }
  return baseUrl;
}

async function guestCookie(): Promise<string> {
  const guest = await fetch(`${requireBaseUrl()}/api/auth/guest`, { method: "POST" });
  assert.equal(guest.status, 200);
  return guest.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

test("Pactline landing page renders", { skip: !baseUrl }, async () => {
  const response = await fetch(requireBaseUrl());
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Pactline/);
  assert.match(html, /AI inference marketplace/);
  assert.match(html, /Discover, compare, and manage AI inference/);
  assert.match(html, /Open the workspace/);
  assert.match(html, /Workspace sign in/);
  assert.match(html, /Main workspace/);
  assert.match(html, /Payments &amp; Guarantees/);
});

test("login page renders wallet and guest access", { skip: !baseUrl }, async () => {
  const response = await fetch(`${requireBaseUrl()}/login`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Sign in to Pactline/);
  assert.match(html, /Continue with wallet/);
  assert.match(html, /Continue as guest/);
});

test("workspace redirects unauthenticated visitors", { skip: !baseUrl }, async () => {
  const response = await fetch(`${requireBaseUrl()}/app`, { redirect: "manual" });
  assert.ok(response.status === 307 || response.status === 308);
  assert.match(response.headers.get("location") ?? "", /\/login$/);
});

test("guest session can open the overview", { skip: !baseUrl }, async () => {
  const cookie = await guestCookie();
  assert.match(cookie, /pactline_session=/);

  const response = await fetch(`${requireBaseUrl()}/app`, {
    headers: { cookie },
  });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Overview/);
  assert.match(html, /Inference requests/);
});

test("inference API requires a workspace session", { skip: !baseUrl }, async () => {
  const response = await fetch(`${requireBaseUrl()}/api/inference`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      providerId: "local",
      modelId: "llama3.2:latest",
      prompt: "test",
    }),
  });
  assert.equal(response.status, 401);
  const body = (await response.json()) as { code?: string };
  assert.equal(body.code, "authentication_required");
});

test("payment verification requires a valid payer", { skip: !baseUrl }, async () => {
  const response = await fetch(`${requireBaseUrl()}/api/payments/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ signature: "1".repeat(64), payer: "not-a-public-key" }),
  });
  assert.equal(response.status, 400);
  const body = (await response.json()) as { verified?: boolean; error?: string };
  assert.equal(body.verified, false);
  assert.match(body.error ?? "", /payer wallet address is invalid/);
});

test("health API reports devnet and the inference providers", { skip: !baseUrl }, async () => {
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
  assert.ok(body.inferenceProviders?.some((provider) => provider.id === "local"));
  assert.ok(body.inferenceProviders?.some((provider) => provider.id === "llm7"));
});
