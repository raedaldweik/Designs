import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // AGENTS.md in this folder is the supplied project brief — Next must not rewrite it.
  agentRules: false,
};

export default nextConfig;
