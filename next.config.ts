import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { NextConfig } from "next";

// The booth's two big files keep their names, so lib/boot.ts asks for each with a stamp of its contents (?v=…).
// An address with the right stamp can never mean other bytes, so a browser may keep it for a year without asking
// again; a new room is a new address. Any other address for the same file is still checked on every visit.
const stamp = (file: string) => createHash("sha256").update(readFileSync(`public/room/${file}`)).digest("hex").slice(0, 12);
const ROOM = stamp("room.glb");
const MASCOT = stamp("mascot.glb");
const keep = (file: string, v: string) => ({
  source: `/room/${file}`,
  has: [{ type: "query" as const, key: "v", value: v }],
  headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: { ROOM_STAMP: ROOM, MASCOT_STAMP: MASCOT },
  async headers() {
    // not in development: the stamps are read once, when the server starts, and the room is re-exported under it
    if (process.env.NODE_ENV !== "production") return [];
    return [keep("room.glb", ROOM), keep("mascot.glb", MASCOT)];
  },
};

export default nextConfig;
