import type { MetadataRoute } from "next";

const DEFAULT_SITE_URL = "https://marketpulse.finance";

function resolveSiteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (/^https:\/\/[a-z0-9.-]+/i.test(raw)) {
    return raw;
  }
  return DEFAULT_SITE_URL;
}

export default function robots(): MetadataRoute.Robots {
  const siteUrl = resolveSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/showcase", "/login", "/signup"],
        disallow: ["/api/", "/admin/"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
