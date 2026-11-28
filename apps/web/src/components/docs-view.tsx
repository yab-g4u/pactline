import Link from "next/link";
import { PublicShell } from "@/components/public-shell";
import { DOC_ARTICLES, type DocArticle } from "@/lib/docs-content";

export function DocsView({ article }: { article: DocArticle }) {
  return (
    <PublicShell>
      <div className="subpage-wrap">
        <div className="subpage-hero">
          <span className="kicker">Documentation</span>
          <h1>Pactline Control Plane Docs</h1>
          <p>
            Technical references for visual workflow orchestration, direct inference gateway calls,
            Solana USDC verification, and MCP integration.
          </p>
        </div>

        <div className="docs-layout">
          <aside className="docs-sidebar" aria-label="Documentation topics">
            {DOC_ARTICLES.map((item) => {
              const href = item.slug === "quickstart" ? "/docs" : `/docs/${item.slug}`;
              const active = item.slug === article.slug;
              return (
                <Link
                  key={item.slug}
                  href={href}
                  className={`docs-nav-link ${active ? "active" : ""}`}
                >
                  <span>{item.title}</span>
                  <span>→</span>
                </Link>
              );
            })}
          </aside>

          <article className="docs-article">
            <div>
              <span className="kicker">{article.kicker}</span>
              <h2 style={{ marginTop: 8 }}>{article.title}</h2>
              <p style={{ marginTop: 10, color: "var(--muted)" }}>{article.summary}</p>
            </div>

            {article.sections.map((section) => (
              <section key={section.heading} style={{ borderTop: "1px solid var(--line)", paddingTop: 18 }}>
                <h3>{section.heading}</h3>
                <p style={{ marginTop: 8 }}>{section.body}</p>
                {section.bullets ? (
                  <ul style={{ marginTop: 10 }}>
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                ) : null}
                {section.code ? (
                  <pre className="hero-code" style={{ marginTop: 12 }}>
                    {section.code}
                  </pre>
                ) : null}
              </section>
            ))}

            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 18, display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link className="button primary small" href="/app/workspace/smart-inference-route">
                Try in Workspace →
              </Link>
              <Link className="button ghost small" href="/developers">
                Developer Overview
              </Link>
            </div>
          </article>
        </div>
      </div>
    </PublicShell>
  );
}
