import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "PQC Readiness Scanner",
  url: "https://pqc-scanner-tau.vercel.app",
  applicationCategory: "SecurityApplication",
  operatingSystem: "Web",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  description:
    "Evidence-first post-quantum TLS readiness scanner: hybrid ML-KEM key exchange detection, TLS posture, certificate analysis, explicit unknowns.",
};

export const metadata: Metadata = {
  title: "PQC Readiness Scanner — Is your encryption quantum-ready?",
  description:
    "Scan your domain for post-quantum TLS readiness: hybrid ML-KEM key exchange, certificate posture, and an evidence-first migration plan.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} night h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
