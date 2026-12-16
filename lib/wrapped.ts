// One wallet's year on 42, read from 42's public API (no key, no login). Server only: 42's API sends no CORS headers.

const REST = "https://rest.ft.42.space/api/v1";
const SITE = "https://www.42.space";
export const YEAR = 2026;
const FROM = `${YEAR}-01-01`;
const TO = `${YEAR}-12-31`;

export type Call = { title: string; outcome: string; image: string | null; pnl: number; closedAt: string };
export type TopMarket = { title: string; image: string | null; count: number; unit: "trades" | "positions" };
export type Badge = { code: string; category: string; tier: string; count: number; date: string | null };
export type Pass = { agent: string; tokenId: string; name: string; rarity: string | null; character: string | null; image: string };

export type Wrapped = {
  address: string;
  name: string | null;
  avatar: string | null;
  year: number;
  empty: boolean;
  firstTrade: number | null; // unix seconds
  daysOn42: number | null;
  activeDays: number | null;
  busiestDay: { date: string; events: number } | null;
  volume: number;
  trades: number;
  volumeRank: number | null;
  traders: number;
  pnl: number;
  pnlRank: number | null;
  wins: number;
  losses: number;
  markets: number;
  topMarkets: TopMarket[];
  bestCall: Call | null;
  worstCall: Call | null;
  blitz: { races: number; wins: number; losses: number; bestStreak: number; pnl: number; rank: number | null; players: number } | null;
  badges: Badge[];
  passes: Pass[];
  /** `points` is the whole: the wallet's own (as 42's board shows it) plus what its Agentic Passes hold. The board's
   * rank is for the wallet's own Points. */
  points: { points: number; wallet: number; passes: number; passCount: number; rank: number | null; holders: number } | null;
  global: { traders: number; blitzPlayers: number; passes: number; points: number };
  partial: boolean;
};

async function getJson<T = any>(url: string, ms = 15000, tries = 2): Promise<T | null> {
  for (let i = 0; i < tries; i++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, headers: { accept: "application/json" }, cache: "no-store" });
      if (r.ok) return (await r.json()) as T;
      if (r.status === 404 || r.status === 400) return null;
    } catch {
      // retry
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" ? Number(v) || 0 : 0);

// ---- numbers every wallet shares, cached for an hour
let globalCache: { at: number; value: Wrapped["global"] } | null = null;
async function getGlobal(): Promise<Wrapped["global"]> {
  if (globalCache && Date.now() - globalCache.at < 3600_000) return globalCache.value;
  const [lb, br, agents, pts] = await Promise.all([
    getJson(`${REST}/market-data/leaderboard?from=${FROM}&to=${TO}&sort_by=volume&limit=1`),
    getJson(`${REST}/token-races/leaderboard?from=${FROM}&to=${TO}&sort_by=wins&limit=1`),
    getJson(`${REST}/mining/agents`),
    getJson(`${SITE}/api/points/leaderboard?limit=1`),
  ]);
  const value = {
    traders: num(lb?.pagination?.totalResults),
    blitzPlayers: num(br?.pagination?.totalResults),
    passes: Array.isArray(agents?.data) ? agents.data.reduce((s: number, a: any) => s + num(a.minted), 0) : 0,
    points: num(pts?.totalDistributedPoints),
  };
  if (value.traders) globalCache = { at: Date.now(), value };
  return value;
}

// ---- Points held in Agentic Passes. Empowering moves a wallet's Points into a pass, so a holder's Points are the
// board's figure plus what the passes hold (start Points, agent pool, empowered, rank rewards). The board moves only at
// the weekly snapshot, while a pass takes Empower as it happens: this week's Empower is taken back off each pass (42's
// NFT ranking lists it, top 300), so both halves read as of the same snapshot and nothing is counted twice.
const RANKING = "https://points.42.space/leaderboard";
type WeekEmpower = { week: number; empowered: Map<string, number> };
let weekCache: { at: number; value: WeekEmpower | null } | null = null;
async function getWeekEmpower(): Promise<WeekEmpower | null> {
  if (weekCache && Date.now() - weekCache.at < (weekCache.value ? 900_000 : 60_000)) return weekCache.value;
  let value: WeekEmpower | null = null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(RANKING, { signal: ctl.signal, cache: "no-store" });
    if (r.ok) {
      // the page has no JSON of its own: its data streams in self.__next_f.push([1,"..."]) strings
      const html = await r.text();
      let flight = "";
      for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) flight += JSON.parse(m[1]);
      for (let at = flight.indexOf('"current":{"week":'); at >= 0 && !value; at = flight.indexOf('"current":{"week":', at + 1)) {
        const start = flight.indexOf("{", at);
        let depth = 0;
        let end = start;
        for (; end < flight.length; end++) {
          if (flight[end] === "{") depth++;
          else if (flight[end] === "}" && --depth === 0) break;
        }
        try {
          const cur = JSON.parse(flight.slice(start, end + 1));
          if (Number.isInteger(cur.week) && Array.isArray(cur.rows))
            value = { week: cur.week, empowered: new Map(cur.rows.map((x: any) => [String(x.passId), num(x.empowered)])) };
        } catch {
          // not the ranking: look further
        }
      }
    }
  } catch {
    // the board's figure alone (see getPassPoints)
  } finally {
    clearTimeout(timer);
  }
  weekCache = { at: Date.now(), value };
  return value;
}

