// The Ship page drawing (ruled 2026-12-04): the spin ring at the hull's tallest frame, turning on the long axis
// inside a shallow 18 m collar, with small drone sponsons forward of it. Built on the original stylized Cooper's Reach outline (side view and top view), drawn with
// a draughtsman's discipline: three line weights, hatching on the
// shadow side, dashed internal parts, thin dimension lines in the rule colour, gold for the selected system only.
// Internal parts sit where the 3D model (src/scripts/ship-model.js) puts them, mapped onto the stylized hull.
//   node scripts/ship-drawing-stylized.mjs [trace.svg]
// Writes src/components/ship-drawing-stylized.svg, run through SVGO.
import { writeFileSync } from 'node:fs';
import { optimize } from 'svgo';

// The stylized hull, in its own units: bow at x=0, stern at x=740. Side view 150 high, top view 240 across.
const SIDE_FULL = [[0, 85], [150, 22], [470, 0], [650, 24], [740, 56], [740, 100], [650, 128], [470, 150], [150, 136]];
// NOZZLE: the torch's magnetic nozzle at the stern. block (the page, from the author's tracing, 2026-12-04):
// the hull stops 3.5 m short of the stern and a squared-off drive block, field coils inside, fills the rest.
// recessed, coils and bell were the options before it; NOZZLE= draws none.
const NOZZLE = process.env.NOZZLE ?? 'block';
const SIDE = NOZZLE === 'block' ? (() => { const o = []; const P = SIDE_FULL, xc = 705;
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (a[0] <= xc) o.push(a);
    if ((a[0] - xc) * (b[0] - xc) < 0) o.push([xc, a[1] + ((b[1] - a[1]) * (xc - a[0])) / (b[0] - a[0])]); } return o; })() : SIDE_FULL;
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
// RING=wide puts the spin ring at the hull's tallest frame (x 470), still turning on the ship's long axis.
// PODS=0 leaves the sponsons off; the beam dimension then measures the hull itself.
// WINGS=fin or WINGS=fairing (implies RING=wide and no pods): the sponsons become wings at the ring.
//   fin: as long as the ring band at the tip, reaching out to the full beam; a thin slab seen from the side.
//   fairing: as tall as the ring, a housing round its ends, reaching out only a little.
const WINGS = process.env.WINGS ?? 'collar'; // the page uses the collar (ruled 2026-12-04); WINGS= gives the first outline
const RING_WIDE = process.env.RING === 'wide' || !!WINGS;
const NOPODS = process.env.PODS === '0' || !!WINGS;
// RINGX=mid puts the ring (and its collar) at the ship's midpoint instead of the tallest frame
const WX = process.env.RINGX === 'mid' ? 370 : 470, W_ROOT = 50, W_TIP = 25; // wing centre, half-lengths at root and tip
const COLLAR = WINGS === 'collar';
const W_REACH = WINGS === 'fairing' ? 20 : COLLAR ? 30 : 0; // top-view y of the wing tip (0 = the 24 m beam)
// With the fairings the hull is drawn 17 m high so the 16 m ring fits inside it; the side view is stretched to suit.
const H_M = WINGS === 'fairing' ? 17 : 15, HS = H_M / 15;
// WINGS=collar: the ring (16 m, canon) turns on the long axis and passes out through a shallow collar round the hull,
// 18 m across both ways, so the hull stays 15 m and the collar shows as the same small bump in both views.
const C_OUT = 15; // how far the collar stands off the hull's top and bottom in the side view (units)
// ...and small drone sponsons, homes for the two crawler drones, sit forward of the ring (Rescue kit)
const DP = { c: process.env.RINGX === 'mid' ? 485 : 340, root: 40, tip: 22, reach: COLLAR ? 36 : 30 };
const DRONES = WINGS === 'fairing' || COLLAR;
const BLOCK = NOZZLE === 'block', BX = 705; // the drive block fills x 705 to 740, so the ship stays 74 m
const clipAft = (P, xc) => {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    if (a[0] <= xc) out.push(a);
    if ((a[0] - xc) * (b[0] - xc) < 0) out.push([xc, a[1] + ((b[1] - a[1]) * (xc - a[0])) / (b[0] - a[0])]);
  }
  return out;
};
const TOP = BLOCK ? clipAft(TOP0, BX) : TOP0;
const POD = (s) => line([[SP.b0, s(hullEdge(SP.b0))], [SP.f0, s(0)], [SP.f1, s(0)], [SP.b1, s(hullEdge(SP.b1))]]);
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
const keelGap = WINGS ? [WX - W_ROOT, WX + W_ROOT] : NOPODS ? [SP.f0, SP.f0] : [SP.f0, SP.f1]; // broken where the sponson stands in front of it
// the keel: the bow-to-frame and frame-to-stern straights, broken where a sponson or wing stands in front
// the centre line runs straight from the bow's point to the middle of the stern (the author's tracing)
const keelY = (x) => 85 - (7 * x) / 740;
const keelPts = (x0, x1) => [[x0, keelY(x0)], [x1, keelY(x1)]];
const AFT_END = BLOCK ? BX : 740;
const fairing = WINGS === 'fairing' || (COLLAR && WX === 470); // no frame line through the ring
const gaps = COLLAR ? [[DP.c - DP.root, DP.c + DP.root]] : DRONES ? [[DP.c - DP.root, DP.c + DP.root], [WX - W_ROOT, WX + W_ROOT]] : [keelGap];
// The centre line takes the rhythm of the author's pen on the tracing: dead straight, but broken into dashes and
// dots of uneven length and spacing. Seeded, so it is the same every build.
let pen = 7;
const pr = () => ((pen = (pen * 48271) % 2147483647) / 2147483647);
const handLine = ([x0, y0], [x1, y1], o = {}) => {
  const gap = o.gap ?? 1, dotP = o.dotP ?? 0.28, long = o.long ?? 22;
  const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, out = [];
  for (let t = pr() * 4; t < L - 1; ) {
    const dot = pr() < dotP, len = Math.min(dot ? 0.6 : 5 + pr() ** 1.5 * long, L - t);
    pr(); pr(); const off = 0, tip = 0; // every stroke on the line (the author's ruling); the two draws keep the pattern
    const a = [x0 + ux * t - uy * (off - tip / 2), y0 + uy * t + ux * (off - tip / 2)];
    const b = [x0 + ux * (t + len) - uy * (off + tip / 2), y0 + uy * (t + len) + ux * (off + tip / 2)];
    out.push(line([a, b]));
    t += (len + 3.5 + pr() * 6) * (len < 1 ? 1 : gap);
  }
  return out.join('');
};
const keelRuns = [];
{ let from = 0; for (const [a, b] of gaps) { keelRuns.push(handLine(...keelPts(from, a))); from = b; } keelRuns.push(handLine(...keelPts(from, AFT_END))); }
const centreSide = keelRuns.join(''), centreTop = handLine([0, 120], [AFT_END, 120]);
const seamSide = [line([[150, 22], [150, 136]]), ...(fairing ? [] : [line([[470, 0], [470, 150]])])].join('');
const seamTop = [line([[170, 52], [170, 188]]), line([[590, 46], [590, 194]])].join('');
// the sponsons: in the top view they are the bulge; a seam closes each against the hull
const rescueSide = (NOPODS ? '' : rect(SP.f0, SP.f1, SY(1.8), SY(-1.8))) + line([[-32, 85], [0, 85]]);
const rescueTop = (NOPODS ? '' : POD((y) => y) + POD((y) => 240 - y)) + line([[-32, 120], [0, 120]]);
const wingTop = (sgn) => {
  const yr = (x) => (sgn > 0 ? hullEdge(x) : 240 - hullEdge(x)), yt = sgn > 0 ? W_REACH : 240 - W_REACH;
  return line([[WX - W_ROOT, yr(WX - W_ROOT)], [WX - W_TIP, yt], [WX + W_TIP, yt], [WX + W_ROOT, yr(WX + W_ROOT)]]);
};
const collarSide = () => {
  const top = (x) => span(SIDE, x)[0], bot = (x) => span(SIDE, x)[1];
  return line([[WX - W_ROOT, top(WX - W_ROOT)], [WX - W_TIP, -C_OUT], [WX + W_TIP, -C_OUT], [WX + W_ROOT, top(WX + W_ROOT)]]) +
    line([[WX - W_ROOT, bot(WX - W_ROOT)], [WX - W_TIP, 150 + C_OUT], [WX + W_TIP, 150 + C_OUT], [WX + W_ROOT, bot(WX + W_ROOT)]]);
};
const wingSide = COLLAR ? collarSide() : WINGS === 'fin'
  ? rect(WX - W_ROOT, WX + W_ROOT, 69, 81) + line([[WX - W_TIP, 69], [WX - W_TIP, 81]]) + line([[WX + W_TIP, 69], [WX + W_TIP, 81]])
  : line([[WX - W_TIP, 16], [WX + W_TIP, 16], [WX + W_ROOT, 75], [WX + W_TIP, 134], [WX - W_TIP, 134], [WX - W_ROOT, 75]]) + 'Z';
