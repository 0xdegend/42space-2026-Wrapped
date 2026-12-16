"use client";

// The story that plays on the terminal's glass: one fact per screen, a number that counts into place,
// BACK / NEXT, a rail of dots, and a way out. Colours and type are 42's own (aubergine, lavender, Barlow).

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Wrapped } from "@/lib/wrapped";
import { easeOutExpo } from "@/lib/ease";
import { SCRAWL_PATH } from "@/lib/scrawl";
import { sfx } from "@/lib/sfx";
import { cardFacts, cardName, hasPoints, inProfit, nf, pointsRank, short, shownBadges, type ShownBadge } from "@/lib/card";
import { CREATOR, TIP } from "@/lib/creator";
import { useLang } from "./Lang";

const usd = (n: number, d = 2) => `${n < 0 ? "−" : ""}$${nf(Math.abs(n), d)}`;
// (w: no wider than this many pixels, one of WIDTHS in lib/picture.ts. Market art and avatars are shown as tiles and
// thumbnails; a pass fills a card, at the width the room asks for its copy, so the two share a place in the caches)
const img = (u: string | null | undefined, w = 384) => (u ? `/api/img?u=${encodeURIComponent(u)}&w=${w}` : null);

/** One of 42's pictures. If there is none, or it does not arrive, its place gets `none`: by default the plain tile
 *  of a market without art, never the browser's broken-picture mark. */
function Art({ src, alt = "", none = <span className="ph" />, w }: { src: string | null | undefined; alt?: string; none?: ReactNode; w?: number }) {
  const [lost, setLost] = useState<string | null>(null);
  const url = img(src, w);
  if (!url || lost === url) return <>{none}</>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} onError={() => setLost(url)} />;
}

/** A number that starts as a smear part-way up and counts into place. */
function Count({ to, d = 0, prefix = "", suffix = "", run, dur = 1300, from = 0.55 }: { to: number; d?: number; prefix?: string; suffix?: string; run: boolean; dur?: number; from?: number }) {
  const [v, setV] = useState(to * from);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!run) {
      setV(to * from);
      setSettled(false);
      return;
    }
    let raf = 0;
    if (Math.abs(to) >= 2) sfx.roll(dur / 1000);
    const t0 = performance.now() + 140;
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - t0) / dur));
      setV(to * (from + (1 - from) * easeOutExpo(t)));
      if (t < 1) raf = requestAnimationFrame(tick);
      else setSettled(true);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run, to, dur, from]);
  const neg = to < 0;
  return (
    <span className="count" data-settled={settled ? "1" : "0"}>
      {neg ? "−" : ""}
      {prefix}
      {nf(Math.abs(v), d)}
      {suffix}
    </span>
  );
}

function Tile({ src, x, y, s = 1, r = 0, delay = 0 }: { src: string | null; x: number; y: number; s?: number; r?: number; delay?: number }) {
  const [lost, setLost] = useState(false); // a picture that does not arrive leaves no tile
  if (!src || lost) return null;
  return (
    <span className="tile" style={{ left: `${x}%`, top: `${y}%`, "--s": s, "--r": `${r}deg`, "--d": `${delay}ms` } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} onError={() => setLost(true)} />
    </span>
  );
}

type Slide = { key: string; tone: "lav" | "hot" | "mint" | "gold"; body: (on: boolean) => ReactNode };

/** Copy without the clipboard API too: some wallet browsers do not have it. */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {}
    ta.remove();
    return ok;
  }
}

