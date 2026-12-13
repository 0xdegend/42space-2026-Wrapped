"""The share card's still art: lavender paper with rays, colour blooms and grain, and two props from the room
(the terminal and the trophy, rendered on clear backgrounds by `blender/room.py -- cutout`).

Writes into public/art/card/:
  paper.jpg      the paper alone (the summary screen lays the props on it itself, in either orientation)
  terminal.webp  the terminal, turned, with its soft shadow
  trophy.webp    the trophy, turned, with its soft shadow
  wide.jpg       paper + both props at 1200 x 630: the backdrop of the image X shows (app/card/[address])

Run: uv run --python 3.12 --no-project --with numpy --with pillow python -I scripts/card_art.py
"""
import os
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "blender", "out", "card")
OUT = os.path.join(HERE, "..", "public", "art", "card")
W, H = 1200, 630
PAPER = (245, 239, 255)


def hexc(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32)


def paper(w, h, seed=42):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    img = np.empty((h, w, 3), dtype=np.float32)
    img[:] = PAPER
    # blooms: the booth's golden hour in the corners (sun top left, neon bottom right, sky between)
    for cx, cy, rad, col, a in (
        (0.02, 0.02, 0.46, "#FFCF8F", 0.62), (1.0, 1.0, 0.52, "#F39BFF", 0.60), (0.0, 1.0, 0.44, "#B79BFF", 0.55),
        (1.0, 0.0, 0.42, "#C4A8FF", 0.50), (0.62, 1.08, 0.34, "#FFB8D9", 0.35),
    ):
        d = np.hypot((xx / w - cx) * (w / h), yy / h - cy) / (rad * w / h)
        k = np.clip(1 - d, 0, 1) ** 2.2 * a
        img += (hexc(col) - img) * k[..., None]
    # rays from behind the title: hairlines every 6 degrees, fading toward the middle
    ox, oy = w * 0.5, h * 0.36
    dx, dy = xx - ox, yy - oy
    r = np.hypot(dx, dy)
    th = np.arctan2(dy, dx)
    step = np.radians(6.0)
    off = (th / step - np.round(th / step)) * step
    dist = np.abs(np.sin(off)) * r
    ray = np.clip(1.15 - dist, 0, 1) * np.clip((r - 0.10 * w) / (0.25 * w), 0, 1) * 0.10
    img += (hexc("#6C41CC") - img) * ray[..., None]
    # grain: fine, a touch coarser underneath
    rng = np.random.default_rng(seed)
    fine = rng.normal(0, 4.2, (h, w)).astype(np.float32)
    coarse = np.asarray(Image.fromarray(rng.normal(0, 1, (h // 3 + 1, w // 3 + 1)).astype(np.float32)).resize((w, h), Image.BICUBIC)) * 2.4
    img += (fine + coarse)[..., None]
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


def prop(name, height, turn, shadow=(16, 22), blur=20, alpha=0.30):
    """A cut-out trimmed, scaled to `height` px, turned `turn` degrees (clockwise), with its shadow underneath."""
    im = Image.open(os.path.join(SRC, name)).convert("RGBA")
    im = im.crop(im.getbbox())
    im = im.resize((round(im.width * height / im.height), height), Image.LANCZOS)
    im = im.rotate(-turn, resample=Image.BICUBIC, expand=True)
    pad = blur * 3 + max(shadow)
    canvas = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0))
    a = Image.new("L", canvas.size, 0)
    a.paste(im.getchannel("A"), (pad + shadow[0], pad + shadow[1]))
    a = a.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: int(v * alpha))
    sh = Image.new("RGBA", canvas.size, (58, 26, 112, 0))
    sh.putalpha(a)
    canvas = Image.alpha_composite(canvas, sh)
    canvas.alpha_composite(im, (pad, pad))
    return canvas


def main():
    os.makedirs(OUT, exist_ok=True)
    p = paper(W, H)
    p.save(os.path.join(OUT, "paper.jpg"), quality=88, optimize=True)
    # at twice the card's size for sharp screens; the wide backdrop uses them at half
    term = prop("terminal.png", 620, 9, shadow=(30, 40), blur=36)
    trophy = prop("trophy.png", 470, -13, shadow=(24, 32), blur=30)
    term.save(os.path.join(OUT, "terminal.webp"), quality=88, method=6)
    trophy.save(os.path.join(OUT, "trophy.webp"), quality=88, method=6)
    wide = p.convert("RGBA")
    for im, (cx, cy) in ((term, (1082, 122)), (trophy, (58, 530))):
        s = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
        wide.alpha_composite(s, (cx - s.width // 2, cy - s.height // 2))
    wide.convert("RGB").save(os.path.join(OUT, "wide.jpg"), quality=90, optimize=True)
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, "kB", Image.open(os.path.join(OUT, f)).size)


main()
