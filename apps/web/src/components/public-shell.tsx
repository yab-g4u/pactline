"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { BrandMark } from "./brand-mark";

const PUBLIC_NAV = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/developers", label: "Integrations" },
  { href: "/pricing", label: "Deployment" },
  { href: "/docs", label: "Docs" },
];

export function PublicHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <div className="announcement">
        <span>Sandbox active</span>
        <span>Evidence-backed tender review · People decide · Zero award scoring</span>
        <Link href="/app/cases" prefetch={false}>Open Cases →</Link>
      </div>

      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" href="/" aria-label="BidBox home">
            <BrandMark />
            <span>BidBox</span>
          </Link>

          <nav aria-label="Main navigation">
            {PUBLIC_NAV.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={active ? "active" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="header-actions">
            <span className="network-pill">
              <i />
              Sandbox
            </span>
            <Link className="button ghost small hide-mobile" href="/login">
              Sign In
            </Link>
            <Link className="button primary small" href="/app" prefetch={false}>
              Open Review Desk
            </Link>
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        <div className={`mobile-nav-drawer ${menuOpen ? "open" : ""}`}>
          <Link
            href="/"
            className={pathname === "/" ? "active" : undefined}
            onClick={() => setMenuOpen(false)}
          >
            Home
          </Link>
          {PUBLIC_NAV.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? "active" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
          <div className="mobile-nav-actions">
            <Link
              className="button ghost small"
              href="/login"
              onClick={() => setMenuOpen(false)}
            >
              Sign In
            </Link>
            <Link
              className="button primary small"
              href="/app"
              prefetch={false}
              onClick={() => setMenuOpen(false)}
            >
              Open Review Desk →
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}

export function PublicFooter() {
  return (
    <footer className="site-footer">
      <div>
        <BrandMark />
        <span>BidBox</span>
      </div>
      <p>Public procurement review assistant · evidence or nothing · human committees decide</p>
      <div className="footer-links">
        <Link href="/how-it-works">How it works</Link>
        <Link href="/developers">Integrations</Link>
        <Link href="/pricing">Deployment</Link>
        <Link href="/docs">Docs</Link>
        <Link href="/login">Sign In</Link>
        <Link href="/app" prefetch={false}>Review Desk</Link>
      </div>
    </footer>
  );
}

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicHeader />
      <main>{children}</main>
      <PublicFooter />
    </>
  );
}
