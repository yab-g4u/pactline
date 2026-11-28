import {
  DEFAULT_RPC_URL,
  DEFAULT_SETTLEMENT_FEE_USDC,
  DEVNET_USDC_MINT,
  USDC_DECIMALS,
  usdcToBaseUnits,
} from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET() {
  const feeUsdc = Number(process.env.PACTLINE_SETTLEMENT_FEE_USDC ?? DEFAULT_SETTLEMENT_FEE_USDC);
  const treasury = process.env.PACTLINE_TREASURY?.trim() || null;
  const usdcMint = process.env.PACTLINE_USDC_MINT?.trim() || DEVNET_USDC_MINT;
  const rpcUrl = process.env.PACTLINE_RPC_URL?.trim() || DEFAULT_RPC_URL;

  return Response.json(
    {
      cluster: process.env.NEXT_PUBLIC_SOLANA_CLUSTER ?? "devnet",
      rpcUrl,
      usdcMint,
      usdcDecimals: USDC_DECIMALS,
      treasury,
      feeUsdc: Number.isFinite(feeUsdc) && feeUsdc >= 0 ? feeUsdc : DEFAULT_SETTLEMENT_FEE_USDC,
      feeBaseUnits: usdcToBaseUnits(
        Number.isFinite(feeUsdc) && feeUsdc >= 0 ? feeUsdc : DEFAULT_SETTLEMENT_FEE_USDC,
      ).toString(),
      configured: Boolean(treasury),
      explorerBase: "https://explorer.solana.com",
    },
    { headers: { "cache-control": "no-store" } },
  );
}
