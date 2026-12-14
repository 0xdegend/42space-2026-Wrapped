"use client";

// The flow around the room. The site opens on the gate: the terminal's own screen, drawn before the room exists,
// where the visitor picks a language and sound while the booth loads behind it. A coin in, and the camera pulls
// back out of the screen into the booth. Then: paste a wallet, the ticket prints while the year is read, push it
// in, the camera goes into the screen, the story plays, and you come back out to the booth.
// A ticket that is out (printed, or back in the slot after the story) can go home to the printer: Esc, the
// "Put ticket back" button, emptying the wallet field, or printing another wallet all send it back first,
// so every wallet gets the whole print.

import dynamic from "next/dynamic";
import { preload } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { Wrapped } from "@/lib/wrapped";
import type { Live } from "@/lib/live";
import type { Phase, RoomHandle } from "./Room";
import Story from "./Story";
import Gate, { type GateState } from "./Gate";
import { LangProvider } from "./Lang";
import { SCRAWL_PATH } from "@/lib/scrawl";
import { sfx } from "@/lib/sfx";
import { boot } from "@/lib/boot";
import { COPY, type Lang } from "@/lib/i18n";
import { CREATOR } from "@/lib/creator";
import { LANG_COOKIE, SOUND_COOKIE, savePref } from "@/lib/prefs";
import meta from "@/public/room/room.json";

// The booth is asked for the moment this file runs, before React has drawn the gate: its two big files start
// downloading (lib/boot.ts) and the room's code starts loading, so both are under way while the visitor chooses.
if (typeof window !== "undefined") {
  boot.start();
  void import("./Room");
}
const Room = dynamic(() => import("./Room"), { ssr: false });

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SCREEN_RATIO = meta.screen.w / meta.screen.h;

