import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@json-render/core",
    "@json-render/react",
    "@json-render/next",
    "@json-render/shadcn",
  ],
  async headers() {
    return [
      {
        source: "/app/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;
