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
            The page you requested does not exist on Pactline. Jump to the visual workspace or
            return to the marketplace home page.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
            <Link href="/" className="button ghost small">
              ← Back home
            </Link>
            <Link href="/app/workspace" className="button primary small">
              Open Workspace →
            </Link>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
