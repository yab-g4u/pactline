import { SettlementClient } from "@/components/settlement-client";

export default function SettlementPage() {
  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Financials · Settlement</span>
          <h1>USDC Settlement</h1>
          <p className="pa-page-sub">
            Sign devnet SPL USDC transfers from your Solana wallet and verify confirmed balance
            deltas server-side.
          </p>
        </div>
      </div>

      <SettlementClient />
    </div>
  );
}
