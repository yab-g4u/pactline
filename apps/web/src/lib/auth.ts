import { createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from "node:crypto";
import { cookies } from "next/headers";
import { PublicKey } from "@solana/web3.js";
import { buildAuthMessage } from "./auth-message";
import type { Session } from "./session";

const SESSION_COOKIE = "pactline_session";
const NONCE_COOKIE = "pactline_nonce";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const NONCE_TTL_SECONDS = 5 * 60;

function sessionSecret(): string {
  return (
    process.env.PACTLINE_SESSION_SECRET?.trim() || "pactline-dev-only-session-secret-change-me"
  );
}

function sign(value: string): string {
  return createHmac("sha256", sessionSecret()).update(value).digest("base64url");
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
}

export function createSessionToken(session: Session): string {
  const body = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function verifySessionToken(token: string): Session | null {
  const [body, signature] = token.split(".");
  if (!body || !signature || !safeEqual(sign(body), signature)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<Session>;
    if (
      (parsed.mode !== "wallet" && parsed.mode !== "guest") ||
      typeof parsed.iat !== "number" ||
      (parsed.mode === "wallet" && typeof parsed.address !== "string") ||
      (parsed.mode === "guest" && parsed.address !== null)
    ) {
      return null;
    }
    if (Date.now() - parsed.iat > SESSION_TTL_SECONDS * 1000) {
      return null;
    }
    return {
      address: parsed.mode === "wallet" ? (parsed.address as string) : null,
      mode: parsed.mode,
      iat: parsed.iat,
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  return token ? verifySessionToken(token) : null;
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.PACTLINE_COOKIE_SECURE === "1",
    path: "/",
    maxAge,
  };
}

export async function setSessionCookie(session: Session): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, createSessionToken(session), cookieOptions(SESSION_TTL_SECONDS));
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", cookieOptions(0));
}

export async function issueNonce(): Promise<string> {
  const nonce = randomBytes(16).toString("hex");
  const store = await cookies();
  store.set(NONCE_COOKIE, nonce, cookieOptions(NONCE_TTL_SECONDS));
  return nonce;
}

export async function consumeNonce(expected: string): Promise<boolean> {
  const store = await cookies();
  const actual = store.get(NONCE_COOKIE)?.value;
  store.set(NONCE_COOKIE, "", cookieOptions(0));
  if (!actual) {
    return false;
  }
  return safeEqual(actual, expected);
}

export function verifyWalletSignature(
  address: string,
  signatureBase64: string,
  nonce: string,
): boolean {
  let publicKey: PublicKey;
  try {
    publicKey = new PublicKey(address);
  } catch {
    return false;
  }

  const signature = Buffer.from(signatureBase64, "base64");
  if (signature.length !== 64) {
    return false;
  }

  const message = buildAuthMessage(address, nonce);
  const spki = Buffer.concat([
    Buffer.from("302a300506032b6570032100", "hex"),
    publicKey.toBytes(),
  ]);

  try {
    const key = createPublicKey({ key: spki, format: "der", type: "spki" });
    return verify(null, Buffer.from(message), key, signature);
  } catch {
    return false;
  }
}
