"use client";

// Box 42: the baked booth, its camera rig, the ticket, and the toys that answer the pointer.
// The site opens docked on the terminal's screen (the gate: components/Gate.tsx) while this loads behind it; the
// first camera move is the pull back out of the screen.
// The room is modelled and lit in Blender (blender/room.py); every surface here is unlit and wears the bake,
// so what you see is the Cycles render, live. Only the ticket, the mascot and a few glows are lit in the browser.

import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import meta from "@/public/room/room.json";
import { easeInOutCubic, easeInQuad, easeOutBack, easeOutCubic, clamp01 } from "@/lib/ease";
import { sfx } from "@/lib/sfx";
import { BW_LOCKUP } from "@/lib/binance-wallet";
import { boot } from "@/lib/boot";
import { CREATOR } from "@/lib/creator";
import type { Copy } from "@/lib/i18n";
import { TOKENS, type Live } from "@/lib/live";
import { liveMaterial, makeBlitz, makeRig } from "./RoomLive";

export type Phase = "gate" | "opening" | "hub" | "printing" | "ready" | "inserting" | "docking" | "story" | "undocking" | "ejected" | "returning";

export type RoomHandle = {
  tapKey(): void;
  /** the booth says hello to someone who has just come in: the coins hop on their rack, the mascot waves */
  hello(): void;
};

type Props = {
  phase: Phase;
  ticket: { name: string; address: string } | null;
  /** the words printed on the ticket, in the visitor's language */
  ticketCopy: Copy["ticket"];
  /** the writing on the sticky note (public/art/note*.png), in the visitor's language */
  noteArt: string;
  passImages: string[];
  /** the visitor's Blitz wins, for the counter on the race board; null while no ticket is out */
  blitzWins: number | null;
  /** 42's last race and this week's Empower, for the race board and the mining rig (null until the feed answers) */
  live: Live | null;
  /** the words on the chip that names those two */
  roomCopy: Copy["room"];
  onTicketClick(): void;
  onPhaseDone(p: Phase): void;
  /** the model is in and dressed */
  onDressed(): void;
  /** the room has drawn its first frames: it can be shown */
  onReady(): void;
  hotspotRef: RefObject<HTMLButtonElement | null>;
  /** the chip that names the maker, shown at the terminal's maker's plate while the pointer is on it */
  makerRef: RefObject<HTMLAnchorElement | null>;
  /** the chip that names the race board or the mining rig, and says what it is showing, while the pointer is on it */
  tagRef: RefObject<HTMLDivElement | null>;
  screenRef: RefObject<HTMLDivElement | null>;
  api: RefObject<RoomHandle | null>;
};

const V3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const rad = THREE.MathUtils.degToRad;
const SCREEN = meta.screen;
const HUB_LOOK = V3(meta.cams.hub.look).setY(0.5);
const HUB_DIR = V3(meta.cams.hub.pos).sub(HUB_LOOK);
const HUB_D = HUB_DIR.length();
HUB_DIR.normalize();

type Pose = { pos: THREE.Vector3; look: THREE.Vector3; fov: number };

/** The hub frame: a 50 mm product shot on wide screens; on a phone, the printer, the terminal and its slot. */
function hubPose(a: number): Pose {
  if (a >= 1) {
    const half = Math.max(2.2 / 2, 3.35 / 2 / a);
    let fov = 2 * Math.atan(half / HUB_D);
    let d = HUB_D;
    if (fov > rad(30)) {
      fov = rad(30);
      d = half / Math.tan(fov / 2);
    }
    return { pos: HUB_LOOK.clone().addScaledVector(HUB_DIR, d), look: HUB_LOOK.clone(), fov };
  }
  // a phone frames the printer, the Binance things and the terminal: 1.58 m of desk, from the printer's far end to the tumbler's handle
  const look = new THREE.Vector3(-0.12, 0.46, -0.1);
  const fov = rad(30);
  const d = 1.58 / 2 / a / Math.tan(fov / 2);
  return { pos: look.clone().addScaledVector(new THREE.Vector3(0.05, 0.03, 1).normalize(), d), look, fov };
}

/** Square on the screen, close enough that the glass carries the story. */
function dockPose(a: number, fov: number): Pose {
  const c = V3(SCREEN.center);
  const half = a >= 1 ? Math.max(SCREEN.h / 0.8 / 2, SCREEN.w / 0.66 / 2 / a) : SCREEN.w / 0.94 / 2 / a;
  const d = half / Math.tan(fov / 2);
  return { pos: c.clone().add(new THREE.Vector3(0, 0, d)), look: c, fov };
}

/** A face from app/layout.tsx by its CSS variable: next/font gives each family a name of its own. */
const family = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || "sans-serif";

