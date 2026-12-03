import { defineDocs } from "@farming-labs/docs";
import { ledger } from "@farming-labs/theme/ledger";

export default defineDocs({
  entry: "docs",
  docsPath: "/docs",
  theme: ledger({
    ui: {
      colors: {
        primary: "#4f5de0",
        primaryForeground: "#ffffff",
        ring: "#4f5de0",
        background: "#fbfbfc",
        foreground: "#0b0b0f",
        card: "#ffffff",
        cardForeground: "#0b0b0f",
        secondary: "#f3f3f6",
        secondaryForeground: "#2b2b33",
        muted: "#f3f3f6",
        mutedForeground: "#6a6a75",
        accent: "#eef0fb",
        accentForeground: "#0b0b0f",
        border: "rgba(20, 20, 40, 0.12)",
      },
      typography: {
        font: {
          style: {
            sans: "'Geist', 'Inter Tight', -apple-system, BlinkMacSystemFont, sans-serif",
            mono: "'Geist Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
          },
        },
      },
      layout: {
        contentWidth: 840,
        sidebarWidth: 288,
        tocWidth: 236,
        toc: {
          enabled: true,
          depth: 3,
          style: "directional",
        },
        header: {
          height: 60,
          sticky: true,
          placement: "top",
        },
        skipLink: true,
      },
      sidebar: {
        style: "bordered",
      },
      page: {
        generatedTitle: true,
      },
      components: {
        Tabs: () => ({}),
      },
    },
  }),
  themeToggle: {
    enabled: true,
    default: "light",
  },
  nav: {
    title: "BidBox Docs",
    url: "/docs/start-here/introduction",
    links: [
      { label: "← Back to Home", href: "/" },
      { label: "Cases", href: "/app/cases" },
      { label: "Audit Log", href: "/app/audit" },
      { label: "Integrations", href: "/app/integrations" },
      { label: "Review Desk", href: "/app" },
    ],
  },
  sidebar: {
    flat: true,
    collapsible: true,
    folderIndexBehavior: "hidden",
  },
  ordering: [
    {
      slug: "start-here",
      children: [
        { slug: "introduction" },
        { slug: "quickstart" },
        { slug: "pactline-architecture" },
        { slug: "core-concepts" },
      ],
    },
    {
      slug: "reference",
      children: [
        { slug: "api-reference" },
        { slug: "authentication" },
        { slug: "error-codes" },
        { slug: "changelog" },
      ],
    },
  ],
  breadcrumb: true,
  lastUpdated: {
    enabled: true,
    position: "below-title",
  },
  readingTime: {
    enabled: true,
    format: "short",
  },
  pageActions: {
    copyMarkdown: { enabled: true },
    viewMarkdown: true,
    openDocs: {
      enabled: true,
      target: "markdown",
      providers: ["chatgpt", "claude", "cursor", "codex"],
    },
    connectMcp: {
      enabled: true,
      endpoint: "/mcp",
      providers: ["copy", "claude-code", "cursor", "vscode", "codex"],
    },
    installSkills: {
      enabled: true,
    },
    position: "below-title",
    toc: {
      copyMarkdown: true,
      viewMarkdown: true,
      editOnGitHub: false,
    },
  },
  search: {
    provider: "simple",
    maxResults: 12,
    chunking: { strategy: "section" },
  },
  llmsTxt: {
    enabled: true,
    apiCatalog: true,
    siteTitle: "BidBox Documentation",
    siteDescription:
      "AI assistant for public procurement review teams: evidence-backed citations, deterministic arithmetic, three named-person gates, and SHA-256 audit logs.",
  },
  sitemap: {
    enabled: true,
    xml: { enabled: true, includeLastmod: true },
    markdown: { enabled: true, includeDescriptions: true, linkTarget: "both" },
  },
  robots: {
    enabled: true,
    ai: "allow",
  },
  mcp: {
    enabled: true,
    route: "/api/docs/mcp",
    name: "bidbox-docs",
  },
  feedback: {
    enabled: false,
    agent: true,
  },
  agent: {
    okf: {
      enabled: true,
      status: "stable",
      generatedBy: "bidbox-docs",
    },
    skills: ["skills"],
    apiCatalog: {
      openapi: "/openapi.json",
    },
  },
  review: false,
  metadata: {
    titleTemplate: "%s — BidBox Docs",
    description:
      "Documentation for BidBox: public procurement review workspace, evidence verification, deterministic math, three human sign-off gates, and SHA-256 audit logs.",
    twitterCard: "summary_large_image",
  },
});
