import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-hosted in Docker: produce a minimal standalone server.
  output: "standalone",
};

export default nextConfig;
