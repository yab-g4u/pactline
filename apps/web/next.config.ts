import { withDocs } from "@farming-labs/next/config";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["*.run.app", "*.googleusercontent.com", "127.0.0.1", "localhost"],
  experimental: {
    reactDebugChannel: false,
  },
  // Keep the workspace free of generated agent instruction files.
  agentRules: false,
  async redirects() {
    return [
      {
        source: "/docs/quickstart",
        destination: "/docs/start-here/quickstart",
        permanent: false,
      },
      {
        source: "/docs/architecture",
        destination: "/docs/start-here/bidbox-architecture",
        permanent: false,
      },
      {
        source: "/docs/start-here/pactline-architecture",
        destination: "/docs/start-here/bidbox-architecture",
        permanent: false,
      },
      {
        source: "/docs/settlement",
        destination: "/docs/start-here/core-concepts",
        permanent: false,
      },
      {
        source: "/docs/gateway",
        destination: "/docs/reference/api-reference",
        permanent: false,
      },
      {
        source: "/docs/workflows",
        destination: "/docs/start-here/quickstart",
        permanent: false,
      },
      {
        source: "/docs/mcp",
        destination: "/docs/reference/api-reference",
        permanent: false,
      },
    ];
  },
};

export default withDocs(nextConfig);
