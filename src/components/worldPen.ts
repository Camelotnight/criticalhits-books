// Build-time helpers for the World page drawings (2026-12-06).
//
// 1. Natural scatter: the belt, the two Trojan swarms and the Patroclus cluster dots are placed from
//    measured raindrops (src/data/natural-scatter.json) instead of a random-number formula.
// 2. Pen pressure: the author's pen strokes in Hektor, the Patroclus pair and Minerva's cross-section keep every point where it
//    was drawn, and only their width and ink vary, read from a pressure field cut from the same rain
//    (src/data/pen-pressure.json).
import { inflateSync } from 'node:zlib';
import scatterData from '../data/natural-scatter.json';
import pressureData from '../data/pen-pressure.json';

type Pt = [number, number, number];
const B = scatterData.blocks;
const n1 = (n: number) => String(Number(n.toFixed(1)));
const n2 = (n: number) => String(Number(n.toFixed(2))).replace(/^(-?)0\./, '$1.');

// ---- The system map's belt and swarms.
export function systemScatter(): string {
  const dots = (pts: number[][], opacity: string) =>
    (pts as Pt[]).map(([x, y, r]) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n2(r)}" fill="#C3B8A3" opacity="${opacity}"/>`).join('');
  return dots(B.belt.points, '.28') + dots(B.swarm_l4.points, '.6') + dots(B.swarm_l5.points, '.6');
}

// ---- The Patroclus clusters: each hub keeps its circle, and its three stamped dots become that hub's
// three measured neighbours.
// One measured dot lands on the "melted-ice habitats" label, so it is mirrored to the far side of its hub.
const NUDGE: Record<string, number> = { '145.6,171.7': 128.3 };
export function clusterDots(markup: string): string {
  let i = 0;
  return markup.replace(/<path d="M[\d.]+ [\d.]+h\.1M[\d.]+ [\d.]+h\.1M[\d.]+ [\d.]+h\.1" stroke="#c3b8a3" stroke-width="1\.6" stroke-linecap="round"\/>/g, () => {
    const c = B.patroclus_clusters.clusters[i++];
    return (c.dots as Pt[]).map(([x, y0, r]) => [x, NUDGE[`${x},${y0}`] ?? y0, r]).map(([x, y, r]) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n2(r)}" fill="#c3b8a3"/>`).join('');
  });
}

// ---- Pen pressure.
type Grid = { x0: number; y0: number; step: number; cols: number; rows: number; data: string };
const fields = new Map<string, (x: number, y: number) => number>();
type Key = 'hektor' | 'patroclus' | 'minerva' | 'callisto' | 'l4' | 'corridor';
// Drawings with no field of their own, as [left, top, size] of the square the Patroclus field is laid over.
const BORROW: Partial<Record<Key, [number, number, number]>> = { minerva: [35, 70, 430], callisto: [90, 180, 400], l4: [0, -120, 800], corridor: [0, -120, 800] };
// Minerva's cross-section (layer 3), Callisto (layer 4), the L4 view and the corridor have no field of their own: their strokes read
// the Patroclus field, with the drawing's extent laid over the whole grid.
function field(key: Key): (x: number, y: number) => number {
  let f = fields.get(key);
  if (f) return f;
  const ext = BORROW[key];
  if (ext) {
    const g = pressureData.patroclus as Grid, src = field('patroclus');
    const sx = ((g.cols - 1) * g.step) / ext[2], sy = ((g.rows - 1) * g.step) / ext[2];
    f = (x, y) => src(g.x0 + (x - ext[0]) * sx, g.y0 + (y - ext[1]) * sy);
    fields.set(key, f);
    return f;
  }
  const g = pressureData[key] as Grid, raw = inflateSync(Buffer.from(g.data, 'base64'));
  const v = (c: number, r: number) => raw[r * g.cols + c] / 255;
  f = (x, y) => {
    const gx = Math.max(0, Math.min((x - g.x0) / g.step, g.cols - 1)), gy = Math.max(0, Math.min((y - g.y0) / g.step, g.rows - 1));
    const c0 = Math.min(Math.floor(gx), g.cols - 2), r0 = Math.min(Math.floor(gy), g.rows - 2), u = gx - c0, w = gy - r0;
    return (v(c0, r0) * (1 - u) + v(c0 + 1, r0) * u) * (1 - w) + (v(c0, r0 + 1) * (1 - u) + v(c0 + 1, r0 + 1) * u) * w;
  };
  fields.set(key, f);
  return f;
}
const S = (a: number, b: number, t: number) => { const u = Math.max(0, Math.min((t - a) / (b - a), 1)); return u * u * (3 - 2 * u); };
// A firm pen-down and a lift at the end.
const taper = (t: number) => (0.8 + 0.2 * S(0, 0.15, t)) * (1 - 0.55 * S(0.65, 1, t));
// Stroke width and ink of each pen class, as set in the component's styles.
const PEN: Record<string, [number, number]> = { chat: [0.8, 0.4], cdash: [2.1, 0.6], cthick: [1.5, 0.7] };
const DOT: Record<string, [number, number]> = { cdot: [1.5, 0.6], 'cdot cfine': [1.25, 0.7], cpen: [1.5, 0.55] };