function ticketCanvas(name: string, address: string, copy: Copy["ticket"]) {
  // Chinese falls through the Latin faces to the display face in --font-zh
  const cond = `${family("--font-cond")}, ${family("--font-zh")}, 'Arial Narrow', sans-serif`;
  const mono = `${family("--font-mono")}, ${family("--font-zh")}, ui-monospace, monospace`;
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 570;
  const g = c.getContext("2d")!;
  const ink = "#3a2247";
  g.clearRect(0, 0, c.width, c.height);
  g.strokeStyle = ink;
  g.fillStyle = ink;
  // stub line
  g.setLineDash([14, 14]);
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(905, 40);
  g.lineTo(905, 530);
  g.stroke();
  g.setLineDash([]);
  g.textBaseline = "alphabetic";
  g.font = `800 44px ${cond}`;
  g.fillText("42 WRAPPED", 96, 112);
  // the partner, as on an event ticket: Binance Wallet's lockup in the ticket's ink, its letters on the title's baseline
  const lk = 48 / BW_LOCKUP.h;
  for (const part of BW_LOCKUP.parts) {
    g.save();
    g.translate(862 - BW_LOCKUP.w * lk + part.x * lk, 77 + part.y * lk);
    g.scale(lk * part.scale, lk * part.scale);
    for (const d of part.d) g.fill(new Path2D(d));
    g.restore();
  }
  g.font = `600 30px ${mono}`;
  g.globalAlpha = 0.7;
  g.fillText(copy.season(2026), 96, 160);
  g.globalAlpha = 1;
  const who = (name || `${address.slice(0, 6)}…${address.slice(-4)}`).toUpperCase();
  let size = 150;
  do {
    g.font = `800 italic ${size}px ${cond}`;
    size -= 6;
  } while (g.measureText(who).width > 770 && size > 40);
  g.fillText(who, 92, 345);
  g.font = `500 30px ${mono}`;
  g.globalAlpha = 0.75;
  g.fillText(`${address.slice(0, 10)}…${address.slice(-8)}`, 96, 410);
  g.globalAlpha = 1;
  // barcode from the address
  let x = 96;
  for (let i = 2; i < address.length && x < 840; i++) {
    const w = 3 + (parseInt(address[i], 16) % 4) * 3;
    g.fillRect(x, 450, w, 62);
    x += w + 5 + (parseInt(address[i], 16) % 3) * 2;
  }
  // stub
  g.save();
  g.translate(1010, 285);
  g.rotate(-Math.PI / 2);
  g.textAlign = "center";
  g.font = `800 62px ${cond}`;
  g.fillText(copy.box, 0, 0);
  g.font = `600 28px ${mono}`;
  g.globalAlpha = 0.7;
  g.fillText(copy.line, 0, 52);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  return t;
}

/** The lettering on the terminal's maker's plate (12 x 2.6 cm, blank in the bake): the booth's cream, as if filled into an engraving. */
function makerLettering(c: HTMLCanvasElement) {
  const g = c.getContext("2d")!;
  const label = "BUILT BY";
  const gap = 34;
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = "#ffe1a1";
  g.textBaseline = "alphabetic";
  const small = `600 64px ${family("--font-mono")}, ui-monospace, monospace`;
  const big = `800 italic 150px ${family("--font-cond")}, 'Arial Narrow', sans-serif`;
  g.font = small;
  g.letterSpacing = "9px";
  const w0 = g.measureText(label).width;
  g.font = big;
  g.letterSpacing = "2px";
  const w1 = g.measureText(CREATOR.handle).width;
  // inside the plate's round ends
  const k = Math.min(1, (c.width - 150) / (w0 + gap + w1));
  g.translate(c.width / 2, c.height / 2);
  g.scale(k, k);
  const x = -(w0 + gap + w1) / 2;
  g.font = small;
  g.letterSpacing = "9px";
  g.globalAlpha = 0.8;
  g.fillText(label, x, 44);
  g.font = big;
  g.letterSpacing = "2px";
  g.globalAlpha = 0.96;
  g.fillText(CREATOR.handle, x + w0 + gap, 50);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
}

function glowTexture(inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.35, outer);
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

type Toy = { node: THREE.Object3D; kind: "wobble" | "hop" | "swing" | "bounce" | "flap"; x: number; v: number; hover: boolean; next: number; base: THREE.Vector3; baseQ: THREE.Quaternion; amp: number; once: boolean };
const AGENT_NAME = { codex: "Codex", claude: "Claude", grok: "Grok" };

// The room's meshes are Draco-packed. Their decoder is asked for as soon as this file runs, beside the room's
// download; left to the room's loader, it is only fetched once the whole room has arrived.
// (This is three's own decoder loader, handed to drei's GLTF loader from three-stdlib, which types its twin: hence
// the cast below. The two are one interface.)
const draco = new DRACOLoader().setDecoderPath("/draco/");
if (typeof window !== "undefined") draco.preload();

