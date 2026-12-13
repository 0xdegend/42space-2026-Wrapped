# The Chinese display face for the web: Smiley Sans (得意黑, atelier Anchor, SIL Open Font License) cut down to the
# Chinese characters the app's own words use, so it is about 50 kB instead of 2.6 MB.
#
#   uv run --python 3.12 --no-project --with fonttools --with brotli python -I scripts/zh_font.py
#
# Reads every Chinese character in lib/i18n.ts, components/ and app/ and writes public/fonts/WrappedSC-Oblique.woff2
# (the page: "Wrapped SC" in app/globals.css) and .ttf (the card route: the image renderer cannot read woff2).
# Run it again after changing any Chinese copy; a character that is not in the file falls back to the system's face.
# The cut-down font is renamed, as the licence asks of a modified version (Smiley and 得意黑 are reserved names).
import os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(HERE, "blender", "tex", "fonts", "SmileySans-Oblique.ttf")
OUT = os.path.join(HERE, "public", "fonts")
CJK = re.compile(r"[⺀-⿿　-〿㐀-䶿一-鿿＀-￯]")

chars = set("，。：；！？、（）《》“”‘’…·年月日第名个")  # punctuation and the commonest counters, whatever the copy says
for root in ("lib", "components", "app"):
    for d, _, files in os.walk(os.path.join(HERE, root)):
        for f in files:
            if f.endswith((".ts", ".tsx")):
                chars.update(CJK.findall(open(os.path.join(d, f), encoding="utf-8").read()))
have = set(TTFont(SRC).getBestCmap())
missing = sorted(c for c in chars if ord(c) not in have)
print(len(chars), "characters;", "not in the face:" if missing else "all in the face", "".join(missing))

for ext, flavor in (("woff2", "woff2"), ("ttf", None)):
    font = TTFont(SRC)
    opt = subset.Options()
    opt.layout_features = ["*"]
    opt.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    opt.notdef_outline = True
    sub = subset.Subsetter(opt)
    sub.populate(unicodes=[ord(c) for c in chars if ord(c) in have])
    sub.subset(font)
    for rec in font["name"].names:
        if rec.nameID in (1, 4, 16):
            rec.string = "Wrapped SC"
        elif rec.nameID == 6:
            rec.string = "WrappedSC-Oblique"
        elif rec.nameID == 3:
            rec.string = "WrappedSC-Oblique; a subset of Smiley Sans Oblique 2.0.1"
    font.flavor = flavor
    dst = os.path.join(OUT, f"WrappedSC-Oblique.{ext}")
    font.save(dst)
    print(dst, os.path.getsize(dst), "bytes")