export default function Experience({ lang: lang0, sound: sound0 }: { lang: Lang; sound: boolean | null }) {
  // A hint in the page's head: the Chinese display face, for a visitor who will see Chinese. (The room's files are
  // not hinted there. On a slow connection they took the line from the page's own script, and the gate was three
  // seconds late in answering a tap; they start when that script runs: lib/boot.ts.)
  if (lang0 === "zh") preload("/fonts/WrappedSC-Oblique.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });

  const [lang, setLang] = useState<Lang>(lang0);
  const t = COPY[lang];
  // null until the visitor has said, at the gate, whether they want sound
  const [sound, setSound] = useState<boolean | null>(sound0);
  const [phase, setPhase] = useState<Phase>("gate");
  const [gate, setGate] = useState<GateState>("open");
  const [dressed, setDressed] = useState(false);
  const [ready, setReady] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [data, setData] = useState<Wrapped | null>(null);
  const [ticket, setTicket] = useState<{ name: string; address: string } | null>(null);
  const [power, setPower] = useState<"off" | "boot" | "on">("off");
  const [origin, setOrigin] = useState("");
  const [queued, setQueued] = useState<string | null>(null); // the wallet to print once the ticket is home
  const hotspot = useRef<HTMLButtonElement>(null);
  const maker = useRef<HTMLAnchorElement>(null);
  const tag = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const api = useRef<RoomHandle | null>(null);
  const run = useRef(0);
  const phaseNow = useRef(phase);
  phaseNow.current = phase;
  const queuedNow = useRef(queued);
  queuedNow.current = queued;
  const copy = useRef(t);
  copy.current = t;

  // how far the booth has come: its bytes, then the model dressed, then its first frames drawn
  const bytes = useSyncExternalStore(boot.subscribe, boot.progress, () => 0);
  const loaded = ready ? 1 : bytes * 0.86 + (dressed ? 0.08 : 0);

  const print = useCallback(async (a: string) => {
    const id = ++run.current;
    setData(null);
    setTicket({ name: "", address: a });
    setPhase("printing");
    const t0 = performance.now();
    sfx.print();
    try {
      const r = await fetch(`/api/wrapped/${a}`);
      const j = await r.json();
      if (!r.ok) throw new Error(r.status === 400 ? copy.current.hub.badAddress : copy.current.hub.noAnswer);
      await sleep(Math.max(0, 1900 - (performance.now() - t0)));
      if (id !== run.current) return;
      setData(j as Wrapped);
      setTicket({ name: (j as Wrapped).name ?? "", address: a });
      setPhase("ready");
      sfx.printStroke();
      setTimeout(() => sfx.ready(), 320);
      window.history.replaceState(null, "", `?w=${a}`);
    } catch (e) {
      if (id !== run.current) return;
      setError(e instanceof Error && e.message ? e.message : copy.current.hub.failed);
      setPhase("hub");
    }
  }, []);

  /** Send a ticket that is out back into the printer. `empty` also clears the wallet field, ready for the next one. */
  const putBack = useCallback((empty: boolean) => {
    const p = phaseNow.current;
    if (p !== "ready" && p !== "ejected") return;
    sfx.takeBack(p === "ejected");
    setPhase("returning");
    if (!empty) return;
    setValue("");
    setError("");
    if (window.matchMedia("(pointer: fine)").matches) field.current?.focus();
  }, []);

  const submit = useCallback(
    (raw: string) => {
      const a = raw.trim();
      setError("");
      if (!ADDRESS.test(a)) {
        setError(copy.current.hub.badAddress);
        return;
      }
      const p = phaseNow.current;
      if (p === "ready" || p === "ejected" || p === "returning") {
        setQueued(a);
        putBack(false);
      } else print(a);
    },
    [print, putBack],
  );

  // ---- the two choices. Each is kept for the next visit, and the page's language attribute follows.
  const chooseLang = useCallback((l: Lang) => {
    setLang(l);
    savePref(LANG_COOKIE, l);
  }, []);
  const chooseSound = useCallback((on: boolean) => {
    setSound(on);
    savePref(SOUND_COOKIE, on ? "on" : "off");
    sfx.setEnabled(on);
    // this tap is the gesture a browser asks for before it will play anything
    if (on) sfx.unlock();
  }, []);
  useEffect(() => {
    document.documentElement.lang = t.htmlLang;
  }, [t]);

  // No sound until the visitor has asked for it. Once they have, it starts on their next click or key press
  // (a returning visitor's choice is remembered, but a browser still wants a gesture first).
  useEffect(() => {
    sfx.setEnabled(sound0 === true);
    sfx.preload(["coin", "slot_in", "crt_off", "move_out"]);
    boot.start().then(() => sfx.preload()); // the rest of the sounds wait for the room's files
    const wake = () => sfx.unlock();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- the gate. A coin goes in once the visitor has chosen sound; if the booth is still loading, the coin waits.
  const start = useCallback(() => {
    if (gate !== "open") return;
    if (sound === null) {
      setGate("nudge");
      setTimeout(() => setGate((g) => (g === "nudge" ? "open" : g)), 1400);
      return;
    }
    setGate(ready ? "go" : "queued");
  }, [gate, sound, ready]);
  useEffect(() => {
    if (ready && gate === "queued") setGate("go");
  }, [ready, gate]);
  // two marks on the browser's timeline, for measuring a load: the gate answering, and the booth ready behind it
  useEffect(() => {
    performance.mark("wrapped:gate");
  }, []);
  useEffect(() => {
    if (!ready) return;
    performance.mark("wrapped:ready");
    if (gate === "open") sfx.ready();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  useEffect(() => {
    if (gate !== "go") return;
    // the coin rolls into the slot, the screen switches off, and the camera pulls back out of it
    sfx.insertCoin();
    const timer = setTimeout(() => {
      sfx.off();
      setPhase("opening");
      setTimeout(() => sfx.whoosh(1.25, false), 140);
    }, 640);
    return () => clearTimeout(timer);
  }, [gate]);

  // What the booth's live props show: 42's last Blitz race for the race board, this week's Empower for the mining
  // rig. Asked once the booth is in, then about as often as 42 finishes a race, while the page is in view.
  const [live, setLive] = useState<Live | null>(null);
  useEffect(() => {
    if (!ready) return;
    let on = true;
    const read = () => {
      if (document.hidden) return;
      fetch("/api/live")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => on && j && setLive(j as Live))
        .catch(() => {}); // no answer: the board runs races of its own, the rig idles
    };
    read();
    const timer = setInterval(read, 40_000);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, [ready]);

  // Esc takes the ticket back (inside the story, Esc leaves the story first: see Story)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") putBack(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [putBack]);

  // a shared link opens straight on that wallet, once the visitor is through the gate
  const [inside, setInside] = useState(false);
  useEffect(() => {
    setOrigin(window.location.origin);
    const w = new URLSearchParams(window.location.search).get("w");
    if (w && ADDRESS.test(w)) {
      setValue(w);
      if (inside) submit(w);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inside]);

  const onTicketClick = useCallback(() => {
    const p = phaseNow.current;
    if (p !== "ready" && p !== "ejected") return;
    sfx.insert(p === "ejected");
    setPhase("inserting");
  }, []);
  const onPhaseDone = useCallback((p: Phase) => {
    if (p === "opening") {
      setPhase("hub");
      setInside(true);
      api.current?.hello();
    } else if (p === "inserting") {
      setPhase("docking");
      sfx.whoosh(1.1, true);
    } else if (p === "docking") {
      setPhase("story");
      setPower("boot");
      sfx.boot();
      setTimeout(() => setPower("on"), 520);
    } else if (p === "undocking") setPhase("ejected");
    else if (p === "returning") {
      const next = queuedNow.current;
      setQueued(null);
      setData(null);
      if (next) print(next);
      else {
        setPhase("hub");
        window.history.replaceState(null, "", window.location.pathname);
      }
    }
  }, [print]);
  const exit = useCallback(() => {
    setPower("off");
    sfx.off();
    setTimeout(() => {
      setPhase((p) => (p === "story" ? "undocking" : p));
      sfx.whoosh(0.9, false);
      setTimeout(() => sfx.eject(), 950);
    }, 200);
  }, []);

  const atGate = phase === "gate" || phase === "opening";
  const busy = phase === "printing" || (phase === "returning" && queued !== null);
  const inStory = phase === "docking" || phase === "story" || phase === "inserting";
  const showForm = phase === "hub" || phase === "printing" || phase === "ready" || phase === "ejected" || phase === "returning";
  const ticketOut = phase === "ready" || phase === "ejected";
  const passImages = useMemo(() => (data?.passes ?? []).map((p) => `/api/img?u=${encodeURIComponent(p.image)}&w=640`), [data]);
  const lang_ = useMemo(() => ({ lang, t }), [lang, t]);
  const soundOn = sound === true;

  return (
    <LangProvider value={lang_}>
      <main className="stage" data-phase={phase} lang={t.htmlLang}>
        <Room
          phase={phase}
          ticket={ticket}
          ticketCopy={t.ticket}
          noteArt={lang === "zh" ? "/art/note-zh.png" : "/art/note.png"}
          passImages={passImages}
          blitzWins={data ? (data.blitz?.wins ?? 0) : null}
          live={live}
          roomCopy={t.room}
          onTicketClick={onTicketClick}
          onPhaseDone={onPhaseDone}
          onDressed={() => setDressed(true)}
          onReady={() => setReady(true)}
          hotspotRef={hotspot}
          makerRef={maker}
          tagRef={tag}
          screenRef={screen}
          api={api}
        />

        {/* the dark the gate's screen glows in, until the booth is shown */}
        <div className="night" data-open={phase === "gate" ? "0" : "1"} aria-hidden />

        <div
          ref={screen}
          className="glass"
          data-gate={atGate ? "1" : "0"}
          data-power={phase === "gate" ? "on" : atGate ? "off" : power}
          aria-hidden={phase === "gate" ? false : atGate || power === "off"}
          style={{ "--scr": SCREEN_RATIO } as CSSProperties}
        >
          {atGate ? (
            <Gate lang={lang} onLang={chooseLang} sound={sound} onSound={chooseSound} loaded={loaded} ready={ready} state={gate} onStart={start} />
          ) : (
            <Story data={data} power={power} onExit={exit} origin={origin} />
          )}
        </div>

        <button ref={hotspot} className="hotspot" data-on="0" onClick={onTicketClick} aria-label={t.hub.pushAria}>
          <span className="ring" />
          <span className="tip" data-up={phase === "ejected" ? "1" : "0"}>{phase === "ejected" ? t.hub.again : t.hub.push}</span>
        </button>

        {/* the maker's plate on the terminal answers the pointer with this chip (the same link is in the wallet panel) */}
        <a ref={maker} className="maker" data-on="0" href={CREATOR.url} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden>
          <span>
            {t.credit.by[0]}
            <b>{CREATOR.handle}</b>
            {t.credit.by[1]} ↗
          </span>
        </a>

        {/* the race board and the mining rig answer the pointer with this chip: the prop's name, and what it is showing */}
        <div ref={tag} className="tag" data-on="0" aria-hidden>
          <span>
            <b />
            <i />
          </span>
        </div>

        <div className="tools" data-hide={inStory || atGate ? "1" : "0"}>
          {/* the other language, by its own name */}
          <button
            className="tool lang"
            lang={lang === "zh" ? "en" : "zh-CN"}
            onClick={() => {
              chooseLang(lang === "zh" ? "en" : "zh");
              sfx.next();
            }}
          >
            {lang === "zh" ? "EN" : "中文"}
          </button>
          <button className="tool" aria-label={soundOn ? t.hub.soundOff : t.hub.soundOn} aria-pressed={soundOn} onClick={() => chooseSound(!soundOn)}>
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z" />
              {soundOn ? <path className="w" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.6a7.6 7.6 0 0 1 0 10.8" /> : <path className="w" d="M16 9.5l5 5M21 9.5l-5 5" />}
            </svg>
          </button>
        </div>

        <header className="brand" data-hide={inStory || atGate ? "1" : "0"}>
          <svg viewBox="0 0 98 56" aria-label="42">
            <path d={SCRAWL_PATH} />
          </svg>
          <span>
            WRAPPED <em>2026</em>
          </span>
        </header>

        <form
          className="wallet"
          data-show={showForm && ready ? "1" : "0"}
          data-busy={busy ? "1" : "0"}
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) submit(value);
          }}
        >
          <div className="head">
            <label htmlFor="w">{phase === "ready" ? t.hub.printed : phase === "ejected" ? t.hub.another : t.hub.paste}</label>
            {ticketOut && (
              <button type="button" className="putback" onClick={() => putBack(true)}>
                {t.hub.putBack} <kbd>Esc</kbd>
              </button>
            )}
          </div>
          <div className="row">
            <input
              id="w"
              ref={field}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                api.current?.tapKey();
                sfx.key();
                // the wallet has left the field: its ticket goes home
                if (!e.target.value.trim()) putBack(false);
              }}
              placeholder="0x…"
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              inputMode="text"
              disabled={busy}
            />
            <button type="submit" disabled={busy}>
              {busy ? t.hub.reading : t.hub.print}
            </button>
          </div>
          <div className="foot">
            <p className="note" data-error={error ? "1" : "0"}>
              {error || t.hub.note}
            </p>
            <a className="by" href={CREATOR.url} target="_blank" rel="noreferrer">
              {t.credit.by[0]}
              <b>{CREATOR.handle}</b>
              {t.credit.by[1]}
            </a>
          </div>
        </form>
      </main>
    </LangProvider>
  );
}