function Scene({ phase, ticket, ticketCopy, noteArt, passImages, blitzWins, live, roomCopy, onTicketClick, onPhaseDone, onDressed, onReady, hotspotRef, makerRef, tagRef, screenRef, api, files }: Props & { files: Files }) {
  const { scene: glb } = useGLTF(files.room, false, true, (loader) => loader.setDRACOLoader(draco as never));
  const { camera, size, gl, scene } = useThree();
  const cam = camera as THREE.PerspectiveCamera;

  const S = useRef({
    phase: "gate" as Phase,
    t0: 0,
    dock: 1, // 0 hub .. 1 docked (the site opens docked, on the gate)
    frames: 0, // drawn since the model was dressed
    live: false, // onReady has been called
    mascot: null as { wave(): void } | null,
    done: "" as string,
    printed: 0,
    fromSlot: false, // a returning ticket starts in the slot (true) or in the printer's mouth
    cards: [0, 1, 2].map((i) => `/art/pass-${i}.jpg`),
    note: "/art/note.png",
    rang: { name: "", t: 0 }, // the prop that last sounded, and when
    maker: 0, // the maker's chip stays up until then
    tag: { on: "" as "" | "blitz" | "rig", until: 0, text: "", w: 0 }, // the chip on the race board or the mining rig
    copy: roomCopy,
    touch: false, // the last press was a finger
    lamp: 0,
    keys: [] as { node: THREE.Object3D; y0: number; x: number; v: number }[],
    toys: new Map<string, Toy>(),
    hoverName: "",
  }).current;

  // ---- dress the model once
  const parts = useMemo(() => {
    const baked = new Map<string, THREE.MeshBasicMaterial>();
    const lowMem = typeof navigator !== "undefined" && (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || Math.min(window.innerWidth, window.innerHeight) < 700);
    const byName: Record<string, THREE.Object3D> = {};
    const loader = new THREE.TextureLoader();
    const tex = (url: string) => {
      const t = loader.load(url);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.flipY = false; // glTF UVs run top-down
      return t;
    };
    const binance = {
      // (less specular than a stock plastic, or the room's reflection greys the black)
      k: new THREE.MeshPhysicalMaterial({ color: "#0b0e11", roughness: 0.4, metalness: 0, specularIntensity: 0.4 }),
      f: new THREE.MeshPhysicalMaterial({ color: "#0d0e12", roughness: 0.95, metalness: 0, specularIntensity: 0.15 }),
      // a shade under #F0B90B: the booth's light lifts it back to the brand yellow on a lit face
      y: new THREE.MeshPhysicalMaterial({ color: "#cc9f08", roughness: 0.45, metalness: 0, specularIntensity: 0.4 }),
      w: new THREE.MeshPhysicalMaterial({ color: "#d9d2ea", roughness: 0.35, metalness: 0, specularIntensity: 0.5 }),
    };
    glb.traverse((o) => {
      byName[o.name] = o;
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      const n = o.name;
      if (src.name.startsWith("BAKED_")) {
        // the exporter splits an atlas into two materials when some meshes carry the bake in their second UV set
        const key = `${src.name}:${src.map?.channel ?? 0}`;
        let b = baked.get(key);
        if (!b) {
          let map = src.map!;
          // the four atlases are about 320 MB of GPU memory with mipmaps: phones get them at 2048
          const img = map.image as ImageBitmap | HTMLImageElement | undefined;
          if (lowMem && img && img.width > 2048) {
            const cv = document.createElement("canvas");
            cv.width = cv.height = 2048;
            cv.getContext("2d")!.drawImage(img, 0, 0, 2048, 2048);
            const t = new THREE.CanvasTexture(cv);
            t.flipY = false;
            t.colorSpace = THREE.SRGBColorSpace;
            t.channel = map.channel;
            map.dispose();
            map = t;
          }
          map.anisotropy = lowMem ? 4 : 8;
          b = new THREE.MeshBasicMaterial({ map, toneMapped: false });
          baked.set(key, b);
        }
        m.material = b;
      } else if (n === "D_ticket") {
        m.material = new THREE.MeshStandardMaterial({ color: "#ffd27a", roughness: 0.55, metalness: 0.05 });
      } else if (n === "D_ticket_print") {
        m.material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
      } else if (n === "D_neon") {
        m.material = new THREE.MeshBasicMaterial({ color: "#fbe6ff", toneMapped: false });
      } else if (n === "D_garland_line") {
        m.material = new THREE.MeshBasicMaterial({ color: "#2b1f36", toneMapped: false });
      } else if (n === "D_lamp_bulb") {
        m.material = new THREE.MeshBasicMaterial({ color: "#d8cfe6", toneMapped: false });
      } else if (n.endsWith("_slab")) {
        m.material = new THREE.MeshStandardMaterial({ color: "#f1e9ff", transparent: true, opacity: 0.26, roughness: 0.06, metalness: 0, depthWrite: false, envMapIntensity: 1.4 });
        m.renderOrder = 2;
      } else if (n.startsWith("D_standee_") && n.endsWith("_art")) {
        const who = n.split("_")[2];
        m.material = new THREE.MeshBasicMaterial({ map: tex(`/art/standee-${who}.webp`), transparent: true, alphaTest: 0.5, toneMapped: false, side: THREE.DoubleSide });
        (m.material as THREE.MeshBasicMaterial).alphaToCoverage = true;
      } else if (n.startsWith("D_card_")) {
        const i = Number(n.split("_")[2]);
        m.material = new THREE.MeshBasicMaterial({ map: tex(`/art/pass-${i}.jpg`), toneMapped: false });
      } else if (n.startsWith("D_blitz_") || n.startsWith("D_rig_")) {
        // the race board's coins, lamps and counter, the mining rig's lights and passes: components/RoomLive.ts
        m.material = liveMaterial(n, tex);
      } else if (n.startsWith("D_bn_")) {
        // Binance's things (the Wallet block, the tumbler, the cap) are lit live, like the mascot: the bake's orange
        // sun turns brand yellow to tan. The last letter of a part's name names its material.
        m.material = binance[n.slice(-1) as keyof typeof binance] ?? binance.k;
      } else if (n === "D_note_text") {
        // the writing on the sticky note: ink on a clear sheet over the baked paper
        m.material = new THREE.MeshBasicMaterial({ map: tex("/art/note.png"), transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      } else if (n.startsWith("D_coin_")) {
        const who = n.split("_")[2];
        // (the PNG, not the gate's SVG: Safari draws an SVG into a texture at the size the page last showed it,
        // so the mark came out thumbnail-sized in a corner and the coin looked blank)
        m.material = new THREE.MeshBasicMaterial({ map: tex(`/art/coin-${who}.png`), transparent: true, toneMapped: false, depthWrite: false });
      }
    });
    // The maker's plate on the terminal's chin: its lettering on a clear sheet over the baked plate (drawn below, once
    // the faces are in), and a pad around it for the pointer, since the plate is 12 cm wide.
    const plate = byName["S_plate"];
    if (plate && !plate.getObjectByName("D_maker")) {
      const cv = document.createElement("canvas");
      cv.width = 1200;
      cv.height = 260;
      const map = new THREE.CanvasTexture(cv);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const text = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.026), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      text.name = "D_maker";
      text.position.z = 0.0033; // the plate's face is at 0.003
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.058), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      pad.name = "X_maker";
      pad.position.z = 0.004;
      plate.add(text, pad);
    }
    for (const n of ["D_maker", "X_maker"]) {
      const o = plate?.getObjectByName(n);
      if (o) byName[n] = o;
    }
    return byName;
  }, [glb]);

  // ---- the maker's plate: a canvas does not wait for a face, so it is lettered again once the faces are in
  useEffect(() => {
    const m = parts["D_maker"] as THREE.Mesh | undefined;
    if (!m) return;
    const map = (m.material as THREE.MeshBasicMaterial).map as THREE.CanvasTexture;
    const draw = () => {
      makerLettering(map.image as HTMLCanvasElement);
      map.needsUpdate = true;
    };
    draw();
    Promise.all([document.fonts?.ready, document.fonts?.load(`800 italic 40px ${family("--font-cond")}`, CREATOR.handle), document.fonts?.load(`600 40px ${family("--font-mono")}`, "BUILT BY")])
      .then(draw)
      .catch(() => {});
  }, [parts]);

  // ---- the two live props: the Blitz race board and the Agentic Mining rig
  const props = useMemo(() => ({ blitz: makeBlitz(parts, () => family("--font-mono")), rig: makeRig(parts) }), [parts]);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __wrappedLive?: typeof props }).__wrappedLive = props;
  }, [props]);
  useEffect(() => {
    S.copy = roomCopy;
    S.tag.text = ""; // written again, in this language
  }, [roomCopy, S]);
  useEffect(() => {
    const now = performance.now() / 1000;
    props.blitz?.setRace(live?.race ?? null);
    props.rig?.setEmpowered(live?.empowered ?? null, now);
  }, [live, props]);
  useEffect(() => {
    props.blitz?.setWins(blitzWins, performance.now() / 1000);
  }, [blitzWins, props]);

  // ---- toys: every M_ root answers the pointer with a small, physical move (the bake forbids big turns)
  useEffect(() => {
    const kinds: [RegExp, Toy["kind"], number][] = [
      // (the board and the rig shiver once when the pointer arrives; what they do next is theirs: RoomLive.ts)
      [/^M_blitz$/, "bounce", 0.014],
      [/^M_rig$/, "bounce", 0.03],
      [/^M_rig_/, "hop", 0.026],
      [/^M_standee_/, "wobble", 0.16],
      [/^M_coin_/, "hop", 0.05],
      [/^M_trophy/, "wobble", 0.12],
      [/^M_card_/, "swing", 0.22],
      [/^M_radio/, "bounce", 0.035],
      [/^M_partner/, "hop", 0.04],
      [/^M_cap/, "hop", 0.03],
      [/^M_tumbler/, "wobble", 0.09],
      [/^M_note/, "flap", 2.8],
      [/^M_antenna/, "wobble", 0.3],
    ];
    S.toys.clear();
    S.keys = [];
    glb.traverse((o) => {
      for (const [re, kind, amp] of kinds)
        if (re.test(o.name)) S.toys.set(o.name, { node: o, kind, x: 0, v: 0, hover: false, next: 0, base: o.position.clone(), baseQ: o.quaternion.clone(), amp, once: o.name === "M_blitz" || o.name === "M_rig" });
      if (/^K_/.test(o.name)) S.keys.push({ node: o, y0: o.position.y, x: 0, v: 0 });
    });
    onDressed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glb]);

  useEffect(() => {
    api.current = {
      tapKey() {
        const k = S.keys[Math.floor(Math.random() * S.keys.length)];
        if (k) k.v = -0.16;
      },
      hello() {
        ["M_coin_btc", "M_coin_eth", "M_coin_sol"].forEach((name, i) =>
          setTimeout(() => {
            const toy = S.toys.get(name);
            if (!toy) return;
            toy.v += 4;
            sfx.toy(name);
          }, 120 + i * 150),
        );
        setTimeout(() => S.mascot?.wave(), 250);
      },
    };
    return () => {
      api.current = null;
    };
  }, [api, S]);

  // ---- lighting for the few lit things (ticket, acrylic, mascot): the bake's sun and sky, restated
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    return () => {
      scene.environment = null;
      env.dispose();
      pm.dispose();
    };
  }, [gl, scene]);

  // ---- the track outside: 42's brand loop, playing in the window
  const backdrop = useMemo(() => {
    const still = new THREE.TextureLoader().load("/art/track-still.jpg");
    still.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: still, toneMapped: false });
    mat.color.setRGB(0.86, 0.86, 0.86);
    return mat;
  }, []);
  useEffect(() => {
    const v = document.createElement("video");
    v.src = "/art/track.mp4";
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = "auto";
    const swap = () => {
      const t = new THREE.VideoTexture(v);
      t.colorSpace = THREE.SRGBColorSpace;
      backdrop.map = t;
      backdrop.needsUpdate = true;
    };
    if (process.env.NODE_ENV !== "production") (window as unknown as { __wrappedFilm?: HTMLVideoElement }).__wrappedFilm = v;
    v.addEventListener("playing", swap, { once: true });
    v.play().catch(() => {});
    return () => {
      v.pause();
      v.removeAttribute("src");
      v.load();
    };
  }, [backdrop]);

  // ---- ticket print + the wall cards follow the wallet
  useEffect(() => {
    const print = parts["D_ticket_print"] as THREE.Mesh | undefined;
    if (!print) return;
    const mat = print.material as THREE.MeshBasicMaterial;
    if (!ticket) return;
    const draw = () => {
      mat.map?.dispose();
      mat.map = ticketCanvas(ticket.name, ticket.address, ticketCopy);
      mat.opacity = 1;
      mat.needsUpdate = true;
    };
    draw();
    // a canvas does not wait for a face: draw again once the faces these words need are in
    const words = `${ticketCopy.box}${ticketCopy.line}${ticketCopy.season(2026)}`;
    Promise.all([document.fonts?.ready, document.fonts?.load(`800 40px ${family("--font-zh")}`, words)])
      .then(draw)
      .catch(() => {});
  }, [ticket, ticketCopy, parts]);
  useEffect(() => {
    for (let i = 0; i < 3; i++) {
      // no wallet, or a wallet without passes: the booth's own three
      const url = passImages[i] ?? `/art/pass-${i}.jpg`;
      const m = parts[`D_card_${i}_art`] as THREE.Mesh | undefined;
      if (!m || S.cards[i] === url) continue;
      S.cards[i] = url;
      new THREE.TextureLoader().load(url, (t) => {
        if (S.cards[i] !== url) return t.dispose();
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        t.flipY = false;
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.map?.dispose();
        mat.map = t;
        mat.needsUpdate = true;
        const toy = S.toys.get(`M_card_${i}`);
        if (toy) toy.v += 2.2;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passImages, parts]);

  // ---- the sticky note's writing follows the language
  useEffect(() => {
    const m = parts["D_note_text"] as THREE.Mesh | undefined;
    if (!m || S.note === noteArt) return;
    S.note = noteArt;
    new THREE.TextureLoader().load(noteArt, (t) => {
      if (S.note !== noteArt) return t.dispose();
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.flipY = false;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.map = t;
      mat.needsUpdate = true;
      const toy = S.toys.get("M_note");
      if (toy) toy.v += 3;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteArt, parts]);

  // ---- ticket poses (three.js space; the GLB holds the printer rest pose)
  const T = useMemo(() => {
    const node = parts["D_ticket"];
    const rest = node.position.clone();
    const restQ = node.quaternion.clone();
    const h = meta.ticket.h;
    const s = V3(meta.slot.center);
    const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    return {
      node,
      rest,
      restQ,
      hidden: rest.clone().addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(restQ), 0.128),
      out: new THREE.Vector3(s.x, s.y, s.z + h / 2 - 0.034),
      inside: new THREE.Vector3(s.x, s.y, s.z - h / 2 - 0.014),
      flatQ,
    };
  }, [parts]);

  useEffect(() => {
    S.phase = phase;
    S.t0 = performance.now() / 1000;
    S.done = "";
    if (phase === "printing") S.printed = 0;
    if (phase === "returning") {
      S.fromSlot = S.printed < 0;
      S.printed = 1;
    }
    if (phase === "opening") {
      // the visitor is on the way in: the race board and the mining rig start as the camera settles
      props.blitz?.arrive(S.t0);
      props.rig?.arrive(S.t0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, S]);

  const lampGlow = useMemo(() => glowTexture("rgba(255,244,214,1)", "rgba(255,214,150,0.55)"), []);
  const neonGlow = useMemo(() => glowTexture("rgba(226,120,255,0.55)", "rgba(190,90,255,0.22)"), []);
  const lampSprite = useRef<THREE.Sprite>(null);
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), look: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3() }), []);
  const lamp = useMemo(() => {
    const head = parts["M_lamp_head"];
    return { head, baseQ: head.quaternion.clone(), bulb: parts["D_lamp_bulb"] as THREE.Mesh };
  }, [parts]);

  const poses = useRef<{ a: number; hub: Pose | null; dock: Pose | null }>({ a: 0, hub: null, dock: null });

  const done = (p: Phase) => {
    if (S.done === p) return;
    S.done = p;
    onPhaseDone(p);
  };

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const now = performance.now() / 1000;
    const t = now - S.t0;
    const aspect = size.width / size.height;

    // the room is ready to be shown once it has drawn a few frames with the mascot in (or without him, if he is late)
    if (!S.live && ++S.frames > (S.mascot ? 3 : 240)) {
      S.live = true;
      onReady();
    }

    // ---------------- ticket
    const tk = T.node;
    if (S.phase === "hub" || S.phase === "gate" || S.phase === "opening") {
      tk.position.copy(T.hidden);
      tk.quaternion.copy(T.restQ);
    } else if (S.phase === "printing") {
      // the printer feeds in short strokes and waits near the top for the data
      const target = 0.78 * easeOutCubic(clamp01(t / 1.5));
      S.printed += (target - S.printed) * Math.min(1, dt * 9);
      const step = Math.round(S.printed * 14) / 14;
      tk.position.lerpVectors(T.hidden, T.rest, step);
      tk.quaternion.copy(T.restQ);
    } else if (S.phase === "ready") {
      S.printed += (1 - S.printed) * Math.min(1, dt * 7);
      tk.position.lerpVectors(T.hidden, T.rest, S.printed);
      tk.position.y += Math.sin(now * 2.2) * 0.0035 * S.printed;
      tk.quaternion.copy(T.restQ);
    } else if (S.phase === "inserting") {
      const fromSlot = S.printed < 0; // re-entering from the slot
      if (fromSlot) {
        const k = easeInQuad(clamp01(t / 0.34));
        tk.position.lerpVectors(T.out, T.inside, k);
        tk.quaternion.copy(T.flatQ);
        if (t > 0.42) done("inserting");
      } else {
        const fly = clamp01(t / 0.62);
        const push = clamp01((t - 0.72) / 0.34);
        const k = easeInOutCubic(fly);
        tk.position.lerpVectors(T.rest, T.out, k);
        tk.position.y += Math.sin(Math.PI * k) * 0.17;
        tk.quaternion.slerpQuaternions(T.restQ, T.flatQ, easeInOutCubic(clamp01(fly * 1.15)));
        if (push > 0) tk.position.lerpVectors(T.out, T.inside, easeInQuad(push));
        if (t > 1.12) done("inserting");
      }
    } else if (S.phase === "docking" || S.phase === "story") {
      tk.position.copy(T.inside);
      tk.quaternion.copy(T.flatQ);
    } else if (S.phase === "undocking") {
      const k = easeOutBack(clamp01((t - 0.95) / 0.5));
      tk.position.lerpVectors(T.inside, T.out, clamp01(k));
      tk.position.z += Math.max(0, k - 1) * 0.02;
      tk.quaternion.copy(T.flatQ);
      S.printed = -1;
    } else if (S.phase === "ejected") {
      tk.position.copy(T.out);
      tk.position.z += Math.sin(now * 2.2) * 0.003;
      tk.quaternion.copy(T.flatQ);
    } else if (S.phase === "returning") {
      // back to the printer, the print in reverse: clear of the slot, across the desk, then down into the mouth in strokes
      const flight = S.fromSlot ? 0.94 : 0;
      if (t < flight) {
        const k = easeInOutCubic(clamp01((t - 0.16) / 0.78));
        tmp.a.copy(T.out);
        tmp.a.z += 0.05 * easeOutCubic(clamp01(t / 0.24));
        tk.position.lerpVectors(tmp.a, T.rest, k);
        tk.position.y += Math.sin(Math.PI * k) * 0.17;
        tk.quaternion.slerpQuaternions(T.flatQ, T.restQ, easeInOutCubic(clamp01(k * 1.15)));
      } else {
        const step = Math.round((1 - clamp01((t - flight - 0.1) / 0.72)) * 8) / 8;
        if (step !== S.printed) {
          S.printed = step;
          sfx.printStroke();
        }
        tk.position.lerpVectors(T.hidden, T.rest, step);
        tk.quaternion.copy(T.restQ);
        if (t > flight + 0.9) done("returning");
      }
    }

    // ---------------- camera: one eased move between the hub frame and the screen
    if (S.phase === "docking") {
      S.dock = easeInOutCubic(clamp01(t / 1.1));
      if (t > 1.12) done("docking");
    } else if (S.phase === "undocking") {
      S.dock = 1 - easeInOutCubic(clamp01((t - 0.12) / 0.9));
      if (t > 1.5) done("undocking");
    } else if (S.phase === "opening") {
      // out of the gate: the same way back as from the story, a little slower, since this is the first look at the room
      S.dock = 1 - easeInOutCubic(clamp01((t - 0.1) / 1.25));
      if (t > 1.4) done("opening");
    } else if (S.phase === "story" || S.phase === "gate") S.dock = 1;
    else S.dock = 0;
    if (poses.current.a !== aspect) {
      const hub = hubPose(aspect);
      poses.current = { a: aspect, hub, dock: dockPose(aspect, hub.fov) };
    }
    const { hub, dock } = poses.current as { hub: Pose; dock: Pose };
    cam.position.lerpVectors(hub.pos, dock.pos, S.dock);
    // the aim leads the travel: the camera finds the screen first, then closes in
    tmp.look.lerpVectors(hub.look, dock.look, 1 - Math.pow(1 - S.dock, 1.7));
    cam.fov = THREE.MathUtils.radToDeg(hub.fov);
    cam.lookAt(tmp.look);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    // ---------------- toys
    for (const toy of S.toys.values()) {
      if (toy.hover && now > toy.next) {
        toy.v += toy.kind === "hop" ? 2.6 : 3.2;
        toy.next = toy.once ? Infinity : now + (toy.kind === "bounce" ? 0.42 : 0.9);
      }
      const w = toy.kind === "swing" ? 9 : toy.kind === "bounce" ? 22 : 15;
      const z = toy.kind === "swing" ? 0.12 : 0.22;
      toy.v += (-w * w * toy.x - 2 * z * w * toy.v) * dt;
      toy.x += toy.v * dt;
      const n = toy.node;
      if (toy.kind === "wobble") {
        tmp.q.setFromAxisAngle(tmp.v.set(0, 0, 1), toy.x * toy.amp);
        n.quaternion.copy(toy.baseQ).multiply(tmp.q);
      } else if (toy.kind === "swing") {
        // a card hangs from its pin: turn about the pin, 0.14 above its centre
        tmp.q.setFromAxisAngle(tmp.v.set(0, 0, 1), toy.x * toy.amp);
        n.quaternion.copy(toy.baseQ).multiply(tmp.q);
        tmp.a.set(0, 0.14, 0).applyQuaternion(toy.baseQ);
        tmp.b.set(0, 0.14, 0).applyQuaternion(n.quaternion);
        n.position.copy(toy.base).add(tmp.a).sub(tmp.b);
      } else if (toy.kind === "flap") {
        // the sticky note lifts on its glued strip (the root sits on that edge) and falls back
        tmp.q.setFromAxisAngle(tmp.v.set(1, 0, 0), -Math.abs(toy.x) * toy.amp);
        n.quaternion.copy(toy.baseQ).multiply(tmp.q);
      } else if (toy.kind === "hop") {
        n.position.copy(toy.base);
        n.position.y += Math.abs(toy.x) * toy.amp;
        tmp.q.setFromAxisAngle(tmp.v.set(0, 0, 1), toy.x * 0.12);
        n.quaternion.copy(toy.baseQ).multiply(tmp.q);
      } else {
        n.scale.set(1 - toy.x * toy.amp * 0.5, 1 + toy.x * toy.amp, 1 - toy.x * toy.amp * 0.5);
      }
    }
    for (const k of S.keys) {
      k.v += (-900 * k.x - 30 * k.v) * dt;
      k.x += k.v * dt;
      k.node.position.y = k.y0 + Math.min(0, k.x);
    }
    // the race board runs its race and the mining rig its lights, from the moment the visitor comes in (the board's
    // far end is in the frame beside the docked screen, so it keeps running through the story)
    if (S.phase !== "gate") {
      props.blitz?.update(now, dt);
      props.rig?.update(now);
    }
    // lamp: turns its head to you and switches on
    const lampOn = S.hoverName === "M_lamp_head" ? 1 : 0;
    S.lamp += (lampOn - S.lamp) * Math.min(1, dt * 7);
    lamp.head.getWorldPosition(tmp.a);
    tmp.m.lookAt(tmp.a, cam.position, tmp.v.set(0, 1, 0)); // -Z toward the camera
    tmp.q.setFromRotationMatrix(tmp.m).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
    lamp.head.quaternion.slerpQuaternions(lamp.baseQ, tmp.q, easeInOutCubic(S.lamp) * 0.92);
    (lamp.bulb.material as THREE.MeshBasicMaterial).color.setRGB(0.69 + 0.31 * S.lamp, 0.63 + 0.33 * S.lamp, 0.79 + 0.05 * S.lamp);
    if (lampSprite.current) {
      lamp.bulb.getWorldPosition(lampSprite.current.position);
      lampSprite.current.material.opacity = S.lamp * 0.95;
      lampSprite.current.scale.setScalar(0.2 + S.lamp * 0.42);
    }

    // ---------------- DOM anchors
    const hs = hotspotRef.current;
    if (hs) {
      const show = S.phase === "ready" ? S.printed > 0.97 : S.phase === "ejected";
      tk.getWorldPosition(tmp.v);
      if (S.phase === "ejected") tmp.v.z += 0.02;
      tmp.v.project(cam);
      hs.style.transform = `translate(${((tmp.v.x + 1) / 2) * size.width}px, ${((1 - tmp.v.y) / 2) * size.height}px)`;
      hs.dataset.on = show ? "1" : "0";
    }
    const mk = makerRef.current;
    if (mk && parts["S_plate"]) {
      // on the plate, and for a moment after: long enough to reach the chip, which is the link
      if (S.hoverName === "X_maker") S.maker = Math.max(S.maker, now + 0.45);
      const idle = S.phase === "hub" || S.phase === "printing" || S.phase === "ready" || S.phase === "ejected" || S.phase === "returning";
      const show = idle && now < S.maker;
      if (show) {
        parts["S_plate"].getWorldPosition(tmp.v);
        tmp.v.y += 0.015;
        tmp.v.project(cam);
        mk.style.transform = `translate(${((tmp.v.x + 1) / 2) * size.width}px, ${((1 - tmp.v.y) / 2) * size.height}px)`;
      }
      mk.dataset.on = show ? "1" : "0";
    }
    const tg = tagRef.current;
    if (tg) {
      const over = S.hoverName === "M_blitz" ? "blitz" : S.hoverName.startsWith("M_rig") ? "rig" : "";
      if (over && !S.touch) {
        S.tag.on = over;
        S.tag.until = now + 0.25;
      }
      const idle = S.phase === "hub" || S.phase === "printing" || S.phase === "ready" || S.phase === "ejected" || S.phase === "returning";
      const show = idle && S.tag.on !== "" && now < S.tag.until;
      if (show) {
        // its name, and what it is showing: the token that won the race on the board, the agent with the most Points empowered
        const won = props.blitz?.winner() ?? -1;
        const lead = props.rig?.lead();
        const said = S.tag.on === "blitz" ? (won < 0 ? "" : S.copy.blitzWon(TOKENS[won])) : lead ? S.copy.miningLead(AGENT_NAME[lead]) : "";
        const text = `${S.tag.on}|${said}`;
        const chip = tg.firstElementChild as HTMLElement;
        if (text !== S.tag.text) {
          S.tag.text = text;
          chip.children[0].textContent = S.tag.on === "blitz" ? S.copy.blitz : S.copy.mining;
          chip.children[1].textContent = said;
          S.tag.w = chip.offsetWidth;
        }
        parts[S.tag.on === "blitz" ? "M_blitz" : "M_rig"].getWorldPosition(tmp.v);
        tmp.v.y += S.tag.on === "blitz" ? 0.325 : 0.185;
        tmp.v.project(cam);
        // above the prop, and kept inside the window: on a phone the board stands near the left edge
        const half = S.tag.w / 2 + 8;
        const x = Math.min(Math.max(((tmp.v.x + 1) / 2) * size.width, half), Math.max(half, size.width - half));
        tg.style.transform = `translate(${x}px, ${((1 - tmp.v.y) / 2) * size.height}px)`;
      }
      tg.dataset.on = show ? "1" : "0";
    }
    const sc = screenRef.current;
    if (sc) {
      const c = SCREEN.center;
      tmp.a.set(c[0] - SCREEN.w / 2, c[1] + SCREEN.h / 2, c[2]).project(cam);
      tmp.b.set(c[0] + SCREEN.w / 2, c[1] - SCREEN.h / 2, c[2]).project(cam);
      const x0 = ((tmp.a.x + 1) / 2) * size.width;
      const y0 = ((1 - tmp.a.y) / 2) * size.height;
      const x1 = ((tmp.b.x + 1) / 2) * size.width;
      const y1 = ((1 - tmp.b.y) / 2) * size.height;
      sc.style.setProperty("--sx", `${x0}px`);
      sc.style.setProperty("--sy", `${y0}px`);
      sc.style.setProperty("--sw", `${x1 - x0}px`);
      sc.style.setProperty("--sh", `${y1 - y0}px`);
    }
  });

  // ---- pointer: find the toy under the cursor
  const pick = (o: THREE.Object3D | null) => {
    while (o) {
      if (o.name === "D_ticket" || o.name === "M_lamp_head" || o.name === "X_maker" || S.toys.has(o.name)) return o.name;
      o = o.parent;
    }
    return "";
  };
  // a prop's own sound, once per touch: a tap arrives as a hover and then a click
  const ring = (name: string) => {
    const now = performance.now();
    if (S.rang.name === name && now - S.rang.t < 350) return;
    S.rang = { name, t: now };
    sfx.toy(name);
  };
  // the race board starts a race; the mining rig charges again, and from its dock the three passes hop in turn
  const poke = (name: string) => {
    const now = performance.now() / 1000;
    if (name === "M_blitz") props.blitz?.poke(now);
    if (name.startsWith("M_rig")) props.rig?.poke(now);
    if (name === "M_rig")
      ["M_rig_codex", "M_rig_claude", "M_rig_grok"].forEach((n, i) =>
        setTimeout(() => {
          const blade = S.toys.get(n);
          if (blade) blade.v += 3;
        }, 90 + i * 110),
      );
  };
  const setHover = (name: string) => {
    if (S.hoverName === name) return;
    const old = S.toys.get(S.hoverName);
    if (old) old.hover = false;
    S.hoverName = name;
    const toy = S.toys.get(name);
    if (name === "M_lamp_head") ring(name);
    if (toy) {
      toy.hover = true;
      toy.next = 0;
      ring(name);
      if (name === "M_radio") {
        const ant = S.toys.get("M_antenna");
        if (ant) ant.v += 5;
      }
      poke(name);
    }
    const clickable = name === "D_ticket" && (S.phase === "ready" || S.phase === "ejected");
    document.body.style.cursor = clickable || (name && name !== "D_ticket") ? "pointer" : "";
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (S.phase === "story" || S.phase === "docking" || S.phase === "gate" || S.phase === "opening") return;
    setHover(pick(e.intersections[0]?.object ?? null));
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const name = pick(e.intersections[0]?.object ?? null);
    if (name === "D_ticket" && (S.phase === "ready" || S.phase === "ejected")) onTicketClick();
    if (name === "X_maker" && S.phase !== "story" && S.phase !== "docking" && S.phase !== "gate" && S.phase !== "opening") {
      // the maker's plate: a mouse goes straight to the maker; a finger gets the chip first, and the chip is the link
      if (S.touch) S.maker = performance.now() / 1000 + 3.5;
      else window.open(CREATOR.url, "_blank", "noopener,noreferrer");
    }
    const toy = S.toys.get(name);
    if (toy) {
      toy.v += toy.once ? 2.4 : 4;
      ring(name);
      poke(name);
      // a finger has no hover: its tap puts the chip up for a while
      if (S.touch && (name === "M_blitz" || name.startsWith("M_rig"))) S.tag = { ...S.tag, on: name === "M_blitz" ? "blitz" : "rig", until: performance.now() / 1000 + 3.5 };
    }
    if (name === "M_lamp_head") setHover(S.hoverName === name && (e.nativeEvent as PointerEvent).pointerType === "touch" ? "" : name);
  };

  const bd = meta.backdrop;
  const neon = meta.neon;
  return (
    <>
      <ambientLight intensity={1.15} color="#e9e0ff" />
      <directionalLight position={[-meta.sun.dir[0] * 6, -meta.sun.dir[1] * 6, -meta.sun.dir[2] * 6]} intensity={2.4} color="#ffd9b0" />
      <primitive object={glb} onPointerDown={(e: ThreeEvent<PointerEvent>) => void (S.touch = e.pointerType === "touch")} onPointerMove={onMove} onPointerOut={() => setHover("")} onClick={onClick} />
      <mesh position={[bd.center[0], bd.center[1], bd.center[2]]} material={backdrop}>
        <planeGeometry args={[bd.w, bd.h]} />
      </mesh>
      <sprite position={[neon.center[0], neon.center[1], neon.center[2] + 0.02]} scale={[1.25, 0.72, 1]}>
        <spriteMaterial map={neonGlow} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} opacity={0.3} />
      </sprite>
      <sprite ref={lampSprite} scale={0.3}>
        <spriteMaterial map={lampGlow} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} opacity={0} />
      </sprite>
      <Suspense fallback={null}>
        <Mascot url={files.mascot} handle={S} />
      </Suspense>
    </>
  );
}

