import { LINKS, NODES, type GLink, type GNode, type LinkKind } from '../../data/network';

/**
 * Where each mark of a group sits, on a 16 × 10 grid that is fitted to the canvas. The positions were searched offline
 * for the fewest crossings, solid links counting most: medical imaging has the two crossings its links cannot avoid
 * (each a faint bid line over a shared detail), and no two solid links cross in any group. Hand-checked, then fixed here
 * so that a group always opens the same way.
 */
const GRID: Record<string, Record<string, [number, number]>> = {
  imaging: {
    h1162: [8, 0.4], lam: [8, 2.7], ash: [8, 5.9], nim: [8, 9],
    p4: [4.4, 4.6], h0871: [0.8, 4.9], ph2: [11.6, 4.6], h0644: [15.2, 4.9], i6: [15.6, 8.2],
  },
  south: {
    zaq: [4, 2.3], saw: [7, 5], barq: [9, 8.15], mash: [11, 0.95], p1: [5, 3.65], p2: [14, 7.25], a1: [7, 2.3], ph1: [8, 6.35], ac1: [7.5, 0.5],
    t0417: [2.5, 4.55], t0296: [12, 5.9], t0203: [5.5, 8.15], t0981: [10.5, 4.55], t0874: [9.5, 3.2], t0655: [3, 6.35],
    i1: [7, 9.5], i2: [13.5, 1.85], i3: [0.5, 7.7], i4: [15.5, 5],
  },
  pump: {
    hor: [8.5, 4.5], tall: [2.5, 2.5], sumer: [4, 6], ghar: [12.5, 7], p3: [11, 5.5], a2: [3, 4.5],
    w0388: [7.5, 6], w0291: [11, 0.5], w0177: [0.5, 7.5], w0940: [11.5, 8.5], w0512: [6.5, 3], i2: [1, 9.5], i5: [15.5, 8],
  },
  milling: {
    san: [4, 3], r0096: [10, 3], p6: [4, 7.5], p5: [10, 7.5], i1: [14, 1.2], i7: [14, 4.8],
  },
};

export type Placed = GNode & { x: number; y: number; r: number; loose: boolean };
export type Drawn = { a: Placed; b: Placed; kind: LinkKind; i: number; link: GLink };
export type Side = 'below' | 'above' | 'right' | 'left' | 'se' | 'sw' | 'ne' | 'nw';
export type Align = 'left' | 'center' | 'right';
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Label = { side: Side; align: Align; box: Box; name: string; sub: string; rtl: boolean; subRtl: boolean; size: number; subSize: number };

export const AR_TEXT = /[؀-ۿ]/;
/** The name written beside a mark: a firm's short name, anything else its label. */
export const nameOf = (n: GNode) => (n.kind === 'company' ? (n.short ?? n.label) : n.label);
/** One line of context under it: what a firm or person is, a tender's subject. */
export const subOf = (n: GNode) => (n.kind === 'company' || n.kind === 'person' ? (n.sub ?? '') : n.kind === 'tender' ? (n.sub ?? '').split(' · ')[0] : '');

/** The members of a group, and the unconnected bidders on its tenders, drawn at the edge for contrast. */
export function ringNodes(ringId: string) {
  const members = NODES.filter((n) => n.ring === ringId);
  const has = new Set(members.map((n) => n.id));
  const outside = NODES.filter((n) => !n.ring && LINKS.some((l) => (l.s === n.id && has.has(l.t)) || (l.t === n.id && has.has(l.s))));
  return [...members, ...outside];
}

const radius = (n: GNode, u: number) =>
  u * (n.kind === 'company' ? (n.ring ? 22 + 3.5 * Math.min(1.6, n.size ?? 1) : 18) : n.kind === 'tender' ? (n.key ? 24 : 20) : n.kind === 'person' ? 20 : 16);

/** How far a mark reaches from its centre. */
const reach = (n: Placed) => ({ x: n.r, y: n.kind === 'tender' ? n.r * 0.8 : n.r });
export const markBox = (n: Placed): Box => {
  const e = reach(n);
  return { x0: n.x - e.x, y0: n.y - e.y, x1: n.x + e.x, y1: n.y + e.y };
};
export const overlap = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Whether the segment a–b runs through the box (Liang–Barsky clipping). */
function crosses(ax: number, ay: number, bx: number, by: number, b: Box) {
  const dx = bx - ax;
  const dy = by - ay;
  const p = [-dx, dx, -dy, dy];
  const q = [ax - b.x0, b.x1 - ax, ay - b.y0, b.y1 - ay];
  let t0 = 0;
  let t1 = 1;
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return false;
      continue;
    }
    const t = q[i] / p[i];
    if (p[i] < 0) {
      if (t > t1) return false;
      t0 = Math.max(t0, t);
    } else {
      if (t < t0) return false;
      t1 = Math.min(t1, t);
    }
  }
  return true;
}

