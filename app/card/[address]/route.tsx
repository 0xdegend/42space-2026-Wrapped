// The image X (and any link preview) shows for a shared wallet: /card/0x… . Same facts as the summary screen
// (lib/card.ts), laid on the card art made by scripts/card_art.py. Anything that is not a wallet with a year on 42
// (/card/default is what the bare site links to) gets the invitation card. `?lang=zh` draws it in Chinese.
// Not under /api: link-preview crawlers obey robots rules that often shut /api out.

import { ImageResponse } from "next/og";
import { getWrapped, type Wrapped } from "@/lib/wrapped";
import { cardFacts, cardName, clip, nf, shownBadges } from "@/lib/card";
import { COPY, isLang, widthOf } from "@/lib/i18n";
import { SCRAWL_PATH } from "@/lib/scrawl";
import { fetchPicture } from "@/lib/picture";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const W = 1200;
const H = 630;
const INK = "#1C0F26";
const MUTED = "#6A5A7C";
const VIOLET = "#6C41CC";
const HOSTS = new Set(["www.42.space", "assets.ft.42.space", "assets.dev-api.42.space"]);

// fonts and art come from the site's own origin, once per server instance (kept out of the function bundle)
const kept = new Map<string, Promise<ArrayBuffer>>();
function asset(origin: string, path: string) {
  const key = origin + path;
  let p = kept.get(key);
  if (!p) {
    p = fetch(key).then((r) => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.arrayBuffer();
    });
    p.catch(() => kept.delete(key));
    kept.set(key, p);
  }
  return p;
}
const uri = (buf: ArrayBuffer | Buffer, type: string) => `data:${type};base64,${(Buffer.isBuffer(buf) ? buf : Buffer.from(buf)).toString("base64")}`;

// sharp ships with Next for its own image work. With it, 42's pictures go in as small thumbnails (some market art
// is a 2.7 MB PNG) and the card goes out as a JPEG a tenth the size of the PNG; without it everything still works.
const sharp = import("sharp").then(
  (m) => m.default,
  () => null,
);

/** A picture from one of 42's hosts as a data URI, or null: the card then shows a plain tile, never a broken render. */
const thumbs = new Map<string, string>();
async function remote(u: string | null, px: number): Promise<string | null> {
  if (!u) return null;
  const hit = thumbs.get(u);
  if (hit) return hit;
  try {
    const target = new URL(u);
    if (target.protocol !== "https:" || !HOSTS.has(target.hostname)) return null;
    const r = await fetchPicture(target);
    const type = (r?.headers.get("content-type") ?? "").split(";")[0];
    if (!r || !r.ok || !type.startsWith("image/")) return null;
    const buf = await r.arrayBuffer();
    const sh = await sharp;
    let out: string | null = null;
    if (sh) out = uri(await sh(Buffer.from(buf)).resize(px, px, { fit: "cover" }).flatten({ background: "#1b1024" }).jpeg({ quality: 86 }).toBuffer(), "image/jpeg");
    else if ((type === "image/png" || type === "image/jpeg") && buf.byteLength < 3_000_000) out = uri(buf, type);
    if (out) {
      if (thumbs.size > 400) thumbs.clear();
      thumbs.set(u, out);
    }
    return out;
  } catch {
    return null;
  }
}

/** The finished card as a JPEG when sharp is here (about 150 kB against 1.1 MB), else the PNG as rendered. */
async function send(card: ImageResponse, cache: string) {
  const sh = await sharp;
  if (!sh) {
    card.headers.set("cache-control", cache);
    return card;
  }
  const jpg = await sh(Buffer.from(await card.arrayBuffer())).jpeg({ quality: 88, chromaSubsampling: "4:4:4" }).toBuffer();
  return new Response(new Uint8Array(jpg), { headers: { "content-type": "image/jpeg", "cache-control": cache } });
}

const skew = { transform: "skewX(-12deg)" } as const; // the display face has no italic file: lean it, as the browser does
const display = { fontFamily: "Barlow Condensed", fontWeight: 800 } as const;

/** Display type that may hold Chinese. Latin letters and digits are leaned; Chinese is left as it is, because its
 *  face ("Wrapped SC") is drawn slanted already. */
