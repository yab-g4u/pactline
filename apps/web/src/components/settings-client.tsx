"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Shield,
  Sliders,
  Sun,
  Trash2,
  User,
  Wallet,
} from "lucide-react";
import { DEFAULT_RPC_URL, DEVNET_USDC_MINT } from "@/lib/catalog";
import { copyToClipboard } from "@/lib/clipboard";
import {
  connectWallet,
  disconnectWallet,
  getSolBalance,
  getUsdcBalance,
  restoreWallet,
} from "@/lib/wallet";
import { McpSettingsPanel } from "./mcp-settings-panel";
import { usePactlineTheme } from "./theme-context";

export type SettingsTab =
  | "account"
  | "api-keys"
  | "wallet"
  | "preferences"
  | "security"
  | "mcp";

interface ApiKeyPublic {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  lastToolName: string | null;
}

interface DeveloperPrefs {
  defaultWorkspaceMode: "demo" | "gateway";
  defaultTemperature: string;
}

const DEFAULT_PREFS: DeveloperPrefs = {
  defaultWorkspaceMode: "demo",
  defaultTemperature: "0.4",
};

export function SettingsClient({
  activeTab,
  user,
  providerKeyStates,
  isAuthenticated = true,
}: {
  activeTab: SettingsTab;
  user: { id: string; name: string; email: string; role: string; createdAt?: string };
  providerKeyStates: Array<{
    providerId: string;
    name: string;
    envKey: string | null;
    configured: boolean;
  }>;
  isAuthenticated?: boolean;
}) {
  const { theme, setTheme } = usePactlineTheme();

  // Wallet state
  const [wallet, setWallet] = useState<{ address: string; name: string } | null>(null);
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<number | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);

  // API keys state
  const [apiKeys, setApiKeys] = useState<ApiKeyPublic[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [creatingKey, setCreatingKey] = useState(false);
  const [plaintextKey, setPlaintextKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);

  // Preferences state
  const [prefs, setPrefs] = useState<DeveloperPrefs>(DEFAULT_PREFS);
  const [prefsSaved, setPrefsSaved] = useState(false);

  // Session signout state
  const [signingOut, setSigningOut] = useState(false);

  const loadWalletBalances = useCallback(async (address: string) => {
    const [sol, usdc] = await Promise.all([
      getSolBalance({ rpcUrl: DEFAULT_RPC_URL, owner: address }),
      getUsdcBalance({
        rpcUrl: DEFAULT_RPC_URL,
        usdcMint: DEVNET_USDC_MINT,
        owner: address,
      }),
    ]);
    setSolBalance(sol);
    setUsdcBalance(usdc ? usdc.amount : null);
  }, []);

  useEffect(() => {
    if (activeTab !== "wallet") return;
    restoreWallet()
      .then((restored) => {
        if (restored) {
          setWallet(restored);
          void loadWalletBalances(restored.address);
        }
      })
      .catch(() => {
        // Optional silent restore
      });
  }, [activeTab, loadWalletBalances]);

  const loadApiKeys = useCallback(async () => {
    setKeysLoading(true);
    setKeyError(null);
    try {
      const res = await fetch("/api/mcp/keys", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load developer API keys.");
      const data = (await res.json()) as { keys?: ApiKeyPublic[] };
      setApiKeys(Array.isArray(data.keys) ? data.keys : []);
    } catch (cause) {
      setKeyError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setKeysLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "api-keys") {
      void loadApiKeys();
    }
  }, [activeTab, loadApiKeys]);

  useEffect(() => {
    if (activeTab !== "preferences") return;
    try {
      const raw = localStorage.getItem("pl-prefs");
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DeveloperPrefs>;
        setPrefs({
          defaultWorkspaceMode: parsed.defaultWorkspaceMode === "gateway" ? "gateway" : "demo",
          defaultTemperature:
            typeof parsed.defaultTemperature === "string" ? parsed.defaultTemperature : "0.4",
        });
      }
    } catch {
      // ignore storage failure
    }
  }, [activeTab]);

  async function handleConnectWallet() {
    setWalletBusy(true);
    setWalletError(null);
    try {
      const restored = await restoreWallet();
      const connected = restored ?? (await connectWallet());
      setWallet(connected);
      await loadWalletBalances(connected.address);
    } catch (cause) {
      setWalletError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setWalletBusy(false);
    }
  }

  async function handleDisconnectWallet() {
    try {
      await disconnectWallet();
    } finally {
      setWallet(null);
      setSolBalance(null);
      setUsdcBalance(null);
    }
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    if (creatingKey) return;
    setCreatingKey(true);
    setKeyError(null);
    try {
      const res = await fetch("/api/mcp/keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: newKeyName.trim() || "Developer API Key" }),
      });
      if (!res.ok) throw new Error("Could not issue API key.");
      const data = (await res.json()) as { keyRecord: ApiKeyPublic; plaintextKey: string };
      setPlaintextKey(data.plaintextKey);
      setNewKeyName("");
      setApiKeys((prev) => [data.keyRecord, ...prev]);
    } catch (cause) {
      setKeyError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setCreatingKey(false);
    }
  }

  async function handleRevokeKey(keyId: string) {
    setKeyError(null);
    try {
      const res = await fetch(`/api/mcp/keys/${encodeURIComponent(keyId)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to revoke API key.");
      const data = (await res.json()) as { revoked?: ApiKeyPublic; keyRecord?: ApiKeyPublic };
      const updated = data.revoked ?? data.keyRecord;
      if (updated) {
        setApiKeys((prev) => prev.map((k) => (k.id === keyId ? updated : k)));
      } else {
        await loadApiKeys();
      }
    } catch (cause) {
      setKeyError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  function handleSavePrefs(next: DeveloperPrefs) {
    setPrefs(next);
    try {
      localStorage.setItem("pl-prefs", JSON.stringify(next));
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 1800);
    } catch {
      // ignore storage errors
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      window.location.assign("/login");
    } finally {
      setSigningOut(false);
    }
  }

  if (activeTab === "mcp") {
    return <McpSettingsPanel user={user} />;
  }

  const tabs: Array<{ id: SettingsTab; label: string; href: string; icon: React.ReactNode }> = [
    { id: "account", label: "Account", href: "/app/settings", icon: <User size={12.5} /> },
    { id: "api-keys", label: "API Keys", href: "/app/settings/api-keys", icon: <KeyRound size={12.5} /> },
    { id: "wallet", label: "Wallet", href: "/app/settings/wallet", icon: <Wallet size={12.5} /> },
    { id: "preferences", label: "Preferences", href: "/app/settings/preferences", icon: <Sliders size={12.5} /> },
    { id: "security", label: "Security", href: "/app/settings/security", icon: <Shield size={12.5} /> },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <header className="pa-page-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="pa-kicker">Configuration · Control Plane</span>
          <h1>Workspace Settings</h1>
          <p className="pa-page-sub">
            Manage authenticated session details, MCP developer keys, Solana devnet wallet
            binding, appearance preferences, and security boundaries.
          </p>
        </div>
        <Link href="/app/mcp" className="pa-btn">
          Open MCP Console →
        </Link>
      </header>

      <nav className="pa-subnav" aria-label="Settings tabs" style={{ marginBottom: 0 }}>
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            href={tab.href}
            className={`pa-subnav-link ${activeTab === tab.id ? "active" : ""}`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </Link>
        ))}
      </nav>

      {activeTab === "account" ? (
        <section className="pa-grid-2" style={{ alignItems: "start" }}>
          <div className="pa-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="micro">Authenticated Profile</span>
              <span className={`pa-badge ${isAuthenticated ? "ok" : "accent"}`}>
                {isAuthenticated ? "Authenticated" : "Demo Workspace"}
              </span>
            </div>
            <div className="data-list" style={{ marginTop: 4 }}>
              <div>
                <span>Name</span>
                <strong style={{ color: "var(--pa-fg)" }}>{user.name}</strong>
              </div>
              <div>
                <span>Email</span>
                <span className="mono small">{user.email}</span>
              </div>
              <div>
                <span>Session Role</span>
                <span className="mono small">{user.role}</span>
              </div>
              <div>
                <span>User ID</span>
                <span className="mono small">{user.id}</span>
              </div>
              {user.createdAt ? (
                <div>
                  <span>Session Created</span>
                  <span className="pa-num small">
                    {new Date(user.createdAt).toISOString().replace("T", " ").slice(0, 19)} UTC
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="pa-card">
            <span className="micro">Session Controls</span>
            <h2 style={{ fontSize: 16, fontWeight: 500 }}>Switch or End Session</h2>
            <p style={{ fontSize: 13.5, color: "var(--pa-t2)", lineHeight: 1.55 }}>
              Sign in with an email workspace account or Solana wallet signature to isolate API
              keys, settlement receipts, and usage telemetry under your identity.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
              <Link href="/login" className="pa-btn">
                {isAuthenticated ? "Switch Account" : "Sign In"}
              </Link>
              {isAuthenticated ? (
                <button
                  type="button"
                  className="pa-btn"
                  onClick={handleSignOut}
                  disabled={signingOut}
                >
                  <LogOut size={13} />
                  {signingOut ? "Signing out…" : "Sign Out"}
                </button>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {activeTab === "api-keys" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <section className="pa-card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div>
                <span className="micro">Client Access · Bearer Credentials</span>
                <h2 style={{ fontSize: 16, fontWeight: 500, marginTop: 4 }}>
                  Developer &amp; MCP API Keys
                </h2>
              </div>
              <Link href="/app/mcp" className="mono small" style={{ color: "var(--pa-ac)" }}>
                Test keys in MCP Console →
              </Link>
            </div>

            <form
              onSubmit={handleCreateKey}
              style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}
            >
              <input
                type="text"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Key label (e.g. Claude Desktop, Cursor)"
                className="pa-input"
                style={{ flex: "1 1 260px", maxWidth: 420 }}
              />
              <button type="submit" className="pa-btn primary" disabled={creatingKey}>
                <Plus size={13.5} />
                {creatingKey ? "Issuing…" : "Create API Key"}
              </button>
            </form>

            {plaintextKey ? (
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: 5,
                  border: "1px solid var(--pa-ok)",
                  background: "var(--pa-ok-soft)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="mono small" style={{ color: "var(--pa-ok)", fontWeight: 600 }}>
                    Copy now — plaintext secret is shown once
                  </span>
                  <button
                    type="button"
                    className="pa-btn small"
                    onClick={() => {
                      void copyToClipboard(plaintextKey).then((ok) => {
                        if (ok) {
                          setKeyError(null);
                          setCopiedKey(true);
                          setTimeout(() => setCopiedKey(false), 1600);
                        } else {
                          setKeyError("Clipboard permission denied. Select and copy the key manually.");
                        }
                      });
                    }}
                  >
                    {copiedKey ? <Check size={12} /> : <Copy size={12} />}
                    {copiedKey ? "Copied" : "Copy"}
                  </button>
                </div>
                <code style={{ wordBreak: "break-all", fontSize: 12 }}>{plaintextKey}</code>
              </div>
            ) : null}

            {keyError ? <div className="error-box">{keyError}</div> : null}

            <div className="pa-table-wrap">
              <table className="pa-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Prefix</th>
                    <th>Created</th>
                    <th>Last Used</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {keysLoading ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", padding: 20, color: "var(--pa-mute)" }}>
                        Loading API keys…
                      </td>
                    </tr>
                  ) : apiKeys.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", padding: 22, color: "var(--pa-mute)" }}>
                        No developer API keys issued yet.
                      </td>
                    </tr>
                  ) : (
                    apiKeys.map((k) => (
                      <tr key={k.id}>
                        <td style={{ fontWeight: 500, color: "var(--pa-fg)" }}>{k.name}</td>
                        <td className="mono small">{k.keyPrefix}…</td>
                        <td className="pa-num small">
                          {new Date(k.createdAt).toISOString().slice(0, 10)}
                        </td>
                        <td className="pa-num small">
                          {k.lastUsedAt
                            ? `${new Date(k.lastUsedAt).toISOString().slice(0, 16).replace("T", " ")} (${k.lastToolName ?? "mcp"})`
                            : "Never"}
                        </td>
                        <td>
                          <span className={`pa-badge ${k.revokedAt ? "bad" : "ok"}`}>
                            {k.revokedAt ? "Revoked" : "Active"}
                          </span>
                        </td>
                        <td>
                          {k.revokedAt ? (
                            <span className="mono small" style={{ color: "var(--pa-mute)" }}>
                              —
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="pa-btn small"
                              onClick={() => handleRevokeKey(k.id)}
                            >
                              <Trash2 size={12} />
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="pa-card">
            <span className="micro">Server-Side Provider Environment Status</span>
            <p style={{ fontSize: 13.5, color: "var(--pa-t2)", lineHeight: 1.55 }}>
              Upstream LLM provider keys live solely in server environment variables and are never
              transmitted to browsers.
            </p>
            <div className="pa-table-wrap">
              <table className="pa-table">
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>Environment Variable</th>
                    <th>Server Status</th>
                  </tr>
                </thead>
                <tbody>
                  {providerKeyStates.map((item) => (
                    <tr key={item.providerId}>
                      <td style={{ fontWeight: 500, color: "var(--pa-fg)" }}>{item.name}</td>
                      <td className="mono small">{item.envKey ?? "Keyless (no key required)"}</td>
                      <td>
                        <span className={`pa-badge ${item.configured ? "ok" : ""}`}>
                          {item.configured ? "Configured" : "Not set"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {activeTab === "wallet" ? (
        <section className="pa-grid-2" style={{ alignItems: "start" }}>
          <div className="pa-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="micro">Solana Devnet Wallet</span>
              <span className={`pa-badge ${wallet ? "ok" : ""}`}>
                {wallet ? wallet.name : "Disconnected"}
              </span>
            </div>
            <h2 style={{ fontSize: 16, fontWeight: 500 }}>Browser Wallet Binding</h2>
            <p style={{ fontSize: 13.5, color: "var(--pa-t2)", lineHeight: 1.55 }}>
              Connect Phantom or Solflare in the browser to inspect devnet balances and authorize
              SPL USDC settlement transactions.
            </p>

            <div className="data-list" style={{ marginTop: 4 }}>
              <div>
                <span>Status</span>
                <span className="mono small">
                  {wallet ? `${wallet.name} connected` : "Not connected"}
                </span>
              </div>
              <div>
                <span>Public Key</span>
                <span className="mono small" style={{ wordBreak: "break-all" }}>
                  {wallet?.address ?? "—"}
                </span>
              </div>
              <div>
                <span>Devnet SOL</span>
                <span className="pa-num small">
                  {solBalance === null ? "—" : `${solBalance.toFixed(4)} SOL`}
                </span>
              </div>
              <div>
                <span>Devnet SPL USDC</span>
                <span className="pa-num small">
                  {usdcBalance === null ? "—" : `${usdcBalance.toFixed(4)} USDC`}
                </span>
              </div>
            </div>

            {walletError ? <div className="error-box">{walletError}</div> : null}

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
              {wallet ? (
                <>
                  <button
                    type="button"
                    className="pa-btn"
                    onClick={() => void loadWalletBalances(wallet.address)}
                  >
                    <RefreshCw size={13} />
                    Refresh Balances
                  </button>
                  <button type="button" className="pa-btn" onClick={handleDisconnectWallet}>
                    Disconnect Wallet
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="pa-btn primary"
                  onClick={handleConnectWallet}
                  disabled={walletBusy}
                >
                  {walletBusy ? "Connecting…" : "Connect Solana Wallet"}
                </button>
              )}
              <Link href="/app/settlement" className="pa-btn">
                Open Settlement →
              </Link>
            </div>
          </div>

          <div className="pa-card">
            <span className="micro">Devnet Token Contracts</span>
            <h2 style={{ fontSize: 16, fontWeight: 500 }}>Network Configuration</h2>
            <div className="data-list" style={{ marginTop: 4 }}>
              <div>
                <span>Cluster</span>
                <span className="mono small">Solana Devnet</span>
              </div>
              <div>
                <span>RPC Endpoint</span>
                <span className="mono small">{DEFAULT_RPC_URL}</span>
              </div>
              <div>
                <span>USDC Mint</span>
                <span className="mono small" style={{ wordBreak: "break-all" }}>
                  {DEVNET_USDC_MINT}
                </span>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {activeTab === "preferences" ? (
        <section className="pa-grid-2" style={{ alignItems: "start" }}>
          <div className="pa-card">
            <span className="micro">Interface Appearance</span>
            <h2 style={{ fontSize: 16, fontWeight: 500 }}>Control Plane Theme</h2>
            <p style={{ fontSize: 13.5, color: "var(--pa-t2)", lineHeight: 1.55 }}>
              Synchronized across every Pactline surface via <code>pl-theme</code> in local
              storage.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
              <button
                type="button"
                className={`pa-btn ${theme === "dark" ? "primary" : ""}`}
                onClick={() => setTheme("dark")}
              >
                <Moon size={13.5} />
                Dark — Void
              </button>
              <button
                type="button"
                className={`pa-btn ${theme === "light" ? "primary" : ""}`}
                onClick={() => setTheme("light")}
              >
                <Sun size={13.5} />
                Light — Editorial
              </button>
            </div>
          </div>

          <div className="pa-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="micro">Execution Defaults</span>
              {prefsSaved ? <span className="pa-badge ok">Saved</span> : null}
            </div>
            <h2 style={{ fontSize: 16, fontWeight: 500 }}>Workspace &amp; Playground Defaults</h2>

            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
              <span className="mono small" style={{ color: "var(--pa-t2)" }}>
                Default Workspace Mode
              </span>
              <select
                className="pa-select"
                value={prefs.defaultWorkspaceMode}
                onChange={(e) =>
                  handleSavePrefs({
                    ...prefs,
                    defaultWorkspaceMode: e.target.value === "gateway" ? "gateway" : "demo",
                  })
                }
              >
                <option value="demo">Demo Mode (Keyless Pollinations fallback)</option>
                <option value="gateway">Gateway Mode (Strict configured providers)</option>
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
              <span className="mono small" style={{ color: "var(--pa-t2)" }}>
                Default Sampling Temperature
              </span>
              <select
                className="pa-select"
                value={prefs.defaultTemperature}
                onChange={(e) =>
                  handleSavePrefs({
                    ...prefs,
                    defaultTemperature: e.target.value,
                  })
                }
              >
                <option value="0.0">0.0 — Deterministic</option>
                <option value="0.4">0.4 — Balanced (Recommended)</option>
                <option value="0.8">0.8 — Creative</option>
              </select>
            </label>
          </div>
        </section>
      ) : null}

      {activeTab === "security" ? (
        <section className="pa-grid-2" style={{ alignItems: "start" }}>
          <div className="pa-card">
            <span className="micro">Cryptographic Boundaries</span>
            <h2 style={{ fontSize: 16, fontWeight: 500 }}>Key &amp; Session Isolation</h2>
            <div className="data-list" style={{ marginTop: 4 }}>
              <div>
                <span>MCP API Key Storage</span>
                <span className="mono small">SHA-256 digest · timing-safe compare</span>
              </div>
              <div>
                <span>Session Cookies</span>
                <span className="mono small">HMAC-SHA256 · HttpOnly</span>
              </div>
              <div>
                <span>Provider Secrets</span>
                <span className="mono small">Server env only (never serialized)</span>
              </div>
              <div>
                <span>Wallet Signing</span>
                <span className="mono small">Client wallet extension · Devnet RPC verify</span>
              </div>
            </div>
          </div>

          <div className="pa-card">
            <span className="micro">Active Session Security</span>
            <h2 style={{ fontSize: 16, fontWeight: 500 }}>Revocation &amp; Sign-Out</h2>
            <p style={{ fontSize: 13.5, color: "var(--pa-t2)", lineHeight: 1.55 }}>
              You can revoke any MCP client key immediately from the API Keys tab or terminate the
              active workspace session below.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
              <Link href="/app/settings/api-keys" className="pa-btn">
                Manage API Keys
              </Link>
              {isAuthenticated ? (
                <button
                  type="button"
                  className="pa-btn primary"
                  onClick={handleSignOut}
                  disabled={signingOut}
                >
                  <LogOut size={13} />
                  {signingOut ? "Signing out…" : "Sign Out Session"}
                </button>
              ) : (
                <Link href="/login" className="pa-btn primary">
                  Authenticate Account
                </Link>
              )}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
