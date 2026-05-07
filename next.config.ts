import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  // e2b uses dynamic require() internally — let Node resolve it at runtime
  // rather than having webpack try to bundle it (which emits a "Critical
  // dependency" warning and can break the SDK).
  serverExternalPackages: ["e2b"],
};

export default nextConfig;
