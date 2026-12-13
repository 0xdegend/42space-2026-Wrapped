"""The booth's sound effects, generated with ElevenLabs' sound-effects model (Seyi, 2026-12-12: "create sound effects
for all the moving objects on the scene, we can use ElevenLabs"), then trimmed, levelled and written as small mp3s.
  ~/.local/bin/uv run --python 3.12 --with numpy --with scipy --with av python -I scripts/sfx_el.py

The key is read at run time from the 42 film's .env (ELEVEN_LABS_NEW_API_KEY); it is never copied, printed or logged.
Prompts are generic sound descriptions only (no brand or partner names leave this machine). Raw downloads are kept in
scripts/el-raw/<name>_<v>.mp3, so a re-run never pays twice (delete one to draw it again). Each take is decoded to mono,
trimmed to its event, faded, levelled (its loudest 100 ms at -18 LUFS momentary, peaks under -1 dBFS) and written to
public/sfx/<name>_<v>.mp3. lib/sfx-data.ts lists the takes of every sound and their lengths.
"""
import json
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path

import av
import numpy as np
from scipy.signal import lfilter, resample_poly

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "scripts/el-raw"
OUT = ROOT / "public/sfx"
DATA = ROOT / "lib/sfx-data.ts"
ENV = ROOT.parent / "clawby-42-film/.env"
SR = 48000
TARGET = -18.0  # LUFS, the loudest 100 ms of every take


@dataclass
class Def:
    name: str
    text: str
    sec: float  # asked of the model (0.5 at least)
    v: int = 1  # takes
    keep: float = 0.0  # seconds kept from the event's start (0 = to the natural end)
    lead: str = "onset"  # trim to the first transient, or keep the whole build ("start")
    inf: float = 0.6


DEFS = [
    # ── the printer and the ticket ──
    Def("print", "A small thermal ticket printer printing a ticket: fast rhythmic mechanical strokes and paper feeding steadily, close and dry, stopping cleanly", 1.7, keep=1.6),
    Def("feed", "One single short paper feed stroke from a small receipt printer, a quick mechanical zip, close and dry", 0.5, v=3, keep=0.16),
    Def("fly", "A stiff paper ticket whipped quickly through the air, one short light papery swish", 0.5, v=2, keep=0.45),
    Def("slot_in", "A card pushed into a machine slot: a short smooth slide, then a solid mechanical clunk as it locks in", 0.8, keep=0.75),
    Def("slot_out", "A machine ejecting a card from its slot: a springy mechanical clack and a short slide out", 0.6, keep=0.55),
    # ── the camera and the screen ──
    Def("move_in", "A smooth soft airy whoosh travelling forward for one second, gentle cinematic movement, no impact", 1.2, lead="start", keep=1.2),
    Def("move_out", "A smooth soft airy whoosh pulling backward for one second, gentle and fading away, no impact", 1.0, lead="start", keep=1.0),
    Def("crt_on", "An old cathode ray tube television switching on: a soft thunk, a rising high whine and a light static crackle", 0.9, keep=0.9),
    Def("crt_off", "An old cathode ray tube television switching off: a click, a falling whine and a small static pop", 0.7, keep=0.65),
    # ── the keyboard ──
    Def("key", "One single mechanical keyboard key pressed and released, a crisp soft click-clack, close and dry", 0.5, v=4, keep=0.14),
    # ── the props that answer the pointer ──
    Def("acrylic", "A small clear acrylic plastic stand wobbling on a wooden desk, a short light rattle that settles quickly", 0.6, v=3, keep=0.5),
    Def("coin", "A single thick metal coin tapped and settling on a wooden tray, a short bright clink", 0.5, v=3, keep=0.4),
    Def("trophy", "A small metal trophy cup nudged on a shelf, a soft hollow metallic ting that rings briefly", 0.8, keep=0.75),
    Def("card", "A stiff paper card pinned to a wall swinging once and brushing the wall, a soft papery flick", 0.5, v=2, keep=0.4),
    Def("radio", "A vintage radio dial turned one notch: a short burst of static with a tiny tuning chirp, lo-fi", 0.6, v=2, keep=0.5),
    Def("antenna", "A thin metal radio antenna flicked with a finger, a short springy metallic twang that wobbles out", 0.6, keep=0.55),
    Def("lamp", "A desk lamp switched on: one crisp toggle click with a faint metallic creak of the lamp arm", 0.5, keep=0.4),
    Def("block", "A solid plastic block hopping once on a wooden desk, a short dull tap", 0.5, v=2, keep=0.3),
    Def("tumbler", "A steel insulated drinking tumbler with ice nudged on a desk: a short hollow metallic knock and a small ice rattle", 0.7, keep=0.6),
    Def("cap", "A soft fabric baseball cap patted once with a hand, a short muffled cloth pat", 0.5, keep=0.3),
    Def("note", "A paper sticky note fluttering once, a short crisp paper flap", 0.5, v=2, keep=0.35),
    Def("mascot", "A cute small toy robot greeting: two quick friendly rising electronic chirps", 0.6, keep=0.55),
]


def key() -> str:
    m = re.search(r"^ELEVEN_LABS_NEW_API_KEY\s*=\s*[\"']?([^\"'\s]+)", ENV.read_text(), re.M)
    if not m:
        raise SystemExit(f"no ELEVEN_LABS_NEW_API_KEY in {ENV}")
    return m.group(1)


