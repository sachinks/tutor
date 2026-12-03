import type { Metadata, Viewport } from "next";
import { Inter, Lexend } from "next/font/google";

import { Providers } from "@/components/providers";
import { SiteHeader } from "@/components/site-header";
import { TesterBanner } from "@/components/tester-banner";

import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
// Lexend was designed for reading ease; used for headings only (D49).
const lexend = Lexend({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-lexend" });

export const metadata: Metadata = {
  title: { default: "TUTOR", template: "%s · TUTOR" },
  description: "Learn chapter by chapter, ask the tutor while you read, and master every skill.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${lexend.variable}`}>
      <body className="min-h-dvh font-sans antialiased">
        <Providers>
          <TesterBanner />
          <SiteHeader />
          {/* Each page sets its own width: reading pages are wide (chapters + text + tutor), forms are narrow. */}
          <main className="w-full">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
