import assert from "node:assert/strict";
import test from "node:test";
import { parseProviderSpecs } from "../scripts/seed-providers.js";
import { buildSimulation } from "../scripts/simulate-outage.js";

test("seeds valid providers and rejects unsafe endpoints", () => {
  const providers = parseProviderSpecs(["pollinations=https://text.pollinations.ai/models"]);
  assert.equal(providers.length, 1);
  assert.equal(providers[0]?.id, "pollinations");
  assert.equal(providers[0]?.endpoint, "https://text.pollinations.ai/models");
  assert.throws(() => parseProviderSpecs(["bad=ftp://example.com"]), /Unsupported/);
  assert.throws(
    () => parseProviderSpecs(["bad=https://user:secret@example.com"]),
    /credentials/,
  );
});

test("simulates a deterministic outage without blockchain calls", () => {
  const report = buildSimulation("test-provider", 4);
  assert.equal(report.samples.length, 4);
  assert.equal(report.samples[0]?.outcome, "healthy");
  assert.equal(report.samples[0]?.source, "simulated");
  assert.equal(report.incidents.length, 3);
  assert.ok(report.incidents.every((incident) => incident?.state === "open"));
  assert.throws(() => buildSimulation("test-provider", 1), /between 2 and 100/);
});
