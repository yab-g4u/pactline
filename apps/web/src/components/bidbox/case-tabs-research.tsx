"use client";

import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  ExternalLink,
  Globe,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  executeGroqExplainability,
  pinSearchResultToCase,
  saveExplainableBriefToCase,
} from "@/lib/bidbox/client-store";
import { buildDeterministicCaseSummaryBrief } from "@/lib/bidbox/explainable-ai";
import {
  sanitizeExternalHttpUrl,
  type ProcurementSearchCategory,
} from "@/lib/bidbox/search-guard";
import { COUNTRY_PROFILES } from "@/lib/bidbox/seed-data";
import type {
  BidBoxCase,
  ExplainableBrief,
  SearxngSearchResult,
} from "@/lib/bidbox/types";

function BriefCard({ brief }: { brief: ExplainableBrief }) {
  return (
    <div
      style={{
        border: "1px solid var(--pa-line)",
        borderRadius: 6,
        padding: 14,
        background: "var(--pa-bg)",
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <div>
          <strong style={{ fontSize: 14.5 }}>{brief.subject}</strong>
          <div style={{ fontSize: 12, color: "var(--pa-mute)", marginTop: 2 }}>
            Prompt: {brief.question}
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span className={brief.provider === "groq" ? "pa-badge ok" : "pa-badge accent"}>
            {brief.provider === "groq" ? `Groq · ${brief.model}` : brief.model}
          </span>
          <span className="pa-num" style={{ fontSize: 11, color: "var(--pa-mute)", alignSelf: "center" }}>
            {brief.createdAt.slice(0, 19).replace("T", " ")} UTC
          </span>
        </div>
      </div>

      <p style={{ fontSize: 13.5, lineHeight: 1.55 }}>{brief.plainSummary}</p>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span className="pa-kicker">Key Evidence Factors</span>
        {brief.factors.map((f, idx) => (
          <div
            key={`${brief.id}_f_${idx}`}
            style={{
              padding: "8px 10px",
              borderRadius: 4,
              background: "var(--pa-surface)",
              border: "1px solid var(--pa-line)",
              fontSize: 12.5,
            }}
          >
            <strong>{f.label}:</strong> {f.observation}
            {f.citation ? (
              <div
                className="pa-num"
                style={{ fontSize: 11, color: "var(--pa-ac)", marginTop: 3 }}
              >
                Citation: {f.citation}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div
        style={{
          padding: "8px 10px",
          borderRadius: 4,
          background: "var(--pa-ac-soft)",
          border: "1px solid rgba(79, 93, 224, 0.25)",
          fontSize: 12.5,
        }}
      >
        <strong>Committee next step:</strong> {brief.committeeNextStep}
      </div>
    </div>
  );
}

export function CaseResearchAndExplainTab({
  c,
  groqConfigured,
  searxngConfigured,
  onCaseUpdated,
}: {
  c: BidBoxCase;
  groqConfigured: boolean;
  searxngConfigured: boolean;
  onCaseUpdated: (next: BidBoxCase, notice?: string) => void;
}) {
  const profile = COUNTRY_PROFILES[c.country];
  const deterministicSummary = buildDeterministicCaseSummaryBrief(c);

  const [question, setQuestion] = useState(
    `Explain the compliance gaps, arithmetic mismatches, and price outliers in ${c.referenceNumber} for the committee.`,
  );
  const [groqBusy, setGroqBusy] = useState(false);
  const [groqError, setGroqError] = useState<string | null>(null);
  const [rateInfo, setRateInfo] = useState<string | null>(null);

  const firstItemName = c.priceLineItems[0]?.itemName ?? "Amoxicillin 500mg capsules";
  const firstBidderName = c.bidders[0]?.companyName ?? "pharmaceutical supplier";

  const [searchQuery, setSearchQuery] = useState(
    `${firstItemName} WHO MSH international reference unit price`,
  );
  const [searchCategory, setSearchCategory] =
    useState<ProcurementSearchCategory>("reference_pricing");
  const [instanceUrl, setInstanceUrl] = useState("");
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [scopedPreview, setScopedPreview] = useState<string | null>(null);
  const [searchMode, setSearchMode] = useState<string | null>(null);
  const [enginesUsed, setEnginesUsed] = useState<string[]>([]);
  const [directLinks, setDirectLinks] = useState<Array<{ label: string; url: string }>>([]);
  const [searchResults, setSearchResults] = useState<SearxngSearchResult[]>([]);

  async function handleAskGroq(e: FormEvent) {
    e.preventDefault();
    if (!question.trim() || groqBusy) return;
    setGroqBusy(true);
    setGroqError(null);
    try {
      const res = await executeGroqExplainability({
        caseId: c.id,
        subject: `${c.referenceNumber} — Procurement Explainability`,
        question: question.trim(),
        searchResults: searchResults.length > 0 ? searchResults : undefined,
      });
      if (res.rateLimit) {
        setRateInfo(
          `Groq rate limit remaining: ${res.rateLimit.remaining}/${res.rateLimit.limit} per min`,
        );
      }
      onCaseUpdated(
        res.updatedCase,
        `Generated natural-language Explainable AI brief via Groq (${res.telemetry.model}).`,
      );
    } catch (cause) {
      setGroqError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setGroqBusy(false);
    }
  }

  async function handleSaveDeterministicSummary() {
    const updated = await saveExplainableBriefToCase(c.id, deterministicSummary);
    onCaseUpdated(
      updated,
      "Saved deterministic natural-language brief into the case record and PDF report pack.",
    );
  }

  async function runSearch(e?: FormEvent) {
    if (e) e.preventDefault();
    if (!searchQuery.trim() || searchBusy) return;
    setSearchBusy(true);
    setSearchError(null);
    setScopedPreview(null);
    try {
      const res = await fetch("/api/bidbox/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          query: searchQuery.trim(),
          category: searchCategory,
          limit: 8,
          instanceUrl: instanceUrl.trim() || undefined,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        mode?: string;
        enginesUsed?: string[];
        directSearxngLinks?: Array<{ label: string; url: string }>;
        scopedQuery?: string;
        results?: SearxngSearchResult[];
        rateLimit?: { limit: number; remaining: number };
      };
      if (payload.rateLimit) {
        setRateInfo(
          `Search rate limit remaining: ${payload.rateLimit.remaining}/${payload.rateLimit.limit} per min`,
        );
      }
      if (!res.ok) {
        if (payload.scopedQuery) setScopedPreview(payload.scopedQuery);
        setSearchResults([]);
        setSearchMode(null);
        setEnginesUsed([]);
        setDirectLinks([]);
        setSearchError(payload.error || `Search returned HTTP ${res.status}`);
        return;
      }
      setScopedPreview(payload.scopedQuery ?? searchQuery.trim());
      setSearchMode(payload.mode ?? null);
      setEnginesUsed(payload.enginesUsed ?? []);
      setDirectLinks(payload.directSearxngLinks ?? []);
      setSearchResults(payload.results ?? []);
    } catch (cause) {
      setSearchError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSearchBusy(false);
    }
  }

  async function handlePinResult(item: SearxngSearchResult) {
    try {
      const updated = await pinSearchResultToCase(c.id, searchQuery, item);
      onCaseUpdated(updated, `Pinned external procurement reference "${item.title}" to case.`);
    } catch (cause) {
      setSearchError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function handleExplainSearchWithGroq() {
    if (searchResults.length === 0 || groqBusy) return;
    setGroqBusy(true);
    setGroqError(null);
    try {
      const res = await executeGroqExplainability({
        caseId: c.id,
        subject: `External Procurement Search Brief: ${searchQuery.slice(0, 80)}`,
        question: `Explain how these SearXNG procurement search results compare with the quotes and compliance evidence in tender ${c.referenceNumber}.`,
        searchResults,
      });
      onCaseUpdated(
        res.updatedCase,
        `Synthesized SearXNG procurement results in natural language via Groq (${res.telemetry.model}).`,
      );
    } catch (cause) {
      setGroqError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setGroqBusy(false);
    }
  }

  const presetPrompts = [
    `Explain why price outliers and arithmetic mismatches in ${c.referenceNumber} are flagged for committee review.`,
    `Summarize all Missing, Not met, and Unclear compliance findings in ${c.referenceNumber} and cite page references for Gate (b).`,
    `Explain certificate expiry and ${profile.regulatorAcronym} GMP compliance evidence across all submissions.`,
  ];

  const presetSearches: Array<{
    label: string;
    category: ProcurementSearchCategory;
    query: string;
  }> = [
    {
      label: `Reference Price: ${firstItemName}`,
      category: "reference_pricing",
      query: `${firstItemName} WHO MSH essential medicines reference unit price`,
    },
    {
      label: `${profile.regulatorAcronym} / WHO GMP Check`,
      category: "regulatory_gmp",
      query: `${profile.regulatorAcronym} ${profile.name} pharmaceutical GMP marketing authorization procurement`,
    },
    {
      label: `Supplier Debarment Check`,
      category: "supplier_registry",
      query: `${firstBidderName} public procurement supplier debarment sanctions list`,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Explainable AI Section */}
      <div className="pa-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div>
            <span className="pa-kicker">
              Natural-Language Explainable AI · Strict Procurement Scope · Rate Limited (20/min)
            </span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Committee Explainable AI (XAI)
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 3 }}>
              Translates compliance cells, certificate dates, arithmetic corrections, and MAD price
              outliers into plain committee language without ranking bidders or recommending an award.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span className={groqConfigured ? "pa-badge ok" : "pa-badge warn"}>
              {groqConfigured
                ? "Groq Live (20 req/min)"
                : "Groq Unconfigured (Set GROQ_API_KEY in Secrets)"}
            </span>
            {rateInfo ? <span className="pa-badge">{rateInfo}</span> : null}
          </div>
        </div>

        <form
          onSubmit={handleAskGroq}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            padding: 12,
            borderRadius: 6,
            border: "1px solid var(--pa-line)",
            background: "var(--pa-bg)",
          }}
        >
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {presetPrompts.map((p, idx) => (
              <button
                key={idx}
                type="button"
                className="pa-btn small"
                onClick={() => setQuestion(p)}
              >
                {idx === 0
                  ? "Explain Price Outliers & Math"
                  : idx === 1
                    ? "Summarize Gate (b) Gaps"
                    : `Explain ${profile.regulatorAcronym} & Date Checks`}
              </button>
            ))}
          </div>

          <textarea
            className="pa-input"
            rows={2}
            style={{ height: "auto", padding: "8px 10px" }}
            placeholder="Ask a public procurement review question (e.g., Explain why ORS pricing or GMP certificates were flagged)..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={400}
            required
          />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <span style={{ fontSize: 11.5, color: "var(--pa-mute)" }}>
              Off-topic coding, personal, or non-procurement prompts are blocked automatically.
            </span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="pa-btn small"
                onClick={handleSaveDeterministicSummary}
              >
                <ShieldCheck size={13.5} />
                Pin Deterministic XAI Brief to Report
              </button>
              <button
                type="submit"
                className="pa-btn primary small"
                disabled={groqBusy}
              >
                <Sparkles size={13.5} />
                {groqBusy ? "Generating XAI Brief…" : "Explain with Groq AI"}
              </button>
            </div>
          </div>
        </form>

        {groqError ? (
          <div className="error-box" style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{groqError}</span>
          </div>
        ) : null}

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <BriefCard brief={deterministicSummary} />
          {(c.explainableBriefs ?? []).map((b) => (
            <BriefCard key={b.id} brief={b} />
          ))}
        </div>
      </div>

      {/* SearXNG Procurement Search Section */}
      <div className="pa-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div>
            <span className="pa-kicker">
              SearXNG &amp; Open Procurement Search · No API Key Required · Rate Limited (25/min)
            </span>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginTop: 4 }}>
              Procurement &amp; Regulatory Lookup (SearXNG)
            </h2>
            <p style={{ fontSize: 13, color: "var(--pa-t2)", marginTop: 3 }}>
              Works with zero API key via SearXNG metasearch and open procurement/medicine registries
              (World Bank Procurement, OpenFDA, Wikipedia) to verify {profile.regulatorAcronym} / WHO
              GMP status, benchmark prices, and supplier history.
            </p>
          </div>
          <span className="pa-badge ok">
            {searxngConfigured
              ? "SearXNG Custom + Open Index (No API Key · 25 req/min)"
              : "SearXNG & Open Index Live (No API Key · 25 req/min)"}
          </span>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {presetSearches.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="pa-btn small"
              onClick={() => {
                setSearchCategory(preset.category);
                setSearchQuery(preset.query);
              }}
            >
              <Globe size={12.5} />
              {preset.label}
            </button>
          ))}
        </div>

        <form onSubmit={runSearch} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="pa-grid-3" style={{ alignItems: "end" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, gridColumn: "span 2" }}>
              <span className="pa-kicker">Procurement Search Query</span>
              <input
                className="pa-input"
                placeholder="e.g. Amoxicillin 500mg WHO MSH reference unit price or EFDA GMP"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                maxLength={400}
                required
              />
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <select
                className="pa-select"
                value={searchCategory}
                onChange={(e) =>
                  setSearchCategory(e.target.value as ProcurementSearchCategory)
                }
              >
                <option value="reference_pricing">Medicine Reference Prices</option>
                <option value="regulatory_gmp">Regulatory &amp; GMP</option>
                <option value="supplier_registry">Supplier Debarment</option>
                <option value="all_procurement">All Public Procurement</option>
              </select>
              <button
                type="submit"
                className="pa-btn primary"
                style={{ flexShrink: 0 }}
                disabled={searchBusy}
              >
                <Search size={13.5} />
                {searchBusy ? "Searching…" : "Search"}
              </button>
            </div>
          </div>

          <label style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 460 }}>
            <span className="pa-kicker" style={{ fontSize: 10.5 }}>
              Optional SearXNG Instance URL (leave blank to auto-query without an API key)
            </span>
            <input
              className="pa-input"
              style={{ height: 32, fontSize: 12 }}
              placeholder="e.g. https://your-searxng-host.org (no API key needed)"
              value={instanceUrl}
              onChange={(e) => setInstanceUrl(e.target.value)}
            />
          </label>
        </form>

        {scopedPreview ? (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
              fontSize: 11.5,
              color: "var(--pa-t2)",
            }}
          >
            <div className="pa-num">
              Scope: <code>{scopedPreview}</code>
              {searchMode ? ` · Source: ${searchMode}` : ""}
              {enginesUsed.length > 0 ? ` (${enginesUsed.join(", ")})` : ""}
            </div>
            {directLinks.length > 0 ? (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {directLinks.map((dl) => {
                  const safeLink = sanitizeExternalHttpUrl(dl.url);
                  if (!safeLink) return null;
                  return (
                    <a
                      key={dl.url}
                      href={safeLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pa-btn small"
                    >
                      <ExternalLink size={11} />
                      Open in {dl.label}
                    </a>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        {searchError ? (
          <div
            style={{
              border: "1px solid rgba(158, 98, 0, 0.35)",
              background: "var(--pa-warn-soft)",
              borderRadius: 6,
              padding: 12,
              fontSize: 13,
              color: "var(--pa-t1)",
            }}
          >
            <strong>Search status:</strong> {searchError}
          </div>
        ) : null}

        {searchResults.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <span className="pa-kicker">
                SearXNG Results ({searchResults.length})
              </span>
              <button
                type="button"
                className="pa-btn small"
                onClick={handleExplainSearchWithGroq}
                disabled={groqBusy || !groqConfigured}
                title={
                  groqConfigured
                    ? "Ask Groq to explain how these search findings relate to the active tender"
                    : "Configure GROQ_API_KEY in Secrets to synthesize search results with Groq"
                }
              >
                <Sparkles size={13} />
                Explain Results with Groq AI
              </button>
            </div>

            {searchResults.map((item) => {
              const safeHref = sanitizeExternalHttpUrl(item.url);
              return (
                <div
                  key={item.url}
                  style={{
                    border: "1px solid var(--pa-line)",
                    borderRadius: 6,
                    padding: 12,
                    background: "var(--pa-bg)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: 14 }}>{item.title}</strong>
                      <div style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
                        <span className="pa-badge">{item.engine}</span>
                        {item.publishedDate ? (
                          <span className="pa-badge">{item.publishedDate}</span>
                        ) : null}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      {safeHref ? (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pa-btn small"
                        >
                          <ExternalLink size={12} />
                          Source
                        </a>
                      ) : null}
                      <button
                        type="button"
                        className="pa-btn small"
                        onClick={() => handlePinResult(item)}
                      >
                        <BookmarkPlus size={12.5} />
                        Pin to Case
                      </button>
                    </div>
                  </div>
                  <p style={{ fontSize: 12.5, color: "var(--pa-t2)" }}>{item.snippet}</p>
                </div>
              );
            })}
          </div>
        ) : null}

        {(c.pinnedSearchFindings ?? []).length > 0 ? (
          <div
            style={{
              borderTop: "1px solid var(--pa-line)",
              paddingTop: 12,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <span className="pa-kicker">
              Pinned External References ({c.pinnedSearchFindings?.length})
            </span>
            {(c.pinnedSearchFindings ?? []).map((pin) => {
              const safeHref = sanitizeExternalHttpUrl(pin.url);
              return (
                <div
                  key={pin.id}
                  style={{
                    border: "1px solid var(--pa-line)",
                    borderRadius: 4,
                    padding: 10,
                    background: "var(--pa-surface)",
                    fontSize: 12.5,
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <CheckCircle2 size={13} style={{ color: "var(--pa-ok)" }} />
                      <strong>{pin.title}</strong>
                    </div>
                    <div style={{ color: "var(--pa-t2)", marginTop: 2 }}>{pin.snippet}</div>
                  </div>
                  {safeHref ? (
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pa-btn small"
                    >
                      <ExternalLink size={12} />
                      Open
                    </a>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
