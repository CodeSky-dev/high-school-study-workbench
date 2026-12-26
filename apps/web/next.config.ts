import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@study/core"],
  poweredByHeader: false,
  reactStrictMode: true,
  agentRules: false,
};

export default nextConfig;
