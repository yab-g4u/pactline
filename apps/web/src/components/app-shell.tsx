"use client";

import "./app-shell.css";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  Coins,
  Compass,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plug,
  Settings,
  Sun,
  Terminal,
  Workflow,
  X,
} from "lucide-react";
import type { PactlineUser } from "@/lib/auth";
import { BrandMark } from "./brand-mark";
import { PactlineThemeProvider, usePactlineTheme } from "./theme-context";

interface TopNavItem {
  href: string;
  label: string;
  icon: ReactNode;
  isActive: (pathname: string) => boolean;
}

const TOP_NAV_ITEMS: TopNavItem[] = [
  {
    href: "/app",
    label: "Overview",
    icon: <LayoutDashboard size={13.5} />,
    isActive: (pathname) => pathname === "/app",
  },
  {
    href: "/app/marketplace",
    label: "Marketplace",
    icon: <Compass size={13.5} />,
    isActive: (pathname) => pathname.startsWith("/app/marketplace"),
  },
  {
    href: "/app/workspace",
    label: "Workflows",
    icon: <Workflow size={13.5} />,
    isActive: (pathname) => pathname.startsWith("/app/workspace"),
  },
  {
    href: "/app/playground",
    label: "Playground",
    icon: <Terminal size={13.5} />,
    isActive: (pathname) =>
      pathname.startsWith("/app/playground") || pathname.startsWith("/app/gateway"),
  },
  {
    href: "/app/settlement",
    label: "Settlement",
    icon: <Coins size={13.5} />,
    isActive: (pathname) => pathname.startsWith("/app/settlement"),
  },
  {
    href: "/app/mcp",
    label: "MCP Integration",
    icon: <Plug size={13.5} />,
    isActive: (pathname) =>
      pathname === "/app/mcp" || pathname === "/app/settings/mcp",
  },
  {
    href: "/app/analytics",
    label: "Analytics",
    icon: <BarChart3 size={13.5} />,
    isActive: (pathname) =>
      pathname.startsWith("/app/analytics") ||
      pathname.startsWith("/app/intelligence") ||
      pathname.startsWith("/app/activity"),
  },
  {
    href: "/app/settings",
    label: "Settings",
    icon: <Settings size={13.5} />,
    isActive: (pathname) =>
      pathname.startsWith("/app/settings") && pathname !== "/app/settings/mcp",
  },
];

