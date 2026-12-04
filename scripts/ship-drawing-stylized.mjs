// The Ship page drawing: the original stylized Cooper's Reach outline (side view and top view), drawn with
// a draughtsman's discipline: three line weights, hatching on the
// shadow side, dashed internal parts, thin dimension lines in the rule colour, gold for the selected system only.
// Internal parts sit where the 3D model (src/scripts/ship-model.js) puts them, mapped onto the stylized hull.
//   node scripts/ship-drawing-stylized.mjs [trace.svg]
// Writes src/components/ship-drawing-stylized.svg, run through SVGO.
import { writeFileSync } from 'node:fs';
import { optimize } from 'svgo';

// The stylized hull, in its own units: bow at x=0, stern at x=740. Side view 150 high, top view 240 across.
const SIDE = [[0, 85], [150, 22], [470, 0], [650, 24], [740, 56], [740, 100], [650, 128], [470, 150], [150, 136]];
// The drone sponsons are the top view's bulge and a box in the side view, and both views take them from SP so
// they always line up. SPONSONS=aft keeps the first outline's bulge; the default puts them amidships, where the
// dossier and the 3D model have them (model centre z 2).
const AFT = process.env.SPONSONS === 'aft';
const SP = AFT ? { b0: 400, f0: 430, f1: 560, b1: 590 } : (() => { const c = ((37 - 2) / 74.7) * 740; return { b0: c - 95, f0: c - 65, f1: c + 65, b1: c + 95 }; })();
// the hull's side in the top view, outside the sponsons: the first outline's line, which keeps the body full
// amidships so the sponsons stand out only a little
const hullEdge = (x) => (x <= 400 ? 52 - (10 * (x - 170)) / 230 : 42 + (4 * (x - 400)) / 190);
// The hull alone (the sponsons are drawn separately, lighter, as pods on its side)
const TOP0 = (() => {
  const up = [[170, 52], ...[SP.b0, 400, SP.b1, 590].filter((x, i, a) => a.indexOf(x) === i && x > 170).sort((p, q) => p - q).map((x) => [x, hullEdge(x)]), [740, 82]];
  return [[0, 120], ...up, ...up.slice().reverse().map(([x, y]) => [x, 240 - y])];
})();
// BELLY=1: no sponsons. The spin ring lies flat at the widest point (model z 2), so from above it is a circle,
// and the hull swells round it into a 24 m belly: straight from the bow shoulder and to the aft shoulder,
// each line tangent to a 12 m circle about the ring's centre.
const BELLY = process.env.BELLY === '1';
const RC = ((37 - 2) / 74.7) * 740;
const bellyTop = () => {
  // two cubic curves: out from the bow shoulder (170, 52) to full beam at the ring, and back in to the aft shoulder
  const cubic = (p0, p1, p2, p3, n = 16) => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
  });
  const fwd = cubic([170, 52], [215, 14], [RC - 80, 0], [RC, 0]);
  const aft = cubic([RC, 0], [RC + 110, 0], [520, 22], [590, 46]).slice(1);
  const up = [...fwd, ...aft, [740, 82]];
  return [[0, 120], ...up, ...up.slice().reverse().map(([x, y]) => [x, 240 - y])];
};
const TOP = BELLY ? bellyTop() : TOP0;
const POD = (s) => line([[SP.b0, s(hullEdge(SP.b0))], [SP.f0, s(0)], [SP.f1, s(0)], [SP.b1, s(hullEdge(SP.b1))]]);
const KEEL = [[0, 85], [470, 74], [740, 78]]; // the side view's long seam
// Model metres to stylized units: bow (model z 37) at x=0, nozzle exit (z -37.7) at x=740; 10 units a metre across.
const X = (z) => ((37 - z) / 74.7) * 740;
const SY = (y) => 75 - y * 10; // side view, model y up
const TY = (x) => 120 - x * 10; // top view, port up

// edges of a closed outline at x: [top, bottom]
const span = (poly, x) => {
  const ys = [];
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    if (ax === bx) continue;
    if (x >= Math.min(ax, bx) && x <= Math.max(ax, bx)) ys.push(ay + ((by - ay) * (x - ax)) / (bx - ax));
  }
  return [Math.min(...ys), Math.max(...ys)];
};
const r1 = (v) => Math.round(v * 10) / 10;
const pts = (a) => a.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');
const poly = (a) => `M${pts(a)}Z`;
const line = (a) => `M${pts(a)}`;
const rect = (x0, x1, y0, y1) => `M${r1(x0)},${r1(y0)}H${r1(x1)}V${r1(y1)}H${r1(x0)}Z`;
// a box clipped to the inside of the outline (the drum is taller than the stylized hull at its station)
// a box whose edges follow the hull where the hull is narrower than the box, kept `inset` units inside the skin
const fitted = (P, x0, x1, y0, y1, inset = 6) => {
  const top = [], bot = [];
  for (let x = x0; x <= x1 + 1e-9; x += 1) {
    const [t, b] = span(P, x);
    top.push([x, Math.max(y0, t + inset)]);
    bot.push([x, Math.min(y1, b - inset)]);
  }
  const corners = (a) => a.filter((q, i) => i === 0 || i === a.length - 1 ||
    Math.abs((q[1] - a[i - 1][1]) - (a[i + 1][1] - q[1])) > 0.01); // keep only where the slope changes
  return poly([...corners(top), ...corners(bot).reverse()]);
};
const inRect = (P, x0, x1, y0, y1) => {
  const [t, b] = [Math.max(...[x0, x1].map((x) => span(P, x)[0])), Math.min(...[x0, x1].map((x) => span(P, x)[1]))];
  return rect(x0, x1, Math.max(y0, t + 4), Math.min(y1, b - 4));
};

