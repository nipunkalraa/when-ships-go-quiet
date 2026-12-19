import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Plain static files in out/, served the same way by Vercel and GitHub Pages.
  output: "export",
  // Set to "/<repo-name>" when hosting on a GitHub project page.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
