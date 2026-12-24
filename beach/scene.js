// A papercraft beach at midday: a sad yellow paper doll jogs a loop along the shoreline, round a sandcastle.
//
// BRIEF    a beach; the user's character (a round yellow doll: head merged into a pear body, cream belly, droopy
//          sad face, slim legs, dark grey hands and feet) runs on the sand; default page of the site
// SUBJECT  the doll jogging the wet sand by the surf; the sandcastle inside his loop is what the eye finds next
// STOCK    cream cardstock, quiet fibre
// PALETTE  sand #e9dcbc / #dccaa0, wet sand #c9b48e, sea #6aaeb4 / #3f8c9c, foam #f7efdc, lead family coral #d65a3c
//          + teal #2f8a8a, sun #e8a93a, palm greens #6e8f48 / #8aa356, trunk #94643a, ink #3a2414
// LIGHT    clear midday: key #fff0d6 from the upper left, warm fill, warm umber leak #9a6236
// LENS     fov 26, pitch 48, one sharp band on the loop; palms and dunes blurred along the bottom edge
// GROUND   pale sand washes and ripples, a torn wet-sand band, the sea printed past the top edge with foam lines,
//          towels under the umbrellas, the doll's footprints along his loop
// LAYOUT   the shoreline bends across the top third; the running loop follows it and comes back near the camera;
//          umbrella camps, palms and dunes on the dry sand, rocks at both ends of the surf
// MOTION   pieces rise on hinges; the doll is steered along the loop by a step hook (never keys)
// LIFE     gulls crossing, crabs that freeze when he passes, a boat and buoys bobbing, cloud shadows
// TYPES    cards (props, rocks, tufts), slotted crosses (palms), layered stacks (dunes), the doll as a T model
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard, clusterLayout } from 'papercraft/lib/paperkit-3d.js';
import { createLife } from 'papercraft/lib/paper-life.js';
import { createHarness } from './harness.js';

const C = {
  sand: '#e9dcbc', sandB: '#dccaa0', wet: '#c9b48e', sea: '#6aaeb4', seaDeep: '#3f8c9c', foam: '#f7efdc',
  coral: '#d65a3c', teal: '#2f8a8a', sun: '#e8a93a', cream: '#f3e6c8', navy: '#34506c', leaf: '#6e8f48', leafB: '#8aa356',
  trunk: '#94643a', wood: '#a87444', rock: '#9c8a74', castle: '#d4b073', grass: '#97a05a', ink: '#3a2414',
  yellow: '#e6b636', yellowSide: '#d6a42c', belly: '#f1dfc2', hand: '#5b524a',
};

// the shoreline (two sines: it bends several times across the frame) and the running loop beside it
const shoreZ = (x) => -21 + 2.2 * Math.sin(x * 0.09 + 1.0) + 1.3 * Math.sin(x * 0.21 + 0.4);
const LOOP_CTRL = [
  ...[18, 9, 0, -9, -18].map((x) => [x, shoreZ(x) + 4.6]),
  [-23, -9], [-15, -3.2], [-3, -1.8], [9, -2.8], [21, -7.5],
];
const ROUTE = P2.pathLine([...LOOP_CTRL, LOOP_CTRL[0]], { step: 0.5 });
const WAYPOINTS = ROUTE.pts.filter((_, i) => i % 3 === 0);
const START = WAYPOINTS[0], NEXT = WAYPOINTS[1];
const onWetSand = (x, z) => z < shoreZ(x) + 3.4;

const H = createHarness({
  ground: C.sand, view: { pitch: 48, dist: 50, target: [0, 1.5, -9], follow: [0, -4] }, play: true,
  light: { key: '#fff0d6', fill: '#f2dcc2', leak: '#9a6236' },
  camBox: { x0: -9, x1: 9, z0: -14, z1: -6 }, subject: [0, -10],
});
let RES = 1;
const popup = (pts, paint, o = {}) => H.popup(pts, paint, { res: RES, ...o });
const D = P2.draw2;

