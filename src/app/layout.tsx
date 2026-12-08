import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import { getStrings } from "@/lib/settings";
import { siteUrl } from "@/lib/seo";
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
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large" },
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
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