// One stroke as one filled outline of varying width with round caps, so it never inks over itself.
function outline(pts: number[][], width: number, p: (x: number, y: number) => number): [string, number] {
  const n = pts.length, len = [0];
  for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[n - 1] || 1;
  let mean = 0;
  const L: number[][] = [], Rr: number[][] = [], h: number[] = [];
  const q = (v: number) => Math.round(v * 10);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d;
    const pr = p(pts[i][0], pts[i][1]);
    mean += pr / n;
    const hw = (width * (0.55 + 0.8 * pr) * taper(len[i] / total)) / 2;
    h.push(hw);
    L.push([q(pts[i][0] + nx * hw), q(pts[i][1] + ny * hw)]);
    Rr.push([q(pts[i][0] - nx * hw), q(pts[i][1] - ny * hw)]);
  }
  // Written as steps from one rounded point to the next (tenths of a unit), which halves the path data
  // and cannot drift, because each step is the difference of two rounded positions.
  const t = (v: number) => { const s = String(v / 10).replace(/^(-?)0\./, '$1.'); return s; };
  const pair = (dx: number, dy: number) => t(dx) + (dy < 0 ? '' : ' ') + t(dy);
  let cur = L[0], out = `M${t(cur[0])} ${t(cur[1])}`, run = '';
  const step = (to: number[]) => { run += (run && to[0] - cur[0] >= 0 ? ' ' : '') + pair(to[0] - cur[0], to[1] - cur[1]); cur = to; };
  const flush = () => { if (run) out += 'l' + run; run = ''; };
  const cap = (r: number, to: number[]) => { flush(); const s = n2(Math.max(r, 0.05)); out += `a${s} ${s} 0 0 0 ${pair(to[0] - cur[0], to[1] - cur[1])}`; cur = to; };
  for (let i = 1; i < n; i++) step(L[i]);
  cap(h[n - 1], Rr[n - 1]);
  for (let i = n - 2; i >= 0; i--) step(Rr[i]);
  cap(h[0], L[0]);
  return [out + 'z', mean];
}

// The points of one subpath. Straight runs keep the author's points as they are; a curved tail (Q) is
// followed along the same curve, and a bare tick (h.1) is a single touch of the pen.
function points(sub: string): number[][] {
  const pts: number[][] = [];
  for (const [, cmd, args] of ('M' + sub).matchAll(/([MLQh])([^MLQh]*)/g)) {
    const v = args.trim().split(/[ ,]+/).filter(Boolean).map(Number);
    if (cmd === 'M' || cmd === 'L') pts.push([v[0], v[1]]);
    else if (cmd === 'Q') {
      const [x0, y0] = pts[pts.length - 1];
      for (let k = 1; k <= 5; k++) { const t = k / 5, u = 1 - t; pts.push([u * u * x0 + 2 * u * t * v[0] + t * t * v[2], u * u * y0 + 2 * u * t * v[1] + t * t * v[3]]); }
    }
  }
  return pts;
}

// Points at a fixed spacing along a line, starting at its first point.
function along(pts: number[][], gap: number): number[][] {
  const out: number[][] = [];
  let next = 0, run = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], d = Math.hypot(x1 - x0, y1 - y0);
    while (next <= run + d && d > 0) { const u = (next - run) / d; out.push([x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]); next += gap; }
    run += d;
  }
  return out;
}

// Rewrites the pen-stroke paths in a piece of drawing markup. Everything else passes through untouched.
export function penPressure(markup: string, key: Key, only?: string[]): string {
  const p = field(key);
  return markup.replace(/<path class="(chat|cdash|cthick|cdot|cdot cfine|cpen)" d="([^"]+)"\/>/g, (m, cls: string, d: string) => {
    if (only && !only.includes(cls)) return m;
    const subs = d.split('M').filter(Boolean);
    if (cls === 'cdot' || cls === 'cdot cfine' || cls === 'cpen') {
      // A dot is a touch of the pen: its size and ink follow the pressure under it. Pressure is read in
      // sixteen steps, and the dots of one step share a path element.
      const [w0, ink0] = DOT[cls], steps = new Map<number, string>();
      // The dotted bands in the hulls (cpen) are one line drawn with a dot every 3.9 units: the same dots,
      // found by walking the line.
      const spots = cls === 'cpen' ? subs.flatMap((s) => along(points(s), 3.9)) : subs.map((s) => s.replace('h.1', '').trim().split(/[ ,]+/).map(Number));
      for (const [x, y] of spots) {
        const k = Math.round(p(x, y) * 15);
        steps.set(k, (steps.get(k) || '') + `M${n1(x)} ${n1(y)}h.1`);
      }
      return [...steps].sort((a, b) => a[0] - b[0]).map(([k, path]) => {
        const pr = k / 15;
        return `<path class="cinkd" stroke-width="${n2(w0 * (0.55 + 0.8 * pr))}" stroke-opacity="${n2(Math.min(ink0 * (0.75 + 0.5 * pr), 0.95))}" d="${path}"/>`;
      }).join('');
    }
    const [width, ink] = PEN[cls];
    // Strokes that share an ink value share one path element.
    const byInk = new Map<string, string>();
    for (const s of subs) {
      const pts = points(s);
      const [path, mean] = outline(pts, width, p), o = n2(Math.min(ink * (0.75 + 0.5 * mean), 0.95));
      byInk.set(o, (byInk.get(o) || '') + path);
    }
    return [...byInk].map(([o, path]) => `<path class="cink" fill-opacity="${o}" d="${path}"/>`).join('');
  });
}