// ---- the printed ground: sand, the wet band, the sea and its foam, towels, footprints -----------------------------
const SHORE = Array.from({ length: 241 }, (_, i) => { const x = -120 + i; return [x, shoreZ(x)]; });
const FAR = [[120, -260], [-120, -260]];
const TOWELS = [[-11.5, 5.2, 0.3, C.teal], [10.5, 6.4, -0.25, C.coral], [-25, 0.5, 0.15, C.sun]];   // x, z, angle, colour
H.printGround(({ g, ppu, X, Z, rnd, washes, torn, line, drifts, water }) => {
  washes([C.sand, C.sandB, C.sandB, '#e4d2ac']);
  torn([...SHORE.map(([x, z]) => [x, z - 1]), ...SHORE.slice().reverse().map(([x, z]) => [x, z + 3.4 + 0.4 * Math.sin(x * 0.5)])], P2.rgba(C.wet, 0.85));
  water([...SHORE, ...FAR], {
    colors: [C.sea, C.seaDeep], rim: C.foam, edge: 'torn', marks: 'ripples', markColor: P2.rgba(C.foam, 0.7), flow: 0,
    rimPts: [...SHORE.map(([x, z]) => [x, z + 0.9]), ...FAR], deepPts: [...SHORE.map(([x, z]) => [x, z - 7 - Math.sin(x * 0.13)]), ...FAR],
  });
  for (const off of [0.7, 2.4, 4.6]) line(SHORE.map(([x, z]) => [x, z - off + 0.3 * Math.sin(x * 0.9 + off * 3)]), 0.2, P2.rgba(C.foam, 0.75 - off * 0.1));
  for (const [x, z, a, col] of TOWELS) {                               // towels: torn cloth with printed stripes
    const ca = Math.cos(a), sa = Math.sin(a), corner = ([u, v]) => [x + u * ca - v * sa, z + u * sa + v * ca];
    torn([[-1.6, -2.6], [1.6, -2.6], [1.6, 2.6], [-1.6, 2.6]].map(corner), col);
    g.save(); g.translate(X(x), Z(z)); g.rotate(a); g.fillStyle = P2.rgba(C.cream, 0.85);
    for (let k = -2.2; k < 2.4; k += 0.9) g.fillRect(-1.6 * ppu, k * ppu, 3.2 * ppu, 0.32 * ppu);
    g.restore();
  }
  ROUTE.pts.forEach(([x, z], i) => {                                   // his footprints along the loop
    if (i % 2) return;
    const [nx, nz] = ROUTE.pts[Math.min(ROUTE.pts.length - 1, i + 1)], dx = nx - x, dz = nz - z, l = Math.hypot(dx, dz) || 1, s = (i / 2) % 2 ? 0.28 : -0.28;
    g.fillStyle = P2.rgba(P2.shade(C.sand, -0.35), 0.3);
    g.beginPath(); g.ellipse(X(x - dz / l * s), Z(z + dx / l * s), 0.16 * ppu, 0.26 * ppu, Math.atan2(dx, -dz), 0, 7); g.fill();
  });
  drifts((x, y) => {                                                   // wind ripples, pebbles and broken shells
    const k = rnd();
    if (k < 0.7) { g.strokeStyle = P2.rgba(P2.shade(C.sandB, -0.25), 0.45); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 5, y); g.quadraticCurveTo(x, y - 2.5, x + 5, y); g.stroke(); }
    else { g.fillStyle = k < 0.85 ? P2.rgba('#fff6e6', 0.8) : P2.rgba(C.coral, 0.5); g.beginPath(); g.ellipse(x, y, 1.8, 1.2, rnd() * 3, 0, 7); g.fill(); }
  });
});

