// The booth's sound. Everything that moves in the room has a recorded sound (public/sfx, made with ElevenLabs by
// scripts/sfx_el.py): the printer, the ticket, the slot, the screen, the keys, and every prop that answers the
// pointer. The story's interface tones (the ready chime, next, back, the counting ticks) are synthesised here, so
// they stay in tune with each other. Under them plays 42's own soundtrack, "Intelligence Unleashed", the loop their
// site plays on its mining pages. Nothing sounds until the visitor has chosen sound at the gate; after that it starts
// on a user gesture (browsers refuse it before one) and one switch mutes it all.
import { SFX_TAKES } from "./sfx-data";

type Sound = keyof typeof SFX_TAKES;

// The mix. Every file is levelled alike (its loudest 100 ms at -18 LUFS), so these set how each sits against the
// others; LEVEL moves them all against the music. Measured as played (12 Dec 2026): the music's short-term loudness
// has a median of -28 LUFS; the loudest 400 ms of the slot, the printer and the screen sit about 4 dB under that,
// the props 5 to 8 under, a key about 10 under. Nobody has judged this by ear yet: LEVEL is the knob.
const LEVEL = 1.5;
const MIX: Record<Sound, number> = {
  print: 0.4,
  feed: 0.34,
  fly: 0.4,
  slot_in: 0.4,
  slot_out: 0.34,
  move_in: 0.36,
  move_out: 0.32,
  crt_on: 0.42,
  crt_off: 0.4,
  key: 0.3,
  acrylic: 0.3,
  coin: 0.3,
  trophy: 0.3,
  card: 0.36,
  radio: 0.26,
  antenna: 0.34,
  lamp: 0.46,
  block: 0.34,
  tumbler: 0.3,
  cap: 0.42,
  note: 0.3,
  mascot: 0.22,
};
// which sound a prop makes, by the name of its root in the room
const PROPS: [RegExp, Sound][] = [
  [/^M_standee/, "acrylic"],
  [/^M_coin/, "coin"],
  [/^M_trophy/, "trophy"],
  [/^M_card/, "card"],
  [/^M_radio/, "radio"],
  [/^M_antenna/, "antenna"],
  [/^M_lamp/, "lamp"],
  [/^M_partner/, "block"],
  [/^M_tumbler/, "tumbler"],
  [/^M_cap/, "cap"],
  [/^M_note/, "note"],
  [/^M_rig_/, "card"],
  [/^mascot/, "mascot"],
];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;

function ac(): AudioContext | null {
  if (!enabled || typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq: number, dur: number, opt: { type?: OscillatorType; gain?: number; to?: number; at?: number; attack?: number } = {}) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + (opt.at ?? 0);
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opt.type ?? "sine";
  o.frequency.setValueAtTime(freq, t);
  if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, t + dur);
  const peak = opt.gain ?? 0.08;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + (opt.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, opt: { gain?: number; from?: number; to?: number; q?: number; at?: number; type?: BiquadFilterType } = {}) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + (opt.at ?? 0);
  const n = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = opt.type ?? "bandpass";
  f.Q.value = opt.q ?? 0.9;
  f.frequency.setValueAtTime(opt.from ?? 800, t);
  if (opt.to) f.frequency.exponentialRampToValueAtTime(opt.to, t + dur);
  const g = c.createGain();
  const peak = opt.gain ?? 0.06;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.08, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
}

// ---- the recorded sounds
const buffers = new Map<string, AudioBuffer>();
const last = new Map<Sound, number>();
const asked = new Set<string>();
let dec: OfflineAudioContext | null = null;

/** Fetch and decode the takes, each once: all of them, or only the sounds named (the gate asks for its few first,
 *  so they do not queue behind the room's files). Decoding needs no gesture on an offline context. */