let pen: CanvasRenderingContext2D | null = null;
/** The width a label takes, measured in the page's own type. */
function textWidth(text: string, px: number, weight: number, mono: boolean) {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return text.length * px * 0.58;
  const family = mono ? getComputedStyle(document.documentElement).getPropertyValue('--mono') : getComputedStyle(document.body).fontFamily;
  pen.font = `${weight} ${px}px ${family || 'sans-serif'}`;
  return pen.measureText(text).width;
}

const ALIGN: Record<Side, Align> = { below: 'center', above: 'center', right: 'left', se: 'left', ne: 'left', left: 'right', sw: 'right', nw: 'right' };
function labelBox(n: Placed, side: Side, wide: number, tall: number): Box {
  const e = reach(n);
  const gap = 7;
  const across = (x0: number) => ({ x0, x1: x0 + wide });
  const x =
    ALIGN[side] === 'center' ? across(n.x - wide / 2)
    : ALIGN[side] === 'left' ? across(n.x + (side === 'right' ? e.x + gap : e.x * 0.6))
    : across(n.x - (side === 'left' ? e.x + gap : e.x * 0.6) - wide);
  const y0 =
    side === 'below' ? n.y + e.y + 5
    : side === 'above' ? n.y - e.y - 5 - tall
    : side === 'right' || side === 'left' ? n.y - tall / 2
    : side === 'se' || side === 'sw' ? n.y + e.y * 0.6 + 3
    : n.y - e.y * 0.6 - 3 - tall;
  return { ...x, y0, y1: y0 + tall };
}

/**
 * Each name goes on the side of its mark that the fewest links cross, clear of other marks and names, so that no line
 * runs under a name. The marks with most links are named first; a second pass starts with the names that were crowded.
 */
function placeLabels(nodes: Placed[], links: Drawn[], w: number, h: number, big: boolean): Map<string, Label> {
  const one = placeOnce(nodes, links, w, h, big, new Set());
  if (!one.crowded.size) return one.out;
  const two = placeOnce(nodes, links, w, h, big, one.crowded);
  return two.total < one.total ? two.out : one.out;
}
function placeOnce(nodes: Placed[], links: Drawn[], w: number, h: number, big: boolean, first: Set<string>) {
  const out = new Map<string, Label>();
  const crowded = new Set<string>();
  let total = 0;
  const marks = nodes.map((n) => ({ id: n.id, box: markBox(n) }));
  const degree = (n: Placed) => links.filter((l) => l.a.id === n.id || l.b.id === n.id).length;
  const order = [...nodes].sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)) || Number(!b.loose) - Number(!a.loose) || degree(b) - degree(a));
  const placed: Box[] = [];
  const PREFER: Record<Side, number> = { below: 0, right: 0.5, left: 0.5, above: 0.6, se: 0.9, sw: 0.9, ne: 1, nw: 1 };
  order.forEach((n) => {
    const name = nameOf(n);
    // on a short canvas (the query open on a small screen) a mark keeps its name and drops the second line
    const short = h < 420;
    const sub = short ? '' : subOf(n);
    const mono = n.kind === 'tender';
    const size = (big ? 15 : short ? 13 : 14) - (mono ? 1 : 0);
    const subSize = big ? 13 : 12.5;
    const wide = Math.max(textWidth(name, size, 600, mono), sub ? textWidth(sub, subSize, 450, false) : 0) + 6;
    const tall = sub ? size + subSize + 9 : size + 5;
    let best: { side: Side; box: Box; cost: number } | null = null;
    for (const side of Object.keys(PREFER) as Side[]) {
      const box = labelBox(n, side, wide, tall);
      let cost = PREFER[side];
      links.forEach((l) => {
        if (l.a.id !== n.id && l.b.id !== n.id && crosses(l.a.x, l.a.y, l.b.x, l.b.y, box)) cost += l.kind === 'bid' ? 1.6 : 3.2;
        // a line leaving this mark straight through its own name
        else if ((l.a.id === n.id || l.b.id === n.id) && crosses(l.a.x, l.a.y, l.b.x, l.b.y, { x0: box.x0 + 3, y0: box.y0 + 3, x1: box.x1 - 3, y1: box.y1 - 3 })) cost += l.kind === 'bid' ? 1.4 : 2.8;
      });
      marks.forEach((m) => {
        if (m.id !== n.id && overlap(m.box, box)) cost += 12;
      });
      placed.forEach((b) => {
        if (overlap(b, box)) cost += 20;
      });
      if (box.x0 < 4 || box.x1 > w - 4 || box.y0 < 4 || box.y1 > h - 4) cost += 25;
      if (!best || cost < best.cost) best = { side, box, cost };
    }
    placed.push(best!.box);
    total += best!.cost;
    if (best!.cost >= 20) crowded.add(n.id);
    out.set(n.id, { side: best!.side, align: ALIGN[best!.side], box: best!.box, name, sub, rtl: AR_TEXT.test(name), subRtl: AR_TEXT.test(sub), size, subSize });
  });
  return { out, crowded, total };
}