// ---------- the parts ----------
// panel seams: two or three per view
const keelGap = BELLY ? [RC, RC] : [SP.f0, SP.f1]; // broken where the sponson stands in front of it
const seamSide = [line([KEEL[0], [keelGap[0], 85 - (11 * keelGap[0]) / 470]]), line([[keelGap[1], 85 - (11 * keelGap[1]) / 470], KEEL[1], KEEL[2]]),
  line([[150, 22], [150, 136]]), line([[470, 0], [470, 150]])].join('');
const seamTop = [line([[0, 120], [740, 120]]), line([[170, 52], [170, 188]]), line([[590, 46], [590, 194]])].join('');
// the sponsons: in the top view they are the bulge; a seam closes each against the hull
const rescueSide = (BELLY ? '' : rect(SP.f0, SP.f1, SY(1.8), SY(-1.8))) + line([[-32, 85], [0, 85]]);
const rescueTop = (BELLY ? '' : POD((y) => y) + POD((y) => 240 - y)) + line([[-32, 120], [0, 120]]);
// RCS blocks on the hull shoulders. The model has them at z 13 and -10; on the stylized hull -10 falls on the
// sponson bulge, so the aft pair sits on the aft shoulder (x 650) instead.
const rcs = [X(13), 650].flatMap((x) => {
  const [tt, tb] = span(TOP, x);
  return [rect(x - 5, x + 5, SY(0) - 5, SY(0) + 5), rect(x - 5, x + 5, tt - 5, tt + 5), rect(x - 5, x + 5, tb - 5, tb + 5)];
}).join('');
// internal parts, dashed
const ring = inRect(SIDE, X(2.5), X(-2.5), SY(8), SY(-8)) + inRect(TOP, X(2.5), X(-2.5), TY(8), TY(-8));
// the flat ring: a 16 m drum (canon) with its 2.4 m deck, seen edge-on from the side (5 m wide) and whole from above
const circle = (r) => `M${r1(RC - r)},120a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0`;
const ringSide = BELLY ? rect(RC - 80, RC + 80, 75 - 25, 75 + 25) : ring.split('Z')[0] + 'Z';
const ringTop = BELLY ? circle(80) + circle(56) : ring.split('Z')[1] + 'Z';
const torch = rect(X(-22.5), X(-32.5), SY(2.4), SY(-2.4)) + rect(X(-22.5), X(-32.5), TY(2.4), TY(-2.4));
// The command deck sits in the tapering bow, so its box follows the taper, and it is set back about 1.6 m from
// where the model has it (z 20.5 to 28.5) so it clears the nose on the stylized outline.
const command = fitted(SIDE, 100, 180, SY(2.9), SY(-0.5)) + fitted(TOP, 100, 180, TY(4.5), TY(-4.5));
const caretaker = rect(X(-5.45), X(-6.95), SY(-0.8), SY(-1.8)) + rect(X(-5.45), X(-6.95), TY(0.65), TY(-0.65));
const radiators = [[-12, -18, 7], [-26, -32, 5.2]].flatMap(([a, b, x]) => [1, -1].map((s) => rect(X(a), X(b), TY(s * x) - 2.5, TY(s * x) + 2.5))).join('');

// hatching on the shadow side, a little uneven
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const hatch = (P, from, to, len, skip = () => false) => {
  const out = [];
  for (let x = from; x < to; x += 9 + rnd() * 4) {
    if (skip(x)) continue;
    const y = span(P, x)[1] - 2, l = len * (0.75 + rnd() * 0.45);
    out.push(`M${r1(x)},${r1(y)}l${r1(l * 0.5)},${r1(-l * 0.866)}`);
  }
  return out.join('');
};
const hatchSide = hatch(SIDE, 160, 640, 16);
const hatchTop = hatch(TOP, 180, 700, 14, (x) => !BELLY && x > SP.b0 - 15 && x < SP.b1 + 10);

