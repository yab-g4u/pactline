"use client";

import "./app-shell.css";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BookOpen,
  ChevronDown,
  FileBarChart2,
  FileSearch,
  FolderKanban,
  HelpCircle,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plug,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import type { BidBoxUser } from "@/lib/auth";
import { BrandMark } from "./brand-mark";
import { OnboardingProvider, useOnboarding } from "./bidbox/onboarding-provider";
import { BidBoxThemeProvider, useBidBoxTheme } from "./theme-context";

interface TopNavItem {
  href: string;
  label: string;
  icon: ReactNode;
  isActive: (pathname: string) => boolean;
}

const TOP_NAV_ITEMS: TopNavItem[] = [
  {
    href: "/app/cases",
    label: "Tender Reviews",
    icon: <FolderKanban size={13.5} />,
    isActive: (pathname) => pathname === "/app" || pathname.startsWith("/app/cases"),
  },
  {
    href: "/app/reports",
    label: "Reports",
    icon: <FileBarChart2 size={13.5} />,
    isActive: (pathname) => pathname.startsWith("/app/reports"),
  },
  {
    href: "/app/committee",
    label: "Committee & Access",
    icon: <Users size={13.5} />,
    isActive: (pathname) => pathname.startsWith("/app/committee"),
  },
  {
    href: "/app/settings",
    label: "Settings",
    icon: <Settings size={13.5} />,
    isActive: (pathname) =>
      pathname.startsWith("/app/settings") ||
      pathname.startsWith("/app/audit") ||
      pathname.startsWith("/app/integrations") ||
      pathname.startsWith("/app/glossary"),
  },
];

function AppShellInner({
  user,
  isAuthenticated,
  children,
}: {
  user: BidBoxUser;
  isAuthenticated: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname() || "/app";
  const cleanPath = pathname.replace(/\/+$/, "") || "/app";
  const { theme, toggleTheme } = useBidBoxTheme();
  const { openGuide, state: onboarding } = useOnboarding();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [backendStatus, setBackendStatus] = useState<{
    mode: "sandbox" | "connected";
    geminiConfigured: boolean;
  }>({ mode: "sandbox", geminiConfigured: false });
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
  }, [cleanPath]);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { mode?: "sandbox" | "connected"; geminiConfigured?: boolean } | null) => {
        if (!active || !data) return;
        setBackendStatus({
          mode: data.mode === "connected" ? "connected" : "sandbox",
          geminiConfigured: Boolean(data.geminiConfigured),
        });
      })
      .catch(() => {
        // Keep honest sandbox default on network error.
      });
    return () => {
      active = false;
    };
  }, []);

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

  const mainClass = "pa-main-content";

  const initials = (user.name || user.email || "B")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const displayName = isAuthenticated ? user.name || "Review Officer" : "Committee Sandbox";
  const displayEmail = isAuthenticated ? user.email : "committee@bidbox.local";
  const modeLabel = backendStatus.mode === "connected" ? "Connected API" : "Sandbox";

  return (
    <>
      <header className="pa-topnav">
        <div className="pa-topnav-inner">
          <div className="pa-topnav-left">
            <Link href="/" className="pa-brand" title="BidBox Home">
              <BrandMark />
              <span className="pa-brand-slash">/</span>
              <span className="pa-brand-text">
                bidbox<span className="pa-brand-sub">/review</span>
              </span>
            </Link>

            <nav
              className="pa-nav-links"
              aria-label="Primary application navigation"
              data-tour="main-nav"
            >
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
            <span
              className="pa-env-pill"
              title={
                backendStatus.mode === "connected"
                  ? "Connected to BIDBOX_API_URL backend"
                  : "Running in local browser Sandbox with synthetic sample tenders"
              }
            >
              <i aria-hidden="true" />
              <span>{modeLabel}</span>
            </span>

            <button
              type="button"
              className={`pa-help-btn${onboarding.guideOpen || onboarding.tourActive ? " is-active" : ""}`}
              onClick={openGuide}
              aria-label="Open Help and Getting Started Guide"
              title="Help / Getting Started Guide"
            >
              <HelpCircle size={13.5} aria-hidden="true" />
              <span className="pa-help-label">Help</span>
            </button>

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
                      {isAuthenticated ? user.role || "officer" : "sandbox"} ·{" "}
                      {backendStatus.geminiConfigured ? "AI extraction ready" : "Deterministic sandbox"}
                    </div>
                  </div>
                  <div className="pa-account-items">
                    <button
                      type="button"
                      className="pa-account-item"
                      role="menuitem"
                      onClick={() => {
                        setAccountOpen(false);
                        openGuide();
                      }}
                    >
                      <HelpCircle size={13.5} />
                      <span>Getting started guide</span>
                    </button>
                    <Link
                      href="/app/cases"
                      className="pa-account-item"
                      role="menuitem"
                      onClick={() => setAccountOpen(false)}
                    >
                      <FileSearch size={13.5} />
                      <span>Tender reviews</span>
                    </Link>
                    <Link
                      href="/app/audit"
                      className="pa-account-item"
                      role="menuitem"
                      onClick={() => setAccountOpen(false)}
                    >
                      <ShieldCheck size={13.5} />
                      <span>Audit log</span>
                    </Link>
                    <Link
                      href="/app/integrations"
                      className="pa-account-item"
                      role="menuitem"
                      onClick={() => setAccountOpen(false)}
                    >
                      <Plug size={13.5} />
                      <span>Integrations &amp; API</span>
                    </Link>
                    <Link
                      href="/app/glossary"
                      className="pa-account-item"
                      role="menuitem"
                      onClick={() => setAccountOpen(false)}
                    >
                      <HelpCircle size={13.5} />
                      <span>Glossary</span>
                    </Link>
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
                <span>{modeLabel}</span>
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
    </>
  );
}

function AppShellThemed({
  user,
  isAuthenticated,
  children,
}: {
  user: BidBoxUser;
  isAuthenticated: boolean;
  children: ReactNode;
}) {
  const { theme } = useBidBoxTheme();
  return (
    <div className="pa-shell" data-pa-theme={theme}>
      <OnboardingProvider>
        <AppShellInner user={user} isAuthenticated={isAuthenticated}>
          {children}
        </AppShellInner>
      </OnboardingProvider>
    </div>
  );
}

export function AppShell({
  user,
  isAuthenticated = true,
  children,
}: {
  user: BidBoxUser;
  isAuthenticated?: boolean;
  children: ReactNode;
}) {
  return (
    <BidBoxThemeProvider>
      <AppShellThemed user={user} isAuthenticated={isAuthenticated}>
        {children}
      </AppShellThemed>
    </BidBoxThemeProvider>
  );
}
