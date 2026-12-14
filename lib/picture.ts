// One of 42's pictures (market art, pass art, an avatar), fetched on the server.
//
// 42's pictures sit behind Amazon's CDN, which answers from many places, and the resolver of the network the server
// is on decides which. Now and then that place cannot be reached from here while every other can (seen 14 Dec 2026:
// one location dead from a Nigerian network; the live site, on Vercel, was untouched). So a picture is asked for
// the plain way first, with a short wait, and if no connection is made, at the addresses a second resolver gives
// for the same host. A host that needed the second way is asked that way first for the next few minutes.

import { Resolver } from "node:dns/promises";
import https from "node:https";

const WAIT = 5000; // for a connection and the first answer, each way
const LIMIT = 12_000_000; // bytes: 42's largest market art is under 3 MB
const detour = new Map<string, number>(); // host -> until when the second way goes first
const other = new Resolver({ timeout: 2000, tries: 1 });
other.setServers(["1.1.1.1", "9.9.9.9"]);

/** The plain way. Throws if no answer starts within WAIT; the picture itself may take longer to arrive. */
async function plain(target: URL): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), WAIT);
  try {
    return await fetch(target, { signal: ctl.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

/** The same file from one named address of the host. */
function from(ip: string, target: URL): Promise<Response> {
  return new Promise((done, fail) => {
    const req = https.get({ host: ip, servername: target.hostname, path: target.pathname + target.search, headers: { host: target.hostname, accept: "image/*" }, timeout: WAIT }, (res) => {
      const parts: Buffer[] = [];
      let size = 0;
      res.on("data", (c: Buffer) => {
        size += c.length;
        if (size > LIMIT) req.destroy(new Error("too large"));
        else parts.push(c);
      });
      res.on("end", () => done(new Response(Buffer.concat(parts), { status: res.statusCode ?? 502, headers: { "content-type": String(res.headers["content-type"] ?? "") } })));
      res.on("error", fail);
    });
    req.on("timeout", () => req.destroy(new Error("timed out")));
    req.on("error", fail);
  });
}

/** The second way: the addresses another resolver gives, tried in turn. */
async function around(target: URL): Promise<Response | null> {
  const ips = await other.resolve4(target.hostname).catch(() => [] as string[]);
  for (const ip of ips.slice(0, 2)) {
    try {
      return await from(ip, target);
    } catch {
      // the next address
    }
  }
  return null;
}

// sharp ships with Next for its own image work; without it a picture goes on as 42 sent it.
const sharp = import("sharp").then(
  (m) => m.default,
  () => null,
);

/** The widths a picture can be asked for, in pixels. A short list, so a picture has few copies in the caches. */
export const WIDTHS = [128, 256, 384, 640];

/** The picture no wider than `width`, as WebP: 42 keeps market art as PNGs of up to 2.7 MB, shown here as thumbnails.
 *  Null when it should go on as it came: no sharp, a vector, an animation, or a copy that came out no smaller. */
export async function shrink(bytes: ArrayBuffer, type: string, width: number): Promise<Buffer | null> {
  if (type === "image/svg+xml") return null;
  const sh = await sharp;
  if (!sh) return null;
  try {
    const pic = sh(Buffer.from(bytes));
    if (((await pic.metadata()).pages ?? 1) > 1) return null;
    const out = await pic.rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
    return out.byteLength < bytes.byteLength ? out : null;
  } catch {
    return null;
  }
}

/** The picture's response, or null if neither way reached the host. The caller checks its status and type. */
export async function fetchPicture(target: URL): Promise<Response | null> {
  const host = target.hostname;
  const first = (detour.get(host) ?? 0) > Date.now() ? await around(target) : null;
  if (first) return first;
  try {
    return await plain(target);
  } catch {
    const r = await around(target);
    if (r) detour.set(host, Date.now() + 300_000);
    return r;
  }
}
