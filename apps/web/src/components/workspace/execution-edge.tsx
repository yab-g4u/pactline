"use client";

import { BaseEdge, getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import type { NodeExecutionStatus } from "@/lib/workflow/types";

export type PactlineEdgeData = {
  sourceStatus?: NodeExecutionStatus;
  targetStatus?: NodeExecutionStatus;
  [key: string]: unknown;
};

export type PactlineEdgeType = Edge<PactlineEdgeData, "pactline">;

export function PactlineEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<PactlineEdgeType>) {
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const srcStatus = data?.sourceStatus ?? "idle";
  const dstStatus = data?.targetStatus ?? "idle";

  const isActive =
    srcStatus === "running" ||
    dstStatus === "running" ||
    (srcStatus === "completed" && dstStatus === "queued");
  const isCompleted = srcStatus === "completed" && dstStatus === "completed";
  const isFailed = srcStatus === "failed" || dstStatus === "failed";

  let stroke = selected ? "#151612" : "#b9b4a5";
  let strokeWidth = selected ? 2.4 : 1.75;

  if (isActive) {
    stroke = "#0e7490";
    strokeWidth = 2.4;
  } else if (isFailed) {
    stroke = "#a23b2b";
    strokeWidth = 1.9;
  } else if (isCompleted) {
    stroke = "#1f6b4a";
    strokeWidth = 2.1;
  }

  return (
    <BaseEdge
      id={id}
      path={edgePath}
      className={isActive ? "pw-edge-animated" : undefined}
      style={{
        stroke,
        strokeWidth,
        transition: "stroke 0.2s ease, stroke-width 0.2s ease",
      }}
    />
  );
}
