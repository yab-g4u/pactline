import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSessionUser } from "@/lib/auth";
import {
  DEFAULT_RPC_URL,
  DEFAULT_SETTLEMENT_FEE_USDC,
  DEVNET_USDC_MINT,
} from "@/lib/catalog";
import { getPaymentReceipt } from "@/lib/payments/store";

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

  const user = await getServerSessionUser();
  const receipt = getPaymentReceipt(decoded, user?.id);

  const treasury = receipt?.treasury ?? (process.env.PACTLINE_TREASURY?.trim() || null);
  const mint = receipt?.mint ?? (process.env.PACTLINE_USDC_MINT?.trim() || DEVNET_USDC_MINT);
  const rpcUrl = process.env.PACTLINE_RPC_URL?.trim() || DEFAULT_RPC_URL;
  const explorerUrl =
    receipt?.explorerUrl ??
    `https://explorer.solana.com/tx/${encodeURIComponent(decoded)}?cluster=devnet`;

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="pa-kicker">Solana · Payment Inspection</span>
          <h1>Settlement Transaction</h1>
          <p className="pa-page-sub mono small" style={{ wordBreak: "break-all" }}>
            {decoded}
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/app/settlement" className="pa-btn">
            ← USDC Settlement
          </Link>
          <Link href="/app/settlement/history" className="pa-btn">
            Payment History
          </Link>
          <a href={explorerUrl} target="_blank" rel="noreferrer" className="pa-btn primary">
            Open in Solana Explorer ↗
          </a>
        </div>
      </div>

      <div className="pa-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span className="micro">Verification Context</span>
          <span className={`pa-badge ${receipt ? "ok" : ""}`}>
            {receipt ? "Verified on-chain" : "Not verified locally"}
          </span>
        </div>
        <p style={{ fontSize: 13.5, color: "var(--pa-t2)", lineHeight: 1.6 }}>
          {receipt
            ? "This settlement signature passed server-side Solana RPC verification by confirming an SPL USDC balance increase on the configured treasury account."
            : "This signature has not been verified in the local receipt store yet. Submit it via USDC Settlement to verify treasury SPL token balance changes against Solana devnet RPC."}
        </p>
        <div className="data-list" style={{ marginTop: 4 }}>
          {receipt ? (
            <>
              <div>
                <span>Settled Amount</span>
                <span className="mono small" style={{ fontWeight: 600 }}>
                  {receipt.amountUsdc.toFixed(4)} USDC ({receipt.amountBaseUnits} base units)
                </span>
              </div>
              <div>
                <span>Confirmed Slot</span>
                <span className="mono small">{receipt.slot}</span>
              </div>
              <div>
                <span>Payer</span>
                <span className="mono small">{receipt.payer ?? "—"}</span>
              </div>
              <div>
                <span>Verified At (UTC)</span>
                <span className="mono small">
                  {new Date(receipt.verifiedAt).toISOString().replace("T", " ").slice(0, 19)}
                </span>
              </div>
            </>
          ) : null}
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
