import Link from "next/link";
import { PublicShell } from "@/components/public-shell";

export default function RootNotFound() {
  return (
    <PublicShell>
      <div className="subpage-wrap">
        <div className="editorial-card" style={{ maxWidth: 560 }}>
          <span className="kicker">404 / Not Found</span>
          <h1>Page not found</h1>
          <p>
            The page you requested does not exist on BidBox. Return to the home page or open the
            procurement review cases workspace.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
            <Link href="/" className="button ghost small">
              ← Back home
            </Link>
            <Link href="/app/cases" className="button primary small" prefetch={false}>
              Open Cases →
            </Link>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
