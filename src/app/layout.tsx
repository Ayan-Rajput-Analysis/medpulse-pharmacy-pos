import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "MedPulse POS | Medical Store Billing & Live Stock",
  description:
    "Clinical counter billing, selective medicine discounts, 80mm thermal receipts, and live pharmacy inventory management.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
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
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="relative min-h-full flex flex-col font-sans text-[var(--text-primary)]">
        {/* Image 1 Muted Sage-Eucalyptus Atmospheric Wallpaper */}
        <div
          aria-hidden="true"
          className="no-print ambient-clinical-bg pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        />

        <div className="app-shell-root relative flex min-h-screen flex-1 flex-col">
          {children}
        </div>
      </body>
    </html>
  );
}
