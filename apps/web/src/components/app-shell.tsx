"use client";

import "./app-shell.css";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  ChevronDown,
  Coins,
  Compass,
  GitCompare,
  History,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Plus,
  Plug,
  Settings,
  Terminal,
  Workflow,
  X,
} from "lucide-react";
import type { PactlineUser } from "@/lib/auth";
import { BrandMark } from "./brand-mark";

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  isActive?: (pathname: string) => boolean;
}

const TOP_NAV_ITEMS: NavItem[] = [
  {
    href: "/app",
    label: "Overview",
    icon: <LayoutDashboard size={14} />,
    isActive: (pathname) => pathname === "/app",
  },
  {
    href: "/app/marketplace",
    label: "Marketplace",
    icon: <Compass size={14} />,
    isActive: (pathname) =>
      pathname === "/app/marketplace" ||
      pathname.startsWith("/app/marketplace/providers/") ||
      pathname.startsWith("/app/marketplace/models/") ||
      pathname === "/app/marketplace/compare",
  },
  {
    href: "/app/workspace",
    label: "Workflows",
    icon: <Workflow size={14} />,
    isActive: (pathname) =>
      pathname === "/app/workspace" ||
      pathname.startsWith("/app/workspace/"),
  },
  {
    href: "/app/gateway/playground",
    label: "Playground",
    icon: <Terminal size={14} />,
    isActive: (pathname) =>
      pathname === "/app/gateway/playground" ||
      pathname === "/app/gateway" ||
      pathname.startsWith("/app/gateway/"),
  },
  {
    href: "/app/settlement",
    label: "Settlement",
    icon: <Coins size={14} />,
    isActive: (pathname) =>
      pathname === "/app/settlement" ||
      pathname.startsWith("/app/settlement/"),
  },
  {
    href: "/app/mcp",
    label: "MCP Integration",
    icon: <Plug size={14} />,
    isActive: (pathname) => pathname === "/app/mcp" || pathname === "/app/settings/mcp",
  },
  {
    href: "/app/intelligence",
    label: "Analytics",
    icon: <BarChart3 size={14} />,
    isActive: (pathname) => pathname === "/app/intelligence",
  },
  {
    href: "/app/settings",
    label: "Settings",
    icon: <Settings size={14} />,
    isActive: (pathname) => pathname.startsWith("/app/settings"),
  },
];

