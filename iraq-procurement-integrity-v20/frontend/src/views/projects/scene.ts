/**
 * Procedural top-down scenes of a project site, drawn on a canvas so they read as satellite imagery: textured
 * ground, fields, roads, buildings with their shadows, and a fine grain. Nothing here is a picture of a real place.
 * Every scene is laid out once from a seed, so the same project always looks the same, and each monthly scene
 * draws only what was built by that month. The same layout gives the outlines the detections overlay draws.
 */
import { rng } from '../../lib/rng';
import type { Project } from '../../data/spend';
import type { Track } from '../../data/projects';

type C = CanvasRenderingContext2D;
type RGB = [number, number, number];
type Pt = [number, number];

/** the world every scene is drawn in; the middle of it holds everything that matters */
export const WORLD = { w: 2000, h: 1200 };
const SAFE = { x: 300, y: 165, w: 1400, h: 870 };

/** a counted object as the overlay outlines it: seen in the scene, certified but not seen, or still to come */
export type Mark = { state: 'seen' | 'cert' | 'plan'; circle?: [number, number, number]; rect?: [number, number, number, number]; poly?: Pt[] };

export type Scene = {
  /** the ground: a texture drawn under everything */
  ground: () => HTMLCanvasElement;
  /** what stays the same through the six months */
  base: (ctx: C) => void;
  /** what is built by scene i */
  month: (ctx: C, i: number) => void;
  /** the outlines of the counted objects in scene i */
  marks: (i: number) => Mark[];
};

/** the k-th unit in the order of works, in scene i */
const stateOf = (k: number, t: Track, i: number): Mark['state'] => (k < t.seen[i] ? 'seen' : k < t.certUnits[i] ? 'cert' : 'plan');

/** How the world maps to a box of cw × ch pixels: the middle always shows whole, and the scene always fills the box. */
export function viewOf(cw: number, ch: number) {
  const s = Math.max(Math.min(cw / SAFE.w, ch / SAFE.h), cw / WORLD.w, ch / WORLD.h);
  const cx = SAFE.x + SAFE.w / 2;
  const cy = SAFE.y + SAFE.h / 2;
  let tx = cw / 2 - cx * s;
  let ty = ch / 2 - cy * s;
  // never show past the edge of the world
  tx = Math.min(0, Math.max(cw - WORLD.w * s, tx));
  ty = Math.min(0, Math.max(ch - WORLD.h * s, ty));
  return { s, tx, ty, box: [-tx / s, -ty / s, cw / s, ch / s] as [number, number, number, number] };
}

/* ───────── colour and noise ───────── */

const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const vary = (c: RGB, r: () => number, k: number): RGB => {
  const d = (r() - 0.5) * 2 * k;
  return [c[0] + d, c[1] + d * 0.95, c[2] + d * 0.85];
};
const pick = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const seedOf = (s: string) => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);

function noise2(seed: number) {
  const r = rng(seed);
  const g = new Float32Array(64 * 64).map(() => r());
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = sm(x - xi);
    const yf = sm(y - yi);
    const at = (a: number, b: number) => g[(b & 63) * 64 + (a & 63)];
    const a = at(xi, yi);
    const b = at(xi + 1, yi);
    const c = at(xi, yi + 1);
    const d = at(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}
function fbm(n: (x: number, y: number) => number, x: number, y: number, oct = 5) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  let norm = 0;
  for (let o = 0; o < oct; o++) {
    v += a * n(x * f, y * f);
    norm += a;
    a *= 0.5;
    f *= 2.03;
  }
  return v / norm;
}
const ramp = (stops: RGB[], t: number): RGB => {
  const u = clamp(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(u));
  return mix(stops[i], stops[i + 1], u - i);
};