/** What a wallet's passes hold as of the board's snapshot; null when that cannot be read for certain. */
async function getPassPoints(a: string, first: any, snapshotId: unknown): Promise<{ points: number; count: number } | null> {
  const owned: any[] = [...(first?.data ?? [])];
  let next: string = first?.next ?? "";
  for (let i = 0; next && i < 40; i++) {
    const pg = await getJson(`${REST}/mining/nfts?owner=${a}&limit=50&cursor=${encodeURIComponent(next)}`);
    if (!pg?.data) return null;
    owned.push(...pg.data);
    next = pg.next ?? "";
  }
  if (next) return null;
  if (!owned.length) return { points: 0, count: 0 };
  const ids = owned.map((n) => `${n.agent}-${n.tokenId}`);
  const [week, ...pages] = await Promise.all([
    getWeekEmpower(),
    ...Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => getJson(`${SITE}/api/mining/points/units?ids=${ids.slice(i * 100, i * 100 + 100).join(",")}`)),
  ]);
  if (pages.some((p) => !p?.unitsLive || p.degraded || !Array.isArray(p.units))) return null;
  const snap = pages[0].snapshot;
  // the passes and the board at the same snapshot, and the ranking's week the one running after it
  if (!week || !snap || String(snap.id) !== String(snapshotId) || week.week !== snap.latestWeek + 1) return null;
  let points = 0;
  for (const p of pages) for (const u of p.units) points += num(u.points) - (week.empowered.get(u.id) ?? 0);
  return { points: Math.max(0, points), count: owned.length };
}

// a Blitz race is its own market, named "<A> vs <B> vs <C> <Mon> <day> <hh:mm:ss> UTC": fold each matchup into one line
const RACE = /^(.+\bvs\b.+?)\s+[A-Z][a-z]{2} \d{1,2}(?:st|nd|rd|th) \d{2}:\d{2}:\d{2} UTC$/;
const marketKey = (title: string) => {
  const m = RACE.exec(title);
  return m ? `Blitz: ${m[1]}` : title;
};

const cache = new Map<string, { at: number; value: Wrapped }>();

