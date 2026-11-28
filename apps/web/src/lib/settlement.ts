export interface TokenBalance {
  owner?: string;
  mint: string;
  uiTokenAmount: { amount: string };
}

export interface SettlementBalances {
  preTokenBalances: TokenBalance[] | null | undefined;
  postTokenBalances: TokenBalance[] | null | undefined;
  treasury: string;
  payer: string;
  mint: string;
  expectedBaseUnits: bigint;
}

export interface SettlementVerification {
  verified: boolean;
  receivedBaseUnits: bigint;
  sentBaseUnits: bigint;
  error: string | null;
}

function balanceFor(
  balances: TokenBalance[] | null | undefined,
  owner: string,
  mint: string,
): bigint {
  return (balances ?? [])
    .filter((balance) => balance.owner === owner && balance.mint === mint)
    .reduce((total, balance) => total + BigInt(balance.uiTokenAmount.amount), 0n);
}

export function verifySettlementBalances(input: SettlementBalances): SettlementVerification {
  const receivedBaseUnits =
    balanceFor(input.postTokenBalances, input.treasury, input.mint) -
    balanceFor(input.preTokenBalances, input.treasury, input.mint);
  const sentBaseUnits =
    balanceFor(input.preTokenBalances, input.payer, input.mint) -
    balanceFor(input.postTokenBalances, input.payer, input.mint);

  if (receivedBaseUnits < input.expectedBaseUnits) {
    return {
      verified: false,
      receivedBaseUnits,
      sentBaseUnits,
      error: "USDC received is below the settlement amount",
    };
  }
  if (sentBaseUnits < input.expectedBaseUnits) {
    return {
      verified: false,
      receivedBaseUnits,
      sentBaseUnits,
      error: "The supplied payer did not fund the settlement amount",
    };
  }
  return {
    verified: true,
    receivedBaseUnits,
    sentBaseUnits,
    error: null,
  };
}
