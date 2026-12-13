"use client";

// The flow around the room: paste a wallet, the ticket prints while the year is read, push it in,
// the camera goes into the screen, the story plays, and you come back out to the booth.
// A ticket that is out (printed, or back in the slot after the story) can go home to the printer: Esc, the
// "Put ticket back" button, emptying the wallet field, or printing another wallet all send it back first,
// so every wallet gets the whole print.

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Wrapped } from "@/lib/wrapped";
import type { Phase, RoomHandle } from "./Room";
import Story from "./Story";
import { SCRAWL_PATH } from "@/lib/scrawl";
import { sfx } from "@/lib/sfx";

const Room = dynamic(() => import("./Room"), { ssr: false });

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Experience() {
  const [phase, setPhase] = useState<Phase>("hub");
  const [ready, setReady] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [data, setData] = useState<Wrapped | null>(null);
  const [ticket, setTicket] = useState<{ name: string; address: string } | null>(null);
  const [power, setPower] = useState<"off" | "boot" | "on">("off");
  const [origin, setOrigin] = useState("");
  const [sound, setSound] = useState(true);
  const [queued, setQueued] = useState<string | null>(null); // the wallet to print once the ticket is home
  const hotspot = useRef<HTMLButtonElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const api = useRef<RoomHandle | null>(null);
  const run = useRef(0);
  const phaseNow = useRef(phase);
  phaseNow.current = phase;
  const queuedNow = useRef(queued);
  queuedNow.current = queued;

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
      if (!r.ok) throw new Error(j?.error || "42's data did not answer. Try again in a moment.");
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
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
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
        setError("Paste a full wallet address: 0x followed by 40 characters.");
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

  // sound starts on the first gesture; a visitor who switched it off stays muted next time
  useEffect(() => {
    let muted = false;
    try {
      muted = window.localStorage.getItem("wrapped-sound") === "off";
    } catch {
      // private mode: no memory of the choice
    }
    if (muted) {
      sfx.setEnabled(false);
      setSound(false);
    }
    sfx.preload();
    const wake = () => sfx.unlock();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, []);

  // Esc takes the ticket back (inside the story, Esc leaves the story first: see Story)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") putBack(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [putBack]);

  // a shared link opens straight on that wallet
  useEffect(() => {
    setOrigin(window.location.origin);
    const w = new URLSearchParams(window.location.search).get("w");
    if (w && ADDRESS.test(w)) {
      setValue(w);
      if (ready) submit(w);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const onTicketClick = useCallback(() => {
    const p = phaseNow.current;
    if (p !== "ready" && p !== "ejected") return;
    sfx.insert(p === "ejected");
    setPhase("inserting");
  }, []);
  const onPhaseDone = useCallback((p: Phase) => {
    if (p === "inserting") {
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

  const busy = phase === "printing" || (phase === "returning" && queued !== null);
  const inStory = phase === "docking" || phase === "story" || phase === "inserting";
  const showForm = phase === "hub" || phase === "printing" || phase === "ready" || phase === "ejected" || phase === "returning";
  const ticketOut = phase === "ready" || phase === "ejected";
  const passImages = useMemo(() => (data?.passes ?? []).map((p) => `/api/img?u=${encodeURIComponent(p.image)}`), [data]);

  return (
    <main className="stage" data-phase={phase}>
      <Room phase={phase} ticket={ticket} passImages={passImages} onTicketClick={onTicketClick} onPhaseDone={onPhaseDone} onReady={() => setReady(true)} hotspotRef={hotspot} screenRef={screen} api={api} />

      <div ref={screen} className="glass" data-power={power} aria-hidden={power === "off"}>
        <Story data={data} power={power} onExit={exit} origin={origin} />
      </div>

      <button ref={hotspot} className="hotspot" data-on="0" onClick={onTicketClick} aria-label="Push your ticket into the terminal">
        <span className="ring" />
        <span className="tip" data-up={phase === "ejected" ? "1" : "0"}>{phase === "ejected" ? "Watch it again" : "Push your ticket in"}</span>
      </button>

      <button
        className="sound"
        data-hide={inStory ? "1" : "0"}
        aria-label={sound ? "Turn sound off" : "Turn sound on"}
        aria-pressed={sound}
        onClick={() => {
          sfx.setEnabled(!sound);
          setSound(!sound);
          try {
            window.localStorage.setItem("wrapped-sound", sound ? "off" : "on");
          } catch {
            // private mode
          }
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z" />
          {sound ? <path className="w" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.6a7.6 7.6 0 0 1 0 10.8" /> : <path className="w" d="M16 9.5l5 5M21 9.5l-5 5" />}
        </svg>
      </button>

      <header className="brand" data-hide={inStory ? "1" : "0"}>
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
          <label htmlFor="w">{phase === "ready" ? "Ticket printed. Push it into the terminal." : phase === "ejected" ? "Try another wallet" : "Paste a 42 wallet to see its year"}</label>
          {ticketOut && (
            <button type="button" className="putback" onClick={() => putBack(true)}>
              Put ticket back <kbd>Esc</kbd>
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
            {busy ? "Reading your year" : "Print my ticket"}
          </button>
        </div>
        <p className="note" data-error={error ? "1" : "0"}>
          {error || "Nothing to connect or sign. It reads 42's public data."}
        </p>
      </form>

      <div className="loader" data-done={ready ? "1" : "0"} aria-hidden={ready}>
        <svg viewBox="0 0 98 56" aria-label="42">
          <path d={SCRAWL_PATH} pathLength={1} />
        </svg>
        <p>Opening Box 42</p>
      </div>
    </main>
  );
}