function Lean({ text }: { text: string }) {
  const runs = text.match(/[\u2e80-\u9fff\uff00-\uffef]+|[^\u2e80-\u9fff\uff00-\uffef]+/g) ?? [];
  return (
    <div style={{ display: "flex", alignItems: "baseline" }}>
      {runs.map((r, i) => (
        <div key={i} style={{ display: "flex", whiteSpace: "pre", ...(/[\u2e80-\u9fff\uff00-\uffef]/.test(r) ? {} : skew) }}>
          {r}
        </div>
      ))}
    </div>
  );
}

function Mark({ size, top, width, sub }: { size: number; top: number; width: number; sub?: string }) {
  return (
    <div style={{ position: "absolute", left: 0, top, width, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ display: "flex", alignItems: "center" }}>
        <svg width={size * 1.36} height={size * 0.777} viewBox="0 0 98 56">
          <path d={SCRAWL_PATH} fill="none" stroke="#D5BBFF" strokeWidth={3.1} strokeLinecap="round" strokeLinejoin="round" transform="translate(1.6 1.6)" />
          <path d={SCRAWL_PATH} fill="none" stroke={VIOLET} strokeWidth={3.1} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div style={{ ...display, ...skew, display: "flex", fontSize: size, lineHeight: 1, marginLeft: size * 0.1, textShadow: "5px 5px 0 #D5BBFF" }}>
          <span>WRAPPED</span>
          <span style={{ color: VIOLET, marginLeft: size * 0.17 }}>2026</span>
        </div>
      </div>
      {sub ? <div style={{ display: "flex", marginTop: 26, fontSize: 34, fontWeight: 500, color: MUTED }}>{sub}</div> : null}
    </div>
  );
}

