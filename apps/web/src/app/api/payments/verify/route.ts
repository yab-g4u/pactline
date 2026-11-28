import { Connection, type ParsedTransactionWithMeta } from "@solana/web3.js";
import {
  DEFAULT_RPC_URL,
  DEFAULT_SETTLEMENT_FEE_USDC,
  DEVNET_USDC_MINT,
  usdcToBaseUnits,
} from "@/lib/catalog";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface VerifyBody {
  signature?: unknown;
  payer?: unknown;
}

interface Receipt {
  amountBaseUnits: string;
  slot: number;
  blockTime: number | null;
}

const verifiedSignatures = new Map<string, Receipt>();
const SIGNATURE_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;

function balanceFor(
  balances: Array<{ owner?: string; mint: string; uiTokenAmount: { amount: string } }> | null | undefined,
  owner: string,
  mint: string,
): bigint {
  return (balances ?? [])
    .filter((balance) => balance.owner === owner && balance.mint === mint)
    .reduce((total, balance) => total + BigInt(balance.uiTokenAmount.amount), 0n);
}

export async function POST(request: Request) {
  let body: VerifyBody;
  try {
    body = (await request.json()) as VerifyBody;
  } catch {
    return Response.json({ verified: false, error: "Request body must be JSON" }, { status: 400 });
  }

  if (typeof body.signature !== "string" || !SIGNATURE_PATTERN.test(body.signature)) {
    return Response.json(
      { verified: false, error: "A base58 transaction signature is required" },
      { status: 400 },
    );
  }

  const treasury = process.env.PACTLINE_TREASURY?.trim();
  if (!treasury) {
    return Response.json(
      { verified: false, error: "PACTLINE_TREASURY is not configured" },
      { status: 503 },
    );
  }

  const mint = process.env.PACTLINE_USDC_MINT?.trim() || DEVNET_USDC_MINT;
  const rpcUrl = process.env.PACTLINE_RPC_URL?.trim() || DEFAULT_RPC_URL;
  const feeUsdc = Number(process.env.PACTLINE_SETTLEMENT_FEE_USDC ?? DEFAULT_SETTLEMENT_FEE_USDC);
  const expectedBaseUnits = usdcToBaseUnits(
    Number.isFinite(feeUsdc) && feeUsdc >= 0 ? feeUsdc : DEFAULT_SETTLEMENT_FEE_USDC,
  );

  const signature = body.signature;
  const previous = verifiedSignatures.get(signature);
  if (previous) {
    return Response.json({
      verified: true,
      duplicate: true,
      signature,
      amountBaseUnits: previous.amountBaseUnits,
      slot: previous.slot,
      blockTime: previous.blockTime,
      explorerUrl: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
    });
  }

  const connection = new Connection(rpcUrl, "confirmed");
  let transaction: ParsedTransactionWithMeta | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      transaction = await connection.getParsedTransaction(signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      });
      if (transaction) {
        break;
      }
    } catch (cause) {
      lastError = cause;
    }
    await new Promise((resolve) => setTimeout(resolve, 750));
  }

  if (!transaction) {
    return Response.json(
      {
        verified: false,
        error:
          lastError instanceof Error
            ? lastError.message
            : "Transaction was not found on devnet yet. Wait a moment and verify again.",
      },
      { status: 404 },
    );
  }

  if (transaction.meta?.err) {
    return Response.json(
      {
        verified: false,
        error: "The transaction failed on-chain",
        onChainError: transaction.meta.err,
      },
      { status: 400 },
    );
  }

  const received =
    balanceFor(transaction.meta?.postTokenBalances, treasury, mint) -
    balanceFor(transaction.meta?.preTokenBalances, treasury, mint);

  if (received < expectedBaseUnits) {
    return Response.json(
      {
        verified: false,
        error: "USDC received is below the settlement amount",
        expectedBaseUnits: expectedBaseUnits.toString(),
        receivedBaseUnits: received.toString(),
        signature,
      },
      { status: 400 },
    );
  }

  const receipt: Receipt = {
    amountBaseUnits: received.toString(),
    slot: transaction.slot,
    blockTime: transaction.blockTime ?? null,
  };
  verifiedSignatures.set(signature, receipt);

  return Response.json({
    verified: true,
    duplicate: false,
    signature,
    amountBaseUnits: receipt.amountBaseUnits,
    expectedBaseUnits: expectedBaseUnits.toString(),
    slot: receipt.slot,
    blockTime: receipt.blockTime,
    payer: typeof body.payer === "string" ? body.payer : null,
    explorerUrl: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
  });
}
