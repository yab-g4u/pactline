"use client";

import Link from "next/link";
import { useState } from "react";
import { connectWallet, disconnectWallet, restoreWallet } from "@/lib/wallet";
import { PACTLINE_MCP_WORKFLOW_TOOLS } from "@/lib/mcp/tool-specs";

export type SettingsTab = "account" | "wallet" | "api-keys" | "mcp";

export function SettingsClient({
  activeTab,
  user,
  providerKeyStates,
}: {
  activeTab: SettingsTab;
  user: { id: string; name: string; email: string; role: string };
  providerKeyStates: Array<{
    providerId: string;
    name: string;
    envKey: string | null;
    configured: boolean;
  }>;
}) {
  const [wallet, setWallet] = useState<{ address: string; name: string } | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);

  async function handleConnectWallet() {
    setWalletBusy(true);
    setWalletError(null);
    try {
      const restored = await restoreWallet();
      setWallet(restored ?? (await connectWallet()));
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
    }
  }

  const tabs: Array<{ id: SettingsTab; label: string; href: string }> = [
    { id: "account", label: "Account", href: "/app/settings" },
    { id: "wallet", label: "Wallet", href: "/app/settings/wallet" },
    { id: "api-keys", label: "API Keys", href: "/app/settings/api-keys" },
    { id: "mcp", label: "MCP Configuration", href: "/app/settings/mcp" },
  ];

  return (
    <div>
      <div className="pa-page-head">
        <div>
          <span className="kicker">Developer · Settings</span>
          <h1>Control Plane Settings</h1>
          <p className="pa-page-sub">
            Manage session account details, Solana wallet connection, server provider key status,
            and external MCP tool contracts.
          </p>
        </div>
      </div>

      <div className="pa-subnav">
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            href={tab.href}
            className={`pa-subnav-link ${activeTab === tab.id ? "active" : ""}`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {activeTab === "account" ? (
        <section className="pa-card" style={{ maxWidth: 640 }}>
          <span className="micro">Authenticated Session</span>
          <div className="data-list" style={{ marginTop: 4 }}>
            <div>
              <span>Name</span>
              <strong>{user.name}</strong>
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
          </div>
        </section>
      ) : null}

      {activeTab === "wallet" ? (
        <section className="pa-card" style={{ maxWidth: 640 }}>
          <span className="micro">Solana Devnet Wallet</span>
          <h2 style={{ fontSize: 19, fontWeight: 500 }}>Browser Wallet Binding</h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
            Connect Phantom or Solflare in the browser to sign devnet USDC settlement
            transactions. Private keys never leave your wallet extension.
          </p>
          <div className="data-list" style={{ marginTop: 4 }}>
            <div>
              <span>Status</span>
              <span className="mono small">{wallet ? `${wallet.name} connected` : "Not connected"}</span>
            </div>
            <div>
              <span>Address</span>
              <span className="mono small">{wallet?.address ?? "—"}</span>
            </div>
          </div>
          {walletError ? <div className="error-box">{walletError}</div> : null}
          <div style={{ display: "flex", gap: 10 }}>
            {wallet ? (
              <button type="button" className="pa-btn" onClick={handleDisconnectWallet}>
                Disconnect Wallet
              </button>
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
        </section>
      ) : null}

      {activeTab === "api-keys" ? (
        <section className="pa-card">
          <span className="micro">Server-Side Provider Environment Status</span>
          <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
            Provider API keys are read exclusively on the server via environment variables and
            never transmitted to browser clients.
          </p>
          <div className="table-wrap" style={{ marginTop: 4 }}>
            <table className="market-table">
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Environment Variable</th>
                  <th>Server Status</th>
                </tr>
              </thead>
              <tbody>
                {providerKeyStates.map((item) => (
                  <tr key={item.providerId} style={{ cursor: "default" }}>
                    <td style={{ fontWeight: 500 }}>{item.name}</td>
                    <td className="mono small">{item.envKey ?? "Keyless (no key required)"}</td>
                    <td>
                      <span className={`tag ${item.configured ? "ok" : "muted"}`}>
                        {item.configured ? "Configured" : "Not set"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {activeTab === "mcp" ? (
        <section className="pa-card">
          <span className="micro">External MCP Interface</span>
          <h2 style={{ fontSize: 19, fontWeight: 500 }}>Workflow MCP Tools</h2>
          <p style={{ fontSize: 13.5, color: "var(--muted)", lineHeight: 1.6 }}>
            Pactline exposes workflow discovery, validation, execution, and run inspection through a
            shared backend module (<code>apps/web/src/lib/mcp/workflow-tools.ts</code>) so external
            MCP clients invoke the exact same gateway and DAG engine.
          </p>
          <div className="table-wrap" style={{ marginTop: 4 }}>
            <table className="market-table">
              <thead>
                <tr>
                  <th>Tool Name</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {PACTLINE_MCP_WORKFLOW_TOOLS.map((tool) => (
                  <tr key={tool.name} style={{ cursor: "default" }}>
                    <td className="mono">{tool.name}</td>
                    <td>{tool.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
