import { fetchPicture } from "@/lib/picture";

// Pass art and market images come from 42's hosts, which send no CORS headers: the room needs them as WebGL textures.
const HOSTS = new Set(["www.42.space", "assets.ft.42.space", "assets.dev-api.42.space"]);

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams.get("u") ?? "";
  let target: URL;
  try {
    target = new URL(u);
  } catch {
    return new Response("bad url", { status: 400 });
  }
  if (target.protocol !== "https:" || !HOSTS.has(target.hostname)) return new Response("host not allowed", { status: 400 });
  // (lib/picture.ts: a second way round when the plain one cannot connect)
  const r = await fetchPicture(target);
  if (!r) return new Response("42's picture host did not answer", { status: 504, headers: { "cache-control": "no-store" } });
  const type = r.headers.get("content-type") ?? "";
  if (!r.ok || !type.startsWith("image/")) return new Response("not an image", { status: 502, headers: { "cache-control": "no-store" } });
  return new Response(r.body, { headers: { "content-type": type, "cache-control": "public, max-age=86400, immutable" } });
}
