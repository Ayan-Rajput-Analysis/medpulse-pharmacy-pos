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
        {/* Ambient clinical ice-cyan & mint-teal mesh backdrop */}
        <div
          aria-hidden="true"
          className="no-print ambient-clinical-bg pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        >
          <div
            className="absolute -left-24 -top-28 h-[460px] w-[460px] rounded-full opacity-55 blur-3xl"
            style={{ background: "radial-gradient(circle, #BAE6FD 0%, transparent 72%)" }}
          />
          <div
            className="absolute -right-24 top-12 h-[420px] w-[420px] rounded-full opacity-50 blur-3xl"
            style={{ background: "radial-gradient(circle, #A7F3D0 0%, transparent 72%)" }}
          />
          <div
            className="absolute bottom-[-140px] left-1/3 h-[440px] w-[520px] rounded-full opacity-45 blur-3xl"
            style={{ background: "radial-gradient(circle, #CFFAFE 0%, transparent 72%)" }}
          />
        </div>

        <div className="app-shell-root relative flex min-h-screen flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
