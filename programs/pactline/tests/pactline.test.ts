import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, describe, test } from "node:test";
import { AnchorProvider, BN, Program, web3, type Idl } from "@coral-xyz/anchor";
import type {
  Keypair as SolanaKeypair,
  PublicKey as SolanaPublicKey,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createMint,
  getAssociatedTokenAddressSync,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

const {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SYSVAR_RENT_PUBKEY,
  SystemProgram,
  Transaction,
} = web3;

type PactlineIdl = Idl & { address: string };
type Keypair = SolanaKeypair;
type PublicKey = SolanaPublicKey;

const idl = JSON.parse(
  readFileSync(new URL("../target/idl/pactline.json", import.meta.url), "utf8"),
) as PactlineIdl;
const programId = new PublicKey(idl.address);
const provider = AnchorProvider.env();
provider.opts.commitment = "confirmed";
const connection = provider.connection;
const program = new Program(idl, provider) as any;

let payer: Keypair;
let providerAuthority: Keypair;
let settlementAuthority: Keypair;
let beneficiary: Keypair;
let outsider: Keypair;
let mint: PublicKey;
let providerToken: Awaited<ReturnType<typeof getOrCreateAssociatedTokenAccount>>;
let beneficiaryToken: Awaited<ReturnType<typeof getOrCreateAssociatedTokenAccount>>;
let wrongMint: PublicKey;
let wrongProviderToken: Awaited<ReturnType<typeof getOrCreateAssociatedTokenAccount>>;
let providerPda: PublicKey;
let nextGuaranteeId = 1;

function providerAddress(authority: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("provider"), authority.toBuffer()],
    programId,
  )[0];
}

function guaranteeAddress(authority: PublicKey, account: PublicKey, id: number) {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("guarantee"),
      authority.toBuffer(),
      account.toBuffer(),
      new BN(id).toArrayLike(Buffer, "le", 8),
    ],
    programId,
  );
}

function vaultAuthorityAddress(guarantee: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("vault"), guarantee.toBuffer()],
    programId,
  )[0];
}

function claimAddress(guarantee: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("claim"), guarantee.toBuffer()],
    programId,
  )[0];
}

async function currentTime(): Promise<number> {
  const slot = await connection.getSlot("confirmed");
  const timestamp = await connection.getBlockTime(slot);
  assert.notEqual(timestamp, null);
  return timestamp as number;
}

async function airdrop(address: PublicKey): Promise<void> {
  const signature = await connection.requestAirdrop(address, LAMPORTS_PER_SOL);
  await connection.confirmTransaction(signature, "confirmed");
}

async function tokenBalance(
  account: Awaited<ReturnType<typeof getOrCreateAssociatedTokenAccount>>,
): Promise<bigint> {
  return BigInt((await connection.getTokenAccountBalance(account.address)).value.amount);
}

async function createGuarantee(expiresAt: number) {
  const guaranteeId = nextGuaranteeId++;
  const [guarantee, guaranteeBump] = guaranteeAddress(
    providerAuthority.publicKey,
    beneficiary.publicKey,
    guaranteeId,
  );
  const vaultAuthority = vaultAuthorityAddress(guarantee);
  const claim = claimAddress(guarantee);
  const vault = await getAssociatedTokenAddressSync(
    mint,
    vaultAuthority,
    true,
    TOKEN_PROGRAM_ID,
  );
  return { guaranteeId, guarantee, guaranteeBump, vaultAuthority, claim, vault };
}

