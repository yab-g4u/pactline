import Link from "next/link";
import { createDemoSessionUser, getServerSessionUser } from "@/lib/auth";
import { listPaymentReceipts } from "@/lib/payments/store";

export const dynamic = "force-dynamic";

function truncateMiddle(value: string, start = 6, end = 6): string {
  if (value.length <= start + end + 3) return value;
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

export default async function SettlementHistoryPage() {
  const user = (await getServerSessionUser()) ?? createDemoSessionUser();

  const receipts = listPaymentReceipts(user.id);
  const totalUsdc = receipts.reduce((sum, item) => sum + item.amountUsdc, 0);

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Solana · Payment History</span>
          <h1>Settlement History</h1>
          <p className="pa-page-sub">
            Confirmed Solana devnet USDC transactions verified against the configured treasury SPL
            token account.
          </p>
        </div>
        <Link href="/app/settlement" className="pa-btn primary">
          New USDC Settlement →
        </Link>
      </div>

      <nav className="pa-subnav" aria-label="Solana settlement navigation">
        <Link href="/app/settlement" className="pa-subnav-link">
          USDC Settlement
        </Link>
        <Link href="/app/settlement/history" className="pa-subnav-link active">
          Payment History
        </Link>
      </nav>

      <div className="pa-grid-3" style={{ marginBottom: 22 }}>
        <div className="pa-card">
          <span className="micro">Verified Settlements</span>
          <div className="pa-stat-value">{receipts.length}</div>
          <span className="mono small" style={{ color: "var(--muted)" }}>
            On-chain confirmed receipts
          </span>
        </div>

        <div className="pa-card">
          <span className="micro">Total Verified Volume</span>
          <div className="pa-stat-value">{totalUsdc.toFixed(4)} USDC</div>
          <span className="mono small" style={{ color: "var(--muted)" }}>
            SPL USDC devnet mint
          </span>
        </div>

        <div className="pa-card">
          <span className="micro">Cluster</span>
          <div className="pa-stat-value">Solana Devnet</div>
          <a
            href="https://explorer.solana.com/?cluster=devnet"
            target="_blank"
            rel="noreferrer"
            className="mono small"
            style={{ color: "var(--accent)" }}
          >
            Open Solana Explorer ↗
          </a>
        </div>
      </div>

      {receipts.length === 0 ? (
        <div className="pa-empty-state">
          <span className="kicker">No Verified Settlements Yet</span>
          <h2 style={{ fontSize: 20, fontWeight: 500 }}>
            No on-chain USDC transactions verified yet.
          </h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)", maxWidth: "56ch", lineHeight: 1.55 }}>
            Approve a devnet USDC transfer with your connected Solana wallet or paste a confirmed
            devnet signature on the settlement screen to record a verified payment receipt.
          </p>
          <Link href="/app/settlement" className="pa-btn primary">
            Go to USDC Settlement →
          </Link>
        </div>
      ) : (
        <div className="table-wrap" style={{ marginTop: 0 }}>
          <table className="market-table">
            <thead>
              <tr>
                <th>Verified (UTC)</th>
                <th>Amount</th>
                <th>Payer</th>
                <th>Slot</th>
                <th>Signature</th>
                <th>Inspect</th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((receipt) => (
                <tr key={receipt.signature} style={{ cursor: "default" }}>
                  <td className="mono small">
                    {new Date(receipt.verifiedAt).toISOString().replace("T", " ").slice(0, 19)}
                  </td>
                  <td className="mono small" style={{ fontWeight: 600 }}>
                    {receipt.amountUsdc.toFixed(4)} USDC
                  </td>
                  <td className="mono small">
                    {receipt.payer ? truncateMiddle(receipt.payer, 5, 5) : "—"}
                  </td>
                  <td className="mono small">{receipt.slot}</td>
                  <td className="mono small">{truncateMiddle(receipt.signature, 8, 8)}</td>
                  <td>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <Link
                        href={`/app/settlement/payments/${encodeURIComponent(receipt.signature)}`}
                        className="mono small"
                        style={{ color: "var(--accent)", textDecoration: "underline" }}
                      >
                        Receipt →
                      </Link>
                      <a
                        href={receipt.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mono small"
                        style={{ color: "var(--muted)", textDecoration: "underline" }}
                      >
                        Explorer ↗
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