function preload(only?: Sound[]) {
  if (typeof window === "undefined") return;
  const OC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!OC) return;
  const d = (dec ??= new OC(1, 1, 44100));
  for (const [name, takes] of Object.entries(SFX_TAKES)) {
    if (only && !only.includes(name as Sound)) continue;
    for (const t of takes) {
      if (asked.has(t.file)) continue;
      asked.add(t.file);
      fetch(`/sfx/${t.file}`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => new Promise<AudioBuffer>((ok, no) => d.decodeAudioData(b, ok, no)))
        .then((buf) => buffers.set(t.file, buf))
        .catch(() => {}); // a sound that did not load is a sound that does not play
    }
  }
}

function play(name: Sound, opt: { gain?: number; at?: number; rate?: number } = {}) {
  const c = ac();
  if (!c || !master) return;
  // the same sound twice within 50 ms is one event heard twice
  const now = c.currentTime + (opt.at ?? 0);
  if (now - (last.get(name) ?? -1) < 0.05) return;
  last.set(name, now);
  const takes = SFX_TAKES[name];
  const buf = buffers.get(takes[Math.floor(Math.random() * takes.length)].file);
  if (!buf) return;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = opt.rate ?? 0.97 + Math.random() * 0.06; // no two hits quite alike
  const g = c.createGain();
  g.gain.value = MIX[name] * LEVEL * (opt.gain ?? 1);
  src.connect(g).connect(master);
  src.start(now);
  // development only: the sounds played, in order, for checking a flow without ears
  if (process.env.NODE_ENV !== "production") ((window as unknown as { __wrappedSfx?: string[] }).__wrappedSfx ??= []).push(name);
}

// ---- the soundtrack
const TRACK = "/audio/42-intelligence-unleashed.mp3"; // from www.42.space/sound/mining/, 2:40, ends on its own fade
const MUSIC_GAIN = 0.22; // the level 42's site plays it at: a bed under the interface, not a performance
let track: HTMLAudioElement | null = null;
let trackGain: GainNode | null = null;
let wanted = false; // a gesture has asked for music

function fadeMusic(to: number, secs: number) {
  if (!ctx || !trackGain) return;
  const t = ctx.currentTime;
  trackGain.gain.cancelScheduledValues(t);
  trackGain.gain.setValueAtTime(trackGain.gain.value, t);
  trackGain.gain.linearRampToValueAtTime(to, t + secs);
}

function playMusic(fade: number) {
  const c = ac();
  if (!c || !wanted || document.hidden) return;
  if (!track) {
    // streamed through an audio element (a decoded buffer of this track is 56 MB), then into the graph for the fades
    track = new Audio(TRACK);
    track.loop = true;
    track.preload = "auto";
    trackGain = c.createGain();
    trackGain.gain.value = 0;
    c.createMediaElementSource(track).connect(trackGain).connect(c.destination);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        // a tab in the background goes quiet, and comes back with a short fade
        track?.pause();
        fadeMusic(0, 0.01);
      } else playMusic(0.8);
    });
    if (process.env.NODE_ENV !== "production") (window as unknown as { __wrappedTrack?: HTMLAudioElement }).__wrappedTrack = track;
  }
  if (!track.paused) return;
  track
    .play()
    .then(() => fadeMusic(MUSIC_GAIN, fade))
    .catch(() => {}); // refused without a gesture: the next one asks again
}

