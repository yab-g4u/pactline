import type { ActivityKind, ActivityStatus } from "./activity";

export function activityKindLabel(kind: ActivityKind): string {
  if (kind === "inference") return "Inference";
  if (kind === "payment") return "Payment";
  return "Guarantee";
}

export function activityStatusLabel(status: ActivityStatus): string {
  if (status === "success") return "Success";
  if (status === "failure") return "Failure";
  if (status === "verified") return "Verified";
  if (status === "waived") return "Waived";
  return "Pending";
}

export function activityStatusTone(
  status: ActivityStatus,
): "ok" | "warn" | "bad" | "muted" {
  if (status === "success" || status === "verified") return "ok";
  if (status === "waived") return "warn";
  if (status === "failure") return "bad";
  return "muted";
}
