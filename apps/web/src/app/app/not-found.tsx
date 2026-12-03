import Link from "next/link";

export default function AppNotFound() {
  return (
    <div className="pa-empty-state" style={{ marginTop: 24 }}>
      <span className="pa-kicker">404 / Case Not Found</span>
      <h1 style={{ fontSize: 28, fontWeight: 500, letterSpacing: "-0.03em" }}>
        That BidBox review route does not exist.
      </h1>
      <p style={{ color: "var(--muted)", fontSize: 14, maxWidth: "46ch" }}>
        The procurement case, audit entry, or review panel you requested could not be found.
      </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Link href="/app/cases" className="pa-btn primary">
          Return to Cases →
        </Link>
        <Link href="/app" className="pa-btn">
          Overview
        </Link>
      </div>
    </div>
  );
}
