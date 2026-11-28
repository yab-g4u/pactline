"use client";

import "./app-shell.css";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  ChevronRight,
  Coins,
  Compass,
  GitCompare,
  History,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  PlusSquare,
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

const NAV_GROUPS: Array<{ title: string | null; items: NavItem[] }> = [
  {
    title: null,
    items: [
      {
        href: "/app",
        label: "Overview",
        icon: <LayoutDashboard size={16} />,
        isActive: (pathname) => pathname === "/app",
      },
    ],
  },
  {
    title: "Discover",
    items: [
      {
        href: "/app/marketplace",
        label: "Provider Marketplace",
        icon: <Compass size={16} />,
        isActive: (pathname) =>
          pathname === "/app/marketplace" ||
          pathname.startsWith("/app/marketplace/providers/") ||
          pathname.startsWith("/app/marketplace/models/"),
      },
      {
        href: "/app/marketplace/compare",
        label: "Model Comparison",
        icon: <GitCompare size={16} />,
        isActive: (pathname) => pathname === "/app/marketplace/compare",
      },
    ],
  },
  {
    title: "Build",
    items: [
      {
        href: "/app/workspace",
        label: "Workflows",
        icon: <Workflow size={16} />,
        isActive: (pathname) =>
          pathname === "/app/workspace" ||
          (pathname.startsWith("/app/workspace/") &&
            !pathname.startsWith("/app/workspace/new")),
      },
      {
        href: "/app/workspace/new",
        label: "New Workflow",
        icon: <PlusSquare size={16} />,
        isActive: (pathname) => pathname === "/app/workspace/new",
      },
      {
        href: "/app/gateway/playground",
        label: "Inference Playground",
        icon: <Terminal size={16} />,
        isActive: (pathname) =>
          pathname === "/app/gateway/playground" ||
          pathname === "/app/gateway" ||
          pathname.startsWith("/app/gateway/"),
      },
    ],
  },
  {
    title: "Solana",
    items: [
      {
        href: "/app/settlement",
        label: "USDC Settlement",
        icon: <Coins size={16} />,
        isActive: (pathname) =>
          pathname === "/app/settlement" ||
          pathname.startsWith("/app/settlement/payments/"),
      },
      {
        href: "/app/settlement/history",
        label: "Payment History",
        icon: <History size={16} />,
        isActive: (pathname) => pathname === "/app/settlement/history",
      },
    ],
  },
  {
    title: "Monitor",
    items: [
      {
        href: "/app/intelligence",
        label: "Usage & Analytics",
        icon: <BarChart3 size={16} />,
        isActive: (pathname) =>
          pathname === "/app/intelligence" || pathname.startsWith("/app/intelligence/"),
      },
      {
        href: "/app/activity",
        label: "Request History",
        icon: <Activity size={16} />,
        isActive: (pathname) =>
          pathname === "/app/activity" || pathname.startsWith("/app/activity/"),
      },
    ],
  },
  {
    title: "Developers",
    items: [
      {
        href: "/app/settings/api-keys",
        label: "API Keys",
        icon: <KeyRound size={16} />,
        isActive: (pathname) => pathname === "/app/settings/api-keys",
      },
      {
        href: "/app/settings/mcp",
        label: "MCP Integration",
        icon: <Plug size={16} />,
        isActive: (pathname) => pathname === "/app/settings/mcp",
      },
      {
        href: "/docs",
        label: "Documentation",
        icon: <BookOpen size={16} />,
        isActive: (pathname) => pathname === "/docs" || pathname.startsWith("/docs/"),
      },
      {
        href: "/app/settings",
        label: "Settings",
        icon: <Settings size={16} />,
        isActive: (pathname) =>
          pathname === "/app/settings" ||
          pathname === "/app/settings/account" ||
          pathname === "/app/settings/wallet",
      },
    ],
  },
];

