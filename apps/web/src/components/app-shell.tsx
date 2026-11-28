"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { SessionProvider } from "@/components/session-context";
import { sessionScope, type Session } from "@/lib/session";
import { truncateMiddle } from "@/lib/format";

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

const NAV: NavItem[] = [
  {
    href: "/app",
    label: "Overview",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="5" height="5" stroke="currentColor" />
        <rect x="9" y="2" width="5" height="5" stroke="currentColor" />
        <rect x="2" y="9" width="5" height="5" stroke="currentColor" />
        <rect x="9" y="9" width="5" height="5" stroke="currentColor" />
      </svg>
    ),
  },
  {
    href: "/app/marketplace",
    label: "Marketplace",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M2 5h12M2 5l1 9h10l1-9M2 5l2-3h8l2 3" stroke="currentColor" />
        <path d="M6 8v3M10 8v3" stroke="currentColor" />
      </svg>
    ),
  },
  {
    href: "/app/playground",
    label: "Playground",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M5 4 1.5 8 5 12M11 4l3.5 4L11 12" stroke="currentColor" />
        <path d="M9 2.5 7 13.5" stroke="currentColor" />
      </svg>
    ),
  },
  {
    href: "/app/payments",
    label: "Payments & Guarantees",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="1.5" y="4" width="13" height="9" stroke="currentColor" />
        <path d="M1.5 7h13M4 10.5h3" stroke="currentColor" />
      </svg>
    ),
  },
  {
    href: "/app/activity",
    label: "Activity",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M1.5 8h3l2-5 3 10 2-5h3" stroke="currentColor" />
      </svg>
    ),
  },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/app") {
    return pathname === "/app";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  session,
  children,
}: {
  session: Session;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [navOpen, setNavOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  async function signOut() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const scope = sessionScope(session);
  const accountLabel =
    session.mode === "wallet" && session.address
      ? truncateMiddle(session.address, 4, 4)
      : "Guest workspace";

  return (
    <SessionProvider session={session} scope={scope}>
      <div className="app-shell">
        <header className="mobile-bar">
          <button
            className="icon-button"
            type="button"
            aria-label="Open navigation"
            aria-expanded={navOpen}
            onClick={() => setNavOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
          <Link className="brand compact" href="/app">
            <BrandMark />
            <span>Pactline</span>
          </Link>
          <span className="tag tag-muted">{session.mode === "guest" ? "Guest" : "Wallet"}</span>
        </header>

        {navOpen ? (
          <button
            className="nav-scrim"
            type="button"
            aria-label="Close navigation"
            onClick={() => setNavOpen(false)}
          />
        ) : null}

        <aside className={`sidebar ${navOpen ? "open" : ""}`}>
          <Link className="brand sidebar-brand" href="/app">
            <BrandMark />
            <span>Pactline</span>
          </Link>

          <nav className="side-nav" aria-label="Workspace">
            <span className="side-label">Workspace</span>
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`side-link ${isActive(pathname, item.href) ? "active" : ""}`}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
              >
                <span className="side-icon">{item.icon}</span>
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="side-foot">
            <div className="side-account">
              <span className="side-label">Signed in</span>
              <strong>{accountLabel}</strong>
              <span className="side-account-meta">
                {session.mode === "wallet" ? "Wallet signature session" : "Browser-local demo session"}
              </span>
            </div>
            <div className="side-actions">
              <Link className="side-link quiet" href="/">
                Back to site
              </Link>
              <button
                className="side-link quiet"
                type="button"
                onClick={signOut}
                disabled={busy}
              >
                {busy ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </div>
        </aside>

        <main className="app-main">{children}</main>
      </div>
    </SessionProvider>
  );
}