// ---- the pieces: silhouettes + layered prints designed for this beach ---------------------------------------------
let rnd = P2.rng(101);
const between = (a, b) => a + rnd() * (b - a);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const mound = (w, h, lobes, depth) => P2.shape.mound(rnd, { w, h, lobes, depth });
const K = {
  palm: () => {
    const h = between(8, 9.6), lean = between(0.6, 1.2) * (rnd() < 0.5 ? -1 : 1), top = [lean, h * 0.72], leafA = pick([C.leaf, C.leafB]);
    const fronds = [[P2.shade(leafA, -0.2), [2.6, 0.55, 1.55]], [leafA, [3.0, 2.1, 1.05, 0.15]]].map(([col, angs]) => [col, angs.map((a) => [a, between(1.9, 2.3), between(1.5, 1.9)])]);
    return P2.drawnPiece((g, ink) => {
      g.fillStyle = ink(C.trunk);
      const L = [], R = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12, x = lean * t * t, w = 0.32 - 0.12 * t; L.push([x - w, top[1] * t]); R.push([x + w, top[1] * t]); }
      D.poly(g, [...L, ...R.reverse()]);
      g.fillStyle = ink(P2.shade(C.trunk, -0.3), 'print');
      for (let i = 1; i < 10; i++) { const t = i / 10, x = lean * t * t; D.rect(g, x - 0.28, top[1] * t, 0.56, 0.07); }
      for (const [col, leaves] of fronds) {
        g.fillStyle = ink(col);
        for (const [a, l1, l2] of leaves) {
          const ex = top[0] + Math.cos(a) * l1, ey = top[1] + Math.sin(a) * l1, droop = a > Math.PI / 2 ? 0.55 : -0.55;
          P2.fillLeaf(g, top[0], top[1], l1 + 0.2, a, 0.36);
          P2.fillLeaf(g, ex, ey, l2, a + droop, 0.34);
        }
      }
      g.fillStyle = ink('#6b4a2a');
      for (const dx of [-0.22, 0.2, 0]) D.ell(g, top[0] + dx, top[1] - 0.18 - (dx ? 0 : 0.2), 0.2, 0.2);
    }, { w: 2 * (Math.abs(lean) + 4.8), h: top[1] + 4.8, name: 'palm' });
  },
  umbrella: (col) => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(C.cream); D.rect(g, -0.08, 0, 0.16, 4.2);
    const top = [], edge = [];
    for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; top.push([Math.cos(a) * 2.4, 3.9 + Math.sin(a) * 1.15]); }
    for (let i = 0; i <= 36; i++) { const u = i / 36, x = 2.4 - 4.8 * u; edge.push([x, 3.9 - 0.2 * Math.abs(Math.sin(u * 6 * Math.PI)) ** 0.7]); }
    g.fillStyle = ink(col); D.poly(g, [...top, ...edge]);
    g.fillStyle = ink(C.cream);
    for (let k = 1; k < 6; k += 2) D.poly(g, [[0, 5.05], [-2.4 + k * 0.8, 3.9], [-2.4 + (k + 1) * 0.8, 3.9]]);
    g.fillStyle = ink(P2.shade(col, -0.25)); D.ell(g, 0, 5.08, 0.14, 0.14);
  }, { w: 5.2, h: 5.4, name: 'umbrella' }),
  chair: (col) => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(C.wood);
    D.poly(g, [[-0.95, 0], [-0.75, 0], [0.75, 1.95], [0.55, 2.0]]);
    D.poly(g, [[0.75, 0], [0.95, 0], [-0.35, 1.25], [-0.55, 1.2]]);
    g.fillStyle = ink(col); D.poly(g, [[-0.62, 1.18], [-0.45, 1.05], [0.72, 1.85], [0.6, 2.0]]);
    D.poly(g, [[-0.62, 1.18], [-1.05, 1.0], [-1.0, 0.85], [-0.45, 1.05]]);
    g.fillStyle = ink(C.cream, 'print'); for (let t = 0.15; t < 0.9; t += 0.3) D.poly(g, [[-0.62 + 1.3 * t, 1.18 + 0.75 * t], [-0.45 + 1.2 * t, 1.05 + 0.8 * t], [-0.4 + 1.2 * t, 1.12 + 0.8 * t], [-0.57 + 1.3 * t, 1.24 + 0.75 * t]]);
  }, { w: 2.3, h: 2.2, name: 'chair' }),
  castle: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(C.castle);
    D.rect(g, -1.45, 0, 2.9, 0.95, 0.12);
    for (const [x, w, h] of [[-1.3, 0.72, 1.25], [0.58, 0.72, 1.15], [-0.42, 0.84, 1.75]]) {
      D.rect(g, x, 0.85, w, h);
      for (let k = 0; k < 3; k++) D.rect(g, x + k * (w - 0.2) / 2, 0.82 + h, 0.2, 0.2);
    }
    g.fillStyle = ink(P2.shade(C.castle, -0.2)); D.rect(g, -1.45, 0, 2.9, 0.3, 0.1);
    g.fillStyle = ink(C.ink, 'print'); D.rect(g, -0.04, 2.6, 0.06, 0.7); D.ell(g, 0, 0.55, 0.22, 0.32); D.rect(g, -0.22, 0.2, 0.44, 0.35);
    g.fillStyle = ink(C.coral); D.poly(g, [[0.02, 3.3], [0.02, 2.95], [0.5, 3.12]]);
    g.fillStyle = ink(C.teal, 'print'); for (const [x, y] of [[-1.0, 0.6], [1.0, 0.55], [-0.95, 1.6], [0.95, 1.5]]) D.ell(g, x, y, 0.08, 0.06);
  }, { w: 3.1, h: 3.4, name: 'castle' }),
  bucket: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(C.wood); D.poly(g, [[0.35, 0], [0.47, 0], [0.95, 1.25], [0.85, 1.28]]);
    g.fillStyle = ink(C.coral); D.poly(g, [[0.7, 0], [1.05, 0], [1.0, 0.45], [0.62, 0.42]]);
    g.fillStyle = ink(C.teal); D.poly(g, [[-0.6, 0], [0.3, 0], [0.42, 0.95], [-0.72, 0.95]]);
    g.fillStyle = ink(C.cream); D.rect(g, -0.76, 0.85, 1.22, 0.16, 0.05);
    g.fillStyle = ink(C.sun, 'print'); D.ell(g, -0.15, 0.45, 0.16, 0.16);
  }, { w: 2.3, h: 1.4, name: 'bucket' }),
  ball: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(C.cream); D.ell(g, 0, 0.62, 0.62, 0.62);
    for (const [col, a0] of [[C.coral, 0], [C.teal, 2.09], [C.sun, 4.19]]) {
      g.fillStyle = ink(col); g.beginPath(); g.moveTo(0, 0.62); g.arc(0, 0.62, 0.6, a0, a0 + 1.05); g.closePath(); g.fill();
    }
    g.fillStyle = ink(C.cream); D.ell(g, 0, 0.62, 0.12, 0.12);
  }, { w: 1.4, h: 1.3, name: 'ball' }),
  surf: (col) => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(col); D.rect(g, -0.45, 0, 0.9, 1.6, 0.05); D.ell(g, 0, 2.2, 0.5, 2.05);
    g.fillStyle = ink(C.cream); D.rect(g, -0.07, 0.3, 0.14, 3.6, 0.07);
    g.fillStyle = ink(P2.shade(col, -0.3), 'print'); D.rect(g, -0.45, 2.6, 0.9, 0.12);
  }, { w: 1.2, h: 4.4, name: 'surfboard' }),
  sign: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(C.wood); D.rect(g, -0.1, 0, 0.2, 2.6);
    g.fillStyle = ink(P2.shade(C.wood, 0.15)); D.poly(g, [[-0.9, 1.9], [0.75, 1.9], [1.0, 2.2], [0.75, 2.5], [-0.9, 2.5]]);
    g.fillStyle = ink(C.coral); D.ell(g, 0, 1.2, 0.42, 0.42);
    g.fillStyle = ink(C.cream, 'print'); for (const a of [0.4, 2.0, 3.6, 5.2]) { g.beginPath(); g.moveTo(0, 1.2); g.arc(0, 1.2, 0.42, a, a + 0.55); g.closePath(); g.fill(); }
    g.fillStyle = ink(C.wood, 'print'); D.ell(g, 0, 1.2, 0.2, 0.2);
  }, { w: 2.1, h: 2.7, name: 'sign' }),
  driftwood: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#b49a78'); D.rect(g, -1.5, 0, 3.0, 0.42, 0.2); D.poly(g, [[0.6, 0.3], [0.85, 0.3], [1.2, 0.85], [1.05, 0.92]]);
    g.fillStyle = ink(P2.shade('#b49a78', -0.3), 'print'); for (const x of [-1.0, -0.2, 0.5]) D.rect(g, x, 0.18, 0.5, 0.05);
  }, { w: 3.2, h: 1.0, name: 'driftwood' }),
  shell: () => { const col = pick(['#efc9b4', '#f3e2c6', '#e9b59a']); return P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(col); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0.05, 0.45, 0.15, Math.PI - 0.15); g.closePath(); g.fill();
    g.fillStyle = ink(P2.shade('#e9b59a', -0.3), 'print'); for (const a of [0.5, 0.9, 1.3, 1.7, 2.1, 2.5]) D.poly(g, [[0, 0.02], [Math.cos(a) * 0.4, 0.05 + Math.sin(a) * 0.4], [Math.cos(a + 0.05) * 0.4, 0.05 + Math.sin(a + 0.05) * 0.4]]);
  }, { w: 1.0, h: 0.6, name: 'shell' }); },
  crab: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#c8452d');
    for (const s of [-1, 1]) { for (const k of [0, 1, 2]) D.poly(g, [[s * (0.2 + k * 0.12), 0.3], [s * (0.3 + k * 0.12), 0.3], [s * (0.48 + k * 0.1), 0], [s * (0.4 + k * 0.1), 0]]); D.poly(g, [[s * 0.35, 0.4], [s * 0.45, 0.35], [s * 0.66, 0.55], [s * 0.58, 0.62]]); D.ell(g, s * 0.66, 0.66, 0.17, 0.14, s * 0.5); }
    D.ell(g, 0, 0.38, 0.48, 0.27);
    g.fillStyle = ink('#e06a48'); D.ell(g, -0.06, 0.44, 0.3, 0.14);
    g.fillStyle = ink(C.cream); D.rect(g, -0.17, 0.55, 0.05, 0.22); D.rect(g, 0.12, 0.55, 0.05, 0.22);
    g.fillStyle = ink(C.ink, 'print'); D.ell(g, -0.145, 0.78, 0.05, 0.05); D.ell(g, 0.145, 0.78, 0.05, 0.05);
  }, { w: 1.8, h: 0.95, name: 'crab' }),
  boat: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(C.cream); D.poly(g, [[0.05, 0.55], [0.05, 2.9], [1.3, 0.65]]);
    g.fillStyle = ink(C.wood); D.rect(g, -0.05, 0.4, 0.1, 2.6);
    g.fillStyle = ink(C.navy); D.poly(g, [[-1.4, 0.55], [1.4, 0.55], [0.95, 0], [-0.95, 0]]);
    g.fillStyle = ink(C.coral, 'print'); D.rect(g, -1.3, 0.3, 2.6, 0.1); D.poly(g, [[0.05, 1.4], [0.05, 1.6], [0.95, 1.0], [0.85, 0.9]]);
  }, { w: 3.0, h: 3.0, name: 'boat' }),
  buoy: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(C.coral); D.ell(g, 0, 0.42, 0.42, 0.42); D.poly(g, [[-0.25, 0.7], [0.25, 0.7], [0.08, 1.35], [-0.08, 1.35]]);
    g.fillStyle = ink(C.cream); D.rect(g, -0.42, 0.34, 0.84, 0.16); D.rect(g, -0.2, 0.92, 0.4, 0.12);
  }, { w: 1.0, h: 1.45, name: 'buoy' }),
  rock: () => { const w = between(2.4, 4.2); return [P2.roughen(mound(w, w * 0.55, 4, 0.1), rnd), (P) => {
    P.gradient(P2.shade(C.rock, 0.15), P2.shade(C.rock, -0.2), 0.4); P.felt(0.5);
    P.layer((g) => { const { box } = P; g.beginPath(); g.moveTo(box.x0 + box.w * 0.55, box.y0); g.lineTo(box.x1, box.y0); g.lineTo(box.x1, box.y1); g.lineTo(box.x0 + box.w * 0.4, box.y1); g.closePath(); g.fill(); }, P2.shade(C.rock, -0.28), { lip: 0.7 });
    P.marks('dot', { color: C.cream, alpha: 0.45, size: 0.05, density: 0.5 }); P.innerShade(P2.shade(C.rock, -0.6), { alpha: 0.35, blurPx: 8 });
  }]; },
  tuft: () => { const w = between(2.2, 3.2); return [P2.shape.mound(rnd, { w, h: w * 0.75, lobes: 9, depth: 0.45 }), (P) => {
    P.gradient(P2.shade(C.grass, 0.15), P2.shade(C.grass, -0.25), 0); P.marks('tick', { color: P2.shade(C.grass, -0.45), alpha: 0.55, size: 0.12, angle: 0.2 });
    P.marks('tick', { color: '#f1e6c0', alpha: 0.4, size: 0.1, angle: -0.3, density: 0.5 }); P.innerShade(P2.shade(C.grass, -0.6), { alpha: 0.35, blurPx: 8 });
  }]; },
  dune: (k) => { const w = 14 - k * 2.2; return [P2.shape.hill(rnd, { w, h: 3.2 - k * 0.6, bumps: 2 }), (P) => {
    const col = P2.shade(C.sandB, -0.12 + k * 0.1); P.gradient(P2.shade(col, 0.1), P2.shade(col, -0.12), 0); P.felt(0.5);
    P.marks('wave', { color: P2.shade(col, -0.3), alpha: 0.4, size: 0.12 }); P.innerShade(P2.shade(col, -0.5), { alpha: 0.3, blurPx: 10 });
  }]; },
};

