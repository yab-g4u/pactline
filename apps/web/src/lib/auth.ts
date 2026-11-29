import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cookies } from "next/headers";
import { PublicKey } from "@solana/web3.js";
import { buildAuthMessage } from "./auth-message";
import type { Session } from "./session";

export const SESSION_COOKIE_NAME = "pactline_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const NONCE_TTL_MS = 5 * 60 * 1000;

export interface PactlineUser {
  id: string;
  name: string;
  email: string;
  role: "developer" | "demo";
  createdAt: string;
}

interface StoredUserRecord extends PactlineUser {
  passwordHash: string;
  salt: string;
}

const globalForAuth = globalThis as typeof globalThis & {
  __pactlineSessionSecret?: string;
  __pactlineUsers?: Map<string, StoredUserRecord>;
  __pactlineUsersLoaded?: boolean;
  __pactlineNonces?: Map<string, number>;
};

function resolveDataDir(): string {
  return process.env.PACTLINE_DATA_DIR?.trim() || path.join(os.tmpdir(), "pactline-workspace-data");
}

function sessionSecretFilePath(): string {
  return path.join(resolveDataDir(), ".session-secret");
}

function getSessionSecret(): string {
  const envSecret = process.env.PACTLINE_SESSION_SECRET?.trim();
  if (envSecret) {
    return envSecret;
  }
  if (globalForAuth.__pactlineSessionSecret) {
    return globalForAuth.__pactlineSessionSecret;
  }
  try {
    const file = sessionSecretFilePath();
    if (fs.existsSync(file)) {
      const stored = fs.readFileSync(file, "utf8").trim();
      if (stored.length >= 32) {
        globalForAuth.__pactlineSessionSecret = stored;
        return stored;
      }
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.mkdirSync(resolveDataDir(), { recursive: true });
    fs.writeFileSync(file, generated, { encoding: "utf8", mode: 0o600 });
    globalForAuth.__pactlineSessionSecret = generated;
    return generated;
  } catch {
    globalForAuth.__pactlineSessionSecret = crypto.randomBytes(32).toString("hex");
    return globalForAuth.__pactlineSessionSecret;
  }
}

function usersFilePath(): string {
  return path.join(resolveDataDir(), "users.json");
}

function getUsersMap(): Map<string, StoredUserRecord> {
  if (!globalForAuth.__pactlineUsers) {
    globalForAuth.__pactlineUsers = new Map();
  }
  if (!globalForAuth.__pactlineUsersLoaded) {
    globalForAuth.__pactlineUsersLoaded = true;
    try {
      const file = usersFilePath();
      if (fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as StoredUserRecord[];
        if (Array.isArray(parsed)) {
          for (const u of parsed) {
            if (u && typeof u.email === "string") {
              globalForAuth.__pactlineUsers.set(u.email.toLowerCase(), u);
            }
          }
        }
      }
    } catch {
      // Fall back to empty in-memory map.
    }
    if (!globalForAuth.__pactlineUsers.has("demo@pactline.local")) {
      const salt = crypto.randomBytes(16).toString("hex");
      globalForAuth.__pactlineUsers.set("demo@pactline.local", {
        id: "usr_demo_workspace",
        name: "Developer Workspace",
        email: "demo@pactline.local",
        role: "demo",
        createdAt: "2026-01-01T00:00:00.000Z",
        salt,
        passwordHash: hashPassword("pactline-demo", salt),
      });
    }
  }
  return globalForAuth.__pactlineUsers;
}

function persistUsers(map: Map<string, StoredUserRecord>): void {
  try {
    const dir = resolveDataDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      usersFilePath(),
      JSON.stringify(Array.from(map.values()), null, 2),
      "utf8",
    );
  } catch {
    // Non-fatal in ephemeral containers.
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

export function createUserAccount(input: {
  name: string;
  email: string;
  password: string;
}): PactlineUser {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim() || email.split("@")[0] || "Developer";
  if (!email || !email.includes("@")) {
    throw new Error("A valid email address is required.");
  }
  if (input.password.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }

  const map = getUsersMap();
  if (map.has(email)) {
    throw new Error("An account with this email already exists.");
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const record: StoredUserRecord = {
    id: `usr_${crypto.randomUUID().slice(0, 10)}`,
    name,
    email,
    role: "developer",
    createdAt: new Date().toISOString(),
    salt,
    passwordHash: hashPassword(input.password, salt),
  };

  map.set(email, record);
  persistUsers(map);

  return {
    id: record.id,
    name: record.name,
    email: record.email,
    role: record.role,
    createdAt: record.createdAt,
  };
}

export function authenticateUser(emailInput: string, password: string): PactlineUser | null {
  const email = emailInput.trim().toLowerCase();
  const map = getUsersMap();
  const record = map.get(email);
  if (!record) {
    return null;
  }

  const candidate = Buffer.from(hashPassword(password, record.salt), "hex");
  const expected = Buffer.from(record.passwordHash, "hex");
  if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
    return null;
  }

  return {
    id: record.id,
    name: record.name,
    email: record.email,
    role: record.role,
    createdAt: record.createdAt,
  };
}

export function createDemoSessionUser(): PactlineUser {
  return {
    id: "usr_demo_workspace",
    name: "Developer Workspace",
    email: "dev@pactline.local",
    role: "demo",
    createdAt: new Date().toISOString(),
  };
}

interface SessionPayload {
  user: PactlineUser;
  exp: number;
}

export function signSessionToken(user: PactlineUser): string {
  const payload: SessionPayload = {
    user,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): PactlineUser | null {
  if (!token || !token.includes(".")) {
    return null;
  }
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) {
    return null;
  }

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed?.user?.id || typeof parsed.exp !== "number") {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed.user;
  } catch {
    return null;
  }
}

export async function getServerSessionUser(): Promise<PactlineUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

function isHttpsRequest(request: Request): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.toLowerCase() ?? "";
  const forwardedSsl = request.headers.get("x-forwarded-ssl")?.toLowerCase() ?? "";
  const origin = request.headers.get("origin")?.toLowerCase() ?? "";
  const referer = request.headers.get("referer")?.toLowerCase() ?? "";
  return (
    forwardedProto.includes("https") ||
    forwardedSsl === "on" ||
    origin.startsWith("https://") ||
    referer.startsWith("https://") ||
    request.url.toLowerCase().startsWith("https://")
  );
}