function AppShellInner({
  user,
  isAuthenticated,
  children,
}: {
  user: PactlineUser;
  isAuthenticated: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname() || "/app";
  const cleanPath = pathname.replace(/\/+$/, "") || "/app";
  const { theme, toggleTheme } = usePactlineTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
  }, [cleanPath]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!accountOpen) return;
      const target = e.target as Node | null;
      if (accountRef.current && target && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAccountOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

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

  const pathSegments = cleanPath.split("/").filter(Boolean);
  const isLaunchpad = cleanPath === "/app";
  const isCanvasEditor =
    pathSegments[0] === "app" &&
    pathSegments[1] === "workspace" &&
    pathSegments[2] !== "new" &&
    !cleanPath.includes("/runs/");
  const isFullBleedConsole =
    cleanPath === "/app/mcp" || cleanPath === "/app/settings/mcp";

  const mainClass = isCanvasEditor
    ? "pa-main-canvas"
    : isLaunchpad
      ? "pa-main-launchpad"
      : isFullBleedConsole
        ? "pa-main-console"
        : "pa-main-content";

  const initials = (user.name || user.email || "P")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const displayName = isAuthenticated ? user.name || "Developer" : "Demo Workspace";
  const displayEmail = isAuthenticated ? user.email : "Guest session";

  return (
    <div className="pa-shell" data-pa-theme={theme}>
      <header className="pa-topnav">
        <div className="pa-topnav-inner">
          <div className="pa-topnav-left">
            <Link href="/" className="pa-brand" title="Pactline Landing">
              <BrandMark />
              <span className="pa-brand-slash">/</span>
              <span className="pa-brand-text">
                pactline<span className="pa-brand-sub">/app</span>
              </span>
            </Link>

            <nav className="pa-nav-links" aria-label="Primary application navigation">
              {TOP_NAV_ITEMS.map((item) => {
                const active = item.isActive(cleanPath);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    className={`pa-nav-link${active ? " is-active" : ""}`}
                    aria-current={active ? "page" : undefined}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="pa-topnav-right">
            <span className="pa-env-pill" title="Active Solana RPC network">
              <i aria-hidden="true" />
              <span>Devnet</span>
            </span>

            <button
              type="button"
              className="pa-icon-btn"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            </button>

            <div className="pa-account-wrap" ref={accountRef}>
              <button
                type="button"
                className="pa-account-btn"
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                onClick={() => setAccountOpen((v) => !v)}
              >
                <span className="pa-avatar">{initials}</span>
                <span className="pa-account-name pa-hide-md">{displayName}</span>
                <ChevronDown size={13} className="pa-account-chev" aria-hidden="true" />
              </button>

              {accountOpen ? (
                <div className="pa-account-menu" role="menu" aria-label="Account menu">
                  <div className="pa-account-head">
                    <div className="pa-account-title">{displayName}</div>
                    <div className="pa-account-sub">{displayEmail}</div>
                    <div className="pa-account-role">
                      {isAuthenticated ? user.role || "developer" : "demo"} · Solana Devnet
                    </div>
                  </div>
                  <div className="pa-account-items">
                    <Link
                      href="/app/settings"
                      className="pa-account-item"
                      role="menuitem"
                      onClick={() => setAccountOpen(false)}
                    >
                      <Settings size={13.5} />
                      <span>Settings</span>
                    </Link>
                    <Link
                      href="/docs"
                      className="pa-account-item"
                      role="menuitem"
                      onClick={() => setAccountOpen(false)}
                    >
                      <BookOpen size={13.5} />
                      <span>Documentation</span>
                    </Link>
                    <button
                      type="button"
                      className="pa-account-item"
                      role="menuitem"
                      onClick={() => {
                        toggleTheme();
                        setAccountOpen(false);
                      }}
                    >
                      {theme === "dark" ? <Sun size={13.5} /> : <Moon size={13.5} />}
                      <span>{theme === "dark" ? "Light theme" : "Dark theme"}</span>
                    </button>
                  </div>
                  <div className="pa-account-foot">
                    {isAuthenticated ? (
                      <button
                        type="button"
                        className="pa-account-item is-danger"
                        role="menuitem"
                        onClick={handleSignOut}
                        disabled={signingOut}
                      >
                        <LogOut size={13.5} />
                        <span>{signingOut ? "Signing out…" : "Sign out"}</span>
                      </button>
                    ) : (
                      <Link
                        href="/login"
                        className="pa-account-item"
                        role="menuitem"
                        onClick={() => setAccountOpen(false)}
                      >
                        <LogIn size={13.5} />
                        <span>Sign in</span>
                      </Link>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              className="pa-mob-toggle"
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="pa-mob-drawer" role="dialog" aria-label="Mobile navigation">
            <div className="pa-mob-links">
              {TOP_NAV_ITEMS.map((item) => {
                const active = item.isActive(cleanPath);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    className={`pa-mob-link${active ? " is-active" : ""}`}
                    onClick={() => setMobileOpen(false)}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
            <div className="pa-mob-footer">
              <div className="pa-mob-meta">
                <span>{displayName}</span>
                <span>Devnet</span>
              </div>
              <div className="pa-mob-actions">
                <Link href="/docs" className="pa-btn" onClick={() => setMobileOpen(false)}>
                  Docs
                </Link>
                {isAuthenticated ? (
                  <button
                    type="button"
                    className="pa-btn"
                    onClick={handleSignOut}
                    disabled={signingOut}
                  >
                    {signingOut ? "Signing out…" : "Sign out"}
                  </button>
                ) : (
                  <Link href="/login" className="pa-btn primary" onClick={() => setMobileOpen(false)}>
                    Sign in
                  </Link>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <main className={mainClass}>{children}</main>
    </div>
  );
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
  return (
    <PactlineThemeProvider>
      <AppShellInner user={user} isAuthenticated={isAuthenticated}>
        {children}
      </AppShellInner>
    </PactlineThemeProvider>
  );
}
