import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { site } from "@/content/site";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: site.title,
  description: site.description,
};

/**
 * Without JS, framer-motion's server-rendered `initial` states would leave
 * content invisible. Framer serialises opacity 0 as `opacity:0.001` in SSR.
 */
const NOSCRIPT_CSS =
  '[style*="opacity:0.001"],[style*="opacity:0;"],[style*="opacity: 0;"]{opacity:1!important;transform:none!important;filter:none!important}';

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <noscript>
          <style>{NOSCRIPT_CSS}</style>
        </noscript>
      </head>
      <body className="min-h-full flex flex-col bg-bg text-text font-sans">
        <Nav />
        {children}
        <Footer />
      </body>
    </html>
  );
}
