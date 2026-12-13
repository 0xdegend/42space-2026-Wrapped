"use client";

// The gate: what the site opens on. It is drawn on the terminal's glass with page markup alone, so it is on screen
// before the room, its code or its 3D files have arrived, and the room loads behind it while the visitor chooses.
//
// A starting grid of three lanes, each with one of the booth's coins on it (rendered in Blender from the room's own
// light: blender/room.py -- coins). The BTC coin rolls between English and 中文, the ETH coin between sound on and
// off, and the SOL coin rolls along the third lane as the booth loads, counting to 42. When it reaches the end the
// visitor sends it into the slot, the screen switches off and the camera pulls back out of it into the booth.
//
// A coin is a solid of revolution: as it rolls, its body does not change under the room's light, so the body is one
// still picture and only the token's mark turns on its face. Rolling is a move and a turn, both transforms, so the
// lanes stay smooth while the room's files are being unpacked on the same thread.

import type { CSSProperties } from "react";
import type { Lang } from "@/lib/i18n";
import { SCRAWL_PATH } from "@/lib/scrawl";
import { sfx } from "@/lib/sfx";
import { useLang } from "./Lang";
import geo from "@/public/art/gate/coins.json";

/** open: choosing. nudge: start was asked for before sound was chosen. queued: start asked for, booth still loading. go: the coin is going in. */
export type GateState = "open" | "nudge" | "queued" | "go";

type Props = {
  lang: Lang;
  onLang(l: Lang): void;
  sound: boolean | null;
  onSound(on: boolean): void;
  /** 0 to 1 */
  loaded: number;
  ready: boolean;
  state: GateState;
  onStart(): void;
};

// where the coin's face sits in its picture (fractions of the picture's side), and how flat the tilt makes it
const FACE = {
  left: `${(geo.cx - geo.rx) * 100}%`,
  top: `${(geo.cy - geo.ry) * 100}%`,
  width: `${geo.rx * 200}%`,
  height: `${geo.ry * 200}%`,
  "--k": geo.ry / geo.rx,
} as CSSProperties;

function Coin({ name }: { name: "btc" | "eth" | "sol" }) {
  return (
    <span className="coin3" data-coin={name} aria-hidden>
      <span className="shade" />
      <span className="hop">
        {/* (a flat disc in the coin's colour stands in until its picture arrives) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="body" src={`/art/gate/coin-${name}.webp`} alt="" draggable={false} fetchPriority="high" />
        <span className="face" style={FACE}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="mark" src={`/art/coin-${name}.svg`} alt="" draggable={false} fetchPriority="high" />
        </span>
      </span>
    </span>
  );
}

export default function Gate({ lang, onLang, sound, onSound, loaded, ready, state, onStart }: Props) {
  const { t } = useLang();
  const g = t.gate;
  const going = state === "go";
  // the coin waits a little short of the slot (0.8: --x0 in globals.css); "go" sends it in
  const at = going ? 1 : Math.min(1, loaded) * 0.8;
  const count = ready ? 42 : Math.min(41, Math.floor(loaded * 42));
  const pickLang = (l: Lang) => {
    if (l === lang) return;
    onLang(l);
    sfx.lane();
  };
  const pickSound = (on: boolean) => {
    if (on === sound) return;
    onSound(on);
    sfx.lane();
  };
  return (
    <div className="story gate" data-tone="lav" data-state={state} data-ready={ready ? "1" : "0"}>
      <div className="grid" aria-hidden />
      <div className="glow" aria-hidden />
      <header className="g-title">
        <svg className="scrawl" viewBox="0 0 98 56" data-on="1" aria-label="42">
          <path d={SCRAWL_PATH} pathLength={1} />
        </svg>
        <h1>
          WRAPPED <em>2026</em>
        </h1>
      </header>

      <div className="lanes">
        {/* the question is put in both languages, whichever is showing */}
        <div className="lane" role="radiogroup" aria-label="Language · 语言" data-at={lang === "zh" ? "1" : "0"}>
          <p className="lane-cap">{lang === "zh" ? "语言 · Language" : "Language · 语言"}</p>
          <div className="track">
            <button className="opt l" role="radio" aria-checked={lang === "en"} lang="en" onClick={() => pickLang("en")}>
              English
            </button>
            <button className="opt r" role="radio" aria-checked={lang === "zh"} lang="zh-CN" onClick={() => pickLang("zh")}>
              中文
            </button>
            <Coin name="btc" />
          </div>
        </div>

        <div className="lane" role="radiogroup" aria-label={g.sound} data-at={sound === null ? "mid" : sound ? "0" : "1"} data-nudge={state === "nudge" ? "1" : "0"}>
          <p className="lane-cap">{g.sound}</p>
          <div className="track">
            <button className="opt l" role="radio" aria-checked={sound === true} onClick={() => pickSound(true)}>
              {g.on}
            </button>
            <button className="opt r" role="radio" aria-checked={sound === false} onClick={() => pickSound(false)}>
              {g.off}
            </button>
            <Coin name="eth" />
          </div>
        </div>

        <div className="lane load" style={{ "--x": at } as CSSProperties}>
          <p className="lane-cap">
            <span className="what">{ready ? g.ready : g.loading}</span>
            <span className="n">
              {count} / 42
            </span>
          </p>
          <button className="track" onClick={onStart} aria-label={ready ? g.ready : g.loading} aria-disabled={going}>
            <i className="run" aria-hidden />
            <Coin name="sol" />
            <i className="slot" aria-hidden />
          </button>
        </div>
      </div>

      <p className="g-hint" role="status">
        {state === "nudge" ? g.pickSound : state === "queued" ? g.queued : ""}
      </p>
      <div className="scan" aria-hidden />
    </div>
  );
}