// ---- the hero: the user's character as a small 3D paper model (a frontal card + a profile card per part) ----------
// Layers, front to back: body front (z 0), legs (-0.16), the profiles behind them. Arms hang beside the widest part of
// the body and legs sit inside its width, so no swing ever sweeps one card through another.
const heroDoll = () => {
  const g = new H.THREE.Group(), body = new H.THREE.Group(); g.add(body);
  const PROFILE = -Math.PI / 2, T = 0.05, GAP = 0.03;
  const card = ([pts, paint], seed, { x = 0, y = 0, z = 0, ry = 0, parent = body, back = 'mirror', name = '' } = {}) => {
    const m = makeCard(pts, { paint, paper: H.paper, thickness: T, edgeWidth: 0.04, pxPerUnit: 64, seed, back, folds: [] });
    m.position.set(x, y, z); m.rotation.y = ry; m.name = name; parent.add(m); return m;
  };
  const ext = ([pts]) => pts.reduce((e, [x, y]) => ({ x0: Math.min(e.x0, x), x1: Math.max(e.x1, x), y0: Math.min(e.y0, y), y1: Math.max(e.y1, y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  const behind = (piece, z0) => z0 - T / 2 - GAP - ext(piece).x1;
  const plain = (c) => (P) => { P.gradient(P2.shade(c, 0.08), P2.shade(c, -0.1), 0.5); P.felt(); P.innerShade(P2.shade(c, -0.5), { alpha: 0.25, blurPx: 8 }); };
  const BODY_Y = 0.85;
  // the body front: a pear (head merged into the body), the cream belly, the droopy sad face
  const front = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(C.yellow); D.ell(gg, 0, 0.8, 0.85, 0.8); D.ell(gg, 0, 1.7, 0.5, 0.48); D.poly(gg, [[-0.78, 1.05], [0.78, 1.05], [0.46, 1.75], [-0.46, 1.75]]);
    gg.fillStyle = ink(C.belly); D.ell(gg, 0, 0.68, 0.6, 0.5);
    gg.fillStyle = ink('#2a1a0e', 'print');
    for (const s of [-1, 1]) { D.ell(gg, s * 0.18, 1.73, 0.1, 0.065, s * 0.3); D.poly(gg, [[s * 0.05, 1.9], [s * 0.33, 1.8], [s * 0.33, 1.85], [s * 0.06, 1.95]]); }
    D.poly(gg, [[-0.19, 1.47], [-0.1, 1.56], [0.1, 1.56], [0.19, 1.47], [0.16, 1.45], [0.08, 1.52], [-0.08, 1.52], [-0.16, 1.45]]);
    gg.fillStyle = ink(P2.shade(C.yellow, -0.2), 'print'); for (const s of [-1, 1]) D.ell(gg, s * 0.18, 1.67, 0.11, 0.03);
  }, { w: 1.8, h: 2.25, name: 'body' });
  const fx = ext(front);
  card(front, 401, { y: BODY_Y, back: plain(C.yellow), name: 'body' });
  // the body profile: the same pear in depth, the belly bulging forward, an eye near the front of the head
  const side = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(C.yellowSide); D.ell(gg, 0, 0.8, 0.42, 0.78); D.ell(gg, 0.14, 1.62, 0.3, 0.38); D.poly(gg, [[-0.38, 1.05], [0.42, 1.05], [0.42, 1.6], [-0.18, 1.6]]);
    gg.fillStyle = ink(C.belly); D.ell(gg, 0.2, 0.7, 0.26, 0.45);
    gg.fillStyle = ink('#2a1a0e', 'print'); D.ell(gg, 0.36, 1.74, 0.04, 0.05);
  }, { w: 1.0, h: 2.2, name: 'body side' });
  const sideZ = behind(side, 0);
  card(side, 402, { y: BODY_Y + 0.02, z: sideZ, ry: PROFILE, name: 'body side' });
  // the body back: a parallel pear behind the profile, narrower than the front (the arms swing clear of it) and tall
  // enough that, seen from the high camera, its rounded top caps the profile card's edge above the head
  const backPiece = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(C.yellow); D.ell(gg, 0, 0.8, 0.78, 0.76); D.ell(gg, 0, 1.3, 0.42, 0.3);
  }, { w: 1.7, h: 1.7, name: 'body back' });
  card(backPiece, 403, { y: BODY_Y, z: sideZ + ext(side).x0 - GAP - T / 2, back: plain(C.yellow), name: 'body back' });
  // legs: slim yellow legs with dark feet, on hip pivots inside the body's width, a layer behind the body front
  const legArt = (c, foot, name) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(c); D.rect(gg, -0.11, 0.12, 0.22, 0.86, 0.08); gg.fillStyle = ink(C.hand); D.ell(gg, foot, 0.08, 0.18, 0.1); }, { w: 0.5, h: 1.0, name });
  const legs = [-0.28, 0.28].map((x, i) => {
    const hip = new H.THREE.Group(); hip.position.set(x, 0.97, -0.16); body.add(hip);
    const sidePiece = legArt(C.yellowSide, 0.07, `leg ${i} side`);
    card(legArt(C.yellow, 0, `leg ${i}`), 410 + i, { y: -0.97, parent: hip, name: `leg ${i}` });
    card(sidePiece, 420 + i, { y: -0.97, z: behind(sidePiece, 0), ry: PROFILE, parent: hip, name: `leg ${i} side` });
    return hip;
  });
  // arms: long yellow arms with dark mitten hands, on shoulder pivots just outside the body's widest point
  const armArt = (c, name, len) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(c); D.rect(gg, -0.14, 0.2, 0.28, len, 0.13); gg.fillStyle = ink(C.hand); D.ell(gg, 0, 0.17, 0.15, 0.18); }, { w: 0.4, h: 1.25, name });
  const shoulderX = fx.x1 + ext(armArt(C.yellow, 'arm', 1.0)).x1 + 0.01;
  const arms = [-shoulderX, shoulderX].map((x, i) => {
    const sh = new H.THREE.Group(); sh.position.set(x, 1.95, 0); body.add(sh);
    const sidePiece = armArt(C.yellowSide, `arm ${i} side`, 0.55);
    card(armArt(C.yellow, `arm ${i}`, 1.0), 430 + i, { y: -1.2, parent: sh, name: `arm ${i}` });
    card(sidePiece, 440 + i, { y: -1.2, z: behind(sidePiece, 0), ry: PROFILE, parent: sh, name: `arm ${i} side` });
    return sh;
  });
  // a jog: the stance leg's angle is linear in distance (the planted foot stays put), the swing eases forward, arms
  // pump opposite the legs, the body bobs twice per stride
  const legLen = 0.97 * 1.25, stepLen = 1.5, R = stepLen / (2 * legLen);
  const leg = (ph, gait) => { const u = (ph / Math.PI) % 2, A = gait * R; if (u >= 1) return A * (3 - 2 * u); const e = u * u * (3 - 2 * u); return A * (2 * e - 1); };
  g.userData.stride = (walked, gait) => {
    const ph = walked / stepLen * Math.PI, l0 = leg(ph, gait), l1 = leg(ph + Math.PI, gait);
    legs[0].rotation.x = -l0; legs[1].rotation.x = -l1;
    arms[0].rotation.x = l0 * 1.1; arms[1].rotation.x = l1 * 1.1;
    body.position.y = Math.abs(Math.sin(ph)) * 0.1 * gait;
  };
  return g;
};

