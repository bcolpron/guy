import type { NextConfig } from "next";

const noCache = [{ key: "Cache-Control", value: "no-cache" }];

const nextConfig: NextConfig = {
  // Self-hosted in Docker: produce a minimal standalone server.
  output: "standalone",
  // The service worker and manifest must always be revalidated, otherwise updates never reach the iPad.
  async headers() {
    return [
      { source: "/sw.js", headers: noCache },
      { source: "/manifest.webmanifest", headers: noCache },
    ];
  },
};

export default nextConfig;
