import type { ProviderProbe } from "./catalog";

export function probeTone(probe: ProviderProbe): "ok" | "warn" | "bad" | "muted" {
  if (probe.status === "ok") return "ok";
  if (probe.status === "degraded") return "warn";
  if (probe.status === "error") return "bad";
  return "muted";
}

export function probeLabel(probe: ProviderProbe): string {
  if (probe.status === "ok") return "Available";
  if (probe.status === "degraded") return "Degraded";
  if (probe.status === "error") return "Unreachable";
  return probe.configured ? "Not probed" : "Key required";
}