// ---- the world: landmarks by hand, then the fill -------------------------------------------------------------------
const keepOut = [], mark = (x, z, r) => keepOut.push([x, z, r]);
const free = (x, z, m = 0) => ROUTE.dist(x, z) > 2.6 + m && !onWetSand(x, z) && keepOut.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r + m);
const LIFE = { crabs: [], floaters: [] };
const place = (kind, x, z, o = {}) => popup(...(Array.isArray(kind) ? kind : K[kind]()), { x, z, ...o });

// the sandcastle inside his loop, with a bucket, a ball and shells
place('castle', 0.5, -10.5, { scale: 1.35 }); place('bucket', 3.0, -9.4, { scale: 1.2 }); place('ball', -2.2, -9.0, { scale: 1.1 });
place('shell', 1.8, -8.4); place('shell', -1.0, -8.2, { scale: 0.8 }); mark(0.5, -10, 4.2);
// umbrella camps on the dry sand: an umbrella over its towel, chairs, a ball or a bucket
for (const [x, z, a, col] of TOWELS) {
  place(K.umbrella(col === C.sun ? C.teal : col === C.teal ? C.coral : C.sun), x + 0.6, z - 2.4, { scale: 1.15 });
  place(K.chair(col), x + 2.6, z + 0.6, { scale: 1.1 }); place(K.chair(col), x - 2.4, z + 0.2, { scale: 1.05 });
  place(pick(['ball', 'bucket']), x + 1.2, z + 3.4, { scale: 0.9 });
  mark(x, z, 4.6);
}
// surfboards stuck in the sand by a lifebuoy sign
place(K.surf(C.coral), 16.5, 1.5); place(K.surf(C.teal), 18.0, 1.9, { scale: 0.92 }); place(K.surf(C.sun), 19.4, 1.4, { scale: 1.05 }); place('sign', 14.4, 2.6); mark(17, 1.8, 3.4);
// palms in clumps at both sides, rocks where the surf runs out
for (const [x, z, s] of [[-29, 2, 1.1], [-32, -5, 1.0], [-30, -13, 0.9], [26, 6, 1.15], [30, -2, 1.0], [27, -9, 0.9], [-6, 10, 1.05]]) { place('palm', x, z, { cross: true, sway: 0.6, scale: s }); mark(x, z, 3.2); }
for (const [x, n] of [[-31, 4], [30, 3]]) for (let k = 0; k < n; k++) { const px = x + (k - n / 2) * 2.2, pz = shoreZ(px) + 0.6 + (k % 2) * 1.2; place('rock', px, pz, { scale: between(0.9, 1.3) }); mark(px, pz, 2.4); }
// the surf line: driftwood, shells and crabs between his feet and the water
for (const [x, dz] of [[-12, 1.4], [6, 1.6], [13, 1.2]]) place('driftwood', x, shoreZ(x) + dz, { yaw: (rnd() - 0.5) * 0.3 });
for (const x of [-15, -3, 3.5, 9, 16]) place('shell', x, shoreZ(x) + between(1.2, 2.2), { scale: between(0.8, 1.1) });
for (const x of [-7, 10.5, 20]) LIFE.crabs.push(place('crab', x, shoreZ(x) + 2.3, { scale: 1.1 }));
// on the sea: a sailing boat, buoys
LIFE.floaters.push(place('boat', -9, shoreZ(-9) - 10, { scale: 1.3, sway: 0.3 }), place('buoy', 7, shoreZ(7) - 6), place('buoy', 22, shoreZ(22) - 8, { scale: 0.9 }));

