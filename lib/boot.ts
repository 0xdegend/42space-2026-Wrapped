// The booth's two big files (the baked room and the mascot), fetched once, as soon as the page's script runs and
// before React has drawn anything, and counted byte by byte so the gate can show how far the room has come.
// The room's loaders are then handed these bytes as blob URLs, so nothing is downloaded twice.

// Each address carries a stamp of the file's contents (next.config.ts), which is what lets a browser keep the file.
const FILES = { room: `/room/room.glb?v=${process.env.ROOM_STAMP}`, mascot: `/room/mascot.glb?v=${process.env.MASCOT_STAMP}` } as const;
type Key = keyof typeof FILES;
// used only when the server does not say how long a file is (a compressed or chunked response)
const ABOUT: Record<Key, number> = { room: 5_900_000, mascot: 1_450_000 };

const got: Record<Key, number> = { room: 0, mascot: 0 };
const total: Record<Key, number> = { ...ABOUT };
const listeners = new Set<() => void>();
let frame = 0;
function tell() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    for (const fn of listeners) fn();
  });
}

async function pull(key: Key): Promise<string> {
  const url = FILES[key];
  try {
    // low priority: the room's code and the gate's sounds go ahead of these
    const r = await fetch(url, { priority: "low" } as RequestInit);
    if (!r.ok || !r.body) throw new Error(String(r.status));
    const len = Number(r.headers.get("content-length"));
    if (len > 0 && !r.headers.get("content-encoding")) total[key] = len;
    const reader = r.body.getReader();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got[key] += value.byteLength;
      tell();
    }
    total[key] = got[key];
    tell();
    return URL.createObjectURL(new Blob(parts, { type: "model/gltf-binary" }));
  } catch {
    // the loader will ask the network itself; the lane just stops counting this file
    got[key] = total[key];
    tell();
    return url;
  }
}

let urls: Promise<Record<Key, string>> | null = null;

export const boot = {
  /** Start the downloads (once). Resolves with the address to give each loader. */
  start() {
    urls ??= Promise.all([pull("room"), pull("mascot")]).then(([room, mascot]) => ({ room, mascot }));
    return urls;
  },
  /** 0 to 1: the share of the two files that has arrived. */
  progress: () => Math.min(1, (got.room + got.mascot) / (total.room + total.mascot)),
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};