const podTop = (sgn) => {
  const yr = (x) => (sgn > 0 ? hullEdge(x) : 240 - hullEdge(x)), yt = sgn > 0 ? DP.reach : 240 - DP.reach;
  return line([[DP.c - DP.root, yr(DP.c - DP.root)], [DP.c - DP.tip, yt], [DP.c + DP.tip, yt], [DP.c + DP.root, yr(DP.c + DP.root)]]);
};
const PY = keelY(DP.c); // seen face-on from the side, the sponson sits on the centre line
const podSide = rect(DP.c - DP.root, DP.c + DP.root, PY - 5, PY + 5) + line([[DP.c - DP.tip, PY - 5], [DP.c - DP.tip, PY + 5]]) + line([[DP.c + DP.tip, PY - 5], [DP.c + DP.tip, PY + 5]]);
const fairingSide = DRONES ? wingSide : '', fairingTop = DRONES ? wingTop(1) + wingTop(-1) : '';
const rescueWSide = DRONES ? podSide + line([[-32, 85], [0, 85]]) : WINGS ? wingSide + line([[-32, 85], [0, 85]]) : null;
const rescueWTop = DRONES ? podTop(1) + podTop(-1) + line([[-32, 120], [0, 120]]) : WINGS ? wingTop(1) + wingTop(-1) + line([[-32, 120], [0, 120]]) : null;
// RCS blocks on the hull shoulders. The model has them at z 13 and -10; on the stylized hull -10 falls on the
// sponson bulge, so the aft pair sits on the aft shoulder (x 650) instead.
// They stand on the outside of the skin (the author's tracing): small blocks on the top view's edge, and seen
// face-on, squares on the centre line in the side view.
const RCS_X = [X(13), 650];
const rcsSide = RCS_X.map((x) => rect(x - 5, x + 5, keelY(x) - 5, keelY(x) + 5)).join('');
const rcsTop = RCS_X.flatMap((x) => [0, 1].map((e) => {
  const s = e ? 1 : -1, y = (u) => span(TOP, u)[e];
  return line([[x - 7, y(x - 7)], [x - 5, y(x - 5) + s * 7], [x + 5, y(x + 5) + s * 7], [x + 7, y(x + 7)]]);
})).join('');
// internal parts, dashed
const ring = COLLAR
  ? rect(WX - 25, WX + 25, 75 - 80, 75 + 80) + rect(WX - 25, WX + 25, 40, 200)
  : RING_WIDE
  ? inRect(SIDE, 445, 495, 75 - 80 / HS, 75 + 80 / HS) + inRect(TOP, 445, 495, 40, 200) // 16 m drum, 5 m wide, at the tallest frame
  : inRect(SIDE, X(2.5), X(-2.5), SY(8), SY(-8)) + inRect(TOP, X(2.5), X(-2.5), TY(8), TY(-8));
