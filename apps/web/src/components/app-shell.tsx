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
  Compass,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Server,
  Settings,
  Workflow,
  X,
} from "lucide-react";
import type { PactlineUser } from "@/lib/auth";
import { BrandMark } from "./brand-mark";

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  exact?: boolean;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Platform",
    items: [
      { href: "/app", label: "Overview", icon: <LayoutDashboard size={16} />, exact: true },
      { href: "/app/workspace", label: "Workspace", icon: <Workflow size={16} /> },
      { href: "/app/marketplace", label: "Marketplace", icon: <Compass size={16} /> },
      { href: "/app/gateway", label: "Gateway", icon: <Server size={16} /> },
      { href: "/app/intelligence", label: "Intelligence", icon: <BarChart3 size={16} /> },
    ],
  },
  {
    title: "Financials",
    items: [
      { href: "/app/settlement", label: "Settlement", icon: <CreditCard size={16} /> },
      { href: "/app/activity", label: "Activity", icon: <Activity size={16} /> },
    ],
  },
  {
    title: "Developer",
    items: [
      { href: "/app/settings", label: "Settings", icon: <Settings size={16} /> },
      { href: "/docs", label: "Docs", icon: <BookOpen size={16} /> },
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
      workspace: "Workspace",
      new: "New Workflow",
      runs: "Run",
      marketplace: "Marketplace",
      providers: "Providers",
      models: "Models",
      compare: "Compare",
      gateway: "Gateway",
      playground: "Playground",
      requests: "Requests",
      intelligence: "Intelligence",
      settlement: "Settlement",
      payments: "Payment",
      activity: "Activity",
      settings: "Settings",
      wallet: "Wallet",
      "api-keys": "API Keys",
      mcp: "MCP",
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
  children,
}: {
  user: PactlineUser;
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

  const breadcrumbs = buildBreadcrumbs(pathname);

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
    <div className="pa-shell">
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
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                <div className="pa-nav-group-label">{group.title}</div>
                <div className="pa-nav-list">
                  {group.items.map((item) => {
                    const active = item.exact
                      ? pathname === item.href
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
              <span className="pa-user-name">{user.name}</span>
              <span className="pa-user-email">{user.email}</span>
            </div>
          </div>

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