export function buildSessionCookieHeader(request: Request, token: string): string {
  const isHttps = isHttpsRequest(request);
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    "Path=/",
    `Max-Age=${SESSION_TTL_SECONDS}`,
    "HttpOnly",
  ];
  if (isHttps) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  return parts.join("; ");
}

export function buildClearSessionCookieHeader(request: Request): string {
  const isHttps = isHttpsRequest(request);
  const parts = [`${SESSION_COOKIE_NAME}=`, "Path=/", "Max-Age=0", "HttpOnly"];
  if (isHttps) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  return parts.join("; ");
}

export function isSameOriginRequest(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "same-origin") {
    return true;
  }
  if (secFetchSite === "cross-site") {
    return false;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    return true;
  }
  const rawHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!rawHost) {
    return false;
  }
  const host = rawHost.split(",")[0]?.trim().toLowerCase() ?? "";
  const directHost = request.headers.get("host")?.trim().toLowerCase() ?? "";
  try {
    const originHost = new URL(origin).host.toLowerCase();
    if (originHost === host || originHost === directHost) {
      return true;
    }
    const isLoopbackBackend =
      directHost.startsWith("127.0.0.1:") ||
      directHost.startsWith("localhost:") ||
      directHost.startsWith("0.0.0.0:") ||
      directHost === "127.0.0.1" ||
      directHost === "localhost" ||
      directHost === "0.0.0.0";
    if (
      isLoopbackBackend &&
      (originHost.endsWith(".run.app") || originHost.endsWith(".googleusercontent.com"))
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function sanitizeRedirectPath(nextPath: string | null | undefined, fallback = "/app"): string {
  if (!nextPath) return fallback;
  const trimmed = nextPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}

function getNonceMap(): Map<string, number> {
  if (!globalForAuth.__pactlineNonces) {
    globalForAuth.__pactlineNonces = new Map();
  }
  return globalForAuth.__pactlineNonces;
}

export async function issueNonce(): Promise<string> {
  const map = getNonceMap();
  const now = Date.now();
  for (const [key, expiresAt] of map.entries()) {
    if (expiresAt <= now) {
      map.delete(key);
    }
  }
  const nonce = crypto.randomBytes(16).toString("hex");
  map.set(nonce, now + NONCE_TTL_MS);
  return nonce;
}

export async function consumeNonce(nonce: string): Promise<boolean> {
  const map = getNonceMap();
  const expiresAt = map.get(nonce);
  map.delete(nonce);
  if (!expiresAt) {
    return false;
  }
  return expiresAt > Date.now();
}

export function verifyWalletSignature(
  address: string,
  signatureBase64: string,
  nonce: string,
): boolean {
  try {
    const pubkeyBytes = new PublicKey(address).toBytes();
    if (pubkeyBytes.length !== 32) {
      return false;
    }
    const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
    const publicKey = crypto.createPublicKey({
      key: Buffer.concat([spkiPrefix, Buffer.from(pubkeyBytes)]),
      format: "der",
      type: "spki",
    });
    const message = buildAuthMessage(address, nonce);
    const sigBytes = Buffer.from(signatureBase64, "base64");
    return crypto.verify(null, Buffer.from(message, "utf8"), publicKey, sigBytes);
  } catch {
    return false;
  }
}

export async function setSessionCookie(session: Session, request?: Request): Promise<string> {
  const user: PactlineUser =
    session.mode === "wallet" && session.address
      ? {
          id: `usr_wallet_${session.address.slice(0, 8)}`,
          name: `${session.address.slice(0, 4)}…${session.address.slice(-4)}`,
          email: `${session.address.slice(0, 8)}@wallet.pactline.local`,
          role: "demo",
          createdAt: new Date(session.iat).toISOString(),
        }
      : {
          id: "usr_guest_workspace",
          name: "Guest Workspace",
          email: "guest@pactline.local",
          role: "demo",
          createdAt: new Date(session.iat).toISOString(),
        };

  const token = signSessionToken(user);
  if (request) {
    return buildSessionCookieHeader(request, token);
  }
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: SESSION_TTL_SECONDS,
  });
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax`;
}
