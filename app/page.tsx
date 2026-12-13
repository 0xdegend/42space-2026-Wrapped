import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import Experience from "@/components/Experience";
import { COPY } from "@/lib/i18n";
import { LANG_COOKIE, SOUND_COOKIE, pickLang } from "@/lib/prefs";
import { YEAR } from "@/lib/wrapped";

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Who is asking: their language (`?lang=` on the link, then their last choice, then the browser's) and whether
 *  they chose sound last time (null: never asked). */
async function visitor(searchParams: Search) {
  const [q, jar, h] = await Promise.all([searchParams, cookies(), headers()]);
  const sound = jar.get(SOUND_COOKIE)?.value;
  return { q, h, lang: pickLang(q.lang, jar.get(LANG_COOKIE)?.value, h.get("accept-language")), sound: sound === "on" ? true : sound === "off" ? false : null };
}

// A shared link (/?w=0x…) previews as that wallet's card; the bare site previews as the invitation card.
// A link shared from the Chinese site carries &lang=zh, so its card and its words are Chinese too.
export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const { q, h, lang } = await visitor(searchParams);
  const m = COPY[lang].meta;
  const w = q.w;
  const wallet = typeof w === "string" && /^0x[0-9a-fA-F]{40}$/.test(w) ? w.toLowerCase() : null;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3400";
  const origin = `${h.get("x-forwarded-proto") ?? (/^(localhost|127\.|\[::1\])/.test(host) ? "http" : "https")}://${host}`;
  const title = wallet ? m.mine(YEAR) : m.title;
  const zh = lang === "zh";
  const image = { url: `${origin}/card/${wallet ?? "default"}${zh ? "?lang=zh" : ""}`, width: 1200, height: 630, alt: m.cardAlt };
  const url = wallet ? `${origin}/?w=${wallet}${zh ? "&lang=zh" : ""}` : `${origin}${zh ? "/?lang=zh" : ""}`;
  return {
    title,
    description: m.description,
    openGraph: { title, description: m.description, type: "website", url, siteName: "42 Wrapped", locale: zh ? "zh_CN" : "en_US", images: [image] },
    twitter: { card: "summary_large_image", title, description: m.description, images: [image] },
  };
}

export default async function Page({ searchParams }: { searchParams: Search }) {
  const { lang, sound } = await visitor(searchParams);
  return <Experience lang={lang} sound={sound} />;
}