export const sfx = {
  /** fetch the recorded sounds: all of them, or the ones named */
  preload,
  /** call from any user gesture: wakes the audio context and starts the soundtrack */
  unlock() {
    wanted = true;
    playMusic(2.5);
  },
  setEnabled(v: boolean) {
    if (v) {
      enabled = true;
      ac();
      playMusic(0.6);
      return;
    }
    // let the music fall away before the context stops, so the switch does not click
    fadeMusic(0, 0.2);
    enabled = false;
    setTimeout(() => {
      if (enabled) return;
      track?.pause();
      ctx?.suspend().catch(() => {});
    }, 230);
  },
  isEnabled: () => enabled,
  /** a coin rolls along its lane at the gate and settles at the end */
  lane() {
    noise(0.46, { gain: 0.018, from: 500, to: 1500, q: 1.1 });
    play("coin", { at: 0.44, gain: 0.8 });
  },
  /** the last coin rolls into the slot */
  insertCoin() {
    noise(0.4, { gain: 0.022, from: 600, to: 1900, q: 1.1 });
    play("coin", { at: 0.3 });
    play("slot_in", { at: 0.44, rate: 1.12 });
  },
  /** a key on the booth's keyboard */
  key() {
    play("key");
  },
  /** the printer runs: about a second and a half of strokes */
  print() {
    play("print", { rate: 1 });
  },
  /** one stroke of the ticket printer (the last feed of a print, and each stroke of a ticket going back in) */
  printStroke() {
    play("feed");
  },
  /** the ticket is out */
  ready() {
    tone(660, 0.12, { type: "triangle", gain: 0.07 });
    tone(990, 0.22, { type: "triangle", gain: 0.07, at: 0.1 });
  },
  /** the ticket goes into the slot: through the air from the printer first, unless it is already at the slot */
  insert(fromSlot = false) {
    if (fromSlot) return play("slot_in", { rate: 1.15 });
    play("fly");
    play("slot_in", { at: 0.7 });
  },
  /** the camera travels */
  whoosh(_dur = 1.1, up = true) {
    play(up ? "move_in" : "move_out", { rate: 1 });
  },
  /** the tube warms up */
  boot() {
    play("crt_on", { rate: 1 });
  },
  next() {
    tone(520, 0.07, { type: "triangle", gain: 0.06, to: 760 });
    noise(0.12, { gain: 0.025, from: 900, to: 2600, q: 0.8 });
  },
  back() {
    tone(520, 0.07, { type: "triangle", gain: 0.05, to: 360 });
  },
  /** a number counting into place: ticks that slow down */
  roll(dur = 1.3) {
    let t = 0.14;
    let gap = 0.03;
    while (t < dur) {
      tone(1500 + Math.random() * 300, 0.025, { type: "square", gain: 0.012, at: t });
      t += gap;
      gap *= 1.16;
    }
    tone(880, 0.16, { type: "triangle", gain: 0.05, at: dur + 0.12 });
  },
  /** the tube switches off */
  off() {
    play("crt_off", { rate: 1 });
  },
  /** the slot gives the ticket back */
  eject() {
    play("slot_out");
  },
  /** the ticket goes back to the printer: out of the slot and through the air (the printer's strokes follow, from the room) */
  takeBack(fromSlot: boolean) {
    if (!fromSlot) return;
    play("slot_out", { gain: 0.7 });
    play("fly", { at: 0.18 });
  },
  /** the Blitz board's start lamps: ready, set, and a higher, longer go */
  raceLamp(i: number) {
    tone(i < 2 ? 494 : 988, i < 2 ? 0.1 : 0.3, { type: "square", gain: 0.02 });
  },
  /** its coins roll down their rails for `dur` seconds */
  raceRoll(dur: number) {
    noise(dur, { gain: 0.014, from: 420, to: 1400, q: 1.1 });
  },
  /** a coin reaches the post */
  raceStop() {
    play("coin", { gain: 0.6 });
  },
  /** and the first coin there has won */
  raceWin() {
    play("coin", { gain: 0.8 });
    [784, 1175, 1568].forEach((f, i) => tone(f, i < 2 ? 0.11 : 0.3, { type: "triangle", gain: 0.05, at: 0.04 + i * 0.09 }));
  },
  /** the mining rig charges: a short run up */
  rig() {
    [392, 523, 659, 784].forEach((f, i) => tone(f, 0.11, { type: "triangle", gain: 0.03, at: i * 0.065 }));
  },
  /** a prop answers the pointer: `name` is its root in the room (M_coin_btc, M_lamp_head, mascot...) */
  toy(name: string) {
    const hit = PROPS.find(([re]) => re.test(name));
    if (hit) play(hit[1]);
  },
};
