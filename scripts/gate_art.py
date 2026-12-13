# The gate's coins for the web. Reads what `blender/room.py -- coins blender/out/gate` rendered and writes
# public/art/gate: coin-btc|eth|sol.webp (the blank coin, lit by the room) and coins.json (where the coin's face
# is in that picture, as fractions of its side, so the page can lay the token's mark on it and turn it).
#
#   uv run --python 3.12 --no-project --with pillow python -I scripts/gate_art.py [size]
import json, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(HERE, "blender", "out", "gate")
OUT = os.path.join(HERE, "public", "art", "gate")
size = int(sys.argv[1]) if len(sys.argv) > 1 else 384
os.makedirs(OUT, exist_ok=True)

geo = json.load(open(os.path.join(SRC, "coins.json")))
S = geo["size"]
# the mark covers the flat of the face and stops where its bevel begins (the bevel is 6% of the face's radius)
FLAT = 0.94
out = dict(cx=round(geo["cx"] / S, 4), cy=round(geo["cy"] / S, 4), rx=round(geo["rx"] * FLAT / S, 4), ry=round(geo["ry"] * FLAT / S, 4),
           rim=round(geo["rim"] / S, 4), foot=round(geo["foot"] / S, 4))
json.dump(out, open(os.path.join(OUT, "coins.json"), "w"), indent=1)
for name in ("btc", "eth", "sol"):
    im = Image.open(os.path.join(SRC, f"coin-{name}.png")).convert("RGBA").resize((size, size), Image.LANCZOS)
    dst = os.path.join(OUT, f"coin-{name}.webp")
    im.save(dst, "WEBP", quality=86, method=6)
    print(name, os.path.getsize(dst), "bytes")
print(out)
