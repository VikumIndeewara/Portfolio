import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { site } from "@/content/site";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import InlineScript from "@/components/InlineScript";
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

/**
 * Build-tour anti-flash (components/BuildTour.tsx, lib/build-tour.js): hide toured
 * content before first paint, but only when the tour will actually play — on "/",
 * without reduced motion, on a first visit. A 6s safety timeout always un-hides.
 * Sets window.__btArmed so the tour only plays after this hard load (not after a
 * client-side navigation to "/").
 */
const BT_PENDING_CSS = "html.bt-pending [data-section] *{opacity:0}";
const BT_PENDING_SCRIPT =
  '(function(){try{var d=document.documentElement;if(location.pathname!=="/")return;if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;if(localStorage.getItem("buildTourSeen"))return;d.classList.add("bt-pending");window.__btArmed=true;setTimeout(function(){d.classList.remove("bt-pending")},6000)}catch(e){}})()';

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <style>{BT_PENDING_CSS}</style>
        <InlineScript html={BT_PENDING_SCRIPT} />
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
