import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is per-therapist data from SQLite behind a login, so no prerendering (see DECISIONS.md).
  serverExternalPackages: ["better-sqlite3"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