/** a low-resolution ground texture: mottled soil, and for hills a relief shaded from the south-east */
function groundTexture(seed: number, stops: RGB[], o: { freq?: number; relief?: number; streaks?: number } = {}) {
  const W = 400;
  const H = 240;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const n = noise2(seed);
  const n2 = noise2(seed + 17);
  const f = o.freq ?? 6;
  const hgt = (x: number, y: number) => fbm(n, (x / W) * f, (y / W) * f, 6);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const h = hgt(x, y);
      let t = clamp((h - 0.25) / 0.5);
      let shade = 1;
      if (o.relief) {
        const dx = hgt(x + 1, y) - hgt(x - 1, y);
        const dy = hgt(x, y + 1) - hgt(x, y - 1);
        // light from the south-east: slopes facing it are lit
        shade = 1 + clamp((dx + dy) * o.relief, -0.34, 0.3);
        t = clamp(t + (n2((x / W) * 40, (y / W) * 40) - 0.5) * 0.2);
      }
      const fine = 0.94 + n2((x / W) * 90, (y / W) * 90) * 0.12;
      const streak = o.streaks ? 1 + (n2((x / W) * 3, (y / W) * 60) - 0.5) * o.streaks : 1;
      const col = ramp(stops, t);
      const k = shade * fine * streak;
      const i = (y * W + x) * 4;
      img.data[i] = col[0] * k;
      img.data[i + 1] = col[1] * k;
      img.data[i + 2] = col[2] * k;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/* ───────── drawing helpers, in world units ───────── */

/** shadows fall to the north-west: the sun is in the south-east at the time of the pass */
const SH: Pt = [-0.55, -0.72];
const SHADOW = 'rgba(18,16,12,0.46)';

/** the shadow of a box w × h standing ht high */
function shadowBox(ctx: C, x: number, y: number, w: number, h: number, ht: number) {
  const dx = SH[0] * ht;
  const dy = SH[1] * ht;
  ctx.moveTo(x + dx, y + dy);
  ctx.lineTo(x + w + dx, y + dy);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + dx, y + h + dy);
  ctx.closePath();
}
/** a flat-roofed building: its shadow, its roof, and a lit edge on the sun's side */
function building(ctx: C, x: number, y: number, w: number, h: number, ht: number, roof: RGB) {
  ctx.fillStyle = SHADOW;
  ctx.beginPath();
  shadowBox(ctx, x, y, w, h, ht);
  ctx.fill();
  ctx.fillStyle = css(roof);
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = css(mix(roof, [255, 255, 255], 0.25), 0.7);
  ctx.fillRect(x + w - 1.4, y, 1.4, h);
  ctx.fillRect(x, y + h - 1.4, w, 1.4);
}
/** many trees at once: shadows, crowns, then the sunlit side of each crown */
function trees(ctx: C, pts: [number, number, number][], col: RGB = [58, 74, 46]) {
  ctx.fillStyle = 'rgba(18,16,12,0.4)';
  ctx.beginPath();
  for (const [x, y, r] of pts) {
    ctx.moveTo(x + SH[0] * r * 1.5 + r, y + SH[1] * r * 1.5);
    ctx.arc(x + SH[0] * r * 1.5, y + SH[1] * r * 1.5, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = css(col);
  ctx.beginPath();
  for (const [x, y, r] of pts) {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = css(mix(col, [150, 170, 110], 0.35), 0.8);
  ctx.beginPath();
  for (const [x, y, r] of pts) {
    ctx.moveTo(x + r * 0.3 + r * 0.5, y + r * 0.3);
    ctx.arc(x + r * 0.3, y + r * 0.3, r * 0.5, 0, Math.PI * 2);
  }
  ctx.fill();
}
/** scattered shrubs, stones and tracks that keep bare ground from looking flat */
function speckle(ctx: C, r: () => number, area: [number, number, number, number], n: number, cols: RGB[], size = 3) {
  const [x0, y0, w, h] = area;
  for (const col of cols) {
    ctx.fillStyle = css(col, 0.5);
    ctx.beginPath();
    for (let i = 0; i < n / cols.length; i++) {
      const x = x0 + r() * w;
      const y = y0 + r() * h;
      const s = size * (0.4 + r());
      ctx.moveTo(x + s, y);
      ctx.arc(x, y, s, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}
/** a winding line across the scene, from a noise field */
function meander(r: () => number, from: Pt, to: Pt, wobble: number, steps = 60): Pt[] {
  const n = noise2(Math.floor(r() * 1e6));
  const out: Pt[] = [];
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const nx = -(to[1] - from[1]) / len;
  const ny = (to[0] - from[0]) / len;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const off = (fbm(n, t * 3, 0.5, 3) - 0.5) * 2 * wobble * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.1));
    out.push([from[0] + (to[0] - from[0]) * t + nx * off, from[1] + (to[1] - from[1]) * t + ny * off]);
  }
  return out;
}
function strokeLine(ctx: C, pts: Pt[], w: number, col: string, dash?: number[]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineWidth = w;
  ctx.strokeStyle = col;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash(dash ?? []);
  ctx.stroke();
  ctx.setLineDash([]);
}
/** a river or canal: a muddy edge, the water, and a darker channel */
function water(ctx: C, pts: Pt[], w: number, o: { bank?: boolean } = {}) {
  if (o.bank !== false) strokeLine(ctx, pts, w + 26, 'rgba(70,84,52,0.75)');
  strokeLine(ctx, pts, w + 8, 'rgba(128,122,98,0.9)');
  // shallow at the edges, darker toward the channel, in small steps so no band shows
  const n = w > 60 ? 10 : 3;
  for (let k = 0; k < n; k++) strokeLine(ctx, pts, w * (1 - k / n), css(mix([66, 90, 86], [44, 70, 77], Math.sqrt(k / (n - 1 || 1)))));
}
/** a smooth curve through points, sampled finely, with the distance along it */
function spline(ctrl: Pt[], per = 24) {
  const pts: Pt[] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  pts.push(ctrl[ctrl.length - 1]);
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, at, len: at[at.length - 1] };
}
type Curve = ReturnType<typeof spline>;
/** the part of a curve between two distances along it, moved sideways by off */
function part(c: Curve, a: number, b: number, off = 0): Pt[] {
  const out: Pt[] = [];
  const pointAt = (d: number): [Pt, Pt] => {
    let i = c.at.findIndex((v) => v >= d);
    if (i <= 0) i = 1;
    const t = (d - c.at[i - 1]) / Math.max(1e-6, c.at[i] - c.at[i - 1]);
    const p = c.pts[i - 1];
    const q = c.pts[i];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const nrm: Pt = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
    return [[p[0] + (q[0] - p[0]) * t + nrm[0] * off, p[1] + (q[1] - p[1]) * t + nrm[1] * off], nrm];
  };
  const step = 6;
  for (let d = a; d < b; d += step) out.push(pointAt(d)[0]);
  out.push(pointAt(b)[0]);
  return out;
}
/** a quadrilateral around the stretch of a curve between two distances, w wide */
function band(c: Curve, a: number, b: number, w: number): Pt[] {
  const l = part(c, a, b, -w / 2);
  const r = part(c, a, b, w / 2);
  return [...l, ...r.reverse()];
}

/** a town: a grid of streets and houses with flat roofs, water tanks and courtyards, keeping clear of some boxes */
function town(ctx: C, r: () => number, area: [number, number, number, number], o: { block?: [number, number]; street?: number; avoid?: [number, number, number, number][]; vacant?: number } = {}) {
  const [x0, y0, w, h] = area;
  const [bw, bh] = o.block ?? [150, 96];
  const st = o.street ?? 16;
  const avoid = o.avoid ?? [];
  const hits = (x: number, y: number, ww: number, hh: number) => avoid.some(([ax, ay, aw, ah]) => x < ax + aw && x + ww > ax && y < ay + ah && y + hh > ay);
  // streets
  ctx.fillStyle = css([92, 90, 86]);
  for (let x = x0; x <= x0 + w; x += bw + st) if (!hits(x, y0, st, h)) ctx.fillRect(x, y0, st, h);
  for (let y = y0; y <= y0 + h; y += bh + st) ctx.fillRect(x0, y, w, st);
  ctx.fillStyle = 'rgba(200,190,165,0.18)';
  for (let y = y0; y <= y0 + h; y += bh + st) ctx.fillRect(x0, y + st * 0.45, w, 1.2);
  const roofs: RGB[] = [[208, 199, 182], [192, 186, 174], [216, 208, 192], [178, 172, 162], [200, 188, 168], [186, 176, 158]];
  const tanks: Pt[] = [];
  for (let bx = x0 + st; bx < x0 + w - 20; bx += bw + st) {
    for (let by = y0 + st; by < y0 + h - 20; by += bh + st) {
      const cw = Math.min(bw, x0 + w - bx);
      const chh = Math.min(bh, y0 + h - by);
      if (hits(bx, by, cw, chh)) continue;
      // two rows of plots back to back
      const pw = 22 + r() * 10;
      for (let px = bx; px < bx + cw - 12; px += pw) {
        for (const row of [0, 1]) {
          if (r() < (o.vacant ?? 0.08)) continue;
          const py = by + (row ? chh / 2 : 0);
          const ww = Math.min(pw - 3, bx + cw - px - 2);
          const hh = chh / 2 - 3;
          if (ww < 8) continue;
          const roof = vary(pick(r, roofs), r, 12);
          const ht = r() < 0.3 ? 13 : 7;
          const yard = r() < 0.5;
          const ry = row ? py + (yard ? hh * 0.3 : 1.5) : py + 1.5;
          const rh = yard ? hh * 0.7 : hh - 1.5;
          building(ctx, px + 1.5, ry, ww - 1.5, rh, ht, roof);
          if (r() < 0.55) tanks.push([px + 4 + r() * (ww - 10), ry + 3 + r() * (rh - 8)]);
        }
      }
    }
  }
  ctx.fillStyle = 'rgba(40,40,40,0.75)';
  ctx.beginPath();
  for (const [x, y] of tanks) {
    ctx.moveTo(x + 2.2, y);
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
  }
  ctx.fill();
}

/** a patchwork of fields at an angle: crops, fallow and ploughed soil, with tracks and ditches between */
function fields(ctx: C, r: () => number, area: [number, number, number, number], o: { angle?: number; size?: [number, number]; green?: number; clip?: Pt[] } = {}) {
  const [x0, y0, w, h] = area;
  ctx.save();
  ctx.beginPath();
  if (o.clip) o.clip.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  else ctx.rect(x0, y0, w, h);
  ctx.clip();
  ctx.translate(x0 + w / 2, y0 + h / 2);
  ctx.rotate(o.angle ?? 0);
  const [fw, fh] = o.size ?? [90, 54];
  const R = Math.hypot(w, h) / 2 + 40;
  const crops: RGB[] = [[96, 116, 66], [80, 104, 58], [112, 126, 74], [124, 126, 82]];
  const bare: RGB[] = [[150, 132, 102], [130, 112, 88], [164, 148, 116], [118, 104, 82], [142, 128, 96]];
  for (let y = -R; y < R; y += fh) {
    let x = -R + r() * fw;
    while (x < R) {
      const ww = fw * (0.5 + r() * 1.1);
      const green = r() < (o.green ?? 0.35);
      const col = vary(green ? pick(r, crops) : pick(r, bare), r, 8);
      ctx.fillStyle = css(col, 0.92);
      ctx.fillRect(x, y, ww - 3, fh - 3);
      // furrows
      ctx.fillStyle = css(mix(col, [40, 36, 28], 0.3), 0.25);
      for (let k = 3; k < fh - 4; k += 4) ctx.fillRect(x, y + k, ww - 3, 1);
      x += ww;
    }
    ctx.fillStyle = 'rgba(196,182,150,0.55)';
    ctx.fillRect(-R, y + fh - 3, 2 * R, 2);
  }
  ctx.restore();
}

/* ───────── the scenes ───────── */

const ALLUVIAL: RGB[] = [[132, 118, 92], [152, 136, 106], [166, 150, 118], [146, 131, 102]];
const DESERT: RGB[] = [[170, 152, 120], [188, 171, 138], [198, 184, 152], [178, 160, 128]];
const HILLS: RGB[] = [[118, 112, 84], [140, 128, 98], [158, 142, 110], [150, 134, 104]];

export function sceneOf(p: Project, t: Track): Scene {
  const seed = seedOf(p.id);
  const make = KINDS[p.kind] ?? KINDS.generic;
  return make(p, t, seed);
}

type Maker = (p: Project, t: Track, seed: number) => Scene;

/* Pivots: 40 cells of prepared ground in a block beside a canal; a centre-pivot unit makes a green circle. */
const pivots: Maker = (p, t, seed) => {
  const cols = 8;
  const rows = 5;
  const cell = 150;
  const x0 = WORLD.w / 2 - (cols * cell) / 2;
  const y0 = 250;
  const r0 = rng(seed + 1);
  const cells = Array.from({ length: cols * rows }, (_, i) => {
    const c = i % cols;
    const rr = Math.floor(i / cols);
    return { c, r: rr, x: x0 + c * cell + cell / 2, y: y0 + rr * cell + cell / 2, k: c * 0.9 + rr * 1.15 + r0() * 1.6, arm: r0() * Math.PI * 2, crop: r0(), sector: r0() };
  });
  // installed from the corner by the canal and the road
  const order = [...cells].sort((a, b) => a.k - b.k);
  return {
    ground: () => groundTexture(seed, ALLUVIAL, { freq: 5 }),
    base: (ctx) => {
      const r = rng(seed + 2);
      // old farmland to the west and north
      fields(ctx, r, [0, 0, x0 - 40, WORLD.h], { angle: 0.12, green: 0.4 });
      fields(ctx, r, [x0 - 40, 0, WORLD.w, y0 - 70], { angle: 0.05, size: [120, 44], green: 0.3 });
      // the river beyond the farms, with palm groves along it
      const river = meander(r, [WORLD.w - 140, -40], [WORLD.w - 60, WORLD.h + 40], 120);
      const grove: [number, number, number][] = [];
      for (const [x, y] of river) for (let k = 0; k < 7; k++) grove.push([x - 110 - r() * 70, y + (r() - 0.5) * 40, 5 + r() * 3]);
      trees(ctx, grove);
      water(ctx, river, 64);
      // the block: graded tracks between cells
      ctx.fillStyle = css([176, 160, 128], 0.9);
      ctx.fillRect(x0 - 8, y0 - 8, cols * cell + 16, rows * cell + 16);
      for (const c of cells) {
        const col = vary([150, 133, 102], r, 9);
        ctx.fillStyle = css(col);
        ctx.fillRect(c.x - cell / 2 + 3, c.y - cell / 2 + 3, cell - 6, cell - 6);
        // levelled ground keeps faint lines of the grader
        ctx.fillStyle = css(mix(col, [200, 186, 150], 0.4), 0.18);
        for (let k = -cell / 2 + 8; k < cell / 2 - 6; k += 7) ctx.fillRect(c.x - cell / 2 + 4, c.y + k, cell - 8, 1.4);
      }
      // the supply canal along the north edge, and the road down the west side
      water(ctx, [[x0 - 200, y0 - 40], [x0 + cols * cell + 120, y0 - 40]], 16, { bank: false });
      strokeLine(ctx, [[x0 - 30, -20], [x0 - 30, WORLD.h + 20]], 16, css([84, 82, 80]));
      strokeLine(ctx, [[x0 - 30, -20], [x0 - 30, WORLD.h + 20]], 1.2, 'rgba(220,214,196,0.45)', [10, 12]);
      // the farm compound and the pumping station at the corner
      building(ctx, x0 - 150, y0 - 20, 70, 40, 8, [196, 190, 176]);
      building(ctx, x0 - 150, y0 + 32, 46, 30, 6, [176, 170, 160]);
      building(ctx, x0 + 8, y0 - 70, 36, 22, 6, [170, 176, 180]);
      ctx.fillStyle = css([60, 86, 88]);
      ctx.fillRect(x0 + 52, y0 - 74, 46, 26);
      speckle(ctx, r, [0, y0 + rows * cell + 20, WORLD.w, 200], 900, [[120, 104, 80], [176, 160, 128]], 2.5);
    },
    month: (ctx, i) => {
      const n = t.seen[i];
      const prev = i ? t.seen[i - 1] : n;
      order.forEach((c, k) => {
        if (k >= n) return;
        const young = k >= prev;
        const R = cell / 2 - 7;
        const base: RGB = young ? [118, 122, 80] : c.crop < 0.5 ? [74, 102, 56] : [86, 112, 62];
        // the irrigated circle
        const g = ctx.createRadialGradient(c.x + R * 0.2, c.y + R * 0.2, R * 0.1, c.x, c.y, R);
        g.addColorStop(0, css(mix(base, [150, 160, 100], 0.18)));
        g.addColorStop(0.85, css(base));
        g.addColorStop(1, css(mix(base, [40, 50, 30], 0.35)));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(c.x, c.y, R, 0, Math.PI * 2);
        ctx.fill();
        // part of the circle harvested or freshly sown
        if (!young && c.sector < 0.55) {
          ctx.fillStyle = css(c.sector < 0.25 ? [150, 136, 96] : [108, 120, 70], 0.85);
          ctx.beginPath();
          ctx.moveTo(c.x, c.y);
          ctx.arc(c.x, c.y, R - 1, c.arm, c.arm + Math.PI * (0.5 + c.sector));
          ctx.closePath();
          ctx.fill();
        }
        // wheel tracks of the towers
        ctx.strokeStyle = 'rgba(30,36,20,0.18)';
        ctx.lineWidth = 1.3;
        for (let rr = 12; rr < R; rr += 11) {
          ctx.beginPath();
          ctx.arc(c.x, c.y, rr, 0, Math.PI * 2);
          ctx.stroke();
        }
        // the pivot arm and its shadow
        const ex = c.x + Math.cos(c.arm) * (R - 2);
        const ey = c.y + Math.sin(c.arm) * (R - 2);
        strokeLine(ctx, [[c.x + SH[0] * 4, c.y + SH[1] * 4], [ex + SH[0] * 4, ey + SH[1] * 4]], 2.2, 'rgba(16,18,12,0.45)');
        strokeLine(ctx, [[c.x, c.y], [ex, ey]], 1.8, 'rgba(226,226,218,0.85)');
        ctx.fillStyle = css([226, 224, 214]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, 3.4, 0, Math.PI * 2);
        ctx.fill();
      });
    },
    marks: (i) => order.map((c, k): Mark => ({ state: stateOf(k, t, i), circle: [c.x, c.y, cell / 2 - 4] })),
  };
};

/* Road: a dual carriageway across rolling country, surfaced, graded or only cleared; a bridge over a wadi at km 31. */
const road: Maker = (p, t, seed) => {
  const ctrl: Pt[] = [[150, 1060], [420, 930], [700, 860], [930, 700], [1130, 560], [1380, 470], [1610, 330], [1860, 150], [2060, 60]];
  const c = spline(ctrl);
  const km = c.len / 48;
  const wadiKm = 31;
  const r0 = rng(seed + 3);
  // the wadi crosses the corridor at km 31
  const crossing = part(c, wadiKm * km, wadiKm * km + 1)[0];
  const wadi = meander(r0, [crossing[0] - 520, crossing[1] - 620], [crossing[0] + 560, crossing[1] + 640], 90);
  const surfaced = (i: number) => t.seen[i];
  const graded = (i: number) => Math.min(wadiKm - 0.5, surfaced(i) + 8.5);
  return {
    ground: () => groundTexture(seed, HILLS, { freq: 3.4, relief: 5 }),
    base: (ctx) => {
      const r = rng(seed + 4);
      // rain-fed fields in the low ground
      for (let k = 0; k < 16; k++) {
        const x = r() * WORLD.w;
        const y = r() * WORLD.h;
        fields(ctx, r, [x - 140, y - 100, 280, 200], { angle: r() * 0.8 - 0.4, size: [70 + r() * 50, 40], green: 0.25 });
      }
      // the wadi: a sandy bed with scrub along its banks
      strokeLine(ctx, wadi, 34, 'rgba(92,98,64,0.55)');
      strokeLine(ctx, wadi, 18, css([196, 182, 150]));
      strokeLine(ctx, wadi, 6, 'rgba(170,156,124,0.8)');
      trees(ctx, wadi.filter((_, k) => k % 2 === 0).map(([x, y]) => [x + (r() - 0.5) * 40, y + (r() - 0.5) * 30, 3 + r() * 2] as [number, number, number]), [74, 84, 54]);
      // the old road, and the villages on it
      const old = meander(r, [-20, 420], [WORLD.w + 20, 820], 140);
      strokeLine(ctx, old, 9, css([92, 88, 82]));
      for (const k of [12, 34, 51]) {
        const [vx, vy] = old[k];
        for (let h = 0; h < 34; h++) {
          const a = r() * Math.PI * 2;
          const d = r() * 70;
          building(ctx, vx + Math.cos(a) * d * 1.4, vy + Math.sin(a) * d, 12 + r() * 12, 10 + r() * 10, 6, vary([190, 180, 160], r, 14));
        }
      }
      speckle(ctx, r, [0, 0, WORLD.w, WORLD.h], 2600, [[96, 92, 66], [176, 162, 130]], 2.2);
      // the cleared corridor for all 48 km
      strokeLine(ctx, c.pts, 70, 'rgba(186,172,140,0.55)');
      strokeLine(ctx, c.pts, 58, 'rgba(176,162,130,0.45)');
      // the earthworks beyond the wadi, done in the spring
      strokeLine(ctx, part(c, (wadiKm + 0.5) * km, 36 * km), 50, css([198, 184, 152]));
    },
    month: (ctx, i) => {
      const s = surfaced(i) * km;
      const g = graded(i) * km;
      // graded formation
      strokeLine(ctx, part(c, 0, g), 54, 'rgba(120,108,84,0.5)');
      strokeLine(ctx, part(c, 0, g), 48, css([200, 186, 154]));
      strokeLine(ctx, part(c, 0, g), 1.4, 'rgba(150,134,104,0.6)', [6, 9]);
      // the bridge approach: an embankment ending at the abutment, with two piers in the wadi bed
      const a0 = (wadiKm - 1.2) * km;
      strokeLine(ctx, part(c, a0, (wadiKm - 0.5) * km), 46, css([186, 170, 138]));
      const ab = part(c, (wadiKm - 0.5) * km, (wadiKm - 0.45) * km);
      building(ctx, ab[0][0] - 22, ab[0][1] - 10, 44, 20, 10, [196, 192, 182]);
      for (const f of [0.15, 0.55]) {
        const q = part(c, (wadiKm - 0.4 + f) * km, (wadiKm - 0.39 + f) * km)[0];
        building(ctx, q[0] - 18, q[1] - 5, 36, 10, 16, [198, 194, 184]);
      }
      // asphalt: two carriageways with a gravel median, edge lines and lane lines
      if (s > 0) {
        strokeLine(ctx, part(c, 0, s), 44, css([70, 70, 72]));
        strokeLine(ctx, part(c, 0, s), 5, css([150, 140, 114]));
        for (const off of [-20, -2.5, 2.5, 20]) strokeLine(ctx, part(c, 0, s, off), 0.9, 'rgba(230,230,224,0.75)');
        for (const off of [-11, 11]) strokeLine(ctx, part(c, 0, s, off), 0.9, 'rgba(230,230,224,0.6)', [8, 10]);
      }
      // the machines at the working faces
      const r = rng(seed + 10 + i);
      for (const [d, n, col] of [[s, 3, [214, 170, 60]], [g, 2, [210, 178, 70]]] as [number, number, RGB][]) {
        if (d <= 0) continue;
        for (let k = 0; k < n; k++) {
          const q = part(c, Math.max(0, d - 20 - k * 18), Math.max(1, d - 19 - k * 18), (r() - 0.5) * 24)[0];
          building(ctx, q[0] - 5, q[1] - 3.5, 10, 7, 4, col);
        }
      }
    },
    marks: (i) => {
      const out: Mark[] = [];
      const s = surfaced(i);
      const g = graded(i);
      for (let k = 0; k < 48; k++) {
        const state: Mark['state'] = k + 1 <= s + 1e-6 ? 'seen' : k < t.certUnits[i] ? 'cert' : 'plan';
        out.push({ state, poly: band(c, k * km + 1.5, (k + 1) * km - 1.5, 58) });
      }
      return out;
    },
  };
};

/* School: a walled plot at the edge of town, a U-shaped building on two floors, built up stage by stage. */
const school: Maker = (p, t, seed) => {
  const plot: [number, number, number, number] = [730, 340, 560, 480];
  const wings: [number, number, number, number][] = [
    [790, 400, 76, 340],
    [866, 400, 300, 76],
    [1166, 400, 76, 340],
  ];
  const cols: { x: number; y: number; w: number }[] = [];
  wings.forEach((w, wi) => {
    const along = w[2] > w[3];
    const n = Math.round((along ? w[2] : w[3]) / 32);
    for (let k = 0; k <= n; k++) {
      for (const side of [0, 1]) {
        const x = along ? w[0] + (k * w[2]) / n : w[0] + side * w[2];
        const y = along ? w[1] + side * w[3] : w[1] + (k * w[3]) / n;
        if (wi === 1 && (k === 0 || k === n)) continue;
        cols.push({ x, y, w: wi });
      }
    }
  });
  const crane: Pt = [1020, 600];
  const stage = (b: number, a: number, z: number) => clamp((b - a) / (z - a));
  return {
    ground: () => groundTexture(seed, DESERT, { freq: 5 }),
    base: (ctx) => {
      const r = rng(seed + 5);
      town(ctx, r, [-20, -20, WORLD.w + 40, WORLD.h + 40], { avoid: [[plot[0] - 60, plot[1] - 50, plot[2] + 120, plot[3] + 100], [1540, 640, 520, 600]], vacant: 0.12 });
      // open desert to the south-east, crossed by tracks
      speckle(ctx, r, [1540, 640, 520, 600], 700, [[150, 132, 100], [204, 190, 160]], 2.6);
      strokeLine(ctx, meander(r, [1500, 1240], [2040, 700], 50), 5, 'rgba(206,194,166,0.7)');
      // date palms in the gardens
      const palms: [number, number, number][] = [];
      for (let k = 0; k < 90; k++) palms.push([r() * WORLD.w, r() * WORLD.h, 4 + r() * 3]);
      trees(ctx, palms.filter(([x, y]) => !(x > plot[0] - 70 && x < plot[0] + plot[2] + 70 && y > plot[1] - 60 && y < plot[1] + plot[3] + 60)), [62, 78, 48]);
      // the site: levelled, walled, with a gate on the street
      ctx.fillStyle = css([196, 182, 152]);
      ctx.fillRect(...plot);
      speckle(ctx, r, plot, 300, [[170, 154, 122], [214, 202, 174]], 2);
      ctx.strokeStyle = 'rgba(18,16,12,0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(plot[0] + SH[0] * 3, plot[1] + SH[1] * 3, plot[2], plot[3]);
      ctx.strokeStyle = css([222, 214, 196]);
      ctx.lineWidth = 2.4;
      ctx.strokeRect(...plot);
      ctx.fillStyle = css([196, 182, 152]);
      ctx.fillRect(plot[0] + plot[2] / 2 - 24, plot[1] + plot[3] - 3, 48, 6);
      // site cabins, the rebar yard and the aggregate heaps
      building(ctx, 1215, 760, 46, 16, 7, [232, 230, 222]);
      building(ctx, 1215, 784, 46, 16, 7, [226, 224, 216]);
      for (let k = 0; k < 6; k++) strokeLine(ctx, [[760, 770 + k * 3.2], [850, 770 + k * 3.2]], 1.6, 'rgba(70,58,46,0.9)');
      for (const [x, y, rr, col] of [[930, 780, 20, [150, 146, 136]], [975, 786, 15, [186, 170, 132]]] as [number, number, number, RGB][]) {
        const g = ctx.createRadialGradient(x + 6, y + 6, 2, x, y, rr);
        g.addColorStop(0, css(mix(col, [255, 255, 255], 0.2)));
        g.addColorStop(1, css(mix(col, [40, 36, 30], 0.35)));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    month: (ctx, i) => {
      const b = t.built[i];
      // excavation and footings
      const fp = stage(b, 0.02, 0.07);
      if (fp > 0) {
        ctx.fillStyle = 'rgba(120,104,80,0.55)';
        for (const w of wings) ctx.fillRect(w[0] - 10, w[1] - 10, w[2] + 20, w[3] + 20);
        ctx.fillStyle = css([150, 146, 138]);
        cols.forEach((c, k) => k / cols.length < fp && ctx.fillRect(c.x - 7, c.y - 7, 14, 14));
        // ground beams between the footings
        ctx.strokeStyle = 'rgba(176,172,162,0.8)';
        ctx.lineWidth = 3;
        if (fp >= 1) for (const w of wings) ctx.strokeRect(w[0], w[1], w[2], w[3]);
      }
      // ground-floor columns
      const gc = stage(b, 0.08, 0.12);
      cols.forEach((c, k) => {
        if (k / cols.length >= gc) return;
        building(ctx, c.x - 3.5, c.y - 3.5, 7, 7, 22, [206, 202, 192]);
      });
      // slab, first-floor columns, roof
      const slab = stage(b, 0.16, 0.3);
      wings.forEach((w, k) => {
        if (k / wings.length >= slab) return;
        building(ctx, w[0], w[1], w[2], w[3], 26, [190, 188, 182]);
      });
      const roof = stage(b, 0.4, 0.6);
      wings.forEach((w, k) => {
        if (k / wings.length >= roof) return;
        building(ctx, w[0], w[1], w[2], w[3], 48, [214, 210, 200]);
      });
      // the tower crane, idle over the courtyard
      if (b > 0.05) {
        const a = -0.5;
        const L = 210;
        strokeLine(ctx, [[crane[0] + SH[0] * 70, crane[1] + SH[1] * 70], [crane[0] + SH[0] * 70 + Math.cos(a) * L, crane[1] + SH[1] * 70 + Math.sin(a) * L]], 4, 'rgba(18,16,12,0.4)');
        strokeLine(ctx, [[crane[0], crane[1]], [crane[0] + SH[0] * 70, crane[1] + SH[1] * 70]], 5, 'rgba(18,16,12,0.35)');
        strokeLine(ctx, [[crane[0] - Math.cos(a) * 50, crane[1] - Math.sin(a) * 50], [crane[0] + Math.cos(a) * L, crane[1] + Math.sin(a) * L]], 3.2, css([226, 196, 92]));
        building(ctx, crane[0] - 5, crane[1] - 5, 10, 10, 4, [232, 204, 98]);
        building(ctx, crane[0] - Math.cos(a) * 50 - 7, crane[1] - Math.sin(a) * 50 - 5, 14, 10, 3, [160, 156, 148]);
      }
    },
    marks: (i) => {
      const b = t.built[i];
      const out: Mark[] = wings.map((w) => ({ state: 'plan' as const, rect: w }));
      const gc = stage(b, 0.08, 0.12);
      wings.forEach((w, wi) => {
        const mine = cols.filter((c) => c.w === wi);
        const done = cols.filter((c, k) => c.w === wi && k / cols.length < gc).length;
        if (!done) return;
        const xs = mine.map((c) => c.x);
        const ys = mine.map((c) => c.y);
        out.push({ state: done === mine.length ? 'seen' : 'cert', rect: [Math.min(...xs) - 10, Math.min(...ys) - 10, Math.max(...xs) - Math.min(...xs) + 20, Math.max(...ys) - Math.min(...ys) + 20] });
      });
      return out;
    },
  };
};

/* Bridge: the Euphrates across the scene, 12 piers on the bridge line, approach embankments on both banks. */
const bridge: Maker = (p, t, seed) => {
  const riverY = (x: number) => 600 + 70 * Math.sin(x / 520 + 0.6) + 24 * Math.sin(x / 190);
  const half = 150;
  const bx = 1010;
  const top = riverY(bx) - half - 50;
  const bot = riverY(bx) + half + 50;
  const piers = Array.from({ length: 12 }, (_, k) => ({ x: bx, y: top + ((k + 0.5) * (bot - top)) / 12 }));
  const order = [0, 11, 1, 10, 2, 9, 3, 8, 4, 7, 5, 6].map((k) => piers[k]);
  return {
    ground: () => groundTexture(seed, ALLUVIAL, { freq: 5 }),
    base: (ctx) => {
      const r = rng(seed + 6);
      // the town on the north bank, farms and palm groves on the south bank
      town(ctx, r, [-20, -20, WORLD.w + 40, 330], { avoid: [[bx - 140, -20, 280, 400]] });
      fields(ctx, r, [0, 760, WORLD.w, 460], { angle: -0.06, size: [110, 60], green: 0.45 });
      const groves: [number, number, number][] = [];
      for (let k = 0; k < 900; k++) {
        const x = r() * WORLD.w;
        const y = riverY(x) + (r() < 0.5 ? -1 : 1) * (half + 18 + r() * 60);
        if (Math.abs(x - bx) < 120) continue;
        groves.push([x, y, 4 + r() * 3.5]);
      }
      for (let k = 0; k < 500; k++) {
        const gx = 200 + (k % 5) * 360 + r() * 140;
        const gy = 880 + r() * 260;
        groves.push([gx, gy, 4 + r() * 3]);
      }
      // the river: muddy margins, the water, and the current
      const xs = Array.from({ length: 81 }, (_, k) => (k / 80) * (WORLD.w + 100) - 50);
      const edge = (s: number, w: number) => xs.map((x) => [x, riverY(x) + s * w] as Pt);
      ctx.fillStyle = css([150, 142, 112]);
      ctx.beginPath();
      [...edge(-1, half + 16), ...edge(1, half + 16).reverse()].forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.fill();
      trees(ctx, groves);
      const g = ctx.createLinearGradient(0, riverY(bx) - half, 0, riverY(bx) + half);
      g.addColorStop(0, css([70, 92, 86]));
      g.addColorStop(0.3, css([50, 76, 80]));
      g.addColorStop(0.7, css([46, 72, 78]));
      g.addColorStop(1, css([66, 88, 84]));
      ctx.fillStyle = g;
      ctx.beginPath();
      [...edge(-1, half), ...edge(1, half).reverse()].forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.fill();
      // a sand bar on the inside of the bend, and the lines of the current
      ctx.fillStyle = 'rgba(176,164,128,0.75)';
      ctx.beginPath();
      ctx.ellipse(1480, riverY(1480) + half - 34, 150, 22, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(110,134,130,0.16)';
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 30; k++) {
        const off = (r() - 0.5) * half * 1.7;
        const x1 = r() * WORLD.w;
        ctx.beginPath();
        for (let x = x1; x < x1 + 220; x += 10) ctx[x === x1 ? 'moveTo' : 'lineTo'](x, riverY(x) + off);
        ctx.stroke();
      }
      // the works yards on both banks
      for (const [yx, yy] of [[bx + 60, top - 150], [bx - 230, bot + 60]]) {
        ctx.fillStyle = css([196, 186, 160]);
        ctx.fillRect(yx, yy, 170, 100);
        building(ctx, yx + 10, yy + 10, 40, 14, 6, [230, 228, 220]);
        building(ctx, yx + 10, yy + 30, 40, 14, 6, [224, 222, 214]);
        for (let k = 0; k < 5; k++) building(ctx, yx + 70, yy + 12 + k * 14, 90, 6, 3, [182, 178, 170]);
        for (const [cx, cy] of [[yx + 30, yy + 76], [yx + 52, yy + 76]]) {
          ctx.fillStyle = SHADOW;
          ctx.beginPath();
          ctx.arc(cx + SH[0] * 18, cy + SH[1] * 18, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = css([210, 208, 202]);
          ctx.beginPath();
          ctx.arc(cx, cy, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      speckle(ctx, r, [0, 330, WORLD.w, 160], 500, [[120, 108, 82], [180, 166, 134]], 2.4);
    },
    month: (ctx, i) => {
      const b = t.built[i];
      const n = t.seen[i];
      // the approach embankments grow toward the river from both sides
      const reach = clamp(b * 2.6);
      const nTop = top - 300;
      ctx.fillStyle = 'rgba(110,98,76,0.5)';
      ctx.fillRect(bx - 34, nTop + 6, 68, (top - nTop) * reach);
      ctx.fillStyle = css([198, 184, 150]);
      ctx.fillRect(bx - 28, nTop, 56, (top - nTop) * reach);
      const sb = bot + 300;
      ctx.fillStyle = css([198, 184, 150]);
      ctx.fillRect(bx - 28, sb - (sb - bot) * reach, 56, (sb - bot) * reach);
      // the piers: cast ones stand above the water, the next one is inside a cofferdam
      order.forEach((q, k) => {
        if (k < n) {
          ctx.fillStyle = 'rgba(200,214,210,0.35)';
          ctx.beginPath();
          ctx.ellipse(q.x + 30, q.y + 1, 22, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          building(ctx, q.x - 22, q.y - 7, 44, 14, 22, [206, 202, 192]);
        } else if (k === n) {
          ctx.strokeStyle = css([128, 116, 98]);
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(q.x, q.y, 34, 16, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = css([112, 104, 84]);
          ctx.beginPath();
          ctx.ellipse(q.x, q.y, 31, 13, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      // the crane barge beside the working pier
      const w = order[Math.min(n, 11)];
      building(ctx, w.x + 46, w.y - 16, 54, 30, 5, [160, 150, 132]);
      strokeLine(ctx, [[w.x + 72, w.y], [w.x + 20, w.y - 32]], 2.4, css([226, 196, 92]));
    },
    marks: (i) => order.map((q, k): Mark => ({ state: stateOf(k, t, i), rect: [q.x - 30, q.y - 12, 60, 24] })),
  };
};

/* Sites counted in units: blocks, bins, slabs, bays, yards. Each kind lays out its units and draws one at a stage. */
type UnitKind = {
  ground: RGB[];
  units: (r: () => number) => [number, number, number, number][];
  base: (ctx: C, r: () => number, units: [number, number, number, number][]) => void;
  /** draw unit u at stage: 1 counted, between 0 and 1 under way, 0 not started */
  draw: (ctx: C, u: [number, number, number, number], stage: number, r: () => number) => void;
  circle?: boolean;
  /** how many units past the count are under way */
  lead?: number;
};

const grid = (cols: number, rows: number, w: number, h: number, gx: number, gy: number, cx = WORLD.w / 2, cy = WORLD.h / 2) => {
  const W = cols * w + (cols - 1) * gx;
  const H = rows * h + (rows - 1) * gy;
  const out: [number, number, number, number][] = [];
  for (let rr = 0; rr < rows; rr++) for (let c = 0; c < cols; c++) out.push([cx - W / 2 + c * (w + gx), cy - H / 2 + rr * (h + gy), w, h]);
  return out;
};
/** columns on a grid inside a footprint */
function frame(ctx: C, [x, y, w, h]: [number, number, number, number], share: number, ht: number) {
  const nx = Math.max(2, Math.round(w / 34));
  const ny = Math.max(2, Math.round(h / 34));
  let k = 0;
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= ny; j++) {
      if (k++ / ((nx + 1) * (ny + 1)) >= share) return;
      building(ctx, x + (i * w) / nx - 3, y + (j * h) / ny - 3, 6, 6, ht, [204, 200, 190]);
    }
}
function pad(ctx: C, [x, y, w, h]: [number, number, number, number], col: RGB = [170, 166, 156]) {
  ctx.fillStyle = 'rgba(110,96,74,0.45)';
  ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
  ctx.fillStyle = css(col);
  ctx.fillRect(x, y, w, h);
}
function rooftop(ctx: C, [x, y, w, h]: [number, number, number, number], r: () => number) {
  ctx.fillStyle = 'rgba(120,124,126,0.9)';
  for (let k = 0; k < Math.max(2, (w * h) / 2600); k++) ctx.fillRect(x + 6 + r() * (w - 20), y + 6 + r() * (h - 16), 8, 6);
  ctx.strokeStyle = 'rgba(160,156,146,0.8)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
}

const UNIT_KINDS: Partial<Record<Project['kind'], UnitKind>> = {
  hospital: {
    ground: DESERT,
    units: () => [
      [760, 430, 470, 170],
      [640, 640, 200, 240],
      [880, 640, 200, 240],
      [1120, 640, 200, 240],
      [1270, 360, 180, 240],
    ],
    base: (ctx, r) => {
      town(ctx, r, [-20, -20, WORLD.w + 40, WORLD.h + 40], { avoid: [[560, 300, 960, 660]] });
      ctx.fillStyle = css([190, 176, 146]);
      ctx.fillRect(580, 320, 920, 620);
      speckle(ctx, r, [580, 320, 920, 620], 500, [[160, 146, 116], [214, 200, 170]], 2);
      strokeLine(ctx, [[580, 916], [1500, 916]], 18, css([88, 86, 84]));
      for (let k = 0; k < 26; k++) building(ctx, 1350 + (k % 6) * 22, 830 + Math.floor(k / 6) * 16, 16, 9, 3, vary([180, 182, 186], r, 30));
    },
    draw: (ctx, u, s, r) => {
      if (s >= 1) {
        building(ctx, u[0], u[1], u[2], u[3], 34, [208, 206, 200]);
        rooftop(ctx, u, r);
      } else if (s > 0) {
        pad(ctx, u);
        frame(ctx, u, 1, 12);
        building(ctx, u[0], u[1] + u[3] * (1 - s), u[2], u[3] * s, 22, [188, 186, 180]);
      } else pad(ctx, u, [150, 140, 120]);
    },
    lead: 2,
  },
  housing: {
    ground: DESERT,
    units: () => grid(10, 6, 96, 52, 34, 40),
    base: (ctx, r) => {
      town(ctx, r, [-20, -20, WORLD.w + 40, WORLD.h + 40], { avoid: [[300, 200, 1400, 820]], block: [170, 100] });
      ctx.fillStyle = css([186, 172, 142]);
      ctx.fillRect(320, 220, 1360, 780);
      const g = grid(10, 6, 96, 52, 34, 40);
      ctx.fillStyle = css([96, 94, 90]);
      for (let rr = 0; rr <= 6; rr++) ctx.fillRect(330, g[0][1] - 26 + rr * 92, 1340, 12);
      speckle(ctx, r, [320, 220, 1360, 780], 700, [[156, 142, 112], [210, 198, 170]], 2);
    },
    draw: (ctx, u, s, r) => {
      if (s >= 1) {
        building(ctx, u[0], u[1], u[2], u[3], 28, vary([214, 208, 194], r, 6));
        ctx.fillStyle = 'rgba(50,50,50,0.7)';
        for (let k = 0; k < 4; k++) ctx.fillRect(u[0] + 10 + k * 22, u[1] + 8, 4, 4);
      } else if (s > 0.5) {
        pad(ctx, u);
        frame(ctx, u, 1, 10);
      } else if (s > 0) pad(ctx, u);
    },
    lead: 14,
  },
  water: {
    ground: ALLUVIAL,
    units: () => grid(8, 5, 70, 70, 46, 46),
    base: (ctx, r) => {
      const marsh = meander(r, [-40, 1060], [WORLD.w + 40, 1120], 60);
      fields(ctx, r, [0, 0, WORLD.w, 260], { angle: 0.04, green: 0.5 });
      water(ctx, marsh, 180);
      const reeds: [number, number, number][] = [];
      for (let k = 0; k < 400; k++) reeds.push([r() * WORLD.w, 900 + r() * 60, 3 + r() * 2]);
      trees(ctx, reeds, [76, 92, 58]);
      ctx.fillStyle = css([184, 172, 146]);
      ctx.fillRect(470, 280, 1060, 640);
      strokeLine(ctx, [[400, 300], [400, 1000]], 14, css([88, 86, 84]));
      building(ctx, 420, 300, 40, 60, 8, [226, 224, 216]);
      speckle(ctx, r, [470, 280, 1060, 640], 400, [[150, 138, 112], [210, 200, 176]], 2);
      // the header pipes along each row, laid before the units arrive
      const g = grid(8, 5, 70, 70, 46, 46);
      for (let row = 0; row < 5; row++) {
        const y = g[row * 8][1] + 82;
        strokeLine(ctx, [[g[0][0] - 20, y], [g[7][0] + 90, y]], 3, 'rgba(206,204,196,0.75)');
        strokeLine(ctx, [[g[0][0] - 20, y + 2.5], [g[7][0] + 90, y + 2.5]], 1.2, 'rgba(18,16,12,0.35)');
      }
      strokeLine(ctx, [[g[0][0] - 20, g[0][1] + 82], [g[0][0] - 20, g[32][1] + 82]], 4, 'rgba(206,204,196,0.75)');
    },
    draw: (ctx, u, s) => {
      if (s <= 0) return;
      pad(ctx, u, [182, 180, 172]);
      if (s < 1) return;
      building(ctx, u[0] + 8, u[1] + 40, u[2] - 16, 20, 8, [222, 226, 228]);
      ctx.fillStyle = 'rgba(18,16,12,0.3)';
      ctx.beginPath();
      ctx.arc(u[0] + 35 + SH[0] * 9, u[1] + 24 + SH[1] * 9, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css([150, 172, 184]);
      ctx.beginPath();
      ctx.arc(u[0] + 35, u[1] + 24, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(231, 237, 237,0.6)';
      ctx.beginPath();
      ctx.arc(u[0] + 38, u[1] + 27, 7, 0, Math.PI * 2);
      ctx.fill();
    },
    lead: 6,
  },
  silo: {
    ground: ALLUVIAL,
    units: () => grid(6, 2, 116, 116, 14, 14, WORLD.w / 2, WORLD.h / 2 + 20),
    circle: true,
    base: (ctx, r) => {
      fields(ctx, r, [0, 0, WORLD.w, WORLD.h], { angle: -0.1, green: 0.35 });
      ctx.fillStyle = css([170, 166, 156]);
      ctx.fillRect(560, 380, 880, 520);
      for (const y of [930, 950]) strokeLine(ctx, [[-20, y], [WORLD.w + 20, y]], 2, 'rgba(60,54,48,0.9)');
      building(ctx, 1460, 440, 80, 120, 90, [196, 194, 188]);
      for (let k = 0; k < 8; k++) building(ctx, 640 + k * 30, 860, 12, 26, 5, vary([200, 120, 70], r, 40));
    },
    draw: (ctx, u, s) => {
      const cx = u[0] + u[2] / 2;
      const cy = u[1] + u[3] / 2;
      const R = u[2] / 2 - 4;
      strokeLine(ctx, [[cx, cy], [cx + SH[0] * 70, cy + SH[1] * 70]], R * 2, 'rgba(18,16,12,0.36)');
      const roof: RGB = s >= 1 ? [214, 218, 220] : [132, 112, 94];
      const g = ctx.createRadialGradient(cx + R * 0.3, cy + R * 0.3, R * 0.1, cx, cy, R);
      g.addColorStop(0, css(mix(roof, [255, 255, 255], 0.2)));
      g.addColorStop(1, css(mix(roof, [30, 28, 24], 0.35)));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = s >= 1 ? 'rgba(120,126,130,0.5)' : 'rgba(80,60,46,0.5)';
      ctx.lineWidth = 1.2;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8);
        ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(60,60,60,0.8)';
      ctx.fillRect(cx - 5, cy - 5, 10, 10);
    },
  },
  pumping: {
    ground: ALLUVIAL,
    units: () => Array.from({ length: 6 }, (_, k) => [820 + k * 62, 620, 58, 130] as [number, number, number, number]),
    base: (ctx, r) => {
      fields(ctx, r, [0, 300, WORLD.w, 900], { angle: 0.08, green: 0.4 });
      const river = meander(r, [-40, 250], [WORLD.w + 40, 210], 40);
      water(ctx, river, 170);
      ctx.fillStyle = css([186, 172, 140]);
      ctx.fillRect(700, 330, 620, 520);
      // the intake channel, dug and flooded
      ctx.fillStyle = 'rgba(120,104,80,0.7)';
      ctx.fillRect(966, 300, 88, 330);
      ctx.fillStyle = css([58, 84, 86]);
      ctx.fillRect(980, 300, 60, 316);
      // spoil heaps
      for (let k = 0; k < 9; k++) {
        const x = 740 + r() * 200;
        const y = 380 + r() * 200;
        const g = ctx.createRadialGradient(x + 8, y + 8, 2, x, y, 30);
        g.addColorStop(0, 'rgba(214,200,168,0.95)');
        g.addColorStop(1, 'rgba(150,134,104,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 30, 0, Math.PI * 2);
        ctx.fill();
      }
      building(ctx, 1180, 760, 44, 16, 7, [228, 226, 218]);
      building(ctx, 1180, 782, 44, 16, 7, [222, 220, 212]);
    },
    draw: (ctx, u, s) => {
      pad(ctx, u, [176, 172, 162]);
      if (s <= 0) return;
      // walls up, no roof: the floor and the pump plinth show inside
      ctx.fillStyle = SHADOW;
      ctx.beginPath();
      shadowBox(ctx, u[0], u[1], u[2], u[3], 30);
      ctx.fill();
      ctx.fillStyle = css([92, 90, 86]);
      ctx.fillRect(u[0], u[1], u[2], u[3]);
      ctx.fillStyle = 'rgba(18,16,12,0.5)';
      ctx.fillRect(u[0] + 5, u[1] + 5, u[2] - 10, 22);
      ctx.fillStyle = css([150, 148, 140]);
      ctx.beginPath();
      ctx.arc(u[0] + u[2] / 2, u[1] + u[3] / 2 + 10, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = css([212, 208, 198]);
      ctx.lineWidth = 5;
      ctx.strokeRect(u[0] + 2.5, u[1] + 2.5, u[2] - 5, u[3] - 5);
    },
  },
  substation: {
    ground: ALLUVIAL,
    units: () => grid(4, 2, 200, 150, 60, 90),
    base: (ctx, r) => {
      fields(ctx, r, [0, 0, WORLD.w, WORLD.h], { angle: 0.2, green: 0.45 });
      const orch: [number, number, number][] = [];
      for (let k = 0; k < 900; k++) {
        const x = (k % 45) * 14 + 60 + r() * 4;
        const y = Math.floor(k / 45) * 14 + 860 + r() * 4;
        orch.push([x, y, 5]);
      }
      trees(ctx, orch, [58, 80, 46]);
      ctx.fillStyle = css([180, 168, 140]);
      ctx.fillRect(560, 340, 940, 520);
      strokeLine(ctx, [[560, 600], [1500, 600]], 16, css([90, 88, 84]));
      // the line that feeds the yards, tower by tower
      const line: Pt[] = [[-20, 300], [700, 330], [1400, 330], [WORLD.w + 20, 290]];
      strokeLine(ctx, line.map(([x, y]) => [x + SH[0] * 30, y + SH[1] * 30]), 1.4, 'rgba(18,16,12,0.45)');
      strokeLine(ctx, line, 1.2, 'rgba(220,220,214,0.7)');
      for (const [x, y] of line.slice(1, 3)) building(ctx, x - 6, y - 6, 12, 12, 40, [170, 170, 166]);
    },
    draw: (ctx, u, s, r) => {
      if (s <= 0) return;
      // gravel yard and fence
      ctx.fillStyle = css([176, 174, 168]);
      ctx.fillRect(u[0], u[1], u[2], u[3]);
      speckle(ctx, r, u, 80, [[140, 138, 132], [210, 208, 200]], 1.6);
      ctx.strokeStyle = 'rgba(230,230,224,0.8)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(u[0], u[1], u[2], u[3]);
      if (s < 1) return;
      building(ctx, u[0] + 12, u[1] + 12, 52, 30, 8, [226, 224, 216]);
      for (const k of [0, 1]) {
        building(ctx, u[0] + 90 + k * 52, u[1] + 60, 30, 22, 14, [92, 98, 96]);
        ctx.fillStyle = 'rgba(160,166,160,0.7)';
        for (let f = 0; f < 5; f++) ctx.fillRect(u[0] + 92 + k * 52 + f * 6, u[1] + 62, 2, 18);
      }
      for (let k = 0; k < 4; k++) strokeLine(ctx, [[u[0] + 80, u[1] + 30 + k * 8], [u[0] + u[2] - 8, u[1] + 30 + k * 8]], 0.8, 'rgba(230,230,224,0.6)');
    },
    lead: 2,
  },
};

const units: Maker = (p, t, seed) => {
  const K = UNIT_KINDS[p.kind] ?? UNIT_KINDS.housing!;
  const r0 = rng(seed + 8);
  const us = K.units(r0);
  // a unit's place in the order of works: roughly row by row, with some out of turn
  const order = us.map((u, k) => ({ u, k: k + r0() * Math.min(6, us.length / 3) })).sort((a, b) => a.k - b.k).map((x) => x.u);
  const lead = K.lead ?? 1;
  return {
    ground: () => groundTexture(seed, K.ground, { freq: 5 }),
    base: (ctx) => K.base(ctx, rng(seed + 9), us),
    month: (ctx, i) => {
      const n = t.seen[i];
      const r = rng(seed + 20);
      order.forEach((u, k) => K.draw(ctx, u, k < n ? 1 : k < n + lead ? 1 - (k - n + 1) / (lead + 1) : 0, r));
    },
    marks: (i) =>
      order.map((u, k): Mark => {
        const state = stateOf(k, t, i);
        return K.circle ? { state, circle: [u[0] + u[2] / 2, u[1] + u[3] / 2, u[2] / 2] } : { state, rect: [u[0] - 4, u[1] - 4, u[2] + 8, u[3] + 8] };
      }),
  };
};

const KINDS: Record<string, Maker> = { pivots, road, school, bridge, generic: units };

/* ───────── composing a frame ───────── */

let grain: HTMLCanvasElement | null = null;
/** a tile of fine noise, laid over the whole frame */
function grainTile() {
  if (grain) return grain;
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(160, 160);
  const r = rng(99);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (r() - 0.5) * 120;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  grain = c;
  return c;
}

/** The scene's unchanging layer at a size: ground and base, drawn once and reused for every month. */
export function paintBase(scene: Scene, ground: HTMLCanvasElement, cw: number, ch: number, dpr: number) {
  const c = document.createElement('canvas');
  c.width = Math.round(cw * dpr);
  c.height = Math.round(ch * dpr);
  const ctx = c.getContext('2d')!;
  const v = viewOf(cw, ch);
  ctx.setTransform(v.s * dpr, 0, 0, v.s * dpr, v.tx * dpr, v.ty * dpr);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(ground, 0, 0, WORLD.w, WORLD.h);
  scene.base(ctx);
  return c;
}

/** One month's frame: the base, what was built by then, then grain, a slight haze and a vignette. */
export function paintMonth(canvas: HTMLCanvasElement, base: HTMLCanvasElement, scene: Scene, i: number, cw: number, ch: number, dpr: number) {
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(base, 0, 0);
  const v = viewOf(cw, ch);
  ctx.setTransform(v.s * dpr, 0, 0, v.s * dpr, v.tx * dpr, v.ty * dpr);
  scene.month(ctx, i);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // grain
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat')!;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1;
  // muted, slightly cool, as a sensor sees it through the haze
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgb(212,214,218)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
  const g = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) * 0.35, canvas.width / 2, canvas.height / 2, Math.hypot(canvas.width, canvas.height) * 0.62);
  g.addColorStop(0, 'rgba(8, 11, 11,0)');
  g.addColorStop(1, 'rgba(8, 11, 11,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}
