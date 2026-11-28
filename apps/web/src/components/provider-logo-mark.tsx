"use client";

import { useState } from "react";
import { getProviderLogo, logoFrameBackground, type ProviderLogoSpec } from "@/lib/marketplace/logos";

interface ProviderLogoMarkProps {
  providerId: string;
  providerName: string;
  logoSrc?: string | null;
  frameTone?: ProviderLogoSpec["frameTone"] | null;
  size?: "sm" | "md" | "lg";
}

const SIZE_MAP = {
  sm: { width: 32, height: 20, fontSize: 10 },
  md: { width: 44, height: 26, fontSize: 11 },
  lg: { width: 56, height: 34, fontSize: 13 },
} as const;

export function ProviderLogoMark({
  providerId,
  providerName,
  logoSrc,
  frameTone,
  size = "md",
}: ProviderLogoMarkProps) {
  const [failed, setFailed] = useState(false);
  const spec = getProviderLogo(providerId);
  const resolvedSrc = logoSrc ?? spec?.src ?? null;
  const resolvedTone = frameTone ?? spec?.frameTone ?? "light";
  const dims = SIZE_MAP[size];

  const initials = providerName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  if (!resolvedSrc || failed) {
    return (
      <span
        aria-hidden="true"
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: dims.width,
          height: dims.height,
          borderRadius: 4,
          border: "1px solid var(--pa-line, var(--line-strong))",
          background: "var(--pa-surface-2, var(--paper-2))",
          color: "var(--pa-fg, var(--ink))",
          fontFamily: "var(--pa-mono, var(--mono))",
          fontSize: dims.fontSize,
          fontWeight: 600,
          letterSpacing: "0.04em",
          flexShrink: 0,
        }}
      >
        {initials || providerId.slice(0, 2).toUpperCase()}
      </span>
    );
  }

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: dims.width,
        height: dims.height,
        borderRadius: 4,
        border: "1px solid var(--pa-line, var(--line-strong))",
        background: logoFrameBackground(resolvedTone),
        padding: "2px 4px",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      <img
        src={resolvedSrc}
        alt={`${providerName} logo`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          display: "block",
        }}
      />
    </span>
  );
}
