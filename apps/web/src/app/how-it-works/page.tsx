import Link from "next/link";
import { PublicShell } from "@/components/public-shell";

export default function HowItWorksPage() {
  return (
    <PublicShell>
      <div className="subpage-wrap">
        <div className="subpage-hero">
          <span className="kicker">Governance &amp; Rules</span>
          <h1>AI prepares a cited review file. Human committees decide.</h1>
          <p>
            BidBox separates document reading, tender rule locking, deterministic arithmetic, and
            human committee sign-off into verifiable stages. It never awards a contract, never
            ranks bidders, and never names a winner.
          </p>
          <div className="hero-actions">
            <Link className="button primary" href="/app/cases" prefetch={false}>
              Open Review Cases →
            </Link>
            <Link className="button ghost" href="/app/cases/case-et-med-2026-041" prefetch={false}>
              Open Ethiopia Sample Tender
            </Link>
            <Link className="button ghost" href="/app/glossary" prefetch={false}>
              Words Explained
            </Link>
          </div>
        </div>

        <div className="editorial-grid">
          <article className="editorial-card">
            <span className="flow-index">01 / EXTRACT &amp; LOCK</span>
            <h2>Tender rules locked by Gate (a)</h2>
            <p>
              BidBox extracts compliance requirements strictly from the uploaded tender document. A
              named person reviews, edits, or adds committee rules (with a recorded reason) and
              signs Gate (a) before any bid can be evaluated.
            </p>
          </article>

          <article className="editorial-card">
            <span className="flow-index">02 / CITE &amp; VERIFY</span>
            <h2>Evidence or nothing (4 statuses only)</h2>
            <p>
              Every compliance cell shows one of four statuses: Met, Not met, Missing, or Unclear.
              Code verifies every quoted phrase and numeric value against extracted page text;
              unverified findings are discarded automatically.
            </p>
          </article>

          <article className="editorial-card">
            <span className="flow-index">03 / COMPUTE &amp; SIGN</span>
            <h2>Deterministic math &amp; human gates</h2>
            <p>
              Line arithmetic (quantity × unit price), certificate dates, and Median/MAD price
              checks run strictly in TypeScript. Clarifications require Gate (b), and final PDF and
              Markdown report exports require Gate (c).
            </p>
          </article>
        </div>

        <div className="editorial-grid-2" style={{ marginTop: 28 }}>
          <div className="editorial-card">
            <span className="micro">Untrusted Text &amp; PII Protection</span>
            <h3>Company-level records only</h3>
            <p>
              On upload, email addresses, telephone numbers, personal IDs, and signatory names are
              automatically redacted. Prompt-injection text hidden inside vendor PDFs is flagged
              in the UI and ignored.
            </p>
          </div>
          <div className="editorial-card">
            <span className="micro">Honest Operational Status</span>
            <h3>Clear Sandbox &amp; gap labels</h3>
            <p>
              Browser-local cases display a Sandbox badge and mark fictional firms as Synthetic.
              Clarification drafts state &ldquo;Not sent — no email integration connected&rdquo;, and
              missing server API keys return HTTP 503 honestly.
            </p>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