export function AppShell({
  user,
  isAuthenticated = true,
  children,
}: {
  user: PactlineUser;
  isAuthenticated?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const pathSegments = pathname.split("/").filter(Boolean);
  const isCanvasEditor =
    pathSegments[0] === "app" &&
    pathSegments[1] === "workspace" &&
    pathSegments.length === 3 &&
    pathSegments[2] !== "new";

  if (isCanvasEditor) {
    return (
      <div style={{ height: "100dvh", width: "100%", overflow: "hidden" }}>
        {children}
      </div>
    );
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

  const initials = (user.name || user.email || "P")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--paper)" }}>
      {/* Top Navigation Header (Sidebar completely removed) */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: "rgba(244, 242, 236, 0.9)",
          backdropFilter: "blur(14px)",
          WebkitBackdropFilter: "blur(14px)",
          borderBottom: "1px solid var(--line)",
          height: 64,
        }}
      >
        <div
          style={{
            maxWidth: "var(--max)",
            margin: "0 auto",
            height: "100%",
            padding: "0 28px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 20,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
            <Link
              href="/app"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                fontSize: 18,
                fontWeight: 600,
                letterSpacing: "-0.035em",
                color: "var(--ink)",
              }}
            >
              <BrandMark />
              <span>Pactline</span>
            </Link>

            <nav
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                overflowX: "auto",
              }}
              className="pa-hide-sm"
            >
              {TOP_NAV_ITEMS.map((item) => {
                const active = item.isActive
                  ? item.isActive(pathname)
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "6px 12px",
                      borderRadius: 6,
                      fontFamily: "var(--mono)",
                      fontSize: 11.5,
                      letterSpacing: "0.05em",
                      textTransform: "uppercase",
                      color: active ? "var(--ink)" : "var(--muted)",
                      background: active ? "var(--paper-3)" : "transparent",
                      fontWeight: active ? 600 : 400,
                      transition: "color 0.15s, background 0.15s",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span
              className="network-pill pa-hide-sm"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "3px 10px",
                borderRadius: 20,
                border: "1px solid var(--line)",
                fontFamily: "var(--mono)",
                fontSize: 10.5,
                textTransform: "uppercase",
                background: "var(--paper-2)",
                color: "var(--muted)",
              }}
            >
              <i style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--ok)", display: "inline-block" }} />
              Devnet
            </span>

            <Link
              href="/app/workspace/new"
              className="pa-btn primary"
              style={{ height: 34, padding: "0 14px", fontSize: 13 }}
            >
              <Plus size={14} />
              <span className="pa-hide-sm">New Workflow</span>
            </Link>

            {/* User Profile / Auth Control */}
            <div style={{ position: "relative" }}>
              <button
                type="button"
                onClick={() => setUserDropdownOpen((v) => !v)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "4px 8px",
                  borderRadius: 6,
                  border: "1px solid var(--line)",
                  background: "var(--paper-2)",
                  cursor: "pointer",
                }}
              >
                <span
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: "50%",
                    background: "var(--accent)",
                    color: "var(--paper)",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 11,
                    fontWeight: 600,
                    fontFamily: "var(--mono)",
                  }}
                >
                  {initials}
                </span>
                <span className="pa-hide-sm" style={{ fontSize: 13, fontWeight: 500 }}>
                  {isAuthenticated ? user.name : "Demo User"}
                </span>
                <ChevronDown size={13} style={{ color: "var(--muted)" }} />
              </button>

              {userDropdownOpen ? (
                <div
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "calc(100% + 8px)",
                    width: 220,
                    background: "var(--paper)",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 8,
                    boxShadow: "0 10px 30px rgba(0,0,0,0.12)",
                    padding: 8,
                    zIndex: 60,
                  }}
                >
                  <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--line)", marginBottom: 6 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>
                      {isAuthenticated ? user.name : "Demo Workspace"}
                    </div>
                    <div className="mono small" style={{ color: "var(--muted)", wordBreak: "break-all" }}>
                      {isAuthenticated ? user.email : "guest@pactline.dev"}
                    </div>
                  </div>

                  <Link
                    href="/app/settings/account"
                    onClick={() => setUserDropdownOpen(false)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "8px 12px",
                      borderRadius: 6,
                      fontSize: 13,
                      color: "var(--ink)",
                    }}
                  >
                    <Settings size={14} /> Account Settings
                  </Link>

                  <Link
                    href="/app/settings/api-keys"
                    onClick={() => setUserDropdownOpen(false)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "8px 12px",
                      borderRadius: 6,
                      fontSize: 13,
                      color: "var(--ink)",
                    }}
                  >
                    <KeyRound size={14} /> API Keys
                  </Link>

                  <div style={{ borderTop: "1px solid var(--line)", marginTop: 6, paddingTop: 6 }}>
                    {isAuthenticated ? (
                      <button
                        type="button"
                        onClick={handleSignOut}
                        disabled={signingOut}
                        style={{
                          width: "100%",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "8px 12px",
                          borderRadius: 6,
                          fontSize: 13,
                          color: "var(--bad)",
                          background: "none",
                          border: 0,
                          cursor: "pointer",
                          textAlign: "left",
                        }}
                      >
                        <LogOut size={14} />
                        {signingOut ? "Signing out…" : "Sign out"}
                      </button>
                    ) : (
                      <Link
                        href="/login"
                        onClick={() => setUserDropdownOpen(false)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "8px 12px",
                          borderRadius: 6,
                          fontSize: 13,
                          color: "var(--accent)",
                        }}
                      >
                        <LogIn size={14} /> Sign in
                      </Link>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              className="pa-hide-lg"
              onClick={() => setMobileOpen((v) => !v)}
              style={{
                background: "none",
                border: "1px solid var(--line)",
                padding: 6,
                borderRadius: 6,
                cursor: "pointer",
              }}
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileOpen ? (
          <div
            style={{
              position: "absolute",
              top: 64,
              left: 0,
              right: 0,
              background: "var(--paper)",
              borderBottom: "1px solid var(--line)",
              padding: "16px 24px",
              display: "flex",
              flexDirection: "column",
              gap: 8,
              boxShadow: "0 10px 30px rgba(0,0,0,0.1)",
              zIndex: 49,
            }}
          >
            {TOP_NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 12px",
                  borderRadius: 6,
                  fontFamily: "var(--mono)",
                  fontSize: 12.5,
                  textTransform: "uppercase",
                  color: "var(--ink)",
                  background: "var(--paper-2)",
                }}
              >
                {item.icon}
                {item.label}
              </Link>
            ))}
          </div>
        ) : null}
      </header>

      {/* Main Content Area */}
      <main
        style={{
          flex: 1,
          maxWidth: "var(--max)",
          width: "100%",
          margin: "0 auto",
          padding: "32px 28px 64px",
        }}
      >
        {children}
      </main>
    </div>
  );
}
