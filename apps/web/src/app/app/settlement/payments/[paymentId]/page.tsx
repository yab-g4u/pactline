import Link from "next/link";
import { notFound } from "next/navigation";
import {
  DEFAULT_RPC_URL,
  DEFAULT_SETTLEMENT_FEE_USDC,
  DEVNET_USDC_MINT,
} from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function PaymentDetailPage({
  params,
}: {
  params: Promise<{ paymentId: string }>;
}) {
  const { paymentId } = await params;
  const decoded = decodeURIComponent(paymentId).trim();
  if (!decoded || decoded.length < 8) {
    notFound();
  }

  const treasury = process.env.PACTLINE_TREASURY?.trim() || null;
  const mint = process.env.PACTLINE_USDC_MINT?.trim() || DEVNET_USDC_MINT;
  const rpcUrl = process.env.PACTLINE_RPC_URL?.trim() || DEFAULT_RPC_URL;
  const explorerUrl = `https://explorer.solana.com/tx/${encodeURIComponent(decoded)}?cluster=devnet`;

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Financials · Payment Inspection</span>
          <h1>Settlement Transaction</h1>
          <p className="pa-page-sub mono small" style={{ wordBreak: "break-all" }}>
            {decoded}
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/settlement" className="pa-btn">
            ← Settlement
          </Link>
          <a href={explorerUrl} target="_blank" rel="noreferrer" className="pa-btn primary">
            Open in Solana Explorer ↗
          </a>
        </div>
      </div>

      <div className="pa-card">
        <span className="micro">Verification Context</span>
        <p style={{ fontSize: 13.5, color: "var(--muted)", lineHeight: 1.6 }}>
          Pactline does not store synthetic payment ledgers. Confirmed transfers are verified
          against the Solana RPC endpoint by checking SPL token balance changes to the configured
          treasury.
        </p>
        <div className="data-list" style={{ marginTop: 4 }}>
          <div>
            <span>Cluster</span>
            <span className="mono small">devnet</span>
          </div>
          <div>
            <span>RPC Endpoint</span>
            <span className="mono small">{rpcUrl}</span>
          </div>
          <div>
            <span>USDC Mint</span>
            <span className="mono small">{mint}</span>
          </div>
          <div>
            <span>Treasury</span>
            <span className="mono small">{treasury ?? "not configured"}</span>
          </div>
          <div>
            <span>Configured Fee</span>
            <span className="mono small">
              {Number(process.env.PACTLINE_SETTLEMENT_FEE_USDC ?? DEFAULT_SETTLEMENT_FEE_USDC).toFixed(2)} USDC
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
