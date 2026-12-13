import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const barlow = localFont({
  src: [
    { path: "../public/fonts/Barlow-500.ttf", weight: "500" },
    { path: "../public/fonts/Barlow-600.ttf", weight: "600" },
  ],
  variable: "--font-barlow",
  display: "swap",
});
const condensed = localFont({
  src: [
    { path: "../public/fonts/BarlowCondensed-600.ttf", weight: "600" },
    { path: "../public/fonts/BarlowCondensed-800.ttf", weight: "800" },
  ],
  variable: "--font-cond",
  display: "swap",
});
const mono = localFont({
  src: [
    { path: "../public/fonts/ChivoMono-500.ttf", weight: "500" },
    { path: "../public/fonts/ChivoMono-700.ttf", weight: "700" },
  ],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "42 Wrapped 2026",
  description: "Paste your wallet and see your year on 42: the questions you answered, your volume, your Blitz record and more.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#120917" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${barlow.variable} ${condensed.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