def generate(d: Def, path: Path) -> None:
    body = json.dumps({"text": d.text, "duration_seconds": max(0.5, d.sec), "prompt_influence": d.inf,
                       "model_id": "eleven_text_to_sound_v2"}).encode()
    for attempt in range(4):
        req = urllib.request.Request("https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_192",
                                     data=body, method="POST",
                                     headers={"xi-api-key": key(), "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                path.write_bytes(r.read())
                return
        except urllib.error.HTTPError as e:
            msg = e.read()[:300].decode("utf8", "replace")
            if e.code == 429 or e.code >= 500:
                time.sleep(4 * (attempt + 1))
                continue
            raise SystemExit(f"{d.name}: {e.code} {msg}")
    raise SystemExit(f"{d.name}: gave up after retries")


def decode(path: Path) -> np.ndarray:
    """Mono float at SR."""
    c = av.open(str(path))
    rs = av.AudioResampler(format="fltp", layout="mono", rate=SR)
    out = []
    for fr in c.decode(audio=0):
        for r in rs.resample(fr):
            out.append(r.to_ndarray()[0])
    for r in rs.resample(None):
        out.append(r.to_ndarray()[0])
    c.close()
    return np.concatenate(out).astype(np.float64)


def k_weight(x: np.ndarray) -> np.ndarray:
    # BS.1770 at 48 kHz: the head shelf, then the RLB high-pass
    x = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x)
    return lfilter([1.0, -2.0, 1.0], [1, -1.99004745483398, 0.99007225036621], x)


def momentary(x: np.ndarray, win: float = 0.1) -> float:
    """The loudest window, in LUFS (mono)."""
    k = k_weight(x) ** 2
    n = max(1, int(win * SR))
    if len(k) <= n:
        p = k.mean()
    else:
        c = np.concatenate([[0.0], np.cumsum(k)])
        p = ((c[n:] - c[:-n]) / n).max()
    return -0.691 + 10 * np.log10(max(p, 1e-12))


def shape(d: Def, x: np.ndarray) -> np.ndarray:
    env = np.abs(x)
    n = int(0.005 * SR)
    sm = np.convolve(env, np.ones(n) / n, mode="same")
    peak = sm.max()
    start = 0
    if d.lead == "onset":
        # the first moment the sound rises past a tenth of its peak, less 4 ms of air
        hit = int(np.argmax(sm > 0.1 * peak))
        start = max(0, hit - int(0.004 * SR))
    x = x[start:]
    if d.keep:
        x = x[: int(d.keep * SR)]
    else:
        tail = np.nonzero(sm[start:] > 0.01 * peak)[0]
        x = x[: (tail[-1] if len(tail) else len(x)) + int(0.03 * SR)]
    # 2 ms in, and a tail fade over the last 30% (60 ms at least), so nothing clicks
    fi = int(0.002 * SR)
    x[:fi] *= np.linspace(0, 1, fi)
    fo = min(len(x), max(int(0.06 * SR), int(0.3 * len(x))))
    x[-fo:] *= np.cos(np.linspace(0, np.pi / 2, fo)) ** 2
    g = 10 ** ((TARGET - momentary(x)) / 20)
    x = x * g
    top = np.abs(x).max()
    if top > 0.89:
        x *= 0.89 / top
    return x


def write_mp3(x: np.ndarray, path: Path) -> None:
    y = resample_poly(x, 147, 160)  # 48000 -> 44100
    c = av.open(str(path), "w")
    st = c.add_stream("libmp3lame", rate=44100)
    st.bit_rate = 128000
    st.layout = "mono"
    fr = av.AudioFrame.from_ndarray(y.astype(np.float32)[None, :], format="fltp", layout="mono")
    fr.sample_rate = 44100
    fifo = av.AudioFifo()
    fifo.write(fr)
    size = st.codec_context.frame_size or 1152
    pts = 0
    while fifo.samples >= size:
        f = fifo.read(size)
        f.pts = pts
        pts += size
        for pk in st.encode(f):
            c.mux(pk)
    if fifo.samples:
        f = fifo.read()
        f.pts = pts
        for pk in st.encode(f):
            c.mux(pk)
    for pk in st.encode():
        c.mux(pk)
    c.close()


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = [(d, i, RAW / f"{d.name}_{i}.mp3") for d in DEFS for i in range(d.v)]
    todo = [j for j in jobs if not j[2].exists()]
    print(f"{len(jobs)} takes, {len(todo)} to generate")
    with ThreadPoolExecutor(3) as ex:
        list(ex.map(lambda j: generate(j[0], j[2]), todo))
    table = {}
    for d in DEFS:
        takes = []
        for i in range(d.v):
            x = shape(d, decode(RAW / f"{d.name}_{i}.mp3"))
            name = f"{d.name}_{i}.mp3"
            write_mp3(x, OUT / name)
            takes.append(dict(file=name, sec=round(len(x) / SR, 3)))
            print(f"  {name:16s} {len(x) / SR:5.2f} s  loudest 100 ms {momentary(x):6.1f} LUFS  peak {20 * np.log10(np.abs(x).max()):5.1f} dBFS  {(OUT / name).stat().st_size / 1000:5.1f} kB")
        table[d.name] = takes
    lines = ["// Written by scripts/sfx_el.py: the takes of every recorded sound in public/sfx, and their lengths in seconds.",
             "export const SFX_TAKES = {"]
    for name, takes in table.items():
        lines.append(f"  {name}: [" + ", ".join(f'{{ file: "{t["file"]}", sec: {t["sec"]} }}' for t in takes) + "],")
    lines.append("} as const;")
    DATA.write_text("\n".join(lines) + "\n")
    print("wrote", DATA, sum(len(t) for t in table.values()), "takes,", round(sum((OUT / t["file"]).stat().st_size for ts in table.values() for t in ts) / 1000), "kB in all")


if __name__ == "__main__":
    main()
