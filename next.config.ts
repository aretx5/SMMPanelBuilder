import type { NextConfig } from "next";
const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "sharp"],
  async headers() {
    return [
      {
        // Local gateway/preset logos: cache hard so they load instantly
        // and never flash or fail like remote hotlinks.
        source: "/gateways/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
};
export default config;