export async function GET(req: Request, ctx: { params: Promise<{ address: string }> }) {
  const { address } = await ctx.params;
  const here = new URL(req.url);
  const origin = here.origin;
  const q = here.searchParams.get("lang");
  const lang = isLang(q) ? q : "en";
  const t = COPY[lang];
  let data: Wrapped | null = null;
  if (/^0x[0-9a-fA-F]{40}$/.test(address)) {
    try {
      data = await getWrapped(address);
    } catch {
      data = null;
    }
  }
  if (data?.empty) data = null;

  const [bg, f500, f600, c600, c800, zh] = await Promise.all(
    ["/art/card/wide.jpg", "/fonts/Barlow-500.ttf", "/fonts/Barlow-600.ttf", "/fonts/BarlowCondensed-600.ttf", "/fonts/BarlowCondensed-800.ttf", "/fonts/WrappedSC-Oblique.ttf"].map((p) =>
      asset(origin, p),
    ),
  );
  // the Chinese face comes last: a character the Latin faces do not have is looked for there
  const fonts = [
    { name: "Barlow", data: f500, weight: 500 as const, style: "normal" as const },
    { name: "Barlow", data: f600, weight: 600 as const, style: "normal" as const },
    { name: "Barlow Condensed", data: c600, weight: 600 as const, style: "normal" as const },
    { name: "Barlow Condensed", data: c800, weight: 800 as const, style: "normal" as const },
    { name: "Wrapped SC", data: zh, weight: 500 as const, style: "normal" as const },
  ];
  const paper = <img src={uri(bg, "image/jpeg")} width={W} height={H} alt="" style={{ position: "absolute", left: 0, top: 0 }} />;
  const frame = { width: W, height: H, display: "flex", position: "relative", fontFamily: "Barlow", fontWeight: 500, color: INK, backgroundColor: "#F5EFFF" } as const;

  if (!data) {
    return send(
      new ImageResponse(
        (
          <div style={frame}>
            {paper}
            <Mark size={122} top={212} width={1030} sub={t.meta.cardInvite} />
          </div>
        ),
        { width: W, height: H, fonts },
      ),
      "public, max-age=3600, s-maxage=86400",
    );
  }

  const facts = cardFacts(data, lang);
  const badges = shownBadges(data.badges, 4, "png", t);
  // a market's title is cut to one line: 31 Latin letters, a Chinese character counting as two
  const fit = (title: string) => {
    let out = clip(title, 31);
    while (widthOf(out) > 32 && out.length > 4) out = clip(out, out.length - 1);
    return out;
  };
  const [avatar, markets, medals] = await Promise.all([
    remote(data.avatar, 96),
    Promise.all(data.topMarkets.map((m) => remote(m.image, 140))),
    Promise.all(badges.map((b) => asset(origin, b.art).then((buf) => uri(buf, "image/png"), () => null))),
  ]);

  const card = new ImageResponse(
    (
      <div style={frame}>
        {paper}
        <div style={{ position: "absolute", left: 0, top: 42, width: 1090, display: "flex", justifyContent: "center", alignItems: "center" }}>
          {avatar ? <img src={avatar} width={42} height={42} alt="" style={{ borderRadius: 21, marginRight: 12 }} /> : null}
          <div style={{ ...display, display: "flex", fontSize: 36, letterSpacing: 1 }}>
            <Lean text={t.card.owner(cardName(data))} />
          </div>
        </div>
        <Mark size={106} top={92} width={1090} />

        <div style={{ position: "absolute", left: 172, top: 262, width: 400, display: "flex", flexDirection: "column" }}>
          {facts.main.map((f, k) => (
            <div key={f.key} style={{ display: "flex", flexDirection: "column", marginTop: k ? 16 : 0 }}>
              <div style={{ display: "flex", fontSize: 23, color: MUTED }}>{f.label}</div>
              <div style={{ display: "flex", alignItems: "center", height: 66 }}>
                <div style={{ ...display, ...skew, display: "flex", fontSize: 66, lineHeight: 1 }}>
                  {f.prefix}
                  {nf(f.value, f.d)}
                </div>
                {f.key === "badges" ? (
                  <div style={{ display: "flex", marginLeft: 26 }}>
                    {medals.map((src, i) => (
                      <div
                        key={badges[i].code}
                        style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 74, height: 74, borderRadius: 37, marginLeft: i ? -14 : 0, backgroundColor: "#1B1024", border: "3px solid #F5EFFF" }}
                      >
                        {src ? <img src={src} width={62} height={62} alt="" /> : null}
                        {badges[i].combo ? (
                          <div style={{ ...display, position: "absolute", display: "flex", fontSize: 22, color: "#FFFFFF" }}>{badges[i].combo}x</div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : f.note ? (
                  <div style={{ display: "flex", marginLeft: 18, padding: "5px 14px", borderRadius: 18, backgroundColor: "#1C0F26", color: "#FFE1A1", fontSize: 22, fontWeight: 600 }}>{f.note}</div>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        {data.topMarkets.length ? (
          <div style={{ position: "absolute", left: 640, top: 262, width: 520, display: "flex", flexDirection: "column" }}>
            <div style={{ ...display, display: "flex", fontSize: 46, lineHeight: 1 }}>
              <Lean text={t.card.topMarkets(data.topMarkets.length)} />
            </div>
            {data.topMarkets.map((m, k) => (
              <div key={m.title} style={{ display: "flex", alignItems: "center", marginTop: k ? 16 : 24 }}>
                {markets[k] ? (
                  <img src={markets[k]!} width={62} height={62} alt="" style={{ borderRadius: 14, objectFit: "cover" }} />
                ) : (
                  <div style={{ display: "flex", width: 62, height: 62, borderRadius: 14, backgroundColor: "#CDB6FF" }} />
                )}
                <div style={{ display: "flex", flexDirection: "column", marginLeft: 20 }}>
                  <div style={{ display: "flex", fontSize: 27, fontWeight: 600 }}>{fit(m.title)}</div>
                  <div style={{ display: "flex", fontSize: 20, color: MUTED }}>{t.card.count(m.count, m.unit)}</div>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {facts.more.length ? (
          <div style={{ position: "absolute", left: 640, top: 574, width: 540, display: "flex", fontSize: 21, fontWeight: 600, color: VIOLET }}>{facts.more.join(" · ")}</div>
        ) : null}
      </div>
    ),
    { width: W, height: H, fonts },
  );
  return send(card, "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400");
}
