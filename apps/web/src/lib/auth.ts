import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "bidbox_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export interface BidBoxUser {
  id: string;
  name: string;
  email: string;
  role: "officer" | "sandbox";
  createdAt: string;
}

interface StoredUserRecord extends BidBoxUser {
  passwordHash: string;
  salt: string;
}

const globalForAuth = globalThis as typeof globalThis & {
  __bidboxSessionSecret?: string;
  __bidboxUsers?: Map<string, StoredUserRecord>;
  __bidboxUsersLoaded?: boolean;
};

function resolveDataDir(): string {
  return process.env.BIDBOX_DATA_DIR?.trim() || path.join(os.tmpdir(), "bidbox-workspace-data");
}

function sessionSecretFilePath(): string {
  return path.join(resolveDataDir(), ".session-secret");
}

function getSessionSecret(): string {
  const envSecret = process.env.BIDBOX_SESSION_SECRET?.trim();
  if (envSecret) {
    return envSecret;
  }
  if (globalForAuth.__bidboxSessionSecret) {
    return globalForAuth.__bidboxSessionSecret;
  }
  try {
    const file = sessionSecretFilePath();
    if (fs.existsSync(file)) {
      const stored = fs.readFileSync(file, "utf8").trim();
      if (stored.length >= 32) {
        globalForAuth.__bidboxSessionSecret = stored;
        return stored;
      }
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.mkdirSync(resolveDataDir(), { recursive: true });
    fs.writeFileSync(file, generated, { encoding: "utf8", mode: 0o600 });
    globalForAuth.__bidboxSessionSecret = generated;
    return generated;
  } catch {
    globalForAuth.__bidboxSessionSecret = crypto.randomBytes(32).toString("hex");
    return globalForAuth.__bidboxSessionSecret;
  }
}

function usersFilePath(): string {
  return path.join(resolveDataDir(), "users.json");
}

function getUsersMap(): Map<string, StoredUserRecord> {
  if (!globalForAuth.__bidboxUsers) {
    globalForAuth.__bidboxUsers = new Map();
  }
  if (!globalForAuth.__bidboxUsersLoaded) {
    globalForAuth.__bidboxUsersLoaded = true;
    try {
      const file = usersFilePath();
      if (fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as StoredUserRecord[];
        if (Array.isArray(parsed)) {
          for (const u of parsed) {
            if (u && typeof u.email === "string") {
              globalForAuth.__bidboxUsers.set(u.email.toLowerCase(), u);
            }
          }
        }
      }
    } catch {
      // Fall back to empty in-memory map.
    }
    if (!globalForAuth.__bidboxUsers.has("committee@bidbox.local")) {
      const salt = crypto.randomBytes(16).toString("hex");
      globalForAuth.__bidboxUsers.set("committee@bidbox.local", {
        id: "usr_demo_committee",
        name: "Procurement Committee Sandbox",
        email: "committee@bidbox.local",
        role: "sandbox",
        createdAt: "2026-01-01T00:00:00.000Z",
        salt,
        passwordHash: hashPassword("bidbox-sandbox", salt),
      });
    }
  }
  return globalForAuth.__bidboxUsers;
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
}): BidBoxUser {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim() || email.split("@")[0] || "Review Officer";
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
    role: "officer",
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

export function authenticateUser(emailInput: string, password: string): BidBoxUser | null {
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

export function createDemoSessionUser(): BidBoxUser {
  return {
    id: "usr_demo_committee",
    name: "Sandbox Review Committee",
    email: "committee@bidbox.local",
    role: "sandbox",
    createdAt: new Date().toISOString(),
  };
}

interface SessionPayload {
  user: BidBoxUser;
  exp: number;
}

export function signSessionToken(user: BidBoxUser): string {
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

export function verifySessionToken(token: string | undefined | null): BidBoxUser | null {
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

export async function getServerSessionUser(): Promise<BidBoxUser | null> {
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