// the hero at the start of his loop, facing along it
const doll = heroDoll();
const hero = popup(null, null, { node: doll, height: 3.1, x: START[0], z: START[1], yaw: Math.atan2(NEXT[0] - START[0], NEXT[1] - START[1]), sway: 0.2, scale: 1.5 });
H.setHero(hero, { stride: doll.userData.stride, step: 0.75, surface: () => 'sand' });

// the fill: groups of different pieces on the dry sand wherever the camera can look, never on his loop
rnd = P2.rng(202);
const cellSeed = (gx, gz, salt) => (Math.imul(Math.round(gx * 10), 73856093) ^ Math.imul(Math.round(gz * 10), 19349663) ^ Math.imul(salt, 83492791)) >>> 0;
const lush = (x, z) => 0.5 + 0.28 * Math.sin(x * 0.15 + 1.3) * Math.sin(z * 0.19 + 0.4) + 0.18 * Math.sin(x * 0.27 + z * 0.13 + 2.1);
const DRESS = ['tuft', 'tuft', 'tuft', 'rock', 'rock', 'shell', 'driftwood', 'ball', 'bucket'];
const CAP = { ball: 2, bucket: 2, driftwood: 3 }, used = {};
const kindsFor = (n) => { const out = []; let guard = 50; while (out.length < n && guard--) { const k = pick(DRESS); if (!out.includes(k) || k === 'tuft') { if ((used[k] || 0) >= (CAP[k] ?? Infinity)) continue; out.push(k); used[k] = (used[k] || 0) + 1; } } return out; };
const fill = (see) => { for (let gz = -24; gz <= 22; gz += 3.0) for (let gx = -50; gx <= 50; gx += 3.0) {
  rnd = P2.rng(cellSeed(gx, gz, 19));
  const x = gx + (rnd() - 0.5) * 2.2, z = gz + (rnd() - 0.5) * 2.2;
  if (!see(x, z, 0.1, 1) || lush(x, z) < 0.3 || !free(x, z, 0.4)) continue;
  const kinds = kindsFor(3 + Math.floor(rnd() * 3));
  clusterLayout(x, z, { n: kinds.length, size: 4.5, seed: cellSeed(gx, gz, 7) & 1023 }).forEach((c, i) => {
    if (free(c.x, c.z, 0.2)) place(kinds[i], c.x, c.z, { yaw: c.yaw, scale: c.scale, sway: kinds[i] === 'tuft' ? 0.6 : 0 });
  });
  mark(x, z, 2.0);
} };
fill(H.inFrame);
RES = 0.75; fill((x, z, m, y) => H.inReach(x, z, 0.02, y) && !H.inFrame(x, z, m, y)); RES = 1;
// dunes with grass and palms across the bottom edge: big blurred pieces sell the miniature scale
rnd = P2.rng(303);
for (const [sx, dz, kind] of [[-1.0, 4.5, 'palm'], [-0.45, 6.5, 'dune'], [0.35, 7.5, 'dune'], [1.0, 5.0, 'palm']]) {
  const p = H.groundAt(sx, -1); if (!p) continue;
  if (kind === 'palm') place('palm', p.x, p.z + dz, { cross: true, sway: 0.5, scale: 1.4 });
  else { H.stack(p.x, p.z + dz, [0, 1, 2].map((k) => { const [pts, paint] = K.dune(k); return { pts, paint, d: k * 0.8 }; })); place('tuft', p.x + 2, p.z + dz + 2.6, { scale: 1.6, sway: 0.6 }); }
}

