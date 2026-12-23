import type { NextConfig } from "next";

function localSupabaseLanHostname() {
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configuredUrl) return undefined;

  try {
    const hostname = new URL(configuredUrl).hostname;
    const octets = hostname.split(".").map(Number);
    const validIpv4 =
      octets.length === 4 &&
      octets.every(
        (octet) => Number.isInteger(octet) && octet >= 0 && octet <= 255,
      );
    const isPrivateIpv4 =
      validIpv4 &&
      (octets[0] === 10 ||
        (octets[0] === 192 && octets[1] === 168) ||
        (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31));

    return isPrivateIpv4 ? hostname : undefined;
  } catch {
    return undefined;
  }
}

const nextConfig: NextConfig = {
  typedRoutes: true,
  allowedDevOrigins: [localSupabaseLanHostname()].filter(
    (hostname): hostname is string => Boolean(hostname),
  ),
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
