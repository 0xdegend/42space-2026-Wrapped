# note.py: the writing on the monitor's sticky note, as ink on a clear sheet.
#   uv run --no-project --with pillow python -I blender/tools/note.py ["line one|line two|line three"]
#   uv run --no-project --with pillow python -I blender/tools/note.py --zh ["第一行|第二行|第三行"]
# Writes blender/tex/note-text.png (for Blender's review stills) and public/art/note.png (the app lays it over the
# baked paper, so the words stay sharp whatever the atlas does); with --zh, public/art/note-zh.png, the note a
# Chinese visitor sees. The hand is Caveat Brush, and Ma Shan Zheng for a line with Chinese in it (both SIL Open
# Font License, blender/tex/fonts). Change the words here, run it, and reload: no bake is needed.
import math
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent.parent
ZH = "--zh" in sys.argv
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
LINES = (ARGS[0] if ARGS else "42space|年度回顾|来啦！" if ZH else "It's time|for 42space|Wrapped!").split("|")
FONTS = ROOT / "blender/tex/fonts"


def hand(line, size):
    """The pen for a line: the brush hand for Chinese (set a little smaller: its characters fill their boxes)."""
    if re.search(r"[\u4e00-\u9fff]", line):
        return ImageFont.truetype(str(FONTS / "MaShanZheng-Regular.ttf"), round(size * 0.9))
    return ImageFont.truetype(str(FONTS / "CaveatBrush-Regular.ttf"), size)


INK = (51, 32, 92)
S = 768  # the sheet; the top fifth is the glued strip and stays clear

im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
g = ImageDraw.Draw(im)
size = 240
while True:
    if max(g.textlength(l, font=hand(l, size)) for l in LINES) <= S * 0.84 and size * 1.0 * len(LINES) <= S * 0.66:
        break
    size -= 4
y = S * 0.17
for k, l in enumerate(LINES):
    # each line on its own sheet, turned a degree or two, as a hand does
    ft = hand(l, size)
    w = int(g.textlength(l, font=ft)) + 40
    row = Image.new("RGBA", (w, int(size * 1.5)), (0, 0, 0, 0))
    ImageDraw.Draw(row).text((20, int(size * 0.1)), l, font=ft, fill=INK + (255,))
    row = row.rotate((-2.5, 1.5, -1.0)[k % 3], resample=Image.BICUBIC, expand=True)
    im.alpha_composite(row, (int((S - row.width) / 2 + (-10, 14, 0)[k % 3]), int(y)))
    y += size * 0.98
# a quick stroke under the last line
pts = [(S * 0.2 + t * S * 0.6, y + size * 0.42 + math.sin(t * 7) * 5 - t * 10) for t in [i / 40 for i in range(41)]]
g.line(pts, fill=INK + (235,), width=int(size * 0.07), joint="curve")
for p in ((ROOT / "public/art/note-zh.png",) if ZH else (ROOT / "blender/tex/note-text.png", ROOT / "public/art/note.png")):
    im.save(p)
print("wrote note text", im.size, "font size", size, LINES)