// ---- a living world: gulls, crabs that freeze as he jogs by, the boat and buoys bobbing, cloud shadows -----------
const life = createLife({ scene: H.scene, camera: H.camera, heroHeight: H.heroHeight, seed: 41, wind: [0.94, 0.34] });
life.flock({ size: 4, height: 3.6, colors: ['#f6f1e6', '#e3ded4'] });
life.cloudShadows({ count: 3 });
for (const h of LIFE.floaters) life.critter(h.group, { behaviour: 'float', roam: 0.5 });
for (const h of LIFE.crabs) life.critter(h.group, { behaviour: 'shy', hero: H.hero.group.position, roam: 0.25 });
life.reset(H.target);
H.onStep((t, dt) => life.update(dt, H.target));
H.onRestart(() => life.reset(H.target));

// ---- he jogs: a step hook steers him from waypoint to waypoint round the loop, once the world has risen; at the two
// stops nearest the camera he turns to face it (+z) and stands a while, so his face is seen every lap ---------------
const nearestWaypoint = ([x, z]) => WAYPOINTS.reduce((best, [wx, wz], i) => (Math.hypot(wx - x, wz - z) < Math.hypot(WAYPOINTS[best][0] - x, WAYPOINTS[best][1] - z) ? i : best), 0);
const STOPS = [[-14, -3.2], [7, -2.6]].map(nearestWaypoint);
const TURN_S = 0.35, STAND_S = 3.2;
let wp = 1, pause = 0;
H.onStep((t, dt) => {
  if (t < 1.4 || !window.__papercraft) return;
  const pc = window.__papercraft, p = H.hero.group.position;
  if (pause > 0) {
    pause -= dt;
    if (pause > STAND_S) pc.steer(0, 1); else pc.steer(null);
    return;
  }
  if (Math.hypot(WAYPOINTS[wp][0] - p.x, WAYPOINTS[wp][1] - p.z) < 1.2) {
    if (STOPS.includes(wp)) pause = TURN_S + STAND_S;
    wp = (wp + 1) % WAYPOINTS.length;
  }
  pc.steer(WAYPOINTS[wp][0] - p.x, WAYPOINTS[wp][1] - p.z);
});
H.onRestart(() => { wp = 1; pause = 0; });

