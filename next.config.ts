import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typedRoutes: true,
  async headers() {
    const rules = [
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
        ],
      },
    ];
    // Public build metadata distinguishes the new deployment from the old one.
    const revision = process.env.VERCEL_GIT_COMMIT_SHA;
    if (revision && /^[a-f0-9]{40}$/.test(revision)) {
      rules.push({
        source: "/login",
        headers: [{ key: "x-cappy-hub-revision", value: revision }],
      });
    }
    return rules;
  },
};

export default nextConfig;
