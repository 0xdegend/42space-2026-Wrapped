# keyline for the agent standees: the official cut-out over a hairline off-white offset silhouette
# (the print's white underbase showing at the edge, as on a real acrylic stand; a wide border reads as a sticker)
# diecut.py <project> [border as a fraction of the height, default 0.0038]
# needs pillow, numpy, scipy
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi
P = sys.argv[1]; K = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0038
for a in ('codex', 'claude', 'grok'):
    im = Image.open(f"{P}/blender/tex/agent-{a}.png").convert('RGBA')
    # pinholes in the cut-out (a few px of missing alpha inside the figure) take the colour around them,
    # so the keyline does not paint them white
    px = np.array(im); solid = px[:, :, 3] > 40
    lab, n = ndi.label(~solid)
    edge_labels = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    sizes = ndi.sum(~solid, lab, range(1, n + 1))
    pin = np.zeros_like(solid)
    for i, sz in enumerate(sizes):
        if (i + 1) not in edge_labels and sz <= 400:
            hole = ndi.binary_dilation(lab == i + 1, iterations=3)  # the hole and its soft rim
            ring = ndi.binary_dilation(hole, iterations=7) & ~hole & (px[:, :, 3] == 255)
            if ring.any():
                px[hole, :3] = np.median(px[ring][:, :3], axis=0).astype(np.uint8)
                px[hole, 3] = 255
                pin |= hole
    im = Image.fromarray(px)
    pad = 16
    big = Image.new('RGBA', (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0)); big.alpha_composite(im, (pad, pad))
    al = big.getchannel('A').point(lambda v: 255 if v > 40 else 0)
    r = max(2, round(im.height * K))
    al = al.filter(ImageFilter.MaxFilter(2 * r + 1))
    al = al.filter(ImageFilter.GaussianBlur(1.6)).point(lambda v: 0 if v < 96 else (255 if v > 160 else int((v - 96) * 255 / 64)))
    edge = Image.new('RGBA', big.size, (244, 238, 250, 255)); edge.putalpha(al)
    edge.alpha_composite(big)
    bb = edge.getbbox(); out = edge.crop(bb)
    out.save(f"{P}/blender/tex/standee-{a}.png"); out.save(f"{P}/public/art/standee-{a}.webp", quality=90, method=6)
    print(a, im.size, 'pinhole px', int(pin.sum()), 'border px', r, '->', out.size, round(out.width / out.height, 4))