const ringSide = ring.split('Z')[0] + 'Z';
const ringTop = ring.split('Z')[1] + 'Z';
const torch = rect(X(-22.5), X(-32.5), SY(2.4), SY(-2.4)) + rect(X(-22.5), X(-32.5), TY(2.4), TY(-2.4));
//   recessed: the bell sits inside the stern, a hidden dashed cone. coils: field-coil hoops just aft of the stern,
//   no solid bell. bell: a flared bell standing off the stern.
const nozzle = (cy) => {
  const xR = X(-32.5); // the reactor's aft end
  if (NOZZLE === 'recessed') return { hd: line([[xR, cy - 10], [738, cy - 19]]) + line([[xR, cy + 10], [738, cy + 19]]), sm: '' };
  if (NOZZLE === 'coils') return { hd: '', sm: [[748, 15], [759, 18], [770, 21]].map(([x, r]) => line([[x, cy - r], [x, cy + r]])).join('') };
  if (NOZZLE === 'bell') return { hd: '', sm: line([[740, cy - 14], [790, cy - 40], [790, cy + 40], [740, cy + 14]]) };
  if (NOZZLE === 'block') {
    const h = cy === 78 ? 24 : 40, c = cy === 78 ? 12 : 30; // half-height of the block; of the coils
    return {
      hd: '',
      ol: rect(BX, 740, cy - h, cy + h),
      sm: rect(BX + 7, 733, cy - h + 8, cy + h - 8) + [716, 722.5, 729].map((x) => line([[x, cy - c], [x, cy + c]])).join('') + line([[714, cy], [731, cy]]),
    };
  }
  return { hd: '', sm: '' };
};
const nzSide = nozzle(78), nzTop = nozzle(120);
// The command deck sits in the tapering bow, so its box follows the taper, and it is set back about 1.6 m from
// where the model has it (z 20.5 to 28.5) so it clears the nose on the stylized outline.
const command = fitted(SIDE, 100, 180, SY(2.9), SY(-0.5)) + fitted(TOP, 100, 180, TY(4.5), TY(-4.5));
// the Caretaker's core; with the ring fairings in place it sits just forward of them, clear of their outline
const CK = WINGS === 'fairing' ? [X(-2.6), X(-4.1)] : [X(-5.45), X(-6.95)];
const caretaker = rect(CK[0], CK[1], SY(-0.8), SY(-1.8)) + rect(CK[0], CK[1], TY(0.65), TY(-0.65));
// with the ring at the tallest frame, the forward radiator headers move 2 m aft to clear it
const radiators = [RING_WIDE ? [-14, -20, 7] : [-12, -18, 7], [-26, -32, 5.2]].flatMap(([a, b, x]) => [1, -1].map((s) => rect(X(a), X(b), TY(s * x) - 2.5, TY(s * x) + 2.5))).join('');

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
// HATCH: the texture on the shadow side. ticks: even diagonal hatching. trail: one row of the author's pen rhythm
// (dashes and dots) just inside the shadow edge. band: two staggered rows of it. mixed: diagonal ticks of uneven
// length and spacing, some only dots.
const HATCH = process.env.HATCH ?? 'trail'; // the page uses trail (the author's pick, 2026-12-04)
const edgeRun = (P, from, to, inset, o) => {
  const xs = [from, ...P.map((q) => q[0]).filter((x) => x > from && x < to), to].sort((a, b) => a - b).filter((x, i, a) => a.indexOf(x) === i);
  const pt = (x) => [x, span(P, x)[1] - inset];
  return xs.slice(1).map((x, i) => handLine(pt(xs[i]), pt(x), o)).join('');
};
const mixed = (P, from, to, len) => {
  const out = [];
  for (let x = from; x < to; x += 6 + pr() * 12) {
    const y = span(P, x)[1] - 2, k = pr();
    if (k < 0.25) out.push(`M${r1(x + 2)},${r1(y - 3)}l0.3,-0.5`);
    else { const l = len * (0.35 + pr() * 0.8); out.push(`M${r1(x)},${r1(y)}l${r1(l * 0.5)},${r1(-l * 0.866)}`); }
  }
  return out.join('');
};
const texture = (P, from, to, len) =>
  HATCH === 'trail' ? edgeRun(P, from, to, 5, { gap: 1.3 })
  : HATCH === 'band' ? edgeRun(P, from, to, 4, { gap: 1.2 }) + edgeRun(P, from + 40, to - 60, 9, { gap: 2.2, dotP: 0.45, long: 12 })
  : HATCH === 'mixed' ? mixed(P, from, to, len) : null;
