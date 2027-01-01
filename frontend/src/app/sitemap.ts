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

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = resolveSiteUrl();
  const lastModified = new Date("2027-01-01T00:00:00Z");

  return [
    {
      url: `${siteUrl}/showcase`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/signup`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/login`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];
}