// ---- live sound: "Summer Vibes" by Roman Fedorchenko and "Ocean waves with gulls" (both Pixabay Content License),
// played from local files through plain <audio> elements, so they never touch PaperSound's flaps and steps. The surf
// always plays: it starts at load when the browser allows autoplay, otherwise on the visitor's first gesture anywhere.
// The music starts off; the note disc fades it in and out. (H.setMusicRenderer is the offline capture mix only.)
const SOUND = { musicVolume: 0.22, wavesVolume: 0.3, fadeInS: 1.5, fadeOutS: 1.0 };
// timers, not animation frames: frames stop in a hidden tab, which would leave a fade stuck at silence
const fader = (el) => {
  let timer = 0;
  return (target, seconds, onDone) => {
    clearTimeout(timer);
    const from = el.volume, start = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / (seconds * 1000));
      el.volume = from + (target - from) * k;
      if (k < 1) { timer = setTimeout(step, 30); return; }
      onDone();
    };
    timer = setTimeout(step, 30);
  };
};
const track = (id, volume) => { const el = document.getElementById(id); return { el, volume, fade: fader(el) }; };
const music = track('beach-music', SOUND.musicVolume), waves = track('beach-waves', SOUND.wavesVolume);
const musicToggle = document.getElementById('beach-music-toggle');
let musicOn = false, wavesWaiting = false;

const isAutoplayBlocked = (error) => error instanceof DOMException && error.name === 'NotAllowedError';
const startWaves = () => {
  wavesWaiting = false;
  waves.el.volume = 0;
  waves.el.play().catch((error) => {
    if (!isAutoplayBlocked(error)) throw new Error(`Could not play ${waves.el.src}: ${error.name} ${error.message}`);
    waves.fade(0, SOUND.fadeOutS, () => {});
    waves.el.pause();
    wavesWaiting = true;
  });
  waves.fade(waves.volume, SOUND.fadeInS, () => {});
};
const startMusic = () => {
  if (music.el.paused) music.el.volume = 0;
  music.el.play().catch((error) => { throw new Error(`Could not play ${music.el.src}: ${error.name} ${error.message}`); });
  music.fade(music.volume, SOUND.fadeInS, () => {});
};
const onFirstGesture = () => { if (wavesWaiting) startWaves(); };
addEventListener('pointerdown', onFirstGesture, true);
addEventListener('keydown', onFirstGesture, true);
musicToggle.addEventListener('click', () => {
  musicOn = !musicOn;
  musicToggle.setAttribute('aria-pressed', String(musicOn));
  if (musicOn) startMusic(); else music.fade(0, SOUND.fadeOutS, () => music.el.pause());
});
startWaves();

H.start();
