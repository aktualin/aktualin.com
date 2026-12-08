import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/artikel/", "/_next/static/", "/_next/image/"],
        disallow: ["/admin/", "/users/", "/api/"],
      },
      {
        userAgent: "Googlebot-News",
        allow: ["/", "/artikel/"],
        disallow: ["/admin/", "/users/", "/api/"],
      },
    ],
    sitemap: [`${base}/sitemap.xml`, `${base}/news-sitemap.xml`],
  };
}
