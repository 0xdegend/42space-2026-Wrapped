"""42's brand film, made into a loop for the booth's window.
  ~/.local/bin/uv run --python 3.12 --no-project --with av --with numpy --with opencv-python-headless --with pillow \
      python -I scripts/track_loop.py ../42space-video.mp4

The film (15 s, one shot, from X) is not a loop: its camera drifts up about 38 px from start to end and the ships,
flags and clouds end somewhere else, so a plain repeat jumps. Two steps fix that:
  1. the drift is measured (ORB matches onto frame 0, RANSAC so the moving things fall out, a cubic through the
     samples) and taken out, each frame cropped to the rows every frame still has and scaled back to full size;
  2. the last FADE frames dissolve into the first FADE frames, which are then dropped from the head, so the last
     frame of the file is one frame before its first. The dissolve is a morph (see below), so the foreground,
     which the camera's move shifted against the steadied planet, does not double.
Writes public/art/track.mp4 (no sound), public/art/track-still.jpg (the loop's first frame, shown until the film
plays) and prints the size of the seam against an ordinary frame-to-frame step.
"""
import sys
from pathlib import Path

import av
import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "42space-video.mp4"
FADE = 60  # frames, 2 s: the foreground (crowd, pillars) has parallax the steadying cannot remove, so the dissolve is slow

c = av.open(str(SRC))
v = c.streams.video[0]
fps = v.average_rate
frames = [f.to_ndarray(format="rgb24") for f in c.decode(v)]
c.close()
n = len(frames)
H, W = frames[0].shape[:2]

# 1. the camera's drift, in pixels down the frame, against frame 0
orb = cv2.ORB_create(4000)
gray = lambda i: cv2.cvtColor(frames[i], cv2.COLOR_RGB2GRAY)
k0, d0 = orb.detectAndCompute(gray(0), None)
bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
ts, ys = [0], [0.0]
for i in list(range(6, n, 6)) + [n - 1]:
    k, d = orb.detectAndCompute(gray(i), None)
    m = bf.match(d0, d)
    a = np.float32([k0[x.queryIdx].pt for x in m])
    b = np.float32([k[x.trainIdx].pt for x in m])
    M, _ = cv2.estimateAffinePartial2D(a, b, method=cv2.RANSAC, ransacReprojThreshold=2.0)
    ts.append(i)
    ys.append(float(M[1, 2] + M[1, 0] * W / 2 + (M[1, 1] - 1) * H / 2))  # where frame 0's centre sits in frame i
fit = np.polyfit(ts, ys, 3)
drift = np.polyval(fit, np.arange(n))
drift -= drift.min()
room = float(drift.max())
print(f"{n} frames {W}x{H} at {float(fps):.0f} fps; drift {room:.1f} px; fit error {np.abs(np.polyval(fit, ts) - ys).mean():.2f} px")

keep_h = int(np.floor(H - room))
keep_w = int(round(keep_h * W / H))
x0 = (W - keep_w) // 2


def steady(i: int) -> np.ndarray:
    M = np.float32([[1, 0, -x0], [0, 1, -drift[i]]])
    cut = cv2.warpAffine(frames[i], M, (keep_w, keep_h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return cv2.resize(cut, (W, H), interpolation=cv2.INTER_LANCZOS4)


still = [steady(i) for i in range(n)]

# 2. the dissolve: the tail fades into the head, and the head is dropped.
# A plain dissolve doubles the foreground (the crowd, the pillars, the banners, the airship), because the camera's
# move left it about 40 px from where it began while the planet behind was steadied. So the dissolve is a morph:
# the still part of that offset is measured once (optical flow between each tail frame and the head frame it meets,
# the median over time so ships and flags drop out, then smoothed), and through the dissolve the tail slides along
# it while the head slides back, so every fixed thing stays single and only the moving things cross-fade.
m = n - FADE  # tail frame i meets head frame i - m
half = lambda im: cv2.resize(cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), (W // 2, H // 2), interpolation=cv2.INTER_AREA)
flows = []
for i in range(m, n, 4):
    flows.append(cv2.calcOpticalFlowFarneback(half(still[i]), half(still[i - m]), None, 0.5, 6, 45, 5, 7, 1.5, 0))
flow = np.median(np.stack(flows), axis=0)
flow = cv2.GaussianBlur(flow, (0, 0), 7)
flow = cv2.resize(flow, (W, H), interpolation=cv2.INTER_LINEAR) * 2.0
print(f"morph: the fixed foreground sits up to {float(np.hypot(flow[..., 0], flow[..., 1]).max()):.0f} px from its start; median {float(np.median(np.hypot(flow[..., 0], flow[..., 1]))):.1f} px")
gx, gy = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))


def slide(im: np.ndarray, k: float) -> np.ndarray:
    """The picture with everything moved k of the way along the flow."""
    return cv2.remap(im, gx - k * flow[..., 0], gy - k * flow[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


out = []
for j in range(m):
    i = j + FADE
    if i < m:
        out.append(still[i])
    else:
        t = (i - m + 1) / (FADE + 1)
        t = t * t * (3 - 2 * t)
        a, b = slide(still[i], t).astype(np.float32), slide(still[i - m], t - 1).astype(np.float32)
        out.append(np.clip(a * (1 - t) + b * t, 0, 255).astype(np.uint8))

d = lambda a, b: float(np.abs(a.astype(np.int16) - b.astype(np.int16)).mean())
step = float(np.median([d(out[i], out[i + 1]) for i in range(len(out) - 1)]))
print(f"loop: {len(out)} frames, {len(out) / float(fps):.2f} s; seam {d(out[-1], out[0]):.2f} against a usual step of {step:.2f} (the source's seam: {d(frames[-1], frames[0]):.2f})")

dst = ROOT / "public/art/track.mp4"
o = av.open(str(dst), "w", options={"movflags": "faststart"})
st = o.add_stream("libx264", rate=fps)
ew, eh = W - W % 2, H - H % 2
st.width, st.height, st.pix_fmt = ew, eh, "yuv420p"
st.options = {"crf": "27", "preset": "slow", "g": "48", "bf": "2"}  # about the source's bitrate: it is a window, not the hero
for i, fr in enumerate(out):
    f = av.VideoFrame.from_ndarray(fr[:eh, :ew], format="rgb24")
    f.pts = i
    for pk in st.encode(f):
        o.mux(pk)
for pk in st.encode():
    o.mux(pk)
o.close()
Image.fromarray(out[0]).save(ROOT / "public/art/track-still.jpg", quality=90)
print("wrote", dst, round(dst.stat().st_size / 1e6, 2), "MB")
