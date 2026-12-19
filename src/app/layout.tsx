import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const display = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const body = Manrope({
  variable: "--font-body",
  subsets: ["latin"],
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "TrueTuftedRugs — Handmade Hand-Tufted Wool Rugs",
    template: "%s | TrueTuftedRugs",
  },
  description:
    "Handmade hand-tufted rugs and premium wool carpets, crafted by artisans in India. Modern abstract, geometric, round and custom rugs shipped worldwide.",
  keywords: [
    "handmade rugs",
    "hand tufted rugs",
    "wool rugs",
    "custom rugs",
    "luxury carpets",
    "modern abstract rugs",
    "irregular shape rugs",
    "round wool rug",
  ],
  openGraph: {
    type: "website",
    siteName: "TrueTuftedRugs",
    locale: "en_US",
  },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  themeColor: "#faf7f2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="bottom-right" />
      </body>
    </html>
  );
}