function buildBreadcrumbs(pathname: string): Array<{ label: string; href: string }> {
  const clean = pathname.replace(/\/+$/, "");
  const parts = clean.split("/").filter(Boolean);
  if (parts.length <= 1) {
    return [{ label: "Overview", href: "/app" }];
  }

  const crumbs: Array<{ label: string; href: string }> = [];
  let acc = "";
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i]!;
    acc += `/${seg}`;
    if (i === 0 && seg === "app") {
      continue;
    }
    const labelMap: Record<string, string> = {
      workspace: "Workflows",
      new: "New Workflow",
      runs: "Run",
      marketplace: "Provider Marketplace",
      providers: "Providers",
      models: "Models",
      compare: "Model Comparison",
      gateway: "Gateway",
      playground: "Inference Playground",
      requests: "Requests",
      intelligence: "Usage & Analytics",
      settlement: "USDC Settlement",
      history: "Payment History",
      payments: "Payment",
      activity: "Request History",
      settings: "Settings",
      wallet: "Wallet",
      "api-keys": "API Keys",
      mcp: "MCP Integration",
      account: "Account",
    };
    crumbs.push({
      label: labelMap[seg] ?? decodeURIComponent(seg),
      href: acc,
    });
  }
  return crumbs;
}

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
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Detect visual editor route (/app/workspace/:workflowId excluding /new and /runs/:runId)
  const pathSegments = pathname.split("/").filter(Boolean);
  const isCanvasEditor =
    pathSegments[0] === "app" &&
    pathSegments[1] === "workspace" &&
    pathSegments.length === 3 &&
    pathSegments[2] !== "new";

  const cleanPath = pathname.replace(/\/+$/, "");
  const isLaunchpad = cleanPath === "/app";
  const isDarkConsole =
    cleanPath === "/app/settings/mcp" || cleanPath === "/app/mcp";

  const breadcrumbs = buildBreadcrumbs(pathname);

  if (isCanvasEditor || isLaunchpad) {
    return (
      <div
        style={
          isLaunchpad
            ? { minHeight: "100dvh", width: "100%", background: "#000" }
            : { height: "100dvh", width: "100%", overflow: "hidden" }
        }
      >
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
    <div className={`pa-shell${isDarkConsole ? " pa-shell--dark" : ""}`}>
      <div
        className={`pa-drawer-backdrop ${mobileOpen ? "open" : ""}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <aside
        className={`pa-sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}
        aria-label="Application sidebar"
      >
        <div className="pa-sidebar-top">
          <div className="pa-sidebar-brand-row">
            <Link href="/" className="pa-brand-link" title="Pactline Public Site">
              <BrandMark />
              {!collapsed ? <span>Pactline</span> : null}
            </Link>

            <button
              type="button"
              className="pa-collapse-btn pa-hide-sm"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
            </button>

            <button
              type="button"
              className="pa-collapse-btn"
              style={{ display: mobileOpen ? "inline-flex" : "none" }}
              onClick={() => setMobileOpen(false)}
              aria-label="Close sidebar"
            >
              <X size={14} />
            </button>
          </div>

          <nav className="pa-nav-groups" aria-label="Control plane sections">
            {NAV_GROUPS.map((group, groupIdx) => (
              <div key={group.title ?? `group-${groupIdx}`}>
                {group.title ? <div className="pa-nav-group-label">{group.title}</div> : null}
                <div className="pa-nav-list">
                  {group.items.map((item) => {
                    const active = item.isActive
                      ? item.isActive(pathname)
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`pa-nav-item ${active ? "active" : ""}`}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed ? item.label : undefined}
                      >
                        {item.icon}
                        <span className="pa-nav-label">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="pa-sidebar-footer">
          <div className="pa-user-pill">
            <span className="pa-user-avatar">{initials}</span>
            <div className="pa-user-meta">
              <span className="pa-user-name">
                {isAuthenticated ? user.name : "Demo Workspace"}
              </span>
              <span className="pa-user-email">
                {isAuthenticated ? user.email : "No-auth workspace"}
              </span>
            </div>
          </div>

          {isAuthenticated ? (
            <button
              type="button"
              className="pa-nav-item"
              onClick={handleSignOut}
              disabled={signingOut}
              title="Sign out"
            >
              <LogOut size={15} />
              <span className="pa-nav-label">{signingOut ? "Signing out…" : "Sign out"}</span>
            </button>
          ) : (
            <Link
              href="/login"
              className="pa-nav-item"
              onClick={() => setMobileOpen(false)}
              title="Sign in"
            >
              <LogIn size={15} />
              <span className="pa-nav-label">Sign in</span>
            </Link>
          )}
        </div>
      </aside>

      <div className="pa-main-col">
        <header className="pa-topbar">
          <div className="pa-topbar-left">
            <button
              type="button"
              className="pa-mobile-toggle"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={17} />
            </button>

            <nav className="pa-breadcrumbs" aria-label="Breadcrumb">
              <Link href="/app">Pactline</Link>
              {breadcrumbs.map((crumb, idx) => (
                <span key={crumb.href} style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                  <ChevronRight size={12} style={{ flexShrink: 0 }} />
                  {idx === breadcrumbs.length - 1 ? (
                    <span className="pa-breadcrumb-current">{crumb.label}</span>
                  ) : (
                    <Link href={crumb.href}>{crumb.label}</Link>
                  )}
                </span>
              ))}
            </nav>
          </div>

          <div className="pa-topbar-actions">
            <span className="network-pill pa-hide-sm">
              <i />
              Devnet
            </span>
            <Link href="/app/workspace/new" className="pa-btn primary">
              <Plus size={14} />
              <span className="pa-hide-sm">New Workflow</span>
            </Link>
          </div>
        </header>

        <main className={isCanvasEditor ? "pa-content--canvas" : "pa-content"}>
          {children}
        </main>
      </div>
    </div>
  );
}
