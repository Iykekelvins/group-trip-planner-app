import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk, Fraunces, Space_Mono } from "next/font/google";
import { WakeNotice } from "@/components/wake-notice";
import { DESCRIPTION, SITE_NAME, SITE_URL, TAGLINE } from "@/lib/site";
import "./globals.css";

// Self-hosted at build time (no request to Google at runtime). All three were checked for a real
// ₦ glyph (many popular fonts don't have one, and the browser silently swaps in another font for it).
// `subsets` only controls what is preloaded: ₦ lives in latin-ext, fetched when a page shows it.
// Body text: a warm grotesk.
const familjen = Familjen_Grotesk({ variable: "--font-familjen", subsets: ["latin"], display: "swap" });
// Headlines: a soft, slightly quirky serif, like travel posters. Variable, with its "soft" and
// "wonky" axes, plus italics for emphasis.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["SOFT", "WONK", "opsz"],
  display: "swap",
});
// What's printed on a ticket: codes, labels, amounts (tabular, so ₦ columns line up).
const spaceMono = Space_Mono({ variable: "--font-space-mono", subsets: ["latin"], weight: ["400", "700"], display: "swap" });

export const metadata: Metadata = {
  // Link previews need absolute image URLs; this is the public address they resolve against.
  metadataBase: SITE_URL,
  // Pages that set their own title get "<title> · Group Trips".
  title: { default: `${SITE_NAME}: ${TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description: DESCRIPTION,
  authors: [{ name: "Kelvin Ochubili", url: "https://iykekelvins.dev" }],
  creator: "Kelvin Ochubili",
  // og:image / twitter:image come from opengraph-image.tsx; these fill in the rest of the card.
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_NG", title: `${SITE_NAME}: ${TAGLINE}`, description: DESCRIPTION },
  twitter: { card: "summary_large_image" },
  // iOS reads these instead of the manifest when installing to the home screen.
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Browser chrome matches the page in light and dark.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4ecdd" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1226" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-scroll-behavior: globals.css scrolls smoothly (for section links); this tells Next to switch
    // it off during page changes, so a new page doesn't visibly glide to its top.
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${familjen.variable} ${fraunces.variable} ${spaceMono.variable} antialiased`}
    >
      <body className="flex min-h-dvh flex-col font-sans">
        {children}
        <WakeNotice />
      </body>
    </html>
  );
}
