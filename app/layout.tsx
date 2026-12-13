import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import localFont from "next/font/local";
import { COPY } from "@/lib/i18n";
import { LANG_COOKIE, pickLang } from "@/lib/prefs";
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

// The Chinese display face is not here: it is a plain @font-face in globals.css ("Wrapped SC"), limited to Chinese
// characters, so an English visitor never downloads it (app/page.tsx preloads it for a Chinese one).
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // the page itself knows more (a link's ?lang=) and sets the language on its own root; this is the document's
  const [jar, h] = await Promise.all([cookies(), headers()]);
  const lang = pickLang(undefined, jar.get(LANG_COOKIE)?.value, h.get("accept-language"));
  return (
    <html lang={COPY[lang].htmlLang} className={`${barlow.variable} ${condensed.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
