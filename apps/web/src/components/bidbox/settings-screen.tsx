"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, RotateCcw } from "lucide-react";
import {
  loadTokenPricing,
  resetSandboxAll,
  saveTokenPricing,
} from "@/lib/bidbox/client-store";
import { useOnboarding } from "./onboarding-provider";

export function SettingsScreenClient({
  backendConfigured,
  geminiConfigured,
  groqConfigured,
  searxngConfigured,
}: {
  backendConfigured: boolean;
  geminiConfigured: boolean;
  groqConfigured: boolean;
  searxngConfigured: boolean;
}) {
  const { openGuide, restartTour } = useOnboarding();
  const [inputPrice, setInputPrice] = useState("0.15");
  const [outputPrice, setOutputPrice] = useState("0.6");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const p = loadTokenPricing();
    setInputPrice(String(p.inputUsdPerMillion));
    setOutputPrice(String(p.outputUsdPerMillion));
  }, []);

  function handleSavePricing(e: FormEvent) {
    e.preventDefault();
    const nextIn = Number(inputPrice);
    const nextOut = Number(outputPrice);
    if (!Number.isFinite(nextIn) || !Number.isFinite(nextOut) || nextIn < 0 || nextOut < 0) {
      return;
    }
    saveTokenPricing({
      inputUsdPerMillion: nextIn,
      outputUsdPerMillion: nextOut,
    });
    setNotice("Updated cost estimate rates saved in local workspace.");
  }

  async function handleResetSandbox() {
    setBusy(true);
    try {
      await resetSandboxAll();
      setNotice("Synthetic sample tenders and audit history restored.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="pa-page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="pa-kicker">Workspace Configuration</span>
          <h1>Settings</h1>
          <p className="pa-page-sub">
            Manage workspace connectivity, reference resources, audit tools, and sandbox sample
            data.
          </p>
        </div>
      </div>

      {notice ? (
        <div
          className="pa-card"
          style={{
            borderColor: "rgba(18, 128, 74, 0.35)",
            background: "var(--pa-ok-soft)",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 14px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <CheckCircle2 size={15} style={{ color: "var(--pa-ok)" }} />
            <span>{notice}</span>
          </div>
          <button type="button" className="pa-btn small" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="pa-grid-2" style={{ alignItems: "start" }}>
        {/* Connectivity */}
        <section className="pa-section-panel">
          <div>
            <span className="pa-kicker">Environment</span>
            <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
              Connected services
            </h2>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Backend API storage</span>
              <span className={backendConfigured ? "pa-badge ok" : "pa-badge"}>
                {backendConfigured ? "Connected" : "Local browser sandbox"}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Document extraction assistant</span>
              <span className={geminiConfigured ? "pa-badge ok" : "pa-badge"}>
                {geminiConfigured ? "Configured" : "Not configured"}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Plain-language explanation service</span>
              <span className={groqConfigured ? "pa-badge ok" : "pa-badge"}>
                {groqConfigured ? "Configured" : "Not configured"}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>External reference search</span>
              <span className={searxngConfigured ? "pa-badge ok" : "pa-badge"}>
                {searxngConfigured ? "Configured" : "Not configured"}
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Email / messaging delivery</span>
              <span className="pa-badge">Not connected (manual export)</span>
            </div>
          </div>

          <div style={{ paddingTop: 4 }}>
            <Link href="/app/integrations" className="pa-btn small">
              View Technical Integrations
              <ArrowRight size={13} />
            </Link>
          </div>
        </section>

        {/* Reference & Audit Tools */}
        <section className="pa-section-panel">
          <div>
            <span className="pa-kicker">Records &amp; Reference</span>
            <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
              Audit &amp; guidance
            </h2>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                padding: "11px 0",
                flexWrap: "wrap",
              }}
            >
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--pa-fg)" }}>
                  Getting Started Guide
                </div>
                <div style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 2 }}>
                  Reopen the first-tender walkthrough checklist, status definitions, or product tour.
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className="pa-btn small" onClick={openGuide}>
                  Open Guide
                </button>
                <button type="button" className="pa-btn small" onClick={restartTour}>
                  Restart Tour
                </button>
              </div>
            </div>
            {[
              {
                href: "/app/audit",
                title: "Full Audit Log Console",
                desc: "Inspect SHA-256 hash chain entries and verify tamper integrity.",
              },
              {
                href: "/app/glossary",
                title: "Procurement Glossary",
                desc: "Plain-language definitions of tender evaluation terms.",
              },
              {
                href: "/docs",
                title: "Documentation",
                desc: "Architecture notes, API routes, and governance guide.",
              },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  padding: "11px 0",
                  borderTop: "1px solid var(--pa-line)",
                }}
              >
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--pa-fg)" }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--pa-t2)", marginTop: 2 }}>
                    {item.desc}
                  </div>
                </div>
                <ArrowRight size={14} style={{ color: "var(--pa-mute)", flexShrink: 0 }} />
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* Cost Estimate Rates */}
      <form onSubmit={handleSavePricing} className="pa-section-panel">
        <div>
          <span className="pa-kicker">Usage Estimation</span>
          <h2 style={{ fontSize: 17, fontWeight: 500, marginTop: 2 }}>
            Optional AI token cost rates (USD / 1M tokens)
          </h2>
        </div>
        <div className="pa-grid-3" style={{ alignItems: "end" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Input Rate</span>
            <input
              type="number"
              step="0.01"
              min="0"
              className="pa-input"
              value={inputPrice}
              onChange={(e) => setInputPrice(e.target.value)}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span className="pa-kicker">Output Rate</span>
            <input
              type="number"
              step="0.01"
              min="0"
              className="pa-input"
              value={outputPrice}
              onChange={(e) => setOutputPrice(e.target.value)}
            />
          </label>
          <div>
            <button type="submit" className="pa-btn small primary">
              Save Rates
            </button>
          </div>
        </div>
      </form>

      {/* Sandbox Reset */}
      <section className="pa-section-panel">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <span className="pa-kicker">Sandbox Sample Data</span>
            <h2 style={{ fontSize: 16, fontWeight: 500, marginTop: 2 }}>
              Restore synthetic demonstration tenders
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 2 }}>
              Resets browser-stored tenders and the local audit chain back to the original sample
              dataset.
            </p>
          </div>
          <button
            type="button"
            className="pa-btn small"
            onClick={handleResetSandbox}
            disabled={busy}
          >
            <RotateCcw size={13} />
            {busy ? "Restoring…" : "Reset Synthetic Sandbox"}
          </button>
        </div>
      </section>
    </div>
  );
}
