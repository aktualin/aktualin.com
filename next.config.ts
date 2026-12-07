import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  images: {
    remotePatterns: [
      // Supabase Storage public objects (current media backend).
      { protocol: "https", hostname: "**.storage.supabase.co" },
      { protocol: "https", hostname: "**.supabase.co" },
      // YouTube video facades (poster frames) rendered in article bodies.
      { protocol: "https", hostname: "i.ytimg.com" },
    ],
  },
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