/** The group fitted to the canvas: its marks, its links and where each name goes. */
export function placeGraph(w: number, h: number, ringId: string) {
  const grid = GRID[ringId] ?? {};
  /* V13: the picture shows the companies of the group and what they share; their tenders are listed beside it */
  const list = ringNodes(ringId).filter((n) => grid[n.id] && n.ring && n.kind !== 'tender');
  const big = w >= 1200 && h >= 640;
  const u = Math.max(0.82, Math.min(1.12, Math.min(w / 1300, h / 760)));
  // room for the names at the edges: wider at the sides, where they sit beside a mark
  const pad = { l: Math.max(152, 138 * u), r: Math.max(152, 138 * u), t: 44 * u, b: 56 * u };
  const xs = list.map((n) => grid[n.id][0]);
  const ys = list.map((n) => grid[n.id][1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const boxW = w - pad.l - pad.r;
  const boxH = h - pad.t - pad.b;
  const fx = boxW / Math.max(1, x1 - x0);
  const fy = boxH / Math.max(1, y1 - y0);
  // one scale, stretched at most a third along the longer side, and never so wide that a small group falls apart;
  // a short canvas stretches further sideways, which keeps the same crossings and gives the names room
  const s = Math.min(fx, fy);
  const k = h < 420 ? 2.4 : 1.35;
  const sx = Math.min(fx, s * k, 150);
  const sy = Math.min(fy, s * k, 104);
  const cx = pad.l + boxW / 2;
  const cy = pad.t + boxH / 2;
  const nodes: Placed[] = list.map((n) => ({
    ...n,
    x: cx + (grid[n.id][0] - (x0 + x1) / 2) * sx,
    y: cy + (grid[n.id][1] - (y0 + y1) / 2) * sy,
    r: radius(n, u),
    loose: !n.ring,
  }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links: Drawn[] = LINKS.flatMap((l, i) => {
    const a = byId.get(l.s);
    const b = byId.get(l.t);
    return a && b ? [{ a, b, kind: l.kind, i, link: l }] : [];
  });
  return { nodes, links, labels: placeLabels(nodes, links, w, h, big), big };
}

export type Tag = { i: number; a: string; b: string; x: number; y: number; w: number; text: string; rtl: boolean };
/**
 * What each connection is, written on its line: at the middle where that is clear, otherwise moved along the line
 * until it sits clear of the marks, the names and the tags already placed.
 */
export function linkTags(g: ReturnType<typeof placeGraph>, name: (l: Drawn) => string | null): Tag[] {
  const taken: Box[] = [...g.nodes.map((n) => markBox(n)), ...[...g.labels.values()].map((l) => l.box)];
  const out: Tag[] = [];
  g.links.forEach((l) => {
    const text = name(l);
    if (!text) return;
    const w = textWidth(text, 11.5, 550, false) + 18;
    // a line too short to carry its name between the two marks goes unnamed: the mark at its end says what it is
    const len = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y) - l.a.r - l.b.r;
    if (len < Math.min(w, 46) + 6) return;
    const boxAt = (x: number, y: number): Box => ({ x0: x - w / 2, y0: y - 10, x1: x + w / 2, y1: y + 10 });
    let best: { x: number; y: number; cost: number } | null = null;
    for (const t of [0.5, 0.44, 0.56, 0.38, 0.62, 0.32, 0.68, 0.26, 0.74]) {
      const x = l.a.x + (l.b.x - l.a.x) * t;
      const y = l.a.y + (l.b.y - l.a.y) * t;
      const box = boxAt(x, y);
      const cost = taken.filter((b) => overlap(b, box)).length + Math.abs(t - 0.5) * 0.5;
      if (!best || cost < best.cost) best = { x, y, cost };
    }
    // nowhere clear along the line: it goes unnamed rather than sit under a mark or over a name
    if (best!.cost >= 1) return;
    taken.push(boxAt(best!.x, best!.y));
    out.push({ i: l.i, a: l.a.id, b: l.b.id, x: best!.x, y: best!.y, w, text, rtl: AR_TEXT.test(text) });
  });
  return out;
}
