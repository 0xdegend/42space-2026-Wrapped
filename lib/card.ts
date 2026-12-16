// What the share card says about a wallet. One place, so the summary screen on the terminal and the image X shows
// (app/card/[address]) always agree.
//
// A year's net loss is not printed on the card or in the story (Seyi, 12 Dec 2026: most traders end the year
// down). Profit shows only when it is a profit; otherwise the wallet's 42 Points take its place: on 42 the Points
// are what the trading earned.

import type { Badge, Wrapped } from "./wrapped";
import { COPY, widthOf, type Copy, type Lang } from "./i18n";

export const nf = (n: number, d = 0) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
/** The name over the card's title, in capitals; a wallet with no name keeps the small x of its 0x. */
export const cardName = (d: Wrapped) => (d.name ? d.name.toUpperCase() : `0x${d.address.slice(2, 6).toUpperCase()}…${d.address.slice(-4).toUpperCase()}`);
export const inProfit = (d: Wrapped) => d.pnl > 0;
export const hasPoints = (d: Wrapped) => (d.points?.points ?? 0) >= 1;
/** 42's board ranks a wallet's own Points, so its rank goes with the total only when no pass adds to it. */
export const pointsRank = (d: Wrapped) => (d.points && d.points.passes < 1 ? d.points.rank : null);

// 42's own badge art (www.42.space/achievements/...), one file per badge code in public/art/badges
const VOLUME = ["100", "1k", "10k", "100k", "500k", "1m", "5m"];
const BLITZ = ["third", "second", "first"];
/** How much a badge is worth showing first: Daily Blitz podiums, then COMBO runs, then volume, biggest first. */
function weight(code: string) {
  let m = /^blitz_daily_streak_(first|second|third)$/.exec(code);
  if (m) return 300 + BLITZ.indexOf(m[1]);
  m = /^combo_completed_(\d+)$/.exec(code);
  if (m && +m[1] >= 3 && +m[1] <= 10) return 200 + +m[1];
  m = /^standard_volume_(\w+)$/.exec(code);
  if (m && VOLUME.includes(m[1])) return 100 + VOLUME.indexOf(m[1]);
  return -1;
}
export function badgeName(code: string, t: Copy = COPY.en) {
  if (code === "blitz_daily_streak_first") return t.badge.champ;
  if (code.startsWith("blitz_daily_streak")) return code.endsWith("second") ? t.badge.second : t.badge.third;
  if (code.startsWith("standard_volume_")) return t.badge.volume(code.replace("standard_volume_", "").toUpperCase());
  if (code.startsWith("combo_completed_")) return `${code.replace("combo_completed_", "")}x COMBO`;
  return code.replace(/_/g, " ");
}
export type ShownBadge = { code: string; name: string; art: string; count: number; combo: number | null };
/** The badges with art, best first. `ext` is "webp" on the page and "png" for the image renderer. */
export function shownBadges(badges: Badge[], max: number, ext: "webp" | "png" = "webp", t: Copy = COPY.en): ShownBadge[] {
  return badges
    .filter((b) => weight(b.code) >= 0)
    .sort((a, b) => weight(b.code) - weight(a.code))
    .slice(0, max)
    .map((b) => ({ code: b.code, name: badgeName(b.code, t), art: `/art/badges/${b.code}.${ext}`, count: Math.max(1, b.count), combo: b.code.startsWith("combo_completed_") ? +b.code.replace("combo_completed_", "") : null }));
}
export const badgeCount = (badges: Badge[]) => badges.reduce((n, b) => n + Math.max(1, b.count), 0);

export type Fact = { key: "volume" | "badges" | "questions" | "profit" | "points" | "trades"; label: string; value: number; prefix: string; d: number; note: string | null };

/** Three facts for the card's left column, and the rest as one line short enough for the card's right half. */
export function cardFacts(d: Wrapped, lang: Lang = "en"): { main: Fact[]; more: string[] } {
  const c = COPY[lang].card;
  const main: Fact[] = [
    { key: "volume", label: c.volume, value: d.volume, prefix: "$", d: 0, note: d.volumeRank && d.traders ? c.top(Math.max(0.1, (d.volumeRank / d.traders) * 100).toFixed(1)) : null },
  ];
  const badges = badgeCount(d.badges);
  if (badges > 0) main.push({ key: "badges", label: c.badges, value: badges, prefix: "", d: 0, note: null });
  else main.push({ key: "questions", label: c.questions, value: d.markets, prefix: "", d: 0, note: null });
  if (inProfit(d)) main.push({ key: "profit", label: c.profit, value: d.pnl, prefix: "+$", d: d.pnl >= 100_000 ? 0 : 2, note: null });
  else if (hasPoints(d)) main.push({ key: "points", label: c.points, value: d.points!.points, prefix: "", d: 0, note: pointsRank(d) ? `#${nf(pointsRank(d)!)}` : null });
  else main.push({ key: "trades", label: c.trades, value: d.trades, prefix: "", d: 0, note: null });
  const has = (k: Fact["key"]) => main.some((f) => f.key === k);
  const more: string[] = [];
  if (!has("questions") && d.markets > 0) more.push(c.moreQuestions(d.markets, nf(d.markets)));
  if (!has("trades") && d.trades > 0) more.push(c.moreTrades(d.trades, nf(d.trades)));
  if (d.blitz && d.blitz.wins > 0) more.push(c.moreWins(d.blitz.wins, nf(d.blitz.wins)));
  if (!has("points") && hasPoints(d)) more.push(c.morePoints(nf(d.points!.points)));
  // a long number leaves no room for the chip beside it; the line under the markets holds about 50 Latin letters
  // (a Chinese character is two wide)
  for (const f of main) if (nf(f.value, f.d).length + f.prefix.length > 9) f.note = null;
  while (more.length > 1 && widthOf(more.join(" · ")) > 50) more.pop();
  return { main, more };
}

/** A market title cut to fit one line of the card. */
export function clip(s: string, max: number) {
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
}