export async function getWrapped(addressRaw: string): Promise<Wrapped> {
  const a = addressRaw.toLowerCase();
  const hit = cache.get(a);
  if (hit && Date.now() - hit.at < 600_000) return hit.value;

  const [profile, byVol, byPnl, blitzRow, actHead, nfts, pts, global, closedHead] = await Promise.all([
    getJson(`${REST}/user/${a}/profile`),
    getJson(`${REST}/market-data/leaderboard?from=${FROM}&to=${TO}&sort_by=volume&user=${a}&limit=1`),
    getJson(`${REST}/market-data/leaderboard?from=${FROM}&to=${TO}&sort_by=pnl&user=${a}&limit=1`),
    getJson(`${REST}/token-races/leaderboard?from=${FROM}&to=${TO}&sort_by=wins&user=${a}&limit=1`),
    getJson(`${REST}/market-data/activity?user=${a}&limit=1&offset=0`),
    getJson(`${REST}/mining/nfts?owner=${a}&limit=50`),
    getJson(`${SITE}/api/points/leaderboard?search=${a}`),
    getGlobal(),
    getJson(`${REST}/market-data/closed-positions?user=${a}&limit=500&offset=0`),
  ]);

  const row = byVol?.data?.[0];
  const events = num(actHead?.pagination?.totalResults);
  const inPasses = getPassPoints(a, nfts, pts?.snapshotId);
  let partial = false;

  // closed positions: best and worst call, favourite markets
  // (42 caps this feed at 50 rows a page, whatever limit is asked)
  let closed: any[] = closedHead?.data ?? [];
  const closedTotal = num(closedHead?.pagination?.totalResults);
  const per = Math.max(1, closed.length);
  if (closedTotal > per) {
    const pages = Math.min(Math.ceil(closedTotal / per), 120);
    if (pages * per < closedTotal) partial = true;
    const rest = await pool(
      Array.from({ length: pages - 1 }, (_, i) => (i + 1) * per),
      8,
      (off) => getJson(`${REST}/market-data/closed-positions?user=${a}&limit=${per}&offset=${off}`, 20000),
    );
    for (const r of rest) if (r?.data) closed = closed.concat(r.data);
  }
  const inYear = closed.filter((p) => String(p.closedAt ?? "").startsWith(String(YEAR)));
  const toCall = (p: any): Call => ({
    title: p.question?.title ?? "",
    outcome: p.outcome?.name ?? "",
    image: p.outcome?.image || p.question?.image || null,
    pnl: num(p.realizedPnl),
    closedAt: p.closedAt,
  });
  let best: any = null;
  let worst: any = null;
  const groups = new Map<string, TopMarket>();
  const questions = new Set<string>();
  for (const p of inYear) {
    const pnl = num(p.realizedPnl);
    if (!best || pnl > num(best.realizedPnl)) best = p;
    if (!worst || pnl < num(worst.realizedPnl)) worst = p;
    questions.add(p.questionId);
    const title: string = p.question?.title ?? "";
    const key = marketKey(title);
    const g = groups.get(key) ?? { title: key, image: p.question?.image || null, count: 0, unit: "positions" as const };
    g.count += 1;
    groups.set(key, g);
  }
  let topMarkets = [...groups.values()].sort((x, y) => y.count - x.count).slice(0, 3);

  // first trade: the last row of the activity feed (newest first)
  let firstTrade: number | null = null;
  let activeDays: number | null = null;
  let busiestDay: Wrapped["busiestDay"] = null;
  if (events > 0) {
    if (events <= 6000) {
      const offs = Array.from({ length: Math.ceil(events / 500) }, (_, i) => i * 500);
      const pages = await pool(offs, 6, (off) => getJson(`${REST}/market-data/activity?user=${a}&limit=500&offset=${off}`, 20000));
      const days = new Map<string, number>();
      const traded = new Map<string, TopMarket>();
      for (const pg of pages)
        for (const e of pg?.data ?? []) {
          const ts = num(e.timestamp);
          if (!ts) continue;
          if (firstTrade === null || ts < firstTrade) firstTrade = ts;
          const d = new Date(ts * 1000).toISOString().slice(0, 10);
          if (!d.startsWith(String(YEAR))) continue;
          days.set(d, (days.get(d) ?? 0) + 1);
          if (e.questionId) questions.add(e.questionId);
          if (e.type === "MINT" || e.type === "REDEEM") {
            const title: string = e.title ?? "";
            const key = marketKey(title);
            const g = traded.get(key) ?? { title: key, image: e.questionImage || null, count: 0, unit: "trades" as const };
            g.count += 1;
            traded.set(key, g);
          }
        }
      // with the whole feed in hand, rank favourites by trades made, not by positions closed
      if (traded.size) topMarkets = [...traded.values()].sort((x, y) => y.count - x.count).slice(0, 3);
      activeDays = days.size;
      for (const [date, n] of days) if (!busiestDay || n > busiestDay.events) busiestDay = { date, events: n };
    } else {
      const last = await getJson(`${REST}/market-data/activity?user=${a}&limit=1&offset=${events - 1}`, 20000);
      firstTrade = num(last?.data?.[0]?.timestamp) || null;
      partial = true;
    }
  }

  // Agentic Passes with their art
  const owned: any[] = (nfts?.data ?? []).slice(0, 3);
  const metas = await Promise.all(owned.map((n) => getJson(`${SITE}/mining/meta/prod/${n.agent}/${n.tokenId}`)));
  const passes: Pass[] = owned.map((n, i) => {
    const attrs: any[] = metas[i]?.attributes ?? [];
    const attr = (k: string) => attrs.find((x) => x.trait_type === k)?.value ?? null;
    return {
      agent: n.agent,
      tokenId: String(n.tokenId),
      name: metas[i]?.name ?? `${n.agent} #${n.tokenId}`,
      rarity: attr("Rarity"),
      character: attr("Character"),
      image: `${SITE}/mining/meta/prod/${n.agent}/${n.tokenId}/image`,
    };
  });

  const b = blitzRow?.data?.[0];
  const p = pts?.data?.[0];
  const held = await inPasses;
  const wallet = p ? num(p.points) : 0;
  const value: Wrapped = {
    address: a,
    name: profile?.display_name || null,
    avatar: profile?.avatar_url || null,
    year: YEAR,
    empty: !row && events === 0,
    firstTrade,
    daysOn42: firstTrade ? Math.max(1, Math.round((Date.now() / 1000 - firstTrade) / 86400)) : null,
    activeDays,
    busiestDay,
    volume: num(row?.totalVolume),
    trades: num(row?.tradeCount),
    volumeRank: row ? num(row.rank) : null,
    traders: global.traders,
    pnl: num(row?.pnl),
    pnlRank: byPnl?.data?.[0] ? num(byPnl.data[0].rank) : null,
    wins: num(row?.winningPredictions),
    losses: num(row?.losingPredictions),
    markets: questions.size,
    topMarkets,
    bestCall: best && num(best.realizedPnl) > 0 ? toCall(best) : null,
    worstCall: worst && num(worst.realizedPnl) < 0 ? toCall(worst) : null,
    blitz: b
      ? { races: num(b.racesPlayed), wins: num(b.wins), losses: num(b.losses), bestStreak: num(b.bestStreak), pnl: num(b.racePnl), rank: num(b.rank) || null, players: global.blitzPlayers }
      : null,
    badges: (profile?.badges ?? []).map((x: any) => ({ code: x.code, category: x.category, tier: x.tier, count: num(x.count), date: x.latest_award_date ?? null })),
    passes,
    points:
      p || (held?.points ?? 0) >= 1
        ? { points: wallet + (held?.points ?? 0), wallet, passes: held?.points ?? 0, passCount: held?.count ?? 0, rank: num(p?.rank) || null, holders: num(pts?.totalTraders) }
        : null,
    global,
    partial,
  };
  cache.set(a, { at: Date.now(), value });
  return value;
}
