import { fetchPicture, shrink, WIDTHS } from "@/lib/picture";

// Pass art and market images come from 42's hosts, which send no CORS headers: the room needs them as WebGL textures.
const HOSTS = new Set(["www.42.space", "assets.ft.42.space", "assets.dev-api.42.space"]);
const LIMIT = 12_000_000; // bytes: nothing larger is taken in to be made smaller

/** How long a browser and Vercel's network may keep the picture. 42 names an uploaded picture once (a timestamp and
 *  a random tail), so that address never means other bytes; a pass's picture is an address by token, which 42 could
 *  redraw, so it is asked for again after a day (and shown from the old copy meanwhile). */
const keep = (target: URL) => (target.hostname.startsWith("assets.") ? "public, max-age=31536000, immutable" : "public, max-age=86400, stale-while-revalidate=604800");

/** `u` is the picture's address at 42. With `w` (one of WIDTHS) it comes back no wider than that, as WebP. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  let target: URL;
  try {
    target = new URL(q.get("u") ?? "");
  } catch {
    return new Response("bad url", { status: 400 });
  }
  if (target.protocol !== "https:" || !HOSTS.has(target.hostname)) return new Response("host not allowed", { status: 400 });
  // (lib/picture.ts: a second way round when the plain one cannot connect)
  const r = await fetchPicture(target);
  if (!r) return new Response("42's picture host did not answer", { status: 504, headers: { "cache-control": "no-store" } });
  const type = (r.headers.get("content-type") ?? "").split(";")[0];
  if (!r.ok || !type.startsWith("image/")) return new Response("not an image", { status: 502, headers: { "cache-control": "no-store" } });
  const width = WIDTHS.find((w) => String(w) === q.get("w"));
  if (!width || Number(r.headers.get("content-length") ?? 0) > LIMIT) return new Response(r.body, { headers: { "content-type": type, "cache-control": keep(target) } });
  // (taken in whole before anything is sent: a picture cut short on the way here is an error, never half a picture)
  const bytes = await r.arrayBuffer().catch(() => null);
  if (!bytes) return new Response("42's picture did not arrive whole", { status: 502, headers: { "cache-control": "no-store" } });
  const small = bytes.byteLength > LIMIT ? null : await shrink(bytes, type, width);
  return new Response(small ? new Uint8Array(small) : bytes, { headers: { "content-type": small ? "image/webp" : type, "cache-control": keep(target) } });
}
