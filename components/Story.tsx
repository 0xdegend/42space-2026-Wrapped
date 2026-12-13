"use client";

// The story that plays on the terminal's glass: one fact per screen, a number that counts into place,
// BACK / NEXT, a rail of dots, and a way out. Colours and type are 42's own (aubergine, lavender, Barlow).

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Wrapped } from "@/lib/wrapped";
import { easeOutExpo } from "@/lib/ease";
import { SCRAWL_PATH } from "@/lib/scrawl";
import { sfx } from "@/lib/sfx";
import { cardFacts, cardName, hasPoints, inProfit, nf, short, shownBadges, type ShownBadge } from "@/lib/card";

const usd = (n: number, d = 2) => `${n < 0 ? "−" : ""}$${nf(Math.abs(n), d)}`;
const img = (u: string | null | undefined) => (u ? `/api/img?u=${encodeURIComponent(u)}` : null);
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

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
  if (!src) return null;
  return (
    <span className="tile" style={{ left: `${x}%`, top: `${y}%`, "--s": s, "--r": `${r}deg`, "--d": `${delay}ms` } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} />
    </span>
  );
}

type Slide = { key: string; tone: "lav" | "hot" | "mint" | "gold"; body: (on: boolean) => ReactNode };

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
          <p className="cap">{who}&rsquo;s year on 42</p>
        </div>
      ),
    });
    if (data.empty) {
      s.push({
        key: "empty",
        tone: "lav",
        body: () => (
          <div className="s-center">
            <p className="cap">No trades found for</p>
            <p className="big small">{short(data.address)}</p>
            <p className="sub">This wallet has not traded on 42 in {data.year}. Check the address, or try your 42 trading wallet.</p>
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
            <p className="cap">Your first trade on 42</p>
            <p className="big">
              <span className="count" data-settled={on ? "1" : "0"}>
                {dt.getUTCDate()} {MONTHS[dt.getUTCMonth()]}
                {dt.getUTCFullYear() !== data.year ? ` ${dt.getUTCFullYear()}` : ""}
              </span>
            </p>
            <p className="sub">
              {nf(data.daysOn42 ?? 0)} days ago{data.activeDays ? `. You traded on ${nf(data.activeDays)} of them.` : "."}
            </p>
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
            <p className="cap">You answered</p>
            <p className="big" style={{ "--len": nf(data.markets).length + 7 } as CSSProperties}>
              <Count to={data.markets} run={on} /> <span className="unit">{data.markets === 1 ? "QUESTION" : "QUESTIONS"}</span>
            </p>
            <p className="sub">Every market on 42 is a question. You picked a side on {nf(data.markets)}.</p>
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
                YOUR TOP
                <br />
                {data.topMarkets.length} {data.topMarkets.length === 1 ? "MARKET" : "MARKETS"}
              </h2>
              <p className="sub">The questions you kept coming back to.{data.partial ? " Counted over your latest 6,000 positions." : ""}</p>
            </div>
            <ol className="rows">
              {data.topMarkets.map((m, k) => (
                <li key={m.title} style={{ "--d": `${120 + k * 90}ms` } as CSSProperties}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {m.image ? <img src={img(m.image)!} alt="" /> : <span className="ph" />}
                  <span className="t">{m.title}</span>
                  <span className="n">{nf(m.count)} {m.count === 1 ? m.unit.slice(0, -1) : m.unit}</span>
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
          <p className="cap">Your trading volume</p>
          <p className="big" style={{ "--len": nf(data.volume, 2).length + 1 } as CSSProperties}>
            <Count to={data.volume} d={2} prefix="$" run={on} />
          </p>
          {data.volumeRank && data.traders ? (
            <p className="sub">
              #{nf(data.volumeRank)} of {nf(data.traders)} traders. Top {Math.max(0.1, (data.volumeRank / data.traders) * 100).toFixed(1)}%.
            </p>
          ) : (
            <p className="sub">Across {nf(data.trades)} trades.</p>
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
            <p className="cap">On the Blitz track</p>
            <p className="big">
              <Count to={b.wins} run={on} /> <span className="unit">{b.wins === 1 ? "WIN" : "WINS"}</span>
            </p>
            <p className="sub">
              In {nf(b.races)} races. Best streak {nf(b.bestStreak)}.{b.rank ? ` #${nf(b.rank)} of ${nf(b.players)} racers.` : ""}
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
              ["YOUR BEST CALL", data.bestCall, "up"] as const,
              ["YOUR TOUGHEST CALL", data.worstCall, "down"] as const,
            ].map(([label, c, dir], k) =>
              c ? (
                <div className="call" data-dir={dir} key={label} style={{ "--d": `${100 + k * 140}ms` } as CSSProperties}>
                  <h3>{label}</h3>
                  <div className="card">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {c.image ? <img src={img(c.image)!} alt="" /> : <span className="ph" />}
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
            <p className="cap">Your result for the year</p>
            <p className="big" data-dir="up" style={{ "--len": nf(data.pnl, 2).length + 2 } as CSSProperties}>
              <Count to={data.pnl} d={2} prefix="+$" run={on} from={0.4} />
            </p>
            <p className="sub">
              {nf(data.wins)} calls right, {nf(data.losses)} wrong
              {data.wins + data.losses > 0 ? `. Hit rate ${((data.wins / (data.wins + data.losses)) * 100).toFixed(0)}%.` : "."}
            </p>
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
            <p className="cap">You collected</p>
            <p className="big" style={{ "--len": nf(pt.points).length + 7 } as CSSProperties}>
              <Count to={pt.points} run={on} /> <span className="unit">POINTS</span>
            </p>
            <p className="sub">
              {pt.rank && pt.holders
                ? `#${nf(pt.rank)} of ${nf(pt.holders)} on the 42 Points board. Top ${Math.max(0.1, (pt.rank / pt.holders) * 100).toFixed(1)}%.`
                : "42 Points, on the board with every other trader."}
            </p>
          </div>
        ),
      });
    }
    // the third line of the next screen: Points, unless they have just had a screen of their own
    const third = !pointsScreen
      ? { v: data.points?.points ?? 0, k: `42 Points${data.points?.rank ? ` · #${nf(data.points.rank)}` : ""}` }
      : data.activeDays
        ? { v: data.activeDays, k: data.activeDays === 1 ? "Day traded" : "Days traded" }
        : data.blitz
          ? { v: data.blitz.races, k: "Blitz races" }
          : { v: data.markets, k: "Questions answered" };
    const badges = shownBadges(data.badges, 4);
    s.push({
      key: "rows",
      tone: "lav",
      body: (on) => (
        <div className="s-split">
          <div className="lead">
            <h2>
              YOU PUT IN
              <br />
              THE LAPS
            </h2>
            <p className="sub">What a year on 42 adds up to.</p>
          </div>
          <ol className="rows stats">
            <li style={{ "--d": "120ms" } as CSSProperties}>
              <span className="v"><Count to={data.trades} run={on} /></span>
              <span className="k">Trades</span>
            </li>
            <li style={{ "--d": "210ms" } as CSSProperties}>
              <span className="v"><Count to={data.badges.reduce((n, b) => n + Math.max(1, b.count), 0)} run={on} /></span>
              <span className="k">Badges</span>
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
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img(p.image)!} alt={p.name} />
                </span>
              ))}
            </div>
            <div className="lead">
              <p className="cap">In your box</p>
              <h2>{data.passes.length === 1 ? "YOUR AGENTIC PASS" : `${data.passes.length} AGENTIC PASSES`}</h2>
              <p className="sub">
                {data.passes.map((p) => `${p.name}${p.rarity ? `, ${p.rarity}` : ""}`).join(" · ")}
              </p>
            </div>
          </div>
        ),
      });
    }
    // The summary is the share card itself: what is on this screen is what X shows under the link (app/card).
    const facts = cardFacts(data);
    const link = `${origin}/?w=${data.address}`;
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
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {data.avatar ? <img src={img(data.avatar)!} alt="" /> : null}
                <span>{cardName(data)}&rsquo;S</span>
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
                  <h3>{data.topMarkets.length === 1 ? "TOP MARKET" : "TOP MARKETS"}</h3>
                  <ol>
                    {data.topMarkets.map((m) => (
                      <li key={m.title}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {m.image ? <img src={img(m.image)!} alt="" /> : <span className="ph" />}
                        <span className="t">{m.title}</span>
                        <span className="n">{nf(m.count)} {m.count === 1 ? m.unit.slice(0, -1) : m.unit}</span>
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
              href={`https://x.com/intent/post?text=${encodeURIComponent(
                `My ${data.year} on 42: ${nf(data.markets)} questions answered, $${nf(data.volume)} traded${data.blitz ? `, ${nf(data.blitz.wins)} Blitz wins` : ""}.\n\nGet yours: ${link}\n\n@42space #AgenticMining`,
              )}`}
            >
              Share on X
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
              {copied ? "Link copied" : "Copy link"}
            </button>
            <a className="pill" href={`/card/${data.address}`} download={`42-wrapped-${data.year}.jpg`}>
              Save card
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
            PART OF
            <br />
            SOMETHING BIGGER
          </h2>
          <dl>
            <div><dd><Count to={data.global.traders} run={on} /></dd><dt>traders on 42 in {data.year}</dt></div>
            <div><dd><Count to={data.global.blitzPlayers} run={on} /></dd><dt>racers on the Blitz track</dt></div>
            <div><dd><Count to={data.global.passes} run={on} /></dd><dt>Agentic Passes minted</dt></div>
            <div><dd><Count to={data.global.points} run={on} /></dd><dt>42 Points handed out</dt></div>
          </dl>
        </div>
      ),
    });
    return s;
  }, [data, who, origin, copied]);

  useEffect(() => {
    if (power === "off") setI(0);
  }, [power]);

  // The card for X is drawn on the server the first time it is asked for. Ask as the story opens, so it is made
  // (and held by the CDN) before anyone posts the link.
  const wallet = data && !data.empty ? data.address : null;
  useEffect(() => {
    if (power !== "on" || !wallet) return;
    const warm = new Image();
    warm.src = `/card/${wallet}`;
  }, [power, wallet]);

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
      if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") back();
      else if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [power, next, back, onExit]);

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
      <nav className="rail" aria-label="Progress">
        {slides.map((sl, k) => (
          <button key={sl.key} data-on={k === i ? "1" : "0"} aria-label={`Screen ${k + 1}`} onClick={() => setI(k)} />
        ))}
      </nav>
      <button className="close" aria-label="Close" onClick={onExit}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <div className="ctl">
        {i > 0 ? (
          <button className="pill ghost" onClick={back}>BACK</button>
        ) : null}
        <button className="pill go" onClick={next}>
          {i === 0 ? "START" : i >= last ? "EXIT" : "NEXT"}
        </button>
      </div>
      <div className="scan" aria-hidden />
    </div>
  );
}
