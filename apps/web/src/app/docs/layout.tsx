import "./docs.css";
import type { ReactNode } from "react";
import { RootProvider } from "@farming-labs/theme";
import { createNextDocsLayout, createNextDocsMetadata } from "@farming-labs/next/layout";
import docsConfig from "@/docs.config";

export const metadata = createNextDocsMetadata(docsConfig);

const DocsLayout = createNextDocsLayout(docsConfig);

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "TechArticle",
  headline: "Pactline Documentation — AI Inference Marketplace Powered by Solana USDC Settlement",
  description:
    "Developer documentation for Pactline: unified AI inference gateway, token usage accounting, Solana SPL Token USDC payments, and on-chain transaction verification.",
  about: {
    "@type": "SoftwareApplication",
    name: "Pactline",
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web",
    description:
      "AI inference marketplace powered by Solana-based USDC payments and settlement.",
  },
  keywords: [
    "Solana",
    "USDC",
    "SPL Token",
    "AI inference marketplace",
    "Model Context Protocol",
    "MCP",
    "Pactline",
  ],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RootProvider theme={{ defaultTheme: "dark", forcedTheme: "dark", enableSystem: false }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <DocsLayout>{children}</DocsLayout>
    </RootProvider>
  );
}