// ---------- the page ----------
// Two bands on the 900 x 700 page; the drawing is scaled to leave room on the left for the vertical measures.
const K = 0.9, OX = 170, SIDE_Y = 110, TOP_Y = 390;
const g = (y, body) => `<g transform="translate(${OX},${y}) scale(${K})">${body}</g>`;
const P = (cls, d, part) => `<path class="${cls}"${part ? ` data-part="${part}"` : ''} d="${d}"/>`;
const grid = [...Array.from({ length: 19 }, (_, i) => `M${i * 50},0V700`), ...Array.from({ length: 15 }, (_, i) => `M0,${i * 50}H900`)].join('');
const band = (sideOrTop) => {
  const S = sideOrTop === 'side';
  const pick = (a, b) => (S ? a : b);
  return [
    P('hd', pick(ringSide, ringTop), 'ring'),
    P('hd', pick(torch.split('Z')[0] + 'Z', torch.split('Z')[1] + 'Z'), 'torch'),
    P('hd', pick(command.split('Z')[0] + 'Z', command.split('Z')[1] + 'Z'), 'command'),
    P('hd', pick(caretaker.split('Z')[0] + 'Z', caretaker.split('Z')[1] + 'Z'), 'caretaker'),
    S ? '' : P('hd', radiators, 'radiators'),
    P('ht', pick(hatchSide, hatchTop)),
    P('sm', pick(seamSide, seamTop)),
    P('sm', pick(rescueSide, rescueTop), 'rescue'),
    P('sm', rcs.split('Z').filter(Boolean).filter((_, i) => (S ? i % 3 === 0 : i % 3 !== 0)).map((d) => d + 'Z').join(''), 'rcs'),
    P('ol', poly(pick(SIDE, TOP))),
  ].join('');
};
// dimensions, in page units
const sx = (x) => OX + x * K;
const DX = 125, T = 7, GAP = 78, DY = SIDE_Y + 190 * K + 20;
const xb = sx(0), xs = sx(740), xm = (xb + xs) / 2;
const sTop = SIDE_Y, sBot = SIDE_Y + 150 * K, tTop = TOP_Y, tBot = TOP_Y + 240 * K;
const dims = [
  `M${r1(xb)},${r1(DY)}H${r1(xm - GAP)}M${r1(xm + GAP)},${r1(DY)}H${r1(xs)}M${r1(xb)},${r1(DY - T)}V${r1(DY + T)}M${r1(xs)},${r1(DY - T)}V${r1(DY + T)}`,
  `M${DX},${r1(sTop)}V${r1(sBot)}M${DX - T},${r1(sTop)}H${DX + T}M${DX - T},${r1(sBot)}H${DX + T}`,
  `M${DX},${r1(tTop)}V${r1(tBot)}M${DX - T},${r1(tTop)}H${DX + T}M${DX - T},${r1(tBot)}H${DX + T}`,
].join('');
const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 700" aria-label="Cooper's Reach in outline: side view above, 74 m long and 15 m high, and top view below, 24 m across. Bow at left, stern at right.">
${P('grid', grid)}
${g(SIDE_Y, band('side'))}
${g(TOP_Y, band('top'))}
${P('dm', dims)}
<text class="mark" x="${r1(xm)}" y="${r1(DY + 10)}" text-anchor="middle">74 m</text>
<text class="mark" x="${DX - 16}" y="${r1((sTop + sBot) / 2 + 10)}" text-anchor="end">15 m</text>
<text class="mark" x="${DX - 16}" y="${r1((tTop + tBot) / 2 + 10)}" text-anchor="end">24 m</text>
<text class="lbl" x="${r1(sx(-32))}" y="${r1(sTop - 26)}">bow</text>
<text class="lbl" x="${r1(xs)}" y="${r1(sTop - 26)}" text-anchor="end">stern</text>
</svg>`;
const svgo = (s) => optimize(s, { multipass: true, floatPrecision: 1, plugins: [{ name: 'preset-default', params: { overrides: { mergePaths: false } } }] }).data;
const out = svgo(drawing).replace('<svg ', '<svg role="img" '); // SVGO drops the role; the page needs it
writeFileSync(process.env.OUT || new URL('../src/components/ship-drawing-stylized.svg', import.meta.url), out + '\n');
console.log(`ship-drawing-stylized.svg: ${out.length} bytes`);

// the tracing page: US Letter at 300 dpi, black on white, outline and seams only
const trace = process.argv[2];
if (trace) {
  const W = 2550, M = 225, k = (W - 2 * M) / 780, ox = M + 32 * k;
  const view = (y, ol, sm) => `<g transform="translate(${r1(ox)},${y}) scale(${r1(k * 1000) / 1000})" fill="none" stroke="#000" stroke-linejoin="round" stroke-linecap="round">
<path d="${ol}" stroke-width="${r1(6 / k)}"/><path d="${sm}" stroke-width="${r1(3 / k)}"/></g>`;
  const smSide = seamSide + rescueSide + rcs.split('Z').filter(Boolean).filter((_, i) => i % 3 === 0).map((d) => d + 'Z').join('');
  const smTop = seamTop + rescueTop + rcs.split('Z').filter(Boolean).filter((_, i) => i % 3 !== 0).map((d) => d + 'Z').join('');
  const page = `<svg xmlns="http://www.w3.org/2000/svg" width="8.5in" height="11in" viewBox="0 0 ${W} 3300"><rect width="${W}" height="3300" fill="#fff"/>
${view(1000, poly(SIDE), smSide)}${view(1850, poly(TOP), smTop)}</svg>`;
  writeFileSync(trace, svgo(page) + '\n');
  console.log(`tracing page: ${trace}`);
}