const hatchSide = texture(SIDE, 160, 640, 16) ?? hatch(SIDE, 160, 640, 16);
const hatchTop = texture(TOP, 180, 700, 14) ?? hatch(TOP, 180, 700, 14, (x) => (WINGS ? (x > WX - W_ROOT - 12 && x < WX + W_ROOT + 8) || (DRONES && x > DP.c - DP.root - 12 && x < DP.c + DP.root + 8) : !NOPODS && x > SP.b0 - 15 && x < SP.b1 + 10));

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
    NOZZLE ? P('hd', pick(nzSide.hd, nzTop.hd), 'torch') + P(NOZZLE === 'bell' ? 'ol' : 'sm', pick(nzSide.sm, nzTop.sm), 'torch') + (NOZZLE === 'block' ? P('ol', pick(nzSide.ol, nzTop.ol), 'torch') : '') : '',
    P('hd', pick(command.split('Z')[0] + 'Z', command.split('Z')[1] + 'Z'), 'command'),
    P('hd', pick(caretaker.split('Z')[0] + 'Z', caretaker.split('Z')[1] + 'Z'), 'caretaker'),
    S ? '' : P('hd', radiators, 'radiators'),
    P('ht', pick(hatchSide, hatchTop)),
    P('cl', pick(centreSide, centreTop)),
    P('sm', pick(seamSide, seamTop)),
    P('sm', pick(rescueWSide ?? rescueSide, rescueWTop ?? rescueTop), 'rescue'),
    DRONES ? P('sm', pick(fairingSide, fairingTop), 'ring') : '',
    P('sm', pick(rcsSide, rcsTop), 'rcs'),
    P('ol', poly(pick(SIDE, TOP))),
  ].join('');
};
// dimensions, in page units
const sx = (x) => OX + x * K;
const DX = 125, T = 7, GAP = 78, DY = SIDE_Y + (150 * HS + 40 + (COLLAR ? C_OUT : 0)) * K + 20;
const xb = sx(0), xs = sx(740), xm = (xb + xs) / 2;
const sTop = SIDE_Y - (COLLAR ? C_OUT * K : 0), sBot = SIDE_Y + (150 * HS + (COLLAR ? C_OUT : 0)) * K, beamTopY = WINGS ? W_REACH : NOPODS ? Math.min(...TOP.map((q) => q[1])) : 0, tTop = TOP_Y + beamTopY * K, tBot = TOP_Y + (240 - beamTopY) * K;
const BEAM = WINGS ? (240 - 2 * W_REACH) / 10 : NOPODS ? Math.round((240 - 2 * Math.min(...TOP.map((q) => q[1]))) / 10) : 24;
const dims = [
  `M${r1(xb)},${r1(DY)}H${r1(xm - GAP)}M${r1(xm + GAP)},${r1(DY)}H${r1(xs)}M${r1(xb)},${r1(DY - T)}V${r1(DY + T)}M${r1(xs)},${r1(DY - T)}V${r1(DY + T)}`,
  `M${DX},${r1(sTop)}V${r1(sBot)}M${DX - T},${r1(sTop)}H${DX + T}M${DX - T},${r1(sBot)}H${DX + T}`,
  `M${DX},${r1(tTop)}V${r1(tBot)}M${DX - T},${r1(tTop)}H${DX + T}M${DX - T},${r1(tBot)}H${DX + T}`,
].join('');
const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 700" aria-label="Cooper's Reach in outline: side view above, 74 m long and ${H_M} m high, and top view below, ${BEAM} m across. Bow at left, stern at right.">
${P('grid', grid)}
${g(SIDE_Y, HS === 1 ? band('side') : `<g transform="scale(1,${r1(HS * 1000) / 1000})">${band('side')}</g>`)}
${g(TOP_Y, band('top'))}
${P('dm', dims)}
<text class="mark" x="${r1(xm)}" y="${r1(DY + 10)}" text-anchor="middle">74 m</text>
<text class="mark" x="${DX - 16}" y="${r1((sTop + sBot) / 2 + 10)}" text-anchor="end">${COLLAR ? (150 + 2 * C_OUT) / 10 : H_M} m</text>
<text class="mark" x="${DX - 16}" y="${r1((tTop + tBot) / 2 + 10)}" text-anchor="end">${BEAM} m</text>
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
  const smSide = centreSide + seamSide + (rescueWSide ?? rescueSide) + (DRONES ? fairingSide : '') + rcsSide;
  const smTop = centreTop + seamTop + (rescueWTop ?? rescueTop) + (DRONES ? fairingTop : '') + rcsTop;
  const page = `<svg xmlns="http://www.w3.org/2000/svg" width="8.5in" height="11in" viewBox="0 0 ${W} 3300"><rect width="${W}" height="3300" fill="#fff"/>
${view(1000, poly(SIDE) + (BLOCK ? nzSide.ol : ''), smSide + (BLOCK ? nzSide.sm : ''))}${view(1850, poly(TOP) + (BLOCK ? nzTop.ol : ''), smTop + (BLOCK ? nzTop.sm : ''))}</svg>`;
  writeFileSync(trace, svgo(page) + '\n');
  console.log(`tracing page: ${trace}`);
}
