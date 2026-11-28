import { usdcToBaseUnits } from "./catalog";

interface WalletPublicKey {
  toBase58(): string;
}

interface WalletSignResult {
  signature: Uint8Array;
  publicKey?: WalletPublicKey;
}

interface InjectedWallet {
  publicKey?: WalletPublicKey | null;
  isPhantom?: boolean;
  isSolflare?: boolean;
  connect(options?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: WalletPublicKey }>;
  disconnect?(): Promise<void>;
  signMessage?(
    message: Uint8Array,
    display?: "utf8" | "hex",
  ): Promise<Uint8Array | WalletSignResult>;
  signAndSendTransaction?(
    transaction: unknown,
  ): Promise<string | { signature: string }>;
  signTransaction?(transaction: unknown): Promise<unknown>;
}

declare global {
  interface Window {
    phantom?: { solana?: InjectedWallet };
    solana?: InjectedWallet;
    solflare?: InjectedWallet;
  }
}

export function getInjectedWallet(): InjectedWallet | null {
  if (typeof window === "undefined") {
    return null;
  }
  return window.phantom?.solana ?? window.solflare ?? window.solana ?? null;
}

export function walletName(wallet: InjectedWallet): string {
  if (wallet.isPhantom) return "Phantom";
  if (wallet.isSolflare) return "Solflare";
  return "Solana wallet";
}

export async function connectWallet(): Promise<{ address: string; name: string }> {
  const wallet = getInjectedWallet();
  if (!wallet) {
    throw new Error("No injected Solana wallet found. Install Phantom or Solflare.");
  }
  const result = await wallet.connect();
  return {
    address: result.publicKey.toBase58(),
    name: walletName(wallet),
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

export async function signAuthMessage(
  message: string,
): Promise<{ address: string; signature: string }> {
  const wallet = getInjectedWallet();
  if (!wallet) {
    throw new Error("No injected Solana wallet found. Install Phantom or Solflare.");
  }
  if (!wallet.signMessage) {
    throw new Error("This wallet does not support message signing. Try Phantom or Solflare.");
  }

  const connected = wallet.publicKey ?? (await wallet.connect()).publicKey;
  const result = await wallet.signMessage(new TextEncoder().encode(message), "utf8");
  const signature = result instanceof Uint8Array ? result : result.signature;

  return {
    address: connected.toBase58(),
    signature: bytesToBase64(signature),
  };
}

export async function restoreWallet(): Promise<{ address: string; name: string } | null> {
  const wallet = getInjectedWallet();
  if (!wallet) {
    return null;
  }
  if (wallet.publicKey) {
    return {
      address: wallet.publicKey.toBase58(),
      name: walletName(wallet),
    };
  }
  try {
    const result = await wallet.connect({ onlyIfTrusted: true });
    return {
      address: result.publicKey.toBase58(),
      name: walletName(wallet),
    };
  } catch {
    return null;
  }
}

export async function disconnectWallet(): Promise<void> {
  await getInjectedWallet()?.disconnect?.();
}

export async function getUsdcBalance(request: {
  rpcUrl: string;
  usdcMint: string;
  owner: string;
}): Promise<{ amount: number; decimals: number } | null> {
  const [{ Connection, PublicKey }, splToken] = await Promise.all([
    import("@solana/web3.js"),
    import("@solana/spl-token"),
  ]);
  const connection = new Connection(request.rpcUrl, "confirmed");
  const mint = new PublicKey(request.usdcMint);
  const owner = new PublicKey(request.owner);
  const account = splToken.getAssociatedTokenAddressSync(mint, owner, false);
  try {
    const balance = await connection.getTokenAccountBalance(account);
    return {
      amount: Number(balance.value.amount) / 10 ** balance.value.decimals,
      decimals: balance.value.decimals,
    };
  } catch {
    return null;
  }
}

export async function getSolBalance(request: {
  rpcUrl: string;
  owner: string;
}): Promise<number | null> {
  const { Connection, PublicKey } = await import("@solana/web3.js");
  try {
    const connection = new Connection(request.rpcUrl, "confirmed");
    const balance = await connection.getBalance(new PublicKey(request.owner));
    return balance / 1_000_000_000;
  } catch {
    return null;
  }
}

export interface UsdcPaymentRequest {
  rpcUrl: string;
  usdcMint: string;
  treasury: string;
  amountUsdc: number;
}

export interface UsdcPaymentResult {
  signature: string;
  payer: string;
}

export async function payUsdc(request: UsdcPaymentRequest): Promise<UsdcPaymentResult> {
  const wallet = getInjectedWallet();
  if (!wallet) {
    throw new Error("No injected Solana wallet found. Install Phantom or Solflare.");
  }

  const [{ Connection, PublicKey, Transaction }, splToken] = await Promise.all([
    import("@solana/web3.js"),
    import("@solana/spl-token"),
  ]);

  const connected = wallet.publicKey ?? (await wallet.connect()).publicKey;
  const payer = new PublicKey(connected.toBase58());
  const mint = new PublicKey(request.usdcMint);
  const treasury = new PublicKey(request.treasury);
  const amount = usdcToBaseUnits(request.amountUsdc);
  if (amount <= 0n) {
    throw new Error("Settlement amount must be greater than zero");
  }

  const connection = new Connection(request.rpcUrl, "confirmed");
  const source = splToken.getAssociatedTokenAddressSync(mint, payer, false);
  const destination = splToken.getAssociatedTokenAddressSync(mint, treasury, false);

  let balance: bigint;
  try {
    const account = await connection.getTokenAccountBalance(source);
    balance = BigInt(account.value.amount);
  } catch {
    throw new Error(
      "This wallet has no devnet USDC token account. Get devnet USDC from Circle's faucet first.",
    );
  }
  if (balance < amount) {
    throw new Error(
      `Insufficient devnet USDC. Balance is ${(Number(balance) / 1_000_000).toFixed(2)} USDC; settlement needs ${request.amountUsdc.toFixed(2)} USDC.`,
    );
  }

  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({ feePayer: payer, recentBlockhash: blockhash });
  transaction.add(
    splToken.createAssociatedTokenAccountIdempotentInstruction(
      payer,
      destination,
      treasury,
      mint,
    ),
    splToken.createTransferCheckedInstruction(
      source,
      mint,
      destination,
      payer,
      amount,
      6,
    ),
  );

  let signature: string;
  if (wallet.signAndSendTransaction) {
    const result = await wallet.signAndSendTransaction(transaction);
    signature = typeof result === "string" ? result : result.signature;
  } else if (wallet.signTransaction) {
    const signed = (await wallet.signTransaction(transaction)) as {
      serialize(): Uint8Array;
    };
    signature = await connection.sendRawTransaction(signed.serialize(), {
      maxRetries: 3,
    });
  } else {
    throw new Error("This wallet cannot sign transactions.");
  }

  const confirmation = await connection.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    "confirmed",
  );
  if (confirmation.value.err) {
    throw new Error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
  }

  return { signature, payer: payer.toBase58() };
}