async function writeGuarantee(amount: BN, expiresAt: number) {
  const addresses = await createGuarantee(expiresAt);
  await program.methods
    .createGuarantee(
      new BN(addresses.guaranteeId),
      amount,
      new BN(expiresAt),
    )
    .accounts({
      providerAuthority: providerAuthority.publicKey,
      provider: providerPda,
      beneficiary: beneficiary.publicKey,
      guarantee: addresses.guarantee,
      vaultAuthority: addresses.vaultAuthority,
      mint,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      vault: addresses.vault,
      systemProgram: SystemProgram.programId,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .signers([providerAuthority])
    .rpc();
  return addresses;
}

async function acceptGuarantee(guarantee: PublicKey): Promise<void> {
  await program.methods
    .acceptGuarantee()
    .accounts({ beneficiary: beneficiary.publicKey, guarantee })
    .signers([beneficiary])
    .rpc();
}

async function fundCollateral(
  guarantee: PublicKey,
  vault: PublicKey,
  amount: BN,
): Promise<void> {
  await program.methods
    .fundCollateral(amount)
    .accounts({
      providerAuthority: providerAuthority.publicKey,
      provider: providerPda,
      guarantee,
      vaultAuthority: vaultAuthorityAddress(guarantee),
      mint,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      providerToken: providerToken.address,
      vault,
      systemProgram: SystemProgram.programId,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .signers([providerAuthority])
    .rpc();
}

async function attestExecution(
  guarantee: PublicKey,
  claim: PublicKey,
  outcome: { breached: Record<string, never> } | { passed: Record<string, never> },
  evidenceHash: number[],
  observedAt: number,
  signer = settlementAuthority,
): Promise<void> {
  await program.methods
    .attestExecution(outcome, evidenceHash, new BN(observedAt))
    .accounts({
      settlementAuthority: signer.publicKey,
      provider: providerPda,
      guarantee,
      claim,
      systemProgram: SystemProgram.programId,
    })
    .signers([signer])
    .rpc();
}

async function openClaim(guarantee: PublicKey, claim: PublicKey): Promise<void> {
  await program.methods
    .openClaim()
    .accounts({
      beneficiary: beneficiary.publicKey,
      guarantee,
      claim,
    })
    .signers([beneficiary])
    .rpc();
}

async function resolveClaim(
  guarantee: PublicKey,
  claim: PublicKey,
  signer = settlementAuthority,
): Promise<void> {
  await program.methods
    .resolveClaim()
    .accounts({
      settlementAuthority: signer.publicKey,
      provider: providerPda,
      guarantee,
      claim,
      beneficiary: beneficiary.publicKey,
      vaultAuthority: vaultAuthorityAddress(guarantee),
      mint,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      beneficiaryToken: beneficiaryToken.address,
      vault: await getAssociatedTokenAddressSync(
        mint,
        vaultAuthorityAddress(guarantee),
        true,
        TOKEN_PROGRAM_ID,
      ),
      systemProgram: SystemProgram.programId,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .signers([signer])
    .rpc();
}

async function withdrawCollateral(
  guarantee: PublicKey,
  vault: PublicKey,
  signer = providerAuthority,
): Promise<void> {
  await program.methods
    .withdrawCollateral()
    .accounts({
      providerAuthority: signer.publicKey,
      provider: providerPda,
      guarantee,
      vaultAuthority: vaultAuthorityAddress(guarantee),
      mint,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      providerToken: providerToken.address,
      vault,
      systemProgram: SystemProgram.programId,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .signers([signer])
    .rpc();
}

async function fetchGuarantee(guarantee: PublicKey): Promise<any> {
  return program.account.guarantee.fetch(guarantee);
}

describe("Pactline Anchor lifecycle", { concurrency: false }, () => {
  before(async () => {
    const walletPayer = provider.wallet.payer;
    assert.ok(walletPayer);
    payer = walletPayer;
    providerAuthority = Keypair.generate();
    settlementAuthority = Keypair.generate();
    beneficiary = Keypair.generate();
    outsider = Keypair.generate();
    await Promise.all([
      airdrop(providerAuthority.publicKey),
      airdrop(settlementAuthority.publicKey),
      airdrop(beneficiary.publicKey),
      airdrop(outsider.publicKey),
    ]);

    mint = await createMint(connection, payer, payer.publicKey, null, 6);
    providerToken = await getOrCreateAssociatedTokenAccount(
      connection,
      payer,
      mint,
      providerAuthority.publicKey,
    );
    beneficiaryToken = await getOrCreateAssociatedTokenAccount(
      connection,
      payer,
      mint,
      beneficiary.publicKey,
    );
    await mintTo(
      connection,
      payer,
      mint,
      providerToken.address,
      payer,
      1_000_000_000,
    );

    wrongMint = await createMint(connection, payer, payer.publicKey, null, 6);
    wrongProviderToken = await getOrCreateAssociatedTokenAccount(
      connection,
      payer,
      wrongMint,
      providerAuthority.publicKey,
    );

    providerPda = providerAddress(providerAuthority.publicKey);
    await program.methods
      .initializeProvider(settlementAuthority.publicKey)
      .accounts({
        providerAuthority: providerAuthority.publicKey,
        provider: providerPda,
        systemProgram: SystemProgram.programId,
      })
      .signers([providerAuthority])
      .rpc();
  }, { timeout: 120_000 });

  test("settles a breached guarantee, prevents replay, and withdraws the remainder", { timeout: 120_000 }, async () => {
    const amount = new BN(400_000);
    const expiresAt = (await currentTime()) + 3_600;
    const addresses = await writeGuarantee(amount, expiresAt);
    assert.deepEqual((await fetchGuarantee(addresses.guarantee)).state, { pending: {} });

    await acceptGuarantee(addresses.guarantee);
    await fundCollateral(addresses.guarantee, addresses.vault, new BN(200_000));
    await fundCollateral(addresses.guarantee, addresses.vault, new BN(300_000));
    assert.equal(await tokenBalance(providerToken), 500_000_000n);
    await mintTo(
      connection,
      payer,
      mint,
      addresses.vault,
      payer,
      25_000,
    );

    const observedAt = await currentTime();
    await attestExecution(
      addresses.guarantee,
      addresses.claim,
      { breached: {} },
      Array(32).fill(1),
      observedAt,
    );
    await assert.rejects(
      attestExecution(
        addresses.guarantee,
        addresses.claim,
        { breached: {} },
        Array(32).fill(1),
        observedAt,
      ),
    );

    await openClaim(addresses.guarantee, addresses.claim);
    await assert.rejects(openClaim(addresses.guarantee, addresses.claim));

    const beneficiaryBefore = await tokenBalance(beneficiaryToken);
    await resolveClaim(addresses.guarantee, addresses.claim);
    assert.equal(await tokenBalance(beneficiaryToken) - beneficiaryBefore, 400_000n);
    assert.equal(await tokenBalance(providerToken), 500_000_000n);

    const settled = await fetchGuarantee(addresses.guarantee);
    assert.deepEqual(settled.state, { settled: {} });
    assert.equal(settled.collateral.toString(), "100000");
    assert.equal(await tokenBalance(providerToken), 500_000_000n);

    await withdrawCollateral(addresses.guarantee, addresses.vault);
    assert.equal(await tokenBalance(providerToken), 600_000_000n);
    const withdrawn = await fetchGuarantee(addresses.guarantee);
    assert.deepEqual(withdrawn.state, { settled: {} });
    assert.equal(withdrawn.collateral.toString(), "0");
    assert.equal(
      BigInt((await connection.getTokenAccountBalance(addresses.vault)).value.amount),
      25_000n,
    );
    await assert.rejects(resolveClaim(addresses.guarantee, addresses.claim));
    await assert.rejects(withdrawCollateral(addresses.guarantee, addresses.vault));
  });

  test("rejects early withdrawal and returns collateral after a passed execution expires", { timeout: 120_000 }, async () => {
    const expiresAt = (await currentTime()) + 3;
    const addresses = await writeGuarantee(new BN(300_000), expiresAt);
    await acceptGuarantee(addresses.guarantee);
    await fundCollateral(addresses.guarantee, addresses.vault, new BN(300_000));
    await attestExecution(
      addresses.guarantee,
      addresses.claim,
      { passed: {} },
      Array(32).fill(2),
      await currentTime(),
    );
    await assert.rejects(withdrawCollateral(addresses.guarantee, addresses.vault));

    while ((await currentTime()) <= expiresAt) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    const providerBefore = await tokenBalance(providerToken);
    await withdrawCollateral(addresses.guarantee, addresses.vault);
    assert.equal(await tokenBalance(providerToken) - providerBefore, 300_000n);
    const guarantee = await fetchGuarantee(addresses.guarantee);
    assert.deepEqual(guarantee.state, { closed: {} });
    assert.equal(guarantee.collateral.toString(), "0");
  });

  test("rejects invalid evidence and claims without sufficient collateral", { timeout: 120_000 }, async () => {
    const addresses = await writeGuarantee(
      new BN(500_000),
      (await currentTime()) + 3_600,
    );
    await acceptGuarantee(addresses.guarantee);
    const now = await currentTime();
    await assert.rejects(
      attestExecution(
        addresses.guarantee,
        addresses.claim,
        { breached: {} },
        Array(32).fill(0),
        now,
      ),
    );
    await assert.rejects(
      attestExecution(
        addresses.guarantee,
        addresses.claim,
        { breached: {} },
        Array(32).fill(3),
        now + 3_600,
      ),
    );
    await attestExecution(
      addresses.guarantee,
      addresses.claim,
      { breached: {} },
      Array(32).fill(3),
      now,
    );
    await assert.rejects(openClaim(addresses.guarantee, addresses.claim));
    assert.deepEqual((await fetchGuarantee(addresses.guarantee)).state, { active: {} });
    assert.deepEqual((await program.account.claim.fetch(addresses.claim)).state, {
      evidence: {},
    });
  });

  test("enforces provider and settlement authorities", { timeout: 120_000 }, async () => {
    const addresses = await writeGuarantee(
      new BN(100_000),
      (await currentTime()) + 3_600,
    );
    await acceptGuarantee(addresses.guarantee);
    await fundCollateral(addresses.guarantee, addresses.vault, new BN(100_000));
    await assert.rejects(
      attestExecution(
        addresses.guarantee,
        addresses.claim,
        { breached: {} },
        Array(32).fill(4),
        await currentTime(),
        outsider,
      ),
    );
    await assert.rejects(
      withdrawCollateral(addresses.guarantee, addresses.vault, outsider),
    );
    await attestExecution(
      addresses.guarantee,
      addresses.claim,
      { breached: {} },
      Array(32).fill(4),
      await currentTime(),
    );
    await openClaim(addresses.guarantee, addresses.claim);
    await assert.rejects(resolveClaim(addresses.guarantee, addresses.claim, outsider));
  });

  test("rejects wrong mints, token programs, token accounts, and PDAs", { timeout: 120_000 }, async () => {
    const guaranteeId = nextGuaranteeId++;
    const [guarantee] = guaranteeAddress(
      providerAuthority.publicKey,
      beneficiary.publicKey,
      guaranteeId,
    );
    const vaultAuthority = vaultAuthorityAddress(guarantee);
    const classicVault = await getAssociatedTokenAddressSync(
      mint,
      vaultAuthority,
      true,
      TOKEN_PROGRAM_ID,
    );
    const wrongDecimalMint = await createMint(connection, payer, payer.publicKey, null, 9);
    const wrongDecimalVault = await getAssociatedTokenAddressSync(
      wrongDecimalMint,
      vaultAuthority,
      true,
      TOKEN_PROGRAM_ID,
    );
    await assert.rejects(
      program.methods
        .createGuarantee(
          new BN(guaranteeId),
          new BN(50_000),
          new BN((await currentTime()) + 3_600),
        )
        .accounts({
          providerAuthority: providerAuthority.publicKey,
          provider: providerPda,
          beneficiary: beneficiary.publicKey,
          guarantee,
          vaultAuthority,
          mint: wrongDecimalMint,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          vault: wrongDecimalVault,
          systemProgram: SystemProgram.programId,
          rent: SYSVAR_RENT_PUBKEY,
        })
        .signers([providerAuthority])
        .rpc(),
    );

    await assert.rejects(
      program.methods
        .createGuarantee(
          new BN(guaranteeId),
          new BN(50_000),
          new BN((await currentTime()) + 3_600),
        )
        .accounts({
          providerAuthority: providerAuthority.publicKey,
          provider: providerPda,
          beneficiary: beneficiary.publicKey,
          guarantee,
          vaultAuthority,
          mint,
          tokenProgram: SystemProgram.programId,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          vault: classicVault,
          systemProgram: SystemProgram.programId,
          rent: SYSVAR_RENT_PUBKEY,
        })
        .signers([providerAuthority])
        .rpc(),
    );

    const wrongPdaInstruction = await program.methods
      .createGuarantee(
        new BN(guaranteeId),
        new BN(50_000),
        new BN((await currentTime()) + 3_600),
      )
      .accounts({
        providerAuthority: providerAuthority.publicKey,
        provider: providerPda,
        beneficiary: beneficiary.publicKey,
        guarantee,
        vaultAuthority,
        mint,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        vault: classicVault,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .signers([providerAuthority])
      .instruction();
    wrongPdaInstruction.keys[3].pubkey = Keypair.generate().publicKey;
    await assert.rejects(
      connection.sendTransaction(new Transaction().add(wrongPdaInstruction), [
        providerAuthority,
      ]),
    );

    const addresses = await writeGuarantee(
      new BN(50_000),
      (await currentTime()) + 3_600,
    );
    await acceptGuarantee(addresses.guarantee);
    const fund = await program.methods
      .fundCollateral(new BN(50_000))
      .accounts({
        providerAuthority: providerAuthority.publicKey,
        provider: providerPda,
        guarantee: addresses.guarantee,
        vaultAuthority: addresses.vaultAuthority,
        mint,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        providerToken: providerToken.address,
        vault: addresses.vault,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .signers([providerAuthority])
      .instruction();
    fund.keys[7].pubkey = wrongProviderToken.address;
    await assert.rejects(
      connection.sendTransaction(new Transaction().add(fund), [
        payer,
        providerAuthority,
      ]),
    );
    await assert.rejects(acceptGuarantee(addresses.guarantee));
  });
});
