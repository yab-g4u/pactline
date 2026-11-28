import Link from "next/link";
import { SettlementClient } from "@/components/settlement-client";

export default function SettlementPage() {
  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Solana · Settlement</span>
          <h1>USDC Settlement</h1>
          <p className="pa-page-sub">
            Sign devnet SPL USDC transfers from your Solana wallet and verify confirmed balance
            deltas server-side.
          </p>
        </div>
      </div>

      <nav className="pa-subnav" aria-label="Solana settlement navigation">
        <Link href="/app/settlement" className="pa-subnav-link active">
          USDC Settlement
        </Link>
        <Link href="/app/settlement/history" className="pa-subnav-link">
          Payment History
        </Link>
      </nav>

      <SettlementClient />
    </div>
  );
}