/** 42's own badge art, best first. A COMBO crest carries its length; a badge won more than once, its count. */
function Medals({ badges, rest = 0 }: { badges: ShownBadge[]; rest?: number }) {
  return (
    <span className="medals">
      {badges.map((b, k) => (
        <span className="medal" key={b.code} title={b.count > 1 ? `${b.name} ×${b.count}` : b.name} style={{ "--i": k } as CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={b.art} alt={b.name} draggable={false} />
          {b.combo ? <b>{b.combo}x</b> : null}
          {b.count > 1 ? <i>×{b.count}</i> : null}
        </span>
      ))}
      {rest > 0 ? <span className="rest">+{rest}</span> : null}
    </span>
  );
}

export default function Story({ data, power, onExit, origin }: { data: Wrapped | null; power: "off" | "boot" | "on"; onExit(): void; origin: string }) {
  const [i, setI] = useState(0);
  const [copied, setCopied] = useState(false);
  // the tip panel, over the last screen
  const [tip, setTip] = useState(false);
  const [tipCopied, setTipCopied] = useState(false);
  const tipBtn = useRef<HTMLButtonElement>(null);
  const tipCopy = useRef<HTMLButtonElement>(null);
  const tipX = useRef<HTMLButtonElement>(null);
  const tipNow = useRef(tip);
  tipNow.current = tip;
  const tipByKey = useRef(false); // opened from the keyboard: the focus goes into the panel
  const { lang, t } = useLang();
  const st = t.story;
  const who = data ? data.name || short(data.address) : "";

  const slides = useMemo<Slide[]>(() => {
    if (!data) return [];
    const s: Slide[] = [];
    const tiles = [...data.topMarkets.map((m) => img(m.image)), img(data.bestCall?.image), img(data.worstCall?.image)].filter(Boolean) as string[];
    s.push({
      key: "title",
      tone: "lav",
      body: (on) => (
        <div className="s-title">
          <svg className="scrawl" viewBox="0 0 98 56" data-on={on ? "1" : "0"} aria-label="42">
            <path d={SCRAWL_PATH} pathLength={1} />
          </svg>
          <h1>
            WRAPPED <em>{data.year}</em>
          </h1>
          <p className="cap">{st.yearOn42(who)}</p>
        </div>
      ),
    });
    if (data.empty) {
      s.push({
        key: "empty",
        tone: "lav",
        body: () => (
          <div className="s-center">
            <p className="cap">{st.emptyCap}</p>
            <p className="big small">{short(data.address)}</p>
            <p className="sub">{st.emptySub(data.year)}</p>
          </div>
        ),
      });
      return s;
    }
    if (data.firstTrade) {
      const dt = new Date(data.firstTrade * 1000);
      s.push({
        key: "first",
        tone: "lav",
        body: (on) => (
          <div className="s-center">
            <p className="cap">{st.firstCap}</p>
            <p className="big">
              <span className="count" data-settled={on ? "1" : "0"}>
                {st.date(dt, dt.getUTCFullYear() !== data.year)}
              </span>
            </p>
            <p className="sub">{st.firstSub(nf(data.daysOn42 ?? 0), data.activeDays ? nf(data.activeDays) : null)}</p>
          </div>
        ),
      });
    }
    if (data.markets > 0) {
      s.push({
        key: "questions",
        tone: "hot",
        body: (on) => (
          <div className="s-center">
            <Tile src={tiles[0] ?? null} x={12} y={16} s={1.15} r={-8} />
            <Tile src={tiles[1] ?? null} x={84} y={20} s={0.9} r={7} delay={90} />
            <Tile src={tiles[2] ?? null} x={86} y={76} s={1.25} r={-5} delay={160} />
            <Tile src={tiles[3] ?? tiles[0] ?? null} x={13} y={78} s={0.8} r={10} delay={220} />
            <p className="cap">{st.answeredCap}</p>
            <p className="big" style={{ "--len": nf(data.markets).length + 7 } as CSSProperties}>
              <Count to={data.markets} run={on} /> <span className="unit">{st.questions(data.markets)}</span>
            </p>
            <p className="sub">{st.answeredSub(nf(data.markets))}</p>
          </div>
        ),
      });
    }
    if (data.topMarkets.length) {
      s.push({
        key: "top",
        tone: "lav",
        body: () => (
          <div className="s-split">
            <div className="lead">
              <h2>
                {st.top(data.topMarkets.length)[0]}
                <br />
                {st.top(data.topMarkets.length)[1]}
              </h2>
              <p className="sub">
                {st.topSub}
                {data.partial ? st.topPartial : ""}
              </p>
            </div>
            <ol className="rows">
              {data.topMarkets.map((m, k) => (
                <li key={m.title} style={{ "--d": `${120 + k * 90}ms` } as CSSProperties}>
                  <Art src={m.image} />
                  <span className="t">{m.title}</span>
                  <span className="n">{t.card.count(m.count, m.unit)}</span>
                </li>
              ))}
            </ol>
          </div>
        ),
      });
    }
    s.push({
      key: "volume",
      tone: "gold",
      body: (on) => (
        <div className="s-center">
          <p className="cap">{st.volumeCap}</p>
          <p className="big" style={{ "--len": nf(data.volume, 2).length + 1 } as CSSProperties}>
            <Count to={data.volume} d={2} prefix="$" run={on} />
          </p>
          {data.volumeRank && data.traders ? (
            <p className="sub">{st.volumeRank(nf(data.volumeRank), nf(data.traders), Math.max(0.1, (data.volumeRank / data.traders) * 100).toFixed(1))}</p>
          ) : (
            <p className="sub">{st.volumeTrades(nf(data.trades))}</p>
          )}
        </div>
      ),
    });
    if (data.blitz && data.blitz.races > 0) {
      const b = data.blitz;
      s.push({
        key: "blitz",
        tone: "mint",
        body: (on) => (
          <div className="s-center">
            <span className="coin c1" style={{ backgroundImage: "url(/art/coin-btc.svg)" }} />
            <span className="coin c2" style={{ backgroundImage: "url(/art/coin-eth.svg)" }} />
            <span className="coin c3" style={{ backgroundImage: "url(/art/coin-sol.svg)" }} />
            <p className="cap">{st.blitzCap}</p>
            <p className="big">
              <Count to={b.wins} run={on} /> <span className="unit">{st.wins(b.wins)}</span>
            </p>
            <p className="sub">
              {st.blitzSub(nf(b.races), nf(b.bestStreak))}
              {b.rank ? st.blitzRank(nf(b.rank), nf(b.players)) : ""}
            </p>
          </div>
        ),
      });
    }
    if (data.bestCall || data.worstCall) {
      s.push({
        key: "calls",
        tone: "lav",
        body: () => (
          <div className="s-calls">
            {[
              [st.bestCall, data.bestCall, "up"] as const,
              [st.worstCall, data.worstCall, "down"] as const,
            ].map(([label, c, dir], k) =>
              c ? (
                <div className="call" data-dir={dir} key={dir} style={{ "--d": `${100 + k * 140}ms` } as CSSProperties}>
                  <h3>{label}</h3>
                  <div className="card">
                    <Art src={c.image} />
                    <div>
                      <span className="t">{c.title}</span>
                      <span className="o">{c.outcome}</span>
                    </div>
                    <span className="p">{c.pnl >= 0 ? "+" : ""}{usd(c.pnl)}</span>
                  </div>
                </div>
              ) : null,
            )}
          </div>
        ),
      });
    }
    // The year's result is a screen of its own only when it is a profit. A year that ended down shows what it
    // collected instead, the wallet's 42 Points (see lib/card.ts).
    const profit = inProfit(data);
    const pointsScreen = !profit && hasPoints(data);
    if (profit) {
      s.push({
        key: "pnl",
        tone: "mint",
        body: (on) => (
          <div className="s-center">
            <p className="cap">{st.resultCap}</p>
            <p className="big" data-dir="up" style={{ "--len": nf(data.pnl, 2).length + 2 } as CSSProperties}>
              <Count to={data.pnl} d={2} prefix="+$" run={on} from={0.4} />
            </p>
            <p className="sub">{st.resultSub(nf(data.wins), nf(data.losses), data.wins + data.losses > 0 ? ((data.wins / (data.wins + data.losses)) * 100).toFixed(0) : null)}</p>
          </div>
        ),
      });
    } else if (pointsScreen) {
      const pt = data.points!;
      s.push({
        key: "points",
        tone: "gold",
        body: (on) => (
          <div className="s-center">
            <p className="cap">{st.pointsCap}</p>
            <p className="big" style={{ "--len": nf(pt.points).length + 7 } as CSSProperties}>
              <Count to={pt.points} run={on} /> <span className="unit">{st.points}</span>
            </p>
            <p className="sub">
              {/* (the two parts are cut to whole Points so that they add up to the total shown) */}
              {pt.passes >= 1
                ? st.pointsSplit(Math.round(pt.wallet) >= 1 ? nf(pt.wallet) : null, nf(Math.round(pt.points) - Math.round(pt.wallet)), pt.passCount)
                : pt.rank && pt.holders
                  ? st.pointsRank(nf(pt.rank), nf(pt.holders), Math.max(0.1, (pt.rank / pt.holders) * 100).toFixed(1))
                  : st.pointsNoRank}
            </p>
          </div>
        ),
      });
    }
    // the third line of the next screen: Points, unless they have just had a screen of their own
    const third = !pointsScreen
      ? { v: data.points?.points ?? 0, k: st.pointsRow(pointsRank(data) ? nf(pointsRank(data)!) : null) }
      : data.activeDays
        ? { v: data.activeDays, k: st.daysTraded(data.activeDays) }
        : data.blitz
          ? { v: data.blitz.races, k: st.blitzRaces }
          : { v: data.markets, k: st.questionsAnswered };
    const badges = shownBadges(data.badges, 4, "webp", t);
    s.push({
      key: "rows",
      tone: "lav",
      body: (on) => (
        <div className="s-split">
          <div className="lead">
            <h2>
              {st.laps[0]}
              <br />
              {st.laps[1]}
            </h2>
            <p className="sub">{st.lapsSub}</p>
          </div>
          <ol className="rows stats">
            <li style={{ "--d": "120ms" } as CSSProperties}>
              <span className="v"><Count to={data.trades} run={on} /></span>
              <span className="k">{st.trades}</span>
            </li>
            <li style={{ "--d": "210ms" } as CSSProperties}>
              <span className="v"><Count to={data.badges.reduce((n, b) => n + Math.max(1, b.count), 0)} run={on} /></span>
              <span className="k">{st.badges}</span>
              <Medals badges={badges} rest={data.badges.length - badges.length} />
            </li>
            <li style={{ "--d": "300ms" } as CSSProperties}>
              <span className="v"><Count to={third.v} run={on} /></span>
              <span className="k">{third.k}</span>
            </li>
          </ol>
        </div>
      ),
    });
    if (data.passes.length) {
      s.push({
        key: "pass",
        tone: "gold",
        body: (on) => (
          <div className="s-pass">
            <div className="fan" data-n={data.passes.length} data-on={on ? "1" : "0"}>
              {data.passes.map((p, k) => (
                <span className="pass" key={p.agent + p.tokenId} style={{ "--k": k - (data.passes.length - 1) / 2, "--d": `${k * 130}ms` } as CSSProperties}>
                  <Art src={p.image} alt={p.name} none={null} w={640} />
                </span>
              ))}
            </div>
            <div className="lead">
              <p className="cap">{st.passCap}</p>
              <h2>{st.pass(data.passes.length)}</h2>
              <p className="sub">
                {data.passes.map((p) => `${p.name}${p.rarity ? `${lang === "zh" ? "，" : ", "}${t.rarity[p.rarity] ?? p.rarity}` : ""}`).join(" · ")}
              </p>
            </div>
          </div>
        ),
      });
    }
    // The summary is the share card itself: what is on this screen is what X shows under the link (app/card).
    const facts = cardFacts(data, lang);
    // the link carries the language, so the preview under a Chinese post is the Chinese card
    const tail = lang === "zh" ? "&lang=zh" : "";
    const link = `${origin}/?w=${data.address}${tail}`;
    s.push({
      key: "summary",
      tone: "hot",
      body: (on) => (
        <div className="s-card">
          <div className="poster">
            <div className="in">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="prop terminal" src="/art/card/terminal.webp" alt="" draggable={false} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="prop trophy" src="/art/card/trophy.webp" alt="" draggable={false} />
              <p className="who">
                <Art src={data.avatar} none={null} />
                <span>{t.card.owner(cardName(data))}</span>
              </p>
              <h2 className="mark">
                <svg viewBox="0 0 98 56" aria-label="42">
                  <path d={SCRAWL_PATH} transform="translate(1.6 1.6)" />
                  <path d={SCRAWL_PATH} />
                </svg>
                <span>
                  WRAPPED <em>{data.year}</em>
                </span>
              </h2>
              <dl className="facts">
                {facts.main.map((f) => (
                  <div key={f.key}>
                    <dt>{f.label}</dt>
                    <dd>
                      <Count to={f.value} d={f.d} prefix={f.prefix} run={on} dur={1100} />
                      {f.key === "badges" ? <Medals badges={badges} /> : f.note ? <small>{f.note}</small> : null}
                    </dd>
                  </div>
                ))}
              </dl>
              {data.topMarkets.length ? (
                <div className="favs">
                  <h3>{t.card.topMarkets(data.topMarkets.length)}</h3>
                  <ol>
                    {data.topMarkets.map((m) => (
                      <li key={m.title}>
                        <Art src={m.image} />
                        <span className="t">{m.title}</span>
                        <span className="n">{t.card.count(m.count, m.unit)}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
              {facts.more.length ? <p className="more">{facts.more.join(" · ")}</p> : null}
            </div>
          </div>
          <div className="share">
            <a
              className="pill gold"
              target="_blank"
              rel="noreferrer"
              href={`https://x.com/intent/post?text=${encodeURIComponent(st.post(data.year, nf(data.markets), nf(data.volume), data.blitz ? nf(data.blitz.wins) : null, link))}`}
            >
              {st.shareX}
            </a>
            <button
              className="pill"
              onClick={() => {
                navigator.clipboard?.writeText(link).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                });
              }}
            >
              {copied ? st.copied : st.copy}
            </button>
            <a className="pill" href={`/card/${data.address}${lang === "zh" ? "?lang=zh" : ""}`} download={`42-wrapped-${data.year}.jpg`}>
              {st.save}
            </a>
          </div>
        </div>
      ),
    });
    s.push({
      key: "global",
      tone: "lav",
      body: (on) => (
        <div className="s-global">
          <h2>
            {st.bigger[0]}
            <br />
            {st.bigger[1]}
          </h2>
          {/* (the four figures share one size, set by the longest: on a phone the Points total ran out of its tile) */}
          <dl style={{ "--len": Math.max(...[data.global.traders, data.global.blitzPlayers, data.global.passes, data.global.points].map((v) => nf(v).length)) } as CSSProperties}>
            <div><dd><Count to={data.global.traders} run={on} /></dd><dt>{st.gTraders(data.year)}</dt></div>
            <div><dd><Count to={data.global.blitzPlayers} run={on} /></dd><dt>{st.gRacers}</dt></div>
            <div><dd><Count to={data.global.passes} run={on} /></dd><dt>{st.gPasses}</dt></div>
            <div><dd><Count to={data.global.points} run={on} /></dd><dt>{st.gPoints}</dt></div>
          </dl>
          {/* the end credit: who made this, and a way to thank them */}
          <p className="credit">
            <a href={CREATOR.url} target="_blank" rel="noreferrer">
              {t.credit.by[0]}
              <b>{CREATOR.handle}</b>
              {t.credit.by[1]}
            </a>
            {TIP.on ? (
              <button
                ref={tipBtn}
                className="pill tipbtn"
                onClick={(e) => {
                  sfx.next();
                  tipByKey.current = e.detail === 0;
                  setTip(true);
                }}
              >
                {t.credit.tip}
              </button>
            ) : null}
          </p>
        </div>
      ),
    });
    return s;
  }, [data, who, origin, copied, lang, t, st]);

  const closeTip = useCallback(() => {
    if (!tipNow.current) return;
    sfx.back();
    setTip(false);
    tipBtn.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!tip) setTipCopied(false);
    else if (tipByKey.current) tipCopy.current?.focus({ preventScroll: true });
  }, [tip]);
  // the panel belongs to the last screen: it goes when the screen does
  useEffect(() => setTip(false), [i, power]);

  useEffect(() => {
    if (power === "off") setI(0);
  }, [power]);

  // The card for X is drawn on the server the first time it is asked for. Ask as the story opens, so it is made
  // (and held by the CDN) before anyone posts the link.
  const wallet = data && !data.empty ? data.address : null;
  useEffect(() => {
    if (power !== "on" || !wallet) return;
    const warm = new Image();
    warm.src = `/card/${wallet}${lang === "zh" ? "?lang=zh" : ""}`;
  }, [power, wallet, lang]);

  const last = slides.length - 1;
  const next = useCallback(() => {
    if (i >= last) return onExit();
    sfx.next();
    setI((x) => Math.min(last, x + 1));
  }, [i, last, onExit]);
  const back = useCallback(() => {
    sfx.back();
    setI((x) => Math.max(0, x - 1));
  }, []);
  useEffect(() => {
    if (power !== "on") return;
    const onKey = (e: KeyboardEvent) => {
      if (tipNow.current) {
        if (e.key === "Escape") closeTip();
        else if (e.key === "Tab") {
          // the focus stays in the panel, between its two buttons
          e.preventDefault();
          (document.activeElement === tipCopy.current ? tipX.current : tipCopy.current)?.focus({ preventScroll: true });
        }
        return;
      }
      // a link or button on a screen answers Enter and Space itself
      if ((e.key === "Enter" || e.key === " ") && (e.target as HTMLElement | null)?.closest?.(".slide a, .slide button")) return;
      if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") back();
      else if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [power, next, back, onExit, closeTip]);

  // swipe on phones
  const touch = useRef<number | null>(null);

  const cur = slides[i];
  return (
    <div
      className="story"
      data-tone={cur?.tone ?? "lav"}
      onPointerMove={(e) => {
        // the floating pictures sit at different depths: they shift a little against the pointer
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
        e.currentTarget.style.setProperty("--my", (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
      }}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (tip) return;
        if (dx < -48) next();
        else if (dx > 48) back();
      }}
    >
      <div className="grid" aria-hidden />
      <div className="glow" aria-hidden />
      {slides.map((sl, k) => (
        <section key={sl.key} className="slide" data-on={k === i && power === "on" ? "1" : "0"} aria-hidden={k !== i}>
          {sl.body(k === i && power === "on")}
        </section>
      ))}
      <nav className="rail" aria-label={st.progress}>
        {slides.map((sl, k) => (
          <button key={sl.key} data-on={k === i ? "1" : "0"} aria-label={st.screen(k + 1)} onClick={() => setI(k)} />
        ))}
      </nav>
      <button className="close" aria-label={st.close} onClick={onExit}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <div className="ctl">
        {i > 0 ? (
          <button className="pill ghost" onClick={back}>{st.back}</button>
        ) : null}
        <button className="pill go" onClick={next}>
          {i === 0 ? st.start : i >= last ? st.exit : st.next}
        </button>
      </div>
      {TIP.on ? <div className="tipdim" data-open={tip ? "1" : "0"} onClick={closeTip} aria-hidden /> : null}
      <div className="scan" aria-hidden />
      {/* the tip panel sits over the glass's scan lines, so nothing crosses its QR code */}
      {TIP.on ? (
        <div className="tipjar" data-open={tip ? "1" : "0"} aria-hidden={!tip}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="tip-title">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="qr" src="/art/tip-qr.svg" alt={t.credit.qr} draggable={false} />
            <div className="say">
              <h3 id="tip-title">{t.credit.tip}</h3>
              <p className="sub">{t.credit.tipSub(CREATOR.handle)}</p>
              {/* the address whole and on one line, as a wallet shows it */}
              <code className="addr">{TIP.address}</code>
              <button
                ref={tipCopy}
                className="pill gold"
                tabIndex={tip ? 0 : -1}
                onClick={() => {
                  copyText(TIP.address).then((ok) => {
                    // a browser that will not copy: the address in a box the visitor can copy from
                    if (!ok) return void window.prompt(t.credit.copy, TIP.address);
                    sfx.key();
                    setTipCopied(true);
                    setTimeout(() => setTipCopied(false), 2000);
                  });
                }}
              >
                {tipCopied ? t.credit.copied : t.credit.copy}
              </button>
            </div>
            <button ref={tipX} className="x" aria-label={st.close} tabIndex={tip ? 0 : -1} onClick={closeTip}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
