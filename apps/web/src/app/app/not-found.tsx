import Link from "next/link";

export default function AppNotFound() {
  return (
    <div className="pa-empty-state" style={{ marginTop: 24 }}>
      <span className="kicker">404 / Resource Not Found</span>
      <h1 style={{ fontSize: 28, fontWeight: 500, letterSpacing: "-0.03em" }}>
        That control-plane route does not exist.
      </h1>
      <p style={{ color: "var(--muted)", fontSize: 14, maxWidth: "46ch" }}>
        The workflow, execution run, provider, or payment record you requested could not be found.
      </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Link href="/app/workspace" className="pa-btn primary">
          Return to Workspace →
        </Link>
        <Link href="/app" className="pa-btn">
          Overview
        </Link>
      </div>
    </div>
  );
}
