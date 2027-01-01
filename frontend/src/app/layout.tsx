import type { Metadata } from "next";
import { Manrope, Inter } from "next/font/google";
import { QueryProvider } from "@/lib/query-client";
import { MarketProvider } from "@/lib/market-context";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import { AppChrome } from "@/components/AppChrome";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const DEFAULT_SITE_URL = "https://marketpulse.finance";

function resolveMetadataBase(): URL {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (/^https:\/\/[a-z0-9.-]+/i.test(raw)) {
    try {
      return new URL(raw);
    } catch {
      return new URL(DEFAULT_SITE_URL);
    }
  }
  return new URL(DEFAULT_SITE_URL);
}

const SITE_TITLE =
  "MarketPulse — Audited US & HKEX AI Research & Risk Intelligence";
const SITE_DESCRIPTION =
  "Four AI specialists, one audited risk overlay, and zero hallucinated numbers across 60 US & HKEX stocks (2022–2026). Point-in-time research & risk intelligence — not investment advice.";

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  applicationName: "MarketPulse",
  category: "finance",
  title: {
    default: SITE_TITLE,
    template: "%s · MarketPulse",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "MarketPulse",
    "US equities research",
    "HKEX stock analysis",
    "AI investment research",
    "multi-agent risk overlay",
    "point-in-time backtest audit",
    "SEC filing citations",
    "HKEX Rule 501",
    "SHA-256 prospective ledger",
  ],
  openGraph: {
    type: "website",
    siteName: "MarketPulse",
    title: SITE_TITLE,
    description:
      "60 US & HKEX stocks · 5Y (2022–2026) · 1,538 real evals · 5/5 calendar years positive · 0 memorization (p=1.0) · 0 hallucinated claims.",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description:
      "60 US & HKEX stocks · 5Y (2022–2026) · 1,538 real evals · 5/5 yrs positive · 0 memorization (p=1.0) · 0 hallucinated claims.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${manrope.variable} ${inter.variable} h-full antialiased`}
    >
      <head>
        <script
          // Apply persisted theme before paint to avoid FOUC.
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var t = localStorage.getItem('marketpulse-theme') || localStorage.getItem('alpha-lens-theme');
                if (t !== 'dark' && t !== 'light') t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                document.documentElement.classList.toggle('dark', t === 'dark');
                document.documentElement.dataset.theme = t;
                document.documentElement.style.colorScheme = t;
              } catch (e) {}
            `,
          }}
        />
      </head>
      <body className="min-h-full bg-background text-foreground">
        <QueryProvider>
          <MarketProvider>
          <OvernightProvider>
            <AppChrome>{children}</AppChrome>
          </OvernightProvider>
          </MarketProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
