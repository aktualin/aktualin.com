
import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import Script from "next/script";
import { getStrings } from "@/lib/settings";
import {
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  siteUrl,
} from "@/lib/seo";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Serif built for news reading — carries the editorial voice in headlines and
// article body, paired with Geist Sans for the interface chrome.
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

export async function generateMetadata(): Promise<Metadata> {
  const strings = await getStrings();

  return {
    metadataBase: new URL(siteUrl()),
    title: {
      default: strings["seo.default.title"],
      template: strings["seo.title.template"],
    },
    description: strings["seo.default.description"],
    keywords: [strings["seo.defaultKeywords"]],
    applicationName: strings["seo.site.name"],
    authors: [{ name: strings["seo.publisher.name"] }],
    creator: strings["seo.publisher.name"],
    category: "news",

    icons: {
      icon: [
        {
          url: "/favicon-32x32.png",
          sizes: "32x32",
          type: "image/png",
        },
        {
          url: "/favicon-16x16.png",
          sizes: "16x16",
          type: "image/png",
        },
      ],
      apple: [
        {
          url: "/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
    },

    manifest: "/site.webmanifest",

    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
      },
    },

    openGraph: {
      siteName: strings["seo.site.name"],
      locale: "id_ID",
      type: "website",
    },

    twitter: {
      card: "summary_large_image",
      site: strings["seo.twitter.handle"],
    },

    other: {
      "google-adsense-account": "ca-pub-5995766333866120",
    },
  };
}

export default async function RootLayout({
  children,
}: LayoutProps<"/">) {
  const strings = await getStrings();

  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Organization JSON-LD */}
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(buildOrganizationJsonLd(strings)),
          }}
        />

        {/* Website JSON-LD */}
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(buildWebSiteJsonLd(strings)),
          }}
        />

        {children}

        {/* Google AdSense */}
        <Script
          id="google-adsense"
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5995766333866120"
          crossOrigin="anonymous"
          strategy="afterInteractive"
        />

        {/* Google Tag Manager Bootstrap */}
        <Script
          id="google-tag-manager-bootstrap"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`,
          }}
        />

        {/* Google Tag Manager */}
        <Script
          src="https://www.googletagmanager.com/gtm.js?id=GTM-KT3J5FDV"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
