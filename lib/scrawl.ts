// The 42 scrawl: the centreline of 42's official logo (98 x 56 px), one continuous marker stroke.
// Same points as blender/room.py, so the neon on the wall and the mark on the screen are the same drawing.
const P: [number, number][] = [
  [22.4, 41.85], [29.3, 36.1], [38.05, 28.9], [46.4, 22.0], [53.45, 16.3], [56.0, 14.0], [52.9, 15.7], [46.4, 18.9], [40.15, 21.7], [32.3, 24.3], [22.75, 26.5], [12.7, 28.0],
  [9.7, 27.8], [21.1, 28.0], [35.5, 27.95], [51.0, 27.5], [57.3, 26.0], [61.8, 24.1], [66.4, 20.9], [69.8, 18.1], [75.05, 15.3], [80.1, 14.0], [83.9, 14.6], [85.2, 15.75],
  [85.6, 17.85], [84.25, 20.7], [77.45, 25.7], [71.05, 30.1], [63.75, 34.9], [58.35, 38.5], [53.4, 41.9], [56.1, 42.5], [72.8, 42.5], [88.8, 42.5],
];

function catmull(per = 8) {
  const out: [number, number][] = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(i - 1, 0)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(i + 2, P.length - 1)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (j: 0 | 1) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      out.push([f(0), f(1)]);
    }
  }
  out.push(P[P.length - 1]);
  return out;
}

export const SCRAWL_PATH = catmull()
  .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`)
  .join("");
