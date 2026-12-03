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
  headline: "BidBox Documentation — Public Procurement Review Assistant",
  description:
    "Documentation for BidBox: evidence-backed tender compliance checks, deterministic arithmetic & MAD outlier detection, three named-person gates, and SHA-256 audit logs.",
  about: {
    "@type": "SoftwareApplication",
    name: "BidBox",
    applicationCategory: "GovernmentApplication",
    operatingSystem: "Web",
    description:
      "AI assistant for public procurement review teams that prepares a cited review file so human committees decide.",
  },
  keywords: [
    "Public Procurement",
    "Tender Review",
    "Evidence Verification",
    "Audit Log",
    "SHA-256",
    "BidBox",
  ],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RootProvider theme={{ defaultTheme: "light", enableSystem: false }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <DocsLayout>{children}</DocsLayout>
    </RootProvider>
  );
}
