import { NextResponse } from "next/server";
import { AGENTS, TOKENS, type Live } from "@/lib/live";

// The booth's live props (the Blitz race board, the Agentic Mining rig) ask here, because 42's API sends no CORS
// headers. Two small public feeds, no key. Each is asked at most once per KEEP on a warm server, and the answer
// may be held by a shared cache, so a full booth costs 42 a request every few seconds, not one per visitor.

export const dynamic = "force-dynamic";

const RACES = "https://rest.ft.42.space/api/v1/token-races?status=finalised&limit=1";
const MINING = "https://www.42.space/api/mining/points/summary";
const KEEP = { race: 15_000, empowered: 300_000 };
const RETRY = 20_000;

const held: Live & { raceAt: number; empoweredAt: number } = { race: null, empowered: null, raceAt: 0, empoweredAt: 0 };

async function getJson(url: string, ms = 8000): Promise<any> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { accept: "application/json" }, cache: "no-store" });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN);

/** 42's last finished race. Its tokens come as "BTC Win", "ETH Win", "SOL Win", in the feed's own order. */
async function readRace(): Promise<Live["race"]> {
  const d = (await getJson(RACES))?.data?.[0];
  const symbols: unknown[] = d?.symbols ?? [];
  const at = TOKENS.map((tk) => symbols.findIndex((s) => typeof s === "string" && s.toUpperCase().startsWith(tk)));
  const winner = at.indexOf(num(d?.resolvedOutcomes?.[0]));
  const change = at.map((i) => num(d?.priceChanges?.[i]));
  if (at.includes(-1) || winner < 0 || change.some(Number.isNaN)) return null;
  return { id: String(d.questionId ?? d.roundId), winner, change: change as [number, number, number] };
}

async function readEmpowered(): Promise<Live["empowered"]> {
  const by = (await getJson(MINING))?.current?.empoweredByAgent;
  const v = AGENTS.map((a) => num(by?.[a]));
  if (v.some((n) => Number.isNaN(n) || n < 0)) return null;
  return { codex: v[0], claude: v[1], grok: v[2] };
}

export async function GET() {
  const now = Date.now();
  const jobs: Promise<void>[] = [];
  // a feed that did not answer keeps its last answer, and is asked again after RETRY
  if (now - held.raceAt > KEEP.race) {
    held.raceAt = now;
    jobs.push(readRace().then((r) => void (held.race = r ?? held.race)));
  }
  if (now - held.empoweredAt > KEEP.empowered) {
    held.empoweredAt = now;
    jobs.push(
      readEmpowered().then((e) => {
        if (e) held.empowered = e;
        else held.empoweredAt = now - KEEP.empowered + RETRY;
      }),
    );
  }
  await Promise.all(jobs);
  const body: Live = { race: held.race, empowered: held.empowered };
  return NextResponse.json(body, { headers: { "cache-control": "public, max-age=10, s-maxage=15, stale-while-revalidate=60" } });
}