const BLACK = new THREE.Color(0, 0, 0);

/** Clawby, the booth's mascot: stands on the terminal, idles, and waves when you point at him. */
function Mascot({ url, handle }: { url: string; handle: { mascot: { wave(): void } | null } }) {
  const { scene, animations } = useGLTF(url);
  const group = useRef<THREE.Group>(null);
  const { actions, mixer } = useAnimations(animations, group);
  const fit = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene);
    const h = box.max.y - box.min.y || 1;
    const s = 0.3 / h;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshPhysicalMaterial;
      // Told apart by what they do, not by name: the compressed model renames its materials.
      if (mat.emissive && !mat.emissive.equals(BLACK)) {
        // eyes and chest reactor: brand green on a dark base, so the glow does not clip to white
        mat.emissive.set("#6fff94");
        mat.emissiveIntensity = 1;
        mat.color.set("#06210f");
        mat.toneMapped = false;
      } else if (mat.transmission > 0) {
        // the eye lens: as true glass it refracts the room behind the head and the face reads as a hole;
        // a faint clear coat over the iris instead
        mat.transmission = 0;
        mat.transparent = true;
        mat.opacity = 0.18;
        mat.depthWrite = false;
      }
    });
    return { s, y: -box.min.y * s };
  }, [scene]);
  const waving = useRef(false);
  useEffect(() => {
    actions.idle?.reset().fadeIn(0.3).play();
    const back = () => {
      waving.current = false;
      actions.wave?.fadeOut(0.3);
      actions.idle?.reset().fadeIn(0.3).play();
    };
    mixer.addEventListener("finished", back);
    return () => mixer.removeEventListener("finished", back);
  }, [actions, mixer]);
  const wave = () => {
    const w = actions.wave;
    if (!w || waving.current) return;
    waving.current = true;
    sfx.toy("mascot");
    actions.idle?.fadeOut(0.2);
    w.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.2).play();
    w.clampWhenFinished = true;
  };
  useEffect(() => {
    handle.mascot = { wave };
    return () => {
      handle.mascot = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle, actions]);
  const spot = (meta as { mascot?: { pos: number[] } }).mascot?.pos ?? [meta.screen.center[0] + 0.2, 0.765, -0.2];
  return (
    <group ref={group} position={[spot[0], spot[1] + fit.y, spot[2]]} rotation={[0, -0.25, 0]} scale={fit.s} onPointerOver={wave} onClick={wave}>
      <primitive object={scene} />
    </group>
  );
}

type Files = { room: string; mascot: string };

export default function Room(props: Props) {
  // the model's bytes come from lib/boot.ts, which began fetching them before this file was even asked for
  const [files, setFiles] = useState<Files | null>(null);
  useEffect(() => {
    let on = true;
    boot.start().then((f) => on && setFiles(f));
    return () => {
      on = false;
    };
  }, []);
  return (
    <Canvas flat dpr={[1, 2]} gl={{ antialias: true, powerPreference: "high-performance" }} camera={{ fov: 23, near: 0.1, far: 60, position: [0.3, 0.68, 4.05] }} resize={{ scroll: false }} style={{ position: "fixed", inset: 0 }}>
      <color attach="background" args={["#8f7ad6"]} />
      <Suspense fallback={null}>{files ? <Scene {...props} files={files} /> : null}</Suspense>
    </Canvas>
  );
}
