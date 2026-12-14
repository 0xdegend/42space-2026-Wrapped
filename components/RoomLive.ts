// The booth's two live props, run: the Blitz race board on the window sill and the Agentic Mining rig on the
// terminal. Both are modelled in blender/room.py (build_blitz, build_rig), where everything that holds still is
// baked. The parts that move or light up are D_ parts: dressed here (liveMaterial) and driven here, a frame at a
// time, from components/Room.tsx.
//
// The board runs 42's last finished race again: the lamps count down, the three coins roll to the post, and the
// first one there is the token that won it. Until the feed answers it runs races of its own. The rig fills each
// agent's pips to its share of the Points empowered this week, and a light crosses each pass as it comes up.

import * as THREE from "three";
import meta from "@/public/room/room.json";
import { clamp01, easeInOutCubic, easeOutCubic } from "@/lib/ease";
import { sfx } from "@/lib/sfx";
import { AGENTS, type Agent, type Live } from "@/lib/live";

type Parts = Record<string, THREE.Object3D>;

const COIN: Record<string, string> = { btc: "#e8830f", eth: "#6f82e8", sol: "#2b2140" };
const LAMP = ["#fc0a52", "#ffc24a", "#5df2b6"]; // ready, set, go
const LIGHT: Record<Agent, string> = { codex: "#3f86ff", claude: "#ff4b55", grok: "#d8d0ff" }; // each from its pass art
const PIP_OFF = new THREE.Color("#3a2c4e");
const WHITE = new THREE.Color("#ffffff");
const Z = new THREE.Vector3(0, 0, 1);
const TAU = Math.PI * 2;
/** A visitor who has asked their system for less motion: nothing here moves on its own, only when they point at it. */
const calm = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** What a D_blitz_ or D_rig_ part wears. `tex` loads a picture the way the room's other overlays are loaded. */
export function liveMaterial(name: string, tex: (url: string) => THREE.Texture): THREE.Material {
  const [, prop, who, what] = name.split("_");
  if (prop === "blitz") {
    if (who === "count") {
      const cv = document.createElement("canvas");
      cv.width = 632;
      cv.height = 200;
      const map = new THREE.CanvasTexture(cv);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      map.flipY = false;
      return new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    }
    if (who.startsWith("lamp")) {
      // a lens: its own colour, dull, when off; lit from within when on
      const c = new THREE.Color(LAMP[Number(who.slice(4))]);
      return new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.14), emissive: c, emissiveIntensity: 0, roughness: 0.3, metalness: 0 });
    }
    // (a PNG, as on the coin rack: Safari cannot be trusted with an SVG in a texture)
    if (what === "mark") return new THREE.MeshBasicMaterial({ map: tex(`/art/coin-${who}.png`), transparent: true, toneMapped: false, depthWrite: false });
    // the coin's rim, lit live like the ticket: it travels, so it cannot wear a bake
    return new THREE.MeshPhysicalMaterial({ color: COIN[who] ?? "#888888", roughness: 0.34, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.12, specularIntensity: 0.5 });
  }
  if (what === "art") return new THREE.MeshBasicMaterial({ map: tex(`/art/pass-${Math.max(0, AGENTS.indexOf(who as Agent))}.jpg`), toneMapped: false });
  // a rim or a pip: a plain light, with a colour of its own to drive
  return new THREE.MeshBasicMaterial({ color: PIP_OFF, toneMapped: false });
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,255,255,0.9)");
  grd.addColorStop(0.3, "rgba(255,255,255,0.32)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A small seeded generator, so one race plays the same way each time it is asked for. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ the Blitz board
// One lap of the board, in seconds: a wait at the start, the lamps (ready, set, go), the race, a hold at the post,
// and the roll back.
const WAIT = 2.4;
const LAMP_GAP = 0.6;
const GO = WAIT + 2 * LAMP_GAP;
const FASTEST = 3.4; // the winner's time down the lane
const HOLD = 2.6;
const BACK = 1.15;

type Plan = { winner: number; T: number[]; b1: number[]; f1: number[]; b2: number[]; f2: number[] };

/** How one race will run. The winner is the fastest down the lane; the others follow by a gap that grows with how
 *  far their price change was behind. Each coin's speed rises and falls on the way (never to a stop), so the lead
 *  can change hands before the post. */
function planRace(race: Live["race"], seed: number): Plan {
  const rnd = seeded(seed);
  const change = race ? race.change : [rnd(), rnd(), rnd()];
  const winner = race ? race.winner : change.indexOf(Math.max(...change));
  const span = change[winner] - Math.min(...change) || 1;
  return {
    winner,
    T: change.map((c, i) => (i === winner ? FASTEST : FASTEST + 0.45 + 0.9 * clamp01((change[winner] - c) / span))),
    b1: change.map(() => 0.25 + 0.25 * rnd()),
    f1: change.map(() => TAU * rnd()),
    b2: change.map(() => 0.14 + 0.16 * rnd()),
    f2: change.map(() => TAU * rnd()),
  };
}

/** How far along its lane (0 to 1) coin i is, `s` seconds after the go. */
function along(pl: Plan, i: number, s: number) {
  const u = Math.pow(clamp01(s / pl.T[i]), 1.3); // off the line from rest
  return u - (pl.b1[i] / TAU) * (Math.cos(TAU * u + pl.f1[i]) - Math.cos(pl.f1[i])) - (pl.b2[i] / (2 * TAU)) * (Math.cos(2 * TAU * u + pl.f2[i]) - Math.cos(pl.f2[i]));
}

export function makeBlitz(parts: Parts, monoFace: () => string) {
  const root = parts["M_blitz"];
  const info = (meta as { blitz?: { travel: number; tokens: string[] } }).blitz;
  if (!root || !info) return null;
  const runners = info.tokens.map((tk) => {
    const node = parts[`M_blitz_${tk}`];
    const mark = parts[`D_blitz_${tk}_mark`];
    return { node, mark, x0: node.position.x, q0: mark.quaternion.clone() };
  });
  const glow = glowTexture();
  const lamps = [0, 1, 2].map((i) => {
    const mesh = parts[`D_blitz_lamp${i}`] as THREE.Mesh;
    // (React may build this twice over one model in development: what is added to the model is added once, and
    // named L_, not D_, so the room does not dress it as one of the model's own parts)
    let halo = root.getObjectByName(`L_blitz_glow${i}`) as THREE.Sprite | undefined;
    if (!halo) {
      halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: LAMP[i], transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      halo.position.copy(mesh.position);
      halo.position.z += 0.012; // just proud of the lens (the board faces +z)
      halo.scale.setScalar(0.075);
      halo.name = `L_blitz_glow${i}`;
      root.add(halo);
    }
    return { lens: mesh.material as THREE.MeshStandardMaterial, halo: halo.material, on: 0 };
  });
  const q = new THREE.Quaternion();
  const still = calm();
  // `ran` is the 42 race the plan on the board was made from ("" for a race of the board's own)
  const S = { t0: 0, started: false, prev: 0, lap: 0, plan: planRace(null, 42), ran: "", race: null as Live["race"], loud: false };
  const plan = () => {
    S.plan = planRace(S.race, (S.race ? S.race.winner * 7919 : 0) + S.lap * 104729 + 42);
    S.ran = S.race?.id ?? "";
  };

  // ---- the wins counter: figures that roll into place like a counter's wheels
  const count = { map: (parts["D_blitz_count"] as THREE.Mesh).material as THREE.MeshBasicMaterial, from: "---", to: "---", t0: -10, live: false };
  const drawCount = (k: number) => {
    const cv = (count.map.map as THREE.CanvasTexture).image as HTMLCanvasElement;
    const g = cv.getContext("2d")!;
    const n = Math.max(count.from.length, count.to.length, 3);
    const from = count.from.padStart(n, " ");
    const to = count.to.padStart(n, " ");
    const cell = Math.min(170, (cv.width - 36) / n);
    g.clearRect(0, 0, cv.width, cv.height);
    g.font = `700 ${Math.round(cell * 0.98)}px ${monoFace()}, ui-monospace, monospace`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#ffd27a";
    for (let j = 0; j < n; j++) {
      const x = cv.width / 2 + (j - (n - 1) / 2) * cell;
      const put = (ch: string, y: number) => {
        g.globalAlpha = ch === "-" ? 0.4 : 0.95;
        g.fillText(ch, x, cv.height / 2 + 6 + y);
      };
      if (from[j] === to[j]) {
        put(to[j], 0);
        continue;
      }
      // a wheel that changes turns its old figure up and out and the new one in from below; the wheels go one
      // after another, from the right
      const e = easeOutCubic(clamp01(k * (1 + 0.22 * (n - 1)) - 0.22 * (n - 1 - j)));
      put(from[j], -e * cv.height);
      put(to[j], (1 - e) * cv.height);
    }
    g.globalAlpha = 1;
    (count.map.map as THREE.CanvasTexture).needsUpdate = true;
  };
  drawCount(1);
  document.fonts?.ready.then(() => drawCount(1)).catch(() => {});

  return {
    /** the last race 42 finished: the board runs it at its next start */
    setRace(race: Live["race"]) {
      S.race = race;
    },
    /** the token (0 BTC, 1 ETH, 2 SOL) that wins the race now on the board, when that race is 42's last one */
    winner: () => (S.race && S.ran === S.race.id ? S.plan.winner : -1),
    /** the visitor's own wins, once a ticket is printed; null clears the counter */
    setWins(n: number | null, now: number) {
      const to = n === null ? "---" : String(Math.max(0, Math.round(n))).padStart(3, "0");
      if (to === count.to) return;
      count.from = count.to;
      count.to = to;
      count.t0 = now;
      count.live = true;
    },
    /** the pointer is on the board: a race starts now, and this one is heard */
    poke(now: number) {
      S.loud = true;
      if (now - S.t0 < WAIT) S.t0 = now - WAIT;
    },
    /** the visitor comes into the booth: the lamps begin as the camera settles */
    arrive(now: number) {
      S.started = true;
      S.t0 = now - (WAIT - 1.9);
      S.prev = 0;
      S.loud = false;
    },
    update(now: number, dt: number) {
      if (!S.started) {
        S.started = true;
        S.t0 = now - 0.8;
      }
      // (asked for less motion: the coins wait at the start until the pointer asks for a race)
      if (still && !S.loud && now - S.t0 > WAIT - 0.05) S.t0 = now - (WAIT - 0.05);
      let t = now - S.t0;
      if (t - GO > Math.max(...S.plan.T) + HOLD + BACK + 0.1) {
        // a new lap: 42's latest race if there is one, told a little differently each time it is run again
        S.lap++;
        plan();
        S.t0 = now;
        S.prev = 0;
        S.loud = false;
        t = 0;
      } else if (t < GO && S.race && S.ran !== S.race.id) plan(); // a newer race came in before the go: run that one
      const pl = S.plan;
      const last = Math.max(...pl.T);
      const s = t - GO; // seconds into the race
      const crossed = (at: number) => S.prev < at && t >= at;
      const won = pl.T[pl.winner];
      if (S.loud) {
        if (crossed(WAIT)) sfx.raceLamp(0);
        if (crossed(WAIT + LAMP_GAP)) sfx.raceLamp(1);
        if (crossed(GO)) {
          sfx.raceLamp(2);
          sfx.raceRoll(won);
        }
        pl.T.forEach((T, i) => crossed(GO + T) && (i === pl.winner ? sfx.raceWin() : sfx.raceStop()));
      }
      S.prev = t;

      const home = s - last - HOLD; // seconds into the roll back
      runners.forEach((r, i) => {
        let p = s <= 0 ? 0 : along(pl, i, s);
        if (s > pl.T[i]) {
          // against the post: a short knock back, and still
          const d = s - pl.T[i];
          p = 1 - 0.016 * Math.exp(-d * 9) * Math.abs(Math.sin(d * 24));
        }
        if (home > 0) p *= 1 - easeInOutCubic(clamp01((home - i * 0.07) / (BACK - 0.15)));
        r.node.position.x = r.x0 + p * info.travel;
        // the lane is one turn of the rim long: the mark rolls with the coin and is upright at both ends
        r.mark.quaternion.copy(r.q0).multiply(q.setFromAxisAngle(Z, -p * TAU));
        const d = s - won;
        r.node.scale.setScalar(i === pl.winner && d > 0 && home <= 0 ? 1 + 0.2 * Math.abs(Math.sin(d * 7)) * Math.exp(-d * 1.5) : 1);
      });

      // lamps: ready, set, then go holds through the race and flickers for the winner
      const racing = s >= 0 && home <= 0;
      const want = [t >= WAIT && t < WAIT + LAMP_GAP ? 1 : 0, t >= WAIT + LAMP_GAP && t < GO ? 1 : 0, racing ? (s > won && s < won + 1.3 ? (Math.sin((s - won) * 26) > 0 ? 1 : 0.15) : 1) : 0];
      lamps.forEach((l, i) => {
        l.on += (want[i] - l.on) * Math.min(1, dt * 22);
        l.lens.emissiveIntensity = l.on * 1.25;
        l.halo.opacity = l.on * 0.6;
      });

      if (count.live) {
        const k = clamp01((now - count.t0) / 1.25);
        drawCount(k);
        if (k >= 1) count.live = false;
      }
    },
  };
}

// ------------------------------------------------------------------ the Agentic Mining rig
const CYCLE = 9.5; // seconds from one charge to the next
const STEP = 0.13; // between one pip and the next

function glintTexture() {
  // a soft bright band, leaning, on a clear sheet; the sheet slides across the pass
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.translate(128, 128);
  g.rotate(-0.42);
  const grd = g.createLinearGradient(-44, 0, 44, 0);
  grd.addColorStop(0, "rgba(255,255,255,0)");
  grd.addColorStop(0.26, "rgba(255,255,255,0.14)");
  grd.addColorStop(0.46, "rgba(255,255,255,0.7)");
  grd.addColorStop(0.54, "rgba(255,255,255,0.7)");
  grd.addColorStop(0.74, "rgba(255,255,255,0.14)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(-44, -260, 88, 520);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeRig(parts: Parts) {
  const root = parts["M_rig"];
  if (!root) return null;
  const band = glintTexture();
  const blades = AGENTS.map((a) => {
    const art = parts[`D_rig_${a}_art`] as THREE.Mesh;
    // (as with the board's lamps: added to the model once, however often this is built)
    let glint = art.parent!.getObjectByName(`L_rig_${a}_glint`) as THREE.Mesh | undefined;
    if (!glint) {
      const map = band.clone();
      map.needsUpdate = true;
      glint = new THREE.Mesh(art.geometry, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      glint.name = `L_rig_${a}_glint`;
      glint.position.copy(art.position);
      glint.quaternion.copy(art.quaternion);
      glint.scale.copy(art.scale);
      glint.position.z += 0.0006; // a hair in front of the art (the blade faces +z)
      art.parent!.add(glint);
    }
    const sheet = glint.material as THREE.MeshBasicMaterial;
    return {
      light: new THREE.Color(LIGHT[a]),
      halo: (parts[`D_rig_${a}_halo`] as THREE.Mesh).material as THREE.MeshBasicMaterial,
      pips: [0, 1, 2, 3, 4].map((k) => (parts[`D_rig_${a}_pip${k}`] as THREE.Mesh).material as THREE.MeshBasicMaterial),
      glint: sheet,
      map: sheet.map!,
    };
  });
  const S = { t0: 0, started: false, level: [3, 3, 3], lead: -1 };
  const dim = new THREE.Color();
  const still = calm();

  return {
    /** Points empowered into each agent's passes this week: the pips show each agent's share of the leader's */
    setEmpowered(e: Live["empowered"], now: number) {
      const v = e ? AGENTS.map((a) => e[a]) : null;
      const top = v ? Math.max(...v) : 0;
      const level = v && top > 0 ? v.map((n) => Math.max(1, Math.round((5 * n) / top))) : [3, 3, 3];
      const lead = v && top > 0 ? v.indexOf(top) : -1;
      if (level.join() !== S.level.join()) S.t0 = now; // charge again, to the new levels
      S.level = level;
      S.lead = lead;
    },
    /** the agent with the most Points empowered this week, if the feed has answered */
    lead: () => (S.lead < 0 ? null : AGENTS[S.lead]),
    /** the pointer is on the rig: it charges again from empty */
    poke(now: number) {
      if (now - S.t0 > 1.2) {
        S.t0 = now;
        sfx.rig();
      }
    },
    /** the visitor comes into the booth: the rig charges as the camera settles */
    arrive(now: number) {
      S.started = true;
      S.t0 = now + 1.3;
    },
    update(now: number) {
      if (!S.started) {
        S.started = true;
        S.t0 = now - 0.2;
      }
      // one charge after another (asked for less motion: it charges once and holds, until the pointer asks again)
      if (still) S.t0 = Math.max(S.t0, now - 4);
      else if (now - S.t0 > CYCLE) S.t0 = now;
      const t = now - S.t0;
      const drain = clamp01((t - (CYCLE - 0.5)) / 0.4); // the pips empty before the next charge
      blades.forEach((b, i) => {
        const start = 0.35 + i * 0.5;
        const full = start + S.level[i] * STEP; // this agent's last pip is lit
        b.pips.forEach((m, k) => {
          const d = t - (start + k * STEP);
          const lit = k < S.level[i] && d > 0;
          const flash = lit ? Math.exp(-d * 9) : 0; // a pip comes on hot
          const beat = k === S.level[i] - 1 ? 0.82 + 0.18 * Math.sin(now * 5.2 + i) : 1; // the top pip beats
          m.color.copy(PIP_OFF).lerp(b.light, lit ? (1 - drain) * beat : 0).lerp(WHITE, flash * 0.7 * (1 - drain));
        });
        // the rim breathes, each agent out of step with the next, and flares as its charge completes
        const d = t - full;
        const flare = d > 0 ? Math.exp(-d * 3.2) : 0;
        const breath = 0.74 + 0.12 * Math.sin(now * 1.3 + i * 2.1) + (i === S.lead ? 0.1 : 0);
        dim.copy(b.light).multiplyScalar(0.34);
        b.halo.color.copy(dim).lerp(b.light, clamp01(breath)).lerp(WHITE, flare * 0.6);
        // and a light crosses the pass
        const g = clamp01(d / 0.9);
        b.glint.opacity = d > 0 && g < 1 ? Math.min(1, 2.2 * Math.sin(Math.PI * g)) : 0;
        b.map.offset.x = 0.8 - 1.6 * easeInOutCubic(g);
      });
    },
  };
}
