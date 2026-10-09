import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import "./globals.css";

// Self-hosted at build time (no request to Google at runtime). Both fonts were chosen because they
// have a real ₦ glyph (many popular fonts don't, and the browser silently swaps in another font for
// it) and tabular figures (`tabular-nums`), so amounts line up in lists.
// `subsets` only controls what is preloaded: ₦ lives in latin-ext, fetched when a page shows it.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
// Headings, the wordmark and big amounts: the app's personality.
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  // Pages that set their own title get "<title> · Group Trips".
  title: { default: "Group Trips", template: "%s · Group Trips" },
  description: "Plan trips with friends, and fund them together.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Browser chrome matches the page in light and dark.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf7f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1315" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${bricolage.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col font-sans">{children}</body>
    </html>
  );
}
