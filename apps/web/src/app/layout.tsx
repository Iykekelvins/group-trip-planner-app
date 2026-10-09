import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Group Trips",
  description: "Plan trips with friends, and fund them together.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-white text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-100">
        {children}
      </body>
    </html>
  );
}
