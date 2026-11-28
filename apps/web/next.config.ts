import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Keep the workspace free of generated agent instruction files.
  agentRules: false,
};

export default nextConfig;
