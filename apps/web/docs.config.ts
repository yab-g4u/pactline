import { defineDocs } from "@farming-labs/docs";
import { ledger } from "@farming-labs/theme/ledger";

export default defineDocs({
  entry: "docs",
  docsPath: "/docs",
  theme: ledger({
    ui: {
      colors: {
        primary: "#7480ff",
        primaryForeground: "#000000",
        ring: "#7480ff",
        background: "#000000",
        foreground: "#ffffff",
        card: "#0a0a0c",
        cardForeground: "#ffffff",
        secondary: "#121216",
        secondaryForeground: "#d4d4d4",
        muted: "#121216",
        mutedForeground: "#8d8d8d",
        accent: "#191c34",
        accentForeground: "#ffffff",
        border: "rgba(255, 255, 255, 0.12)",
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
    enabled: false,
    default: "dark",
  },
  nav: {
    title: "Pactline Docs",
    url: "/docs/start-here/introduction",
    links: [
      { label: "← Back to Home", href: "/" },
      { label: "Marketplace", href: "/marketplace" },
      { label: "Workspace", href: "/app/workspace" },
      { label: "Settlement", href: "/app/settlement" },
      { label: "Launch App", href: "/app" },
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
      slug: "solana-payments",
      children: [
        { slug: "solana-integration-overview" },
        { slug: "why-solana-for-inference-payments" },
        { slug: "wallet-connection" },
        { slug: "devnet-setup" },
        { slug: "usdc-payments" },
        { slug: "payment-lifecycle" },
        { slug: "transaction-verification" },
        { slug: "settlement-history" },
        { slug: "payment-errors-and-troubleshooting" },
      ],
    },
    {
      slug: "inference",
      children: [
        { slug: "inference-gateway" },
        { slug: "making-inference-requests" },
        { slug: "provider-and-model-selection" },
        { slug: "token-usage-and-cost-calculation" },
        { slug: "execution-records" },
        { slug: "error-handling" },
      ],
    },
    {
      slug: "marketplace",
      children: [
        { slug: "provider-discovery" },
        { slug: "model-catalog" },
        { slug: "model-comparison" },
        { slug: "pricing-and-performance" },
      ],
    },
    {
      slug: "visual-workflows",
      children: [
        { slug: "workflow-overview" },
        { slug: "input-node" },
        { slug: "provider-node" },
        { slug: "compare-node" },
        { slug: "output-node" },
        { slug: "workflow-execution-and-history" },
      ],
    },
    {
      slug: "agent-integration",
      children: [
        { slug: "mcp-overview" },
        { slug: "connecting-mcp-clients" },
        { slug: "search-providers" },
        { slug: "compare-models" },
        { slug: "run-inference" },
        { slug: "get-usage" },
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
    siteTitle: "Pactline Documentation",
    siteDescription:
      "AI inference marketplace powered by Solana-based USDC payments and on-chain settlement verification.",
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
    name: "pactline-docs",
  },
  feedback: {
    enabled: false,
    agent: true,
  },
  agent: {
    okf: {
      enabled: true,
      status: "stable",
      generatedBy: "pactline-docs",
    },
    skills: ["skills"],
    apiCatalog: {
      openapi: "/openapi.json",
    },
  },
  review: false,
  metadata: {
    titleTemplate: "%s — Pactline Docs",
    description:
      "Documentation for Pactline: an AI inference marketplace powered by Solana-based USDC payments, SPL Token verification, visual workflows, and MCP integration.",
    twitterCard: "summary_large_image",
  },
});
