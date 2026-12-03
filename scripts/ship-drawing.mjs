// Projects the Cooper's Reach 3D model (src/scripts/ship-model.js) to the Ship page's two-view drawing.
// Rerun after changing the model:  node scripts/ship-drawing.mjs [trace.svg]
// Writes src/components/ship-drawing.svg (inlined by ShipSketch.astro), run through SVGO. With a path argument
// it also writes the hull linework alone, black on white on a US Letter page, for tracing by hand.
//
// Orthographic views: side (model z along the page, y up) and top (z along the page, x up). Bow left.
// Model units are metres. Each part's numbers are read out of ship-model.js, so the drawing follows the model.
import { readFileSync, writeFileSync } from 'node:fs';
import { optimize } from 'svgo';

const src = readFileSync(new URL('../src/scripts/ship-model.js', import.meta.url), 'utf8');
const grab = (re, what) => {
  const m = src.match(re);
  if (!m) throw new Error(`ship-drawing: could not find ${what} in ship-model.js`);
  return m;
};
const nums = (s) => s.split(',').map((v) => Number(eval(v.trim()))); // the model writes some sizes as expressions

// Hull: hexagonal sections [z, half-width, half-height]. Vertices at (±w, 0) (the chine) and (±0.55w, ±h).
const SECTIONS = JSON.parse(grab(/const sections = (\[\[.*?\]\]);/, 'hull sections')[1]);
// Drone sponsons: box('sponson', sx, sy, sz, ±x, y, z, ...)
const [spX, spY, spZ, spCx, spCy, spCz] = nums(grab(/box\('sponson', ([^,]+, [^,]+, [^,]+), s \* ([^,]+), ([^,]+), ([^,]+),/, 'sponsons').slice(1).join(','));
// Torch: reactor cylinder and nozzle cone (CylinderGeometry(rTop, rBottom, length); rotated so +y points to the bow)
const [rcR, , rcL] = nums(grab(/reactor = new THREE\.Mesh\(new THREE\.CylinderGeometry\(([^)]*)\)/, 'reactor')[1]);
const rcZ = nums(grab(/reactor\.position\.set\(([^)]*)\)/, 'reactor position')[1])[2];
const [nzTop, nzBot, nzL] = nums(grab(/nozzle = new THREE\.Mesh\(new THREE\.CylinderGeometry\(([^,]+, [^,]+, [^,]+),/, 'nozzle')[1]);
const nzZ = nums(grab(/nozzle\.position\.set\(([^)]*)\)/, 'nozzle position')[1])[2];
// Plasma lance at the bow
const [lnTop, lnBot, lnL] = nums(grab(/lance = new THREE\.Mesh\(new THREE\.CylinderGeometry\(([^,]+, [^,]+, [^,]+),/, 'lance')[1]);
const [, lnY, lnZ] = nums(grab(/lance\.position\.set\(([^)]*)\)/, 'lance position')[1]);
// RCS blocks on the hull shoulders
const RCS = JSON.parse(grab(/(\[\[9\.2[^\n]*?\]\])\.forEach/, 'RCS positions')[1]);
const rcsS = nums(grab(/box\('rcs', ([^,]+),/, 'RCS size')[1])[0];
// Interior boxes [sx, sy, sz, x, y, z]
const boxOf = (re, what) => nums(grab(re, what).slice(1, 7).join(','));
const CMD = boxOf(/box\('command', ([^,]+), ([^,]+), ([^,]+), ([^,]+), ([^,]+), ([^,]+),/, 'command deck');
const CARE = boxOf(/box\('caretaker', ([^,]+), ([^,]+), ([^,]+), ([^,]+), ([^,]+), ([^,]+),/, 'caretaker');
// Radiator headers and stowed collectors
const LDR = [...src.matchAll(/box\('ldr', ([^,]+), ([^,]+), ([^,]+), s \* ([^,]+), ([^,]+), ([^,]+),/g)].map((m) =>
  m.slice(1, 7).map((v) => Number(v.trim().replace('LDR_STOW_X', grab(/LDR_STOW_X = ([\d.]+)/, 'LDR_STOW_X')[1]).replace('LDR_STOW_Z', grab(/LDR_STOW_Z = (-?[\d.]+)/, 'LDR_STOW_Z')[1]))),
);
// Spin ring: drum radius and axial width
const DRUM_R = Number(grab(/const DRUM_R = ([\d.]+)/, 'DRUM_R')[1]);
const DRUM_W = Number(grab(/const DRUM_W = ([\d.]+)/, 'DRUM_W')[1]);

// ---------- profiles ----------
const lerp = (a, b, t) => a + (b - a) * t;
const hullAt = (z) => {
  for (let i = 0; i < SECTIONS.length - 1; i++) {
    const [z0, w0, h0] = SECTIONS[i], [z1, w1, h1] = SECTIONS[i + 1];
    if (z <= z0 && z >= z1) { const t = (z0 - z) / (z0 - z1); return [lerp(w0, w1, t), lerp(h0, h1, t)]; }
  }
  return null;
};
const BOW = SECTIONS[0][0], AFT = SECTIONS.at(-1)[0];
const cone = (zc, len, rFwd, rAft) => ({ z0: zc + len / 2, z1: zc - len / 2, r: (z) => lerp(rFwd, rAft, (zc + len / 2 - z) / len) });
const nozzle = cone(nzZ, nzL, nzTop, nzBot);
const lance = cone(lnZ, lnL, lnTop, lnBot);
const inZ = (z, a, b) => z <= Math.max(a, b) + 1e-9 && z >= Math.min(a, b) - 1e-9;

// Each part gives [low, high] across the view's vertical axis at z, or null. side: model y; top: model x.
const parts = {
  side: [
    (z) => { const s = hullAt(z); return s && [-s[1], s[1]]; },
    (z) => inZ(z, nozzle.z0, nozzle.z1) && [-nozzle.r(z), nozzle.r(z)],
    (z) => inZ(z, lance.z0, lance.z1) && [lnY - lance.r(z), lnY + lance.r(z)],
  ],
  top: [
    (z) => { const s = hullAt(z); return s && [-s[0], s[0]]; },
    (z) => inZ(z, nozzle.z0, nozzle.z1) && [-nozzle.r(z), nozzle.r(z)],
    (z) => inZ(z, lance.z0, lance.z1) && [-lance.r(z), lance.r(z)],
    (z) => inZ(z, spCz + spZ / 2, spCz - spZ / 2) && [-(spCx + spX / 2), spCx + spX / 2],
    ...RCS.map(([x, , rz]) => (z) => inZ(z, rz + rcsS / 2, rz - rcsS / 2) && [-(Math.abs(x) + rcsS / 2), Math.abs(x) + rcsS / 2]),
  ],
};
const breaks = [
  ...SECTIONS.map((s) => s[0]), nozzle.z0, nozzle.z1, lance.z0, lance.z1,
  spCz + spZ / 2, spCz - spZ / 2, ...RCS.flatMap(([, , rz]) => [rz + rcsS / 2, rz - rcsS / 2]),
].sort((a, b) => b - a);
const FRONT = Math.max(...breaks), BACK = Math.min(...breaks);
const envelope = (view) => {
  const at = (z) => {
    let lo = Infinity, hi = -Infinity;
    for (const p of parts[view]) { const r = p(z); if (r) { lo = Math.min(lo, r[0]); hi = Math.max(hi, r[1]); } }
    return [lo, hi];
  };
  const up = [], dn = [];
  for (const b of [...new Set(breaks)]) {
    for (const z of [b + 1e-6, b - 1e-6]) {
      if (z > FRONT || z < BACK) continue;
      const [lo, hi] = at(z);
      up.push([z, hi]); dn.push([z, lo]);
    }
  }
  return { up, dn };
};

// ---------- page ----------
const S = 9; // drawing units per metre
const X0 = 200; // page x of the bow (model z = BOW)
const px = (z) => X0 + (BOW - z) * S;
const SIDE_CY = 175, TOP_CY = 490;
const sy = (y) => SIDE_CY - y * S; // side view: model y up
const ty = (x) => TOP_CY - x * S; // top view: port (+x) up
const r1 = (v) => Math.round(v * 10) / 10;
const pt = ([a, b]) => `${r1(a)},${r1(b)}`;
const simplify = (pts) => {
  const u = pts.filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 0.05); // drop repeats
  const out = [u[0]];
  for (let i = 1; i < u.length - 1; i++) {
    const [ax, ay] = out.at(-1), [cx, cy] = u[i + 1], p = u[i];
    if (Math.abs((p[0] - ax) * (cy - ay) - (p[1] - ay) * (cx - ax)) / Math.hypot(cx - ax, cy - ay) > 0.2) out.push(p); // keep corners
  }
  out.push(u.at(-1));
  return out;
};
const outline = (view, Y) => {
  const { up, dn } = envelope(view);
  const pts = simplify([...up, ...dn.reverse()].map(([z, v]) => [px(z), Y(v)]));
  return 'M' + pts.map(pt).join(' ') + 'Z';
};
const line = (pts) => 'M' + pts.map(pt).join(' ');
const rect = (z0, z1, a, b, Y) => `M${pt([px(z0), Y(a)])} ${pt([px(z1), Y(a)])} ${pt([px(z1), Y(b)])} ${pt([px(z0), Y(b)])}Z`;
const boxRect = ([sx, syy, sz, x, y, z], view) =>
  view === 'side' ? rect(z + sz / 2, z - sz / 2, y - syy / 2, y + syy / 2, sy) : rect(z + sz / 2, z - sz / 2, x - sx / 2, x + sx / 2, ty);

// Panel seams: the frames where the hull's slope breaks most sharply, and the hull's long edges.
const crease = SECTIONS.slice(1, -1).map((s, i) => {
  const a = SECTIONS[i], c = SECTIONS[i + 2];
  const k = (p, q, j) => (p[j] - q[j]) / (p[0] - q[0]);
  return { z: s[0], w: s[1], h: s[2], side: Math.abs(k(a, s, 2) - k(s, c, 2)), top: Math.abs(k(a, s, 1) - k(s, c, 1)) };
});
const strongest = (key, n) => [...crease].sort((a, b) => b[key] - a[key]).slice(0, n);
const spanZ = (from, to, f) => {
  const zs = [from, ...SECTIONS.map((s) => s[0]).filter((z) => z < from && z > to), to];
  return zs.map((z) => [px(z), f(z)]);
};
// The chine (the hull's widest edge) seen from the side, broken where the sponsons and RCS blocks stand in front of it
const chineGaps = [[spCz + spZ / 2, spCz - spZ / 2], ...RCS.filter(([x]) => x > 0).map(([, , z]) => [z + rcsS / 2, z - rcsS / 2])].sort((a, b) => b[0] - a[0]);
const chine = [];
let from = BOW;
for (const [g0, g1] of chineGaps) { chine.push(line([[px(from), sy(0)], [px(g0), sy(0)]])); from = g1; }
chine.push(line([[px(from), sy(0)], [px(AFT), sy(0)]]));
const sideFrames = strongest('side', 2).map((c) => line([[px(c.z), sy(c.h)], [px(c.z), sy(-c.h)]]));
const topFrame = strongest('top', 1).map((c) => line([[px(c.z), ty(c.w)], [px(c.z), ty(-c.w)]]));
// the upper long edges at ±0.55w, each traced from the model (the model happens to be symmetric)
const ridges = [1, -1].map((s) => line(spanZ(BOW, AFT, (z) => ty(s * 0.55 * hullAt(z)[0]))));

// Visible parts
const sponSide = rect(spCz + spZ / 2, spCz - spZ / 2, spCy - spY / 2, spCy + spY / 2, sy);
const sponTop = [1, -1].map((s) => rect(spCz + spZ / 2, spCz - spZ / 2, s * (spCx - spX / 2), s * (spCx + spX / 2), ty)).join('');
const rcsSide = RCS.filter(([x]) => x > 0).map(([, y, z]) => rect(z + rcsS / 2, z - rcsS / 2, y - rcsS / 2, y + rcsS / 2, sy)).join('');
const rcsTop = RCS.map(([x, , z]) => rect(z + rcsS / 2, z - rcsS / 2, x - rcsS / 2, x + rcsS / 2, ty)).join('');
const lanceLine = (Y, y) => line([[px(lance.z0), Y(y)], [px(lance.z0), Y(y)]]);
const nozzleLine = (Y) => line([[px(nozzle.z0), Y(nozzle.r(nozzle.z0))], [px(nozzle.z0), Y(-nozzle.r(nozzle.z0))]]);

// Hidden and internal parts. The drum's radius (DRUM_R) is larger than the hull's half-height amidships,
// so in the side view it is clipped to the hull, as a draughtsman would draw it inside the skin.
const clipH = (z, v) => Math.sign(v) * Math.min(Math.abs(v), hullAt(z)[1] - 0.3);
const drumSide = rect(DRUM_W / 2, -DRUM_W / 2, clipH(0, -DRUM_R), clipH(0, DRUM_R), sy);
const drumTop = rect(DRUM_W / 2, -DRUM_W / 2, -DRUM_R, DRUM_R, ty);
const reactorSide = rect(rcZ + rcL / 2, rcZ - rcL / 2, -rcR, rcR, sy);
const reactorTop = rect(rcZ + rcL / 2, rcZ - rcL / 2, -rcR, rcR, ty);
const ldrTop = LDR.flatMap(([sx, syy, sz, x, y, z]) => [1, -1].map((s) => boxRect([sx, syy, sz, s * x, y, z], 'top'))).join('');

// Hatching: short strokes on the shadow side (the model's key light is above and to port), a little uneven
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const hatch = (zFrom, zTo, edge, dir, len, skip = () => false) => {
  const out = [];
  for (let z = zFrom; z > zTo; z -= 1.15 + rnd() * 0.35) {
    if (skip(z)) continue;
    const x = px(z), y = edge(z);
    const l = len * (0.75 + rnd() * 0.45);
    out.push(`M${r1(x)},${r1(y)} l${r1(l * 0.5)},${r1(dir * l * 0.866)}`);
  }
  return out.join('');
};
const hatchSide = hatch(21, -20, (z) => sy(-hullAt(z)[1]) - 1.5, -1, 17);
const hatchTop = hatch(21, -21, (z) => ty(-hullAt(z)[0]) - 1.5, -1, 15, (z) => z < spCz + spZ / 2 + 1 && z > spCz - spZ / 2 - 1);

// ---------- dimensions ----------
const ZN = nozzle.z1; // stern: the nozzle's exit
const sideTop = sy(SECTIONS.reduce((m, s) => Math.max(m, s[2]), 0)), sideBot = sy(-SECTIONS.reduce((m, s) => Math.max(m, s[2]), 0));
const topTop = ty(spCx + spX / 2), topBot = ty(-(spCx + spX / 2));
const DX = 140, T = 7, GAP = 78; // vertical dimension x, tick half-length, half the clear space around a number
const DY = 292;
const xb = px(BOW), xs = px(ZN), xm = (xb + xs) / 2;
const dims = [
  `M${xb},${DY} H${xm - GAP} M${xm + GAP},${DY} H${xs} M${xb},${DY - T} V${DY + T} M${xs},${DY - T} V${DY + T}`,
  `M${DX},${r1(sideTop)} V${r1(sideBot)} M${DX - T},${r1(sideTop)} H${DX + T} M${DX - T},${r1(sideBot)} H${DX + T}`,
  `M${DX},${r1(topTop)} V${r1(topBot)} M${DX - T},${r1(topTop)} H${DX + T} M${DX - T},${r1(topBot)} H${DX + T}`,
].join(' ');
const len = (BOW - ZN).toFixed(1), hgt = (2 * SECTIONS.reduce((m, s) => Math.max(m, s[2]), 0)).toFixed(1), beam = (2 * (spCx + spX / 2)).toFixed(1);
console.log(`model: ${len} m bow to nozzle exit (${(lance.z0 - ZN).toFixed(1)} m with the lance), ${hgt} m high, ${beam} m across the sponsons`);
console.log(`seams: side frames at z=${strongest('side', 2).map((c) => c.z)}, top frame at z=${strongest('top', 1).map((c) => c.z)}, chine and ridge lines`);

// ---------- the page's drawing ----------
const grid = [
  ...Array.from({ length: 19 }, (_, i) => `M${i * 50},0V700`),
  ...Array.from({ length: 15 }, (_, i) => `M0,${i * 50}H900`),
].join('');
const P = (cls, d, part) => `<path class="${cls}"${part ? ` data-part="${part}"` : ''} d="${d}"/>`;
const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 700" role="img" aria-label="Cooper's Reach in outline, drawn from the working model: side view above, 74 m long and 15 m high, and top view below, 24 m across. Bow at left, stern at right.">
${P('grid', grid)}
<g>
${P('hd', drumSide + drumTop, 'ring')}
${P('hd', reactorSide + reactorTop, 'torch')}
${P('hd', boxRect(CMD, 'side') + boxRect(CMD, 'top'), 'command')}
${P('hd', boxRect(CARE, 'side') + boxRect(CARE, 'top'), 'caretaker')}
${P('hd', ldrTop, 'radiators')}
${P('ht', hatchSide + hatchTop)}
${P('sm', [...chine, ...sideFrames, ...topFrame, ...ridges].join(''))}
${P('sm', sponSide + sponTop + lanceLine(sy, lnY) + lanceLine(ty, 0), 'rescue')}
${P('sm', rcsSide + rcsTop, 'rcs')}
${P('sm', nozzleLine(sy) + nozzleLine(ty), 'torch')}
${P('ol', outline('side', sy) + outline('top', ty))}
</g>
${P('dm', dims)}
<text class="mark" x="${xm}" y="${DY + 10}" text-anchor="middle">74 m</text>
<text class="mark" x="${DX - 16}" y="${r1((sideTop + sideBot) / 2 + 10)}" text-anchor="end">15 m</text>
<text class="mark" x="${DX - 16}" y="${r1((topTop + topBot) / 2 + 10)}" text-anchor="end">24 m</text>
<text class="lbl" x="${r1(px(lance.z0))}" y="${r1(sideTop - 26)}">bow</text>
<text class="lbl" x="${r1(xs)}" y="${r1(sideTop - 26)}" text-anchor="end">stern</text>
</svg>`;
const svgo = (s) => optimize(s, {
  multipass: true,
  floatPrecision: 1,
  plugins: [{ name: 'preset-default', params: { overrides: { mergePaths: false } } }],
}).data;
const out = svgo(drawing).replace('<svg ', '<svg role="img" '); // SVGO drops the role; the page needs it
writeFileSync(new URL('../src/components/ship-drawing.svg', import.meta.url), out + '\n');
console.log(`ship-drawing.svg: ${out.length} bytes`);

// ---------- the tracing page: US Letter at 300 dpi, black on white, hull linework only ----------
const trace = process.argv[2];
if (trace) {
  // The views sit across the page; the drawing's 900 x 700 units are scaled to the page's width inside 0.75 in margins.
  const W = 2550, H = 3300, M = 225, k = (W - 2 * M) / (xs - px(lance.z0) + 20);
  const ox = M - (px(lance.z0) - 10) * k;
  const g = (y0) => `transform="translate(${r1(ox)},${r1(y0)}) scale(${r1(k * 1000) / 1000})"`;
  const yTop = 1250, yBot = 2150; // page y of each view's band
  const sideD = outline('side', sy), topD = outline('top', ty);
  const seamSide = [...chine, ...sideFrames].join('') + sponSide + rcsSide + lanceLine(sy, lnY) + nozzleLine(sy);
  const seamTop = [...topFrame, ...ridges].join('') + sponTop + rcsTop + lanceLine(ty, 0) + nozzleLine(ty);
  const view = (y0, cy, ol, sm) => `<g ${g(y0 - cy * k)} fill="none" stroke="#000" stroke-linejoin="round" stroke-linecap="round">
<path d="${ol}" stroke-width="${r1(6 / k)}"/><path d="${sm}" stroke-width="${r1(3 / k)}"/></g>`;
  const page = `<svg xmlns="http://www.w3.org/2000/svg" width="8.5in" height="11in" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#fff"/>
${view(yTop, SIDE_CY, sideD, seamSide)}
${view(yBot, TOP_CY, topD, seamTop)}
</svg>`;
  writeFileSync(trace, svgo(page) + '\n');
  console.log(`tracing page: ${trace}`);
}
