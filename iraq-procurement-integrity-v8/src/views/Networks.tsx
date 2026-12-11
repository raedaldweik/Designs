import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import { ArrowUpRight, Building2, FileText, HardHat, Info, Landmark, ListChecks, MapPin, MessagesSquare, MousePointerClick, Phone, User, Waypoints, X } from 'lucide-react';
import { AiTag, Metric, Money, PageHead, Photo, Score, useSize } from '../components/ui';
import { EVIDENCE, GROUPS_UNDER_REVIEW, LINK_LABEL, LINKS, NODES, RINGS, ROTATION, VARIANTS, ringTally, ringValues, type GLink, type GNode, type LinkKind, type NodeKind } from '../data/network';
import { recordFor, type SourceRecord } from '../data/records';
import { PROJECTS, STATUS_LABEL } from '../data/spend';
import { tenderById } from '../data/tenders';
import { fmtInt, fmtPct, iqdBare, sevOf } from '../lib/format';
import { AR, tr } from '../lib/i18n';
import { useNav } from '../lib/route';
import { markProps, TipRow, useChartTip } from '../components/charts/tip';
import { SupplierRegister } from './SupplierRegister';
import { photoForRing, SECTION_PHOTO } from '../data/photos';

export type SupplierView = 'graph' | 'register';

type SimNode = GNode & SimulationNodeDatum & { r: number; hx?: number; hy?: number };
type SimLink = SimulationLinkDatum<SimNode> & { kind: LinkKind; i: number };
type Placed = GNode & { x: number; y: number; r: number };

const OWN: LinkKind[] = ['director', 'owner'];
const SHARED: LinkKind[] = ['address', 'phone', 'account'];
const linkClass = (k: LinkKind) => (OWN.includes(k) ? 'own' : SHARED.includes(k) ? 'shared' : k);
const radius = (n: GNode, u: number) => u * (n.kind === 'company' ? (n.ring ? 20 + 6 * (n.size ?? 1) : 17) : n.kind === 'tender' ? 18 + 3 * (n.size ?? 1) : n.kind === 'person' ? 19 : 15);
/** What is written under a mark: a short name, and for suppliers, tenders and people one line of context. */
const nameOf = (n: GNode) => (n.kind === 'company' ? (n.short ?? n.label) : n.label);
const subOf = (n: GNode) => (n.kind === 'company' || n.kind === 'person' ? (n.sub ?? '') : n.kind === 'tender' ? (n.sub ?? '').split(' · ')[0] : '');
const KIND_ICON: Record<NodeKind, typeof User> = { company: Building2, person: User, address: MapPin, phone: Phone, account: Landmark, tender: FileText };
const KIND_LABEL: Record<NodeKind, string> = { company: tr('Supplier'), person: tr('Person'), address: tr('Address'), phone: tr('Phone'), account: tr('Bank account'), tender: tr('Tender') };
/** Where a tender stands: a recommendation or an evaluation is named as that, never as an award. */
const stateOf = (n: GNode) => (n.state === 'recommended' ? tr('Recommended, not signed') : n.state === 'evaluation' ? tr('In evaluation') : tr('Awarded, contract signed'));
/** The groups, highest score first. */
const BY_SCORE = [...RINGS].sort((a, b) => b.score - a.score);
/** One cell of the rotation table: what the supplier did on that tender. */
const CELL: Record<string, { cls: string; text: string; title: string }> = {
  W: { cls: 'w', text: tr('Won'), title: tr('Won') },
  L: { cls: 'l', text: tr('Lost'), title: tr('Bid and lost') },
  R: { cls: 'r', text: tr('Lowest'), title: tr('Lowest bid, recommended for award; contract not signed') },
  B: { cls: 'l', text: LINK_LABEL.bid, title: tr('Bid; not recommended') },
  '—': { cls: 'n', text: '—', title: tr('Did not bid') },
  '·': { cls: 'n', text: '—', title: tr('Not yet registered') },
};

/**
 * The record behind a link. The shared record builder knows two outcomes, won and lost; a recommendation, and a bid
 * on a tender that is not awarded yet, are neither, so their records are worded here as what they are.
 */
function recordOf(l: GLink): SourceRecord {
  const rec = recordFor(l);
  const t = NODES.find((n) => n.id === l.t);
  if (!t || t.kind !== 'tender' || !t.state || (l.kind !== 'rec' && l.kind !== 'bid')) return rec;
  const outcome = l.kind === 'rec' ? tr('Recommended for award; contract not signed') : t.state === 'recommended' ? tr('Bid; not recommended') : tr('Bid; evaluation under way');
  // on a tender record the outcome is the third row, and a margin over the lowest bid, where there is one, is the last
  const rows = rec.rows.map((r, i): [string, string] => (i === 2 ? [r[0], outcome] : i > 2 && r[1].startsWith('+') ? [tr('Above the recommended bid'), r[1]] : r));
  if (l.kind !== 'rec') return { ...rec, rows };
  return { ...rec, rows, title: tr('Award recommendation'), source: tr('Evaluation committee report'), ref: rec.ref.replace(/^BO/, 'ER') };
}

/** The group tabs and the caption under them hold the top of the canvas; the graph starts below them. */
const TOP = 86;
type Box = { x0: number; y0: number; x1: number; y1: number };
type Side = 'below' | 'above' | 'right' | 'left' | 'se' | 'sw' | 'ne' | 'nw';
/** how the lines of a name line up in its box: on its left edge, its centre or its right edge */
type Align = 'left' | 'center' | 'right';
const AR_TEXT = /[\u0600-\u06FF]/;
const overlap = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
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
/** How far a mark reaches from its centre, across and up or down. */
const reach = (n: Placed) => ({ x: n.kind === 'person' ? n.r * 1.05 : n.r, y: n.kind === 'tender' ? n.r * 0.72 : n.kind === 'person' ? n.r * 1.05 : n.r });
const markBox = (n: Placed): Box => {
  const e = reach(n);
  return { x0: n.x - e.x, y0: n.y - e.y, x1: n.x + e.x, y1: n.y + e.y };
};
type Label = { side: Side; align: Align; box: Box; name: string; sub: string; rtl: boolean };
const ALIGN: Record<Side, Align> = { below: 'center', above: 'center', right: 'left', se: 'left', ne: 'left', left: 'right', sw: 'right', nw: 'right' };
/** The box a name and its line of context take on one side of a mark, corners included. */
function labelBox(n: Placed, side: Side, wide: number, two: boolean): Box {
  const e = reach(n);
  const tall = two ? 33 : 18;
  const across = (x0: number) => ({ x0, x1: x0 + wide });
  const x = ALIGN[side] === 'center' ? across(n.x - wide / 2) : ALIGN[side] === 'left' ? across(n.x + (side === 'right' ? e.x + 6 : e.x * 0.62)) : across(n.x - (side === 'left' ? e.x + 6 : e.x * 0.62) - wide);
  const y0 =
    side === 'below' ? n.y + e.y + 4
    : side === 'above' ? n.y - e.y - 4 - tall
    : side === 'right' || side === 'left' ? n.y - tall / 2
    : side === 'se' || side === 'sw' ? n.y + e.y * 0.62 + 2
    : n.y - e.y * 0.62 - 2 - tall;
  return { ...x, y0, y1: y0 + tall };
}
/**
 * Each name goes on the side of its mark that the fewest links cross, clear of other marks and of names already set,
 * so that no link runs through a name. The marks with most links are labelled first.
 */
function placeLabels(nodes: Placed[], links: { a: Placed; b: Placed; kind: LinkKind }[], w: number, h: number, foot: number): Map<string, Label> {
  // a name that could only go over another name is placed first on a second pass; the pass that costs less is kept
  const one = placeOnce(nodes, links, w, h, foot, new Set());
  if (!one.crowded.size) return one.out;
  const two = placeOnce(nodes, links, w, h, foot, one.crowded);
  return two.total < one.total ? two.out : one.out;
}
function placeOnce(nodes: Placed[], links: { a: Placed; b: Placed; kind: LinkKind }[], w: number, h: number, foot: number, first: Set<string>) {
  const out = new Map<string, Label>();
  const crowded = new Set<string>();
  let total = 0;
  const marks = nodes.map((n) => ({ id: n.id, box: markBox(n) }));
  const degree = (n: Placed) => links.filter((l) => l.a.id === n.id || l.b.id === n.id).length;
  const order = [...nodes].sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)) || Number(!!b.ring) - Number(!!a.ring) || degree(b) - degree(a));
  const placed: Box[] = [];
  const PREFER: Record<Side, number> = { below: 0, above: 0.4, right: 0.6, left: 0.6, se: 0.9, sw: 0.9, ne: 0.9, nw: 0.9 };
  order.forEach((n) => {
    const name = nameOf(n) + (n.kind === 'tender' && n.tid ? ' ↗' : '');
    const sub = subOf(n);
    const mono = n.kind === 'tender';
    const size = mono || n.kind === 'address' || n.kind === 'phone' || n.kind === 'account' ? 13 : 14;
    const wide = Math.max(textWidth(name, size, 600, mono), sub ? textWidth(sub, 12, 450, false) : 0) + 8;
    let best: { side: Side; box: Box; cost: number } | null = null;
    for (const side of Object.keys(PREFER) as Side[]) {
      const box = labelBox(n, side, wide, !!sub);
      let cost = PREFER[side];
      // a solid link through a name costs more than a faint bid line
      links.forEach((l) => {
        if (crosses(l.a.x, l.a.y, l.b.x, l.b.y, box)) cost += l.kind === 'bid' ? 1.5 : 3;
      });
      marks.forEach((m) => {
        if (m.id !== n.id && overlap(m.box, box)) cost += 12;
      });
      placed.forEach((b) => {
        if (overlap(b, box)) cost += 20;
      });
      if (box.x0 < 6 || box.x1 > w - 6 || box.y0 < TOP - 8 || box.y1 > h - foot - 18) cost += 25;
      if (!best || cost < best.cost) best = { side, box, cost };
    }
    placed.push(best!.box);
    total += best!.cost;
    if (best!.cost >= 20) crowded.add(n.id);
    out.set(n.id, { side: best!.side, align: ALIGN[best!.side], box: best!.box, name, sub, rtl: AR_TEXT.test(name) });
  });
  return { out, crowded, total };
}

/**
 * One connected group at a time, drawn large enough to read: its suppliers, people, shared details and tenders,
 * with the unconnected bidders on those tenders at the edge for contrast. The force layout is settled, then fitted to the canvas.
 */
function layout(w: number, h: number, ringId: string, foot: number): { nodes: Placed[]; links: { a: Placed; b: Placed; kind: LinkKind; i: number }[]; labels: Map<string, Label> } {
  const u = Math.max(0.78, Math.min(1.16, Math.min(w, h) / 600));
  const members = NODES.filter((n) => n.ring === ringId);
  const has = new Set(members.map((n) => n.id));
  const outside = NODES.filter((n) => !n.ring && LINKS.some((l) => (l.s === n.id && has.has(l.t)) || (l.t === n.id && has.has(l.s))));
  outside.forEach((n) => has.add(n.id));
  const nodes: SimNode[] = [...members, ...outside].map((n) => ({ ...n, r: radius(n, u) }));
  // room for a mark and the name under it: names are wider than marks, so they set the spacing
  const room = (n: SimNode) => Math.max(n.r + 34, Math.min(74, Math.max(nameOf(n).length, subOf(n).length) * 3.5 + 12));
  const links: SimLink[] = LINKS.map((l, i) => ({ source: l.s, target: l.t, kind: l.kind, i })).filter((l) => has.has(l.source as string) && has.has(l.target as string));
  const core = nodes.filter((n) => n.ring);
  const coreIds = new Set(core.map((n) => n.id));
  const wide = Math.min(2.2, Math.max(1, w / h));

  // the group settles on its own
  forceSimulation(core)
    .force(
      'link',
      forceLink<SimNode, SimLink>(links.filter((l) => coreIds.has(l.source as string) && coreIds.has(l.target as string)).map((l) => ({ ...l })))
        .id((d) => d.id)
        .distance((l) => (l.kind === 'bid' ? 150 : l.kind === 'won' ? 125 : 100) * u)
        .strength((l) => (l.kind === 'bid' ? 0.22 : 0.6)),
    )
    .force('charge', forceManyBody<SimNode>().strength(-1500))
    .force('x', forceX<SimNode>(0).strength(0.05))
    .force('y', forceY<SimNode>(0).strength(0.05 * wide * wide))
    .force('collide', forceCollide<SimNode>(room))
    .stop()
    .tick(420);

  // then each unconnected bidder is parked just outside the tender it bid on, away from the middle of the group
  const mid = [core.reduce((a, n) => a + (n.x ?? 0), 0) / core.length, core.reduce((a, n) => a + (n.y ?? 0), 0) / core.length];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const spokes = new Map<string, number>();
  nodes
    .filter((n) => !n.ring)
    .forEach((n) => {
      const mine = LINKS.filter((l) => (l.s === n.id && coreIds.has(l.t)) || (l.t === n.id && coreIds.has(l.s))).map((l) => byId.get(l.s === n.id ? l.t : l.s)!);
      const tx = mine.reduce((a, t) => a + (t.x ?? 0), 0) / mine.length;
      const ty = mine.reduce((a, t) => a + (t.y ?? 0), 0) / mine.length;
      const k = spokes.get(mine[0].id) ?? 0;
      spokes.set(mine[0].id, k + 1);
      const turn = Math.atan2(ty - mid[1], (tx - mid[0]) / wide) + (k % 2 ? 0.5 : -0.5) * Math.ceil(k / 2);
      n.x = tx + Math.cos(turn) * 150 * u;
      n.y = ty + Math.sin(turn) * 120 * u;
    });

  // fit the settled layout to the room between the group tabs and the legend (`foot` is the legend's height),
  // without stretching a small group across the whole canvas
  const box = { l: 76, r: w - 76, t: TOP + 26, b: h - foot - Math.min(96, Math.max(58, h * 0.12)) };
  const xs = nodes.map((n) => n.x ?? 0);
  const ys = nodes.map((n) => n.y ?? 0);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = Math.min(1.7, (box.r - box.l) / Math.max(1, x1 - x0));
  const sy = Math.min(1.5, (box.b - box.t) / Math.max(1, y1 - y0));
  const cx = (box.l + box.r) / 2;
  const cy = (box.t + box.b) / 2;
  nodes.forEach((n) => {
    n.hx = cx + ((n.x ?? 0) - (x0 + x1) / 2) * sx;
    n.hy = cy + ((n.y ?? 0) - (y0 + y1) / 2) * sy;
    n.x = n.hx;
    n.y = n.hy;
    n.vx = 0;
    n.vy = 0;
  });
  // the fit can press marks together; ease them apart, each staying near its place
  const settle = forceSimulation(nodes)
    .force('x', forceX<SimNode>((d) => d.hx ?? 0).strength(0.2))
    .force('y', forceY<SimNode>((d) => d.hy ?? 0).strength(0.2))
    .force('collide', forceCollide<SimNode>((d) => room(d) - 4).iterations(3))
    .stop();
  for (let i = 0; i < 90; i++) settle.tick();

  const placed = new Map<string, Placed>();
  nodes.forEach((n) => {
    const { vx: _vx, vy: _vy, index: _i, hx: _hx, hy: _hy, fx: _fx, fy: _fy, ...rest } = n;
    placed.set(n.id, { ...(rest as GNode & { r: number }), x: Math.min(box.r + 20, Math.max(box.l - 20, n.x ?? 0)), y: Math.min(h - foot - 60 - n.r, Math.max(TOP + n.r, n.y ?? 0)) });
  });
  const drawn = links.map((l) => ({ a: placed.get(l.source as string)!, b: placed.get(l.target as string)!, kind: l.kind, i: l.i }));
  return { nodes: [...placed.values()], links: drawn, labels: placeLabels([...placed.values()], drawn, w, h, foot) };
}

export function Networks({
  view, onView, onOpenFile, supplier, onSupplier,
}: {
  view: SupplierView;
  onView: (v: SupplierView) => void;
  /** opens a tender file; with no reference, the file of the tender built out in full */
  onOpenFile: (tid?: string) => void;
  /** the supplier open in the register's preview, from the address (#networks/register?s=<id>) */
  supplier?: string | null;
  onSupplier?: (id: string | null) => void;
}) {
  const { go } = useNav();
  const [ringId, setRingId] = useState('south');
  const [hover, setHover] = useState<string | null>(null);
  const [pin, setPin] = useState<string | null>(null); // a node whose links stay lit
  const [pick, setPick] = useState<number | null>(null); // the link whose source record is open (index into LINKS)
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [legendRef, legend] = useSize<HTMLDivElement>(); // the legend wraps on a narrow canvas, and the graph gives it room
  // the tooltip opens inside the canvas, on the side of its mark or link that hides the fewest other marks
  const [tip, setTip] = useState<{ left: number; top: number; body: ReactNode } | null>(null);
  const hideTip = () => setTip(null);
  // the readout of an award-rotation row, which also lights that tender in the graph
  const rotTip = useChartTip();
  const foot = Math.max(36, Math.round(legend.h) + 18); // its content box, plus padding and border
  const g = useMemo(() => (w > 200 && h > 200 ? layout(w, h, ringId, foot) : null), [w, h, ringId, foot]);
  const ring = RINGS.find((r) => r.id === ringId)!;
  const openRing = (id: string) => {
    setRingId(id);
    setPick(null);
    setPin(null);
  };

  const at = hover ?? pin;
  const near = useMemo(() => {
    if (!at) return null;
    const s = new Set([at]);
    LINKS.forEach((l) => {
      if (l.s === at) s.add(l.t);
      if (l.t === at) s.add(l.s);
    });
    return s;
  }, [at]);
  const lit = (n: GNode) => (near ? near.has(n.id) : true);

  const picked = pick === null ? null : (g?.links.find((l) => l.i === pick) ?? null);
  const record = picked ? recordOf(LINKS[picked.i]) : null;
  // the tender of this group that has a file in the sample
  const lead = NODES.find((n) => n.ring === ringId && n.kind === 'tender' && n.tid);
  // members of the group that are building a project the sample follows from above
  const building = NODES.filter((n) => n.ring === ringId && n.kind === 'company').flatMap((n) => {
    const p = PROJECTS.find((x) => x.contractor === n.label);
    return p ? [{ firm: n, p }] : [];
  });
  const kinds = new Set(g?.links.map((l) => l.kind));
  /** A tender that has a file opens it; any other mark keeps its links lit. */
  const act = (n: GNode) => {
    if (n.kind === 'tender' && n.tid) {
      hideTip();
      onOpenFile(n.tid);
    } else setPin(pin === n.id ? null : n.id);
  };
  // The record opens where it hides least: beside its link if there is room, otherwise in a free corner, joined to the link by a leader.
  const card = (() => {
    if (!picked || !g) return null;
    const mx = (picked.a.x + picked.b.x) / 2;
    const my = (picked.a.y + picked.b.y) / 2;
    const [cw, ch] = [324, 140 + 37 * recordOf(LINKS[picked.i]).rows.length];
    const fit = (x: number, y: number) => ({ left: Math.min(Math.max(12, x), w - cw - 12), top: Math.min(Math.max(62, y), Math.max(62, h - ch - 14)) });
    const spots = [
      ...[mx + 26, mx - 26 - cw].flatMap((x) => [my - ch / 2, my - ch - 16, my + 16].map((y) => fit(x, y))),
      fit(mx - cw / 2, my - ch - 30),
      fit(mx - cw / 2, my + 30),
      fit(w, 0),
      fit(w, h),
      fit(0, 0),
    ];
    const cost = (c: { left: number; top: number }) => {
      const inside = (x: number, y: number, m: number) => x > c.left - m && x < c.left + cw + m && y > c.top - m && y < c.top + ch + m + 24;
      const hidden = g.nodes.reduce((a, n) => a + (inside(n.x, n.y, n.r) ? (n.id === picked.a.id || n.id === picked.b.id ? 8 : n.ring ? 2 : 1) : 0), 0);
      const away = Math.hypot(Math.max(c.left - mx, 0, mx - c.left - cw), Math.max(c.top - my, 0, my - c.top - ch));
      return hidden + (inside(mx, my, 0) ? 8 : 0) + away / 500;
    };
    const best = spots.sort((p, q) => cost(p) - cost(q))[0];
    // the leader ends at the nearest point of the card's edge
    return { ...best, mx, my, ex: Math.min(Math.max(mx, best.left), best.left + cw), ey: Math.min(Math.max(my, best.top), best.top + ch) };
  })();
  // a record that opens below the fold is brought into view, so its last rows are never off screen
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pick === null) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    cardRef.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }, [pick]);
  useEffect(() => {
    if (!tip) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setTip(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tip]);
  useEffect(() => {
    if (pick === null && !pin) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      setPick(null);
      setPin(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pick, pin]);

  /**
   * Opens the tooltip beside a box (a mark, or a point on a link): on whichever side covers the fewest other marks
   * and names, its own neighbours counting most, and inside the canvas.
   */
  const showTip = (at: Box, lines: number, body: ReactNode, keep: Set<string>) => {
    if (!g) return;
    const [tw, th] = [240, 22 + 19 * lines];
    const clamp = (x: number, y: number): Box => {
      const left = Math.min(Math.max(8, x), w - tw - 8);
      const top = Math.min(Math.max(8, y), h - th - 8);
      return { x0: left, y0: top, x1: left + tw, y1: top + th };
    };
    const cx = (at.x0 + at.x1) / 2;
    const cy = (at.y0 + at.y1) / 2;
    // beside the mark first, then a step further out, on every side and corner
    const spots = [14, 64, 120].flatMap((d) => [
      clamp(at.x1 + d, cy - th / 2),
      clamp(at.x0 - d - tw, cy - th / 2),
      clamp(cx - tw / 2, at.y0 - d - th),
      clamp(cx - tw / 2, at.y1 + d),
      clamp(at.x1 + d * 0.7, at.y0 - th - d * 0.7),
      clamp(at.x0 - tw - d * 0.7, at.y0 - th - d * 0.7),
      clamp(at.x1 + d * 0.7, at.y1 + d * 0.7),
      clamp(at.x0 - tw - d * 0.7, at.y1 + d * 0.7),
    ]);
    const cost = (b: Box) =>
      (overlap(b, at) ? 40 : 0) +
      g.nodes.reduce((a, n) => a + (overlap(b, markBox(n)) ? (keep.has(n.id) ? 8 : 3) : 0), 0) +
      [...g.labels.entries()].reduce((a, [id, l]) => a + (overlap(b, l.box) ? (keep.has(id) ? 4 : 1) : 0), 0) +
      // the group tabs above and the legend below stay readable
      (b.y0 < TOP - 12 ? 6 : 0) +
      (b.y1 > h - foot - 16 ? 6 : 0) +
      Math.hypot((b.x0 + b.x1) / 2 - cx, (b.y0 + b.y1) / 2 - cy) / 160;
    const best = spots.map((b) => ({ b, c: cost(b) })).sort((p, q) => p.c - q.c)[0].b;
    setTip({ left: best.x0, top: best.y0, body });
  };
  const nodeTip = (n: Placed, hint: string) => {
    const mine = new Set([n.id]);
    LINKS.forEach((l) => {
      if (l.s === n.id) mine.add(l.t);
      if (l.t === n.id) mine.add(l.s);
    });
    const long = (n.sub ?? '').length > 34 ? 2 : n.sub ? 1 : 0;
    showTip(markBox(n), 3 + long + (n.kind === 'tender' ? 1 : 0), (
      <>
        <b>{n.label}</b>
        {n.sub && <div style={{ color: 'var(--text-2)' }}>{n.sub}</div>}
        <div className="tip-row"><span>{tr('Type')}</span><span>{KIND_LABEL[n.kind]}</span></div>
        {n.kind === 'tender' && <div className="tip-row"><span>{tr('Stage')}</span><span>{stateOf(n)}</span></div>}
        <div className="tip-hint">{hint}</div>
      </>
    ), mine);
  };
  const linkTip = (l: { a: Placed; b: Placed; kind: LinkKind }, x: number, y: number) =>
    showTip({ x0: x - 6, y0: y - 6, x1: x + 6, y1: y + 6 }, 3, (
      <>
        <b>{LINK_LABEL[l.kind]}</b>
        <div style={{ color: 'var(--text-2)' }}>
          <bdi>{l.a.short ?? l.a.label}</bdi> · <bdi>{l.b.short ?? l.b.label}</bdi>
        </div>
        <div className="tip-hint">{tr('Select to open the source record')}</div>
      </>
    ), new Set([l.a.id, l.b.id]));
  /** Where the pointer is, in the canvas's own coordinates. */
  const local = (e: { clientX: number; clientY: number }) => {
    const r = ref.current?.getBoundingClientRect();
    return r ? [e.clientX - r.left, e.clientY - r.top] : [0, 0];
  };

  return (
    <div className={`view networks ${view === 'register' ? 'is-register' : ''}`}>
      <PageHead
        photo={SECTION_PHOTO.networks}
        icon={Waypoints}
        crumb={[tr('Suppliers'), view === 'register' ? tr('Register') : tr('Connections')]}
        title={tr('Suppliers')}
        lede={
          view === 'register'
            ? tr('Each supplier with its score, bids, awards, connected group and screening result.')
            : tr('Companies, owners, directors, addresses and bank accounts form one graph, matched across all data sources. Shared people or accounts are shown for review.')
        }
      >
        <Metric label={tr('Companies matched')} value={fmtInt(63000)} />
        <Metric label={tr('Relationships')} value={tr('1.9 million')} />
        <Metric label={tr('Groups for review')} value={GROUPS_UNDER_REVIEW} />
      </PageHead>

      <nav className="an-tabs" aria-label={tr('Supplier views')}>
        <button aria-current={view === 'graph' ? 'page' : undefined} onClick={() => onView('graph')}>
          <Waypoints size={15} strokeWidth={1.9} />
          {tr('Connections')}
        </button>
        <button aria-current={view === 'register' ? 'page' : undefined} onClick={() => onView('register')}>
          <ListChecks size={15} strokeWidth={1.9} />
          {tr('Register')}
        </button>
      </nav>

      {view === 'register' && (
        <SupplierRegister
          supplier={supplier}
          onSupplier={onSupplier}
          onOpenFile={onOpenFile}
          onOpenGroup={(id, supplierId) => {
            openRing(id);
            // arriving from a supplier, that supplier's links are the ones lit
            setPin(supplierId ?? null);
            onView('graph');
          }}
        />
      )}

      <div className="nw-body" hidden={view === 'register'}>
        <div className="nw-canvas" ref={ref} data-tour="supplier-graph">
          {g && (
            <svg
              width={w}
              height={h}
              role="group"
              aria-label={tr('Graph of suppliers, people, shared attributes and tenders')}
              onClick={(e) => {
                if (e.target !== e.currentTarget) return;
                setPick(null);
                setPin(null);
              }}
            >
              <g className="nw-links">
                {g.links.map((l) => {
                  const on = near ? l.a.id === at || l.b.id === at : true;
                  const open = l.i === pick;
                  return (
                    <g
                      key={l.i}
                      className={`${linkClass(l.kind)} ${on ? 'on' : ''} ${open ? 'open' : ''}`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={open}
                      aria-label={`${LINK_LABEL[l.kind]}: ${l.a.label} · ${l.b.label}. ${tr('Select to open the source record')}`}
                      onClick={() => setPick(open ? null : l.i)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        setPick(open ? null : l.i);
                      }}
                      onMouseMove={(e) => {
                        const [x, y] = local(e);
                        linkTip(l, x, y);
                      }}
                      onMouseLeave={hideTip}
                      onFocus={() => linkTip(l, (l.a.x + l.b.x) / 2, (l.a.y + l.b.y) / 2)}
                      onBlur={hideTip}
                    >
                      <line x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} className="ln" />
                      <line x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} className="hit" />
                    </g>
                  );
                })}
              </g>
              {card && (
                <g className="nw-lead">
                  <line x1={card.mx} y1={card.my} x2={card.ex} y2={card.ey} />
                  <circle cx={card.mx} cy={card.my} r={5} className="nw-anchor" />
                </g>
              )}

              <g className="nw-nodes">
                {g.nodes.map((n) => {
                  const on = lit(n);
                  const I = KIND_ICON[n.kind];
                  // the name sits where placeLabels put it, on a plate that stops the links passing under it
                  const lab = g.labels.get(n.id);
                  const bx = lab ? { x0: lab.box.x0 - n.x, x1: lab.box.x1 - n.x, y0: lab.box.y0 - n.y, y1: lab.box.y1 - n.y } : null;
                  const tx = !bx || !lab ? 0 : lab.align === 'center' ? (bx.x0 + bx.x1) / 2 : lab.align === 'left' ? bx.x0 + 4 : bx.x1 - 4;
                  const ty = bx ? bx.y0 + 13 : 0;
                  // text-anchor reads from the start of the line, which is its right end in Arabic: each line is anchored by its own script
                  const anchor = (rtl: boolean) => (!lab || lab.align === 'center' ? 'middle' : (lab.align === 'left') !== rtl ? 'start' : 'end');
                  const subRtl = !!lab && AR_TEXT.test(lab.sub);
                  const ico = n.r * (n.kind === 'company' ? 0.92 : 0.86);
                  const file = n.kind === 'tender' ? n.tid : undefined;
                  const sev = file ? sevOf(tenderById(file)?.score ?? 0) : '';
                  // the spoken name starts with the words drawn on the node
                  const shown = lab ? [lab.name, lab.sub].filter(Boolean).join(' ') : '';
                  const hint = file ? tr('Select to open the tender file') : n.kind === 'tender' ? tr('No file for this tender in the sample') : tr('Select to keep its links lit');
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x} ${n.y})`}
                      className={`nw-node ${n.kind} ${on ? 'on' : ''} ${n.key ? 'key' : ''} ${n.ring ? '' : 'loose'} ${pin === n.id ? 'pinned' : ''} ${file ? `file ${sev}` : ''} ${n.state ?? ''}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${shown && shown !== n.label ? `${shown} · ` : ''}${KIND_LABEL[n.kind]}: ${n.label}${n.sub ? `, ${n.sub}` : ''}${n.kind === 'tender' ? `, ${stateOf(n)}` : ''}. ${hint}`}
                      aria-pressed={n.kind === 'tender' && n.tid ? undefined : pin === n.id}
                      onMouseEnter={() => {
                        setHover(n.id);
                        nodeTip(n, hint);
                      }}
                      onMouseLeave={() => {
                        setHover(null);
                        hideTip();
                      }}
                      onFocus={() => {
                        setHover(n.id);
                        nodeTip(n, hint);
                      }}
                      onBlur={() => {
                        setHover(null);
                        hideTip();
                      }}
                      onClick={() => act(n)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        act(n);
                      }}
                    >
                      {n.kind === 'company' && <circle r={n.r} />}
                      {n.kind === 'tender' && <rect x={-n.r} y={-n.r * 0.72} width={n.r * 2} height={n.r * 1.44} rx={6} />}
                      {n.kind === 'person' && <rect x={-n.r * 0.74} y={-n.r * 0.74} width={n.r * 1.48} height={n.r * 1.48} rx={4} transform="rotate(45)" />}
                      {(n.kind === 'address' || n.kind === 'phone' || n.kind === 'account') && <circle r={n.r} />}
                      <I x={-ico / 2} y={-ico / 2} size={ico} strokeWidth={1.8} className="nw-ico" />
                      {lab && bx && (
                        <g className={`nw-name ${lab.rtl ? 'is-ar' : ''}`}>
                          <rect className="nw-plate" x={bx.x0} y={bx.y0} width={bx.x1 - bx.x0} height={bx.y1 - bx.y0} rx={4} />
                          <text x={tx} y={ty} className="nw-label" direction={lab.rtl ? 'rtl' : 'ltr'} textAnchor={anchor(lab.rtl)}>
                            {lab.name}
                          </text>{' '}
                          {lab.sub && (
                            <text x={tx} y={ty + 15} className="nw-sub" direction={subRtl ? 'rtl' : 'ltr'} textAnchor={anchor(subRtl)}>
                              {lab.sub}
                            </text>
                          )}
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {record && card && picked && (
            <div className="panel raised nw-record" ref={cardRef} style={{ left: card.left, top: card.top }} role="dialog" aria-label={tr('Source record')} key={picked.i}>
              <header>
                <span className="label">{tr('Source record')}</span>
                <button aria-label={tr('Close')} onClick={() => setPick(null)}>
                  <X size={14} />
                </button>
              </header>
              <h2>{record.title}</h2>
              <div className="rec-src">
                <i className={`l ${linkClass(picked.kind)}`} />
                {LINK_LABEL[picked.kind]} · {record.source}
              </div>
              <dl>
                {record.rows.map(([k, v], i) => (
                  <div key={i}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <footer>
                <span>
                  <bdi className="mono">{record.ref}</bdi> · {tr('Synthetic')}
                </span>
                {record.conf ? (
                  <span>
                    {tr('Match confidence, illustrative')} <b className="num">{fmtPct(record.conf)}</b>
                  </span>
                ) : (
                  <span>{tr('Recorded outcome')}</span>
                )}
              </footer>
            </div>
          )}

          <div className="nw-top">
            <div className="nw-chips" role="group" aria-label={tr('Connected groups')}>
              {BY_SCORE.map((r) => (
                <button key={r.id} aria-pressed={r.id === ringId} onClick={() => openRing(r.id)}>
                  {r.name}
                  <Score value={r.score} size={12} />
                </button>
              ))}
            </div>
            <p className="nw-hint">
              <MousePointerClick size={13} /> {tr('Select a link for its source record, or a tender marked ↗ for its file')}
            </p>
          </div>
          <div className="nw-legend" ref={legendRef}>
            <span><i className="k company" />{tr('Supplier')}</span>
            <span><i className="k tender" />{tr('Tender')}</span>
            <span><i className="k person" />{tr('Person')}</span>
            <span><i className="k attr" />{tr('Shared detail')}</span>
            <b />
            <span><i className="l own" />{tr('Owns or directs')}</span>
            <span><i className="l shared" />{tr('Shares')}</span>
            {kinds.has('won') && <span><i className="l won" />{tr('Won')}</span>}
            {kinds.has('rec') && <span><i className="l rec" />{tr('Recommended')}</span>}
            <span><i className="l bid" />{LINK_LABEL.bid}</span>
            {kinds.has('committee') && <span><i className="l committee" />{LINK_LABEL.committee}</span>}
          </div>
          <div className="nw-tags">
            <AiTag kind="graph" />
          </div>
          {tip && (
            <div className="tip nw-tip" role="tooltip" style={{ left: tip.left, top: tip.top }}>
              {tip.body}
            </div>
          )}
          {rotTip.el}
        </div>

        <aside className="panel raised nw-detail" key={ringId}>
          <Photo id={photoForRing(ringId)} className="card-photo" />
          <div className="nw-d-head">
            <span className="chip warn">{ring.pattern}</span>
            <h2 className="display">{ring.name}</h2>
            <div className="muted small">{ring.where}</div>
          </div>
          <dl className="nw-facts">
            <div>
              <dt>{tr('Firms')}</dt>
              <dd className="num">{ring.firms}</dd>
            </div>
            <div>
              <dt>{tr('Tenders')}</dt>
              <dd className="num">{ring.tenders}</dd>
            </div>
            <div>
              <dt>{ring.pending?.kind === 'recommended' ? tr('Awarded or recommended') : tr('Awarded value')}</dt>
              <dd className="num">{ring.awarded ? <Money bn={ring.awarded} /> : tr('None yet')}</dd>
            </div>
            <div>
              <dt>{tr('Score')}</dt>
              <dd>
                <Score value={ring.score} size={20} />
              </dd>
            </div>
          </dl>
          <p className="nw-tally">
            <b>{ringTally(ring)}</b>: {ringValues(ring)}
          </p>
          <p className="nw-caveat">
            <Info size={12} />
            {tr('Shown for review. A link on its own is not a finding.')}
          </p>

          {ringId === 'south' ? (
            <div className="nw-d-scroll scroll-cue" tabIndex={0} role="region" aria-label={ring.name}>
              <section>
                <h3>
                  {tr('Award rotation')} <AiTag kind="graph" />
                </h3>
                <table className="rot">
                  <thead>
                    <tr>
                      <th>{tr('Tender')}</th>
                      {ROTATION.firms.map((f) => (
                        <th key={f.id} className="c">
                          {f.short}
                        </th>
                      ))}
                      <th className="r">{tr('Margin')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ROTATION.rows.map((r) => {
                      const node = NODES.find((n) => n.ring === 'south' && n.label === r.id);
                      const file = node?.tid;
                      const open = r.cells.includes('R'); // recommended, not yet an award
                      // a row reads out the tender and lights its mark and links in the graph; it opens the file where
                      // the sample has one, and otherwise keeps the links lit
                      const firms = (code: string) => ROTATION.firms.filter((_, i) => r.cells[i] === code).map((f) => f.short).join(AR ? '، ' : ', ');
                      const act = file ? tr('Select to open the tender file') : pin === node?.id ? tr('Select to release its links') : tr('Select to keep its links lit');
                      const select = () => {
                        if (!node) return;
                        if (file) {
                          rotTip.hide();
                          onOpenFile(file);
                        } else setPin(pin === node.id ? null : node.id);
                      };
                      const mark = markProps<HTMLTableRowElement>(
                        rotTip,
                        () => (
                          <>
                            <b>
                              {r.id} · {r.what}
                            </b>
                            <div className="nw-tip-sub">
                              {r.when} · {iqdBare(r.value)}
                            </div>
                            {open ? (
                              <>
                                <TipRow label={tr('Recommended, not signed')} value={firms('R')} />
                                <TipRow label={tr('Bid; not recommended')} value={firms('B')} />
                              </>
                            ) : (
                              <>
                                <TipRow label={tr('Won')} value={firms('W')} />
                                <TipRow label={tr('Bid and lost')} value={firms('L')} />
                              </>
                            )}
                            <TipRow label={tr('Other bids above the lowest')} value={<span className="en">+{r.margin.toFixed(1)}%</span>} />
                            <div className="tip-act">{act}</div>
                          </>
                        ),
                        { onSelect: select, place: 'over' },
                      );
                      const light = (on: boolean) => setHover(on && node ? node.id : null);
                      return (
                        <Fragment key={r.id}>
                          {open && (
                            <tr className="rot-div">
                              <td colSpan={ROTATION.firms.length + 2}>{tr('Recommended for award, contract not signed')}</td>
                            </tr>
                          )}
                          <tr
                            {...mark}
                            aria-label={`${r.id} ${r.when} · ${iqdBare(r.value)}, ${r.what}. ${act}`}
                            className={`${open ? 'is-open' : ''} ${node && at === node.id ? 'lit' : ''}`}
                            onMouseEnter={(e) => {
                              mark.onMouseEnter(e);
                              light(true);
                            }}
                            onMouseLeave={() => {
                              mark.onMouseLeave();
                              light(false);
                            }}
                            onFocus={(e) => {
                              mark.onFocus(e);
                              light(true);
                            }}
                            onBlur={() => {
                              mark.onBlur();
                              light(false);
                            }}
                          >
                            <td>
                              <b className={`mono ${file ? 'rot-file' : ''}`}>
                                {r.id}
                                {file && <ArrowUpRight size={11} className="flip" aria-hidden />}
                              </b>
                              <span>
                                {r.when} · {iqdBare(r.value)}
                              </span>
                            </td>
                            {r.cells.map((c, i) => (
                              <td key={i} className="c">
                                <i className={CELL[c]?.cls ?? 'n'} title={CELL[c]?.title ?? tr('Not yet registered')}>
                                  {CELL[c]?.text ?? '—'}
                                </i>
                              </td>
                            ))}
                            <td className="r num"><span className="en">+{r.margin.toFixed(1)}%</span></td>
                          </tr>
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
                <p className="nw-cap">{tr('The other bids land 4.6% to 5.3% above the lowest every time. Zaqurah was registered in June 2026 and is recommended for the largest tender five months later.')}</p>
              </section>

              <section>
                <h3>
                  {tr('Link evidence')} <AiTag kind="sql" />
                </h3>
                <ul className="ev">
                  {EVIDENCE.map((e) => {
                    const i = LINKS.findIndex((l) => l.kind === e.kind && e.link.includes(l.s) && e.link.includes(l.t));
                    return (
                      <li key={e.text}>
                        <button aria-pressed={pick === i} onClick={() => setPick(pick === i ? null : i)} title={tr('Open the source record')}>
                          <i className={`l ${linkClass(e.kind)}`} />
                          <span>
                            <b>{e.text}</b>
                            <span>
                              {LINK_LABEL[e.kind]} · {e.source}
                            </span>
                          </span>
                          <em className="num">{fmtPct(e.conf)}</em>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section>
                <h3>
                  {tr('Name matching')} <AiTag kind="ml" />
                </h3>
                <ul className="variants">
                  {VARIANTS.map((v) => (
                    <li key={v.text}>
                      <b className={v.ar ? 'is-ar' : ''} lang={v.ar ? 'ar' : 'en'}>
                        <bdi>{v.text}</bdi>
                      </b>
                      <span>{v.source}</span>
                      <em className="num">{v.score.toFixed(2)}</em>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          ) : (
            <div className="nw-d-scroll scroll-cue" tabIndex={0} role="region" aria-label={ring.name}>
              {building.length > 0 && (
                <section>
                  <h3>{tr('Projects in delivery')}</h3>
                  <ul className="nw-tenders">
                    {building.map(({ firm, p }) => (
                      <li key={p.id}>
                        <span>
                          <b>{p.title}</b>
                          <span>{firm.short ?? firm.label}</span>
                        </span>
                        <span className="nw-state won">{STATUS_LABEL[p.status]}</span>
                        <button className="nw-file" onClick={() => go('projects', p.id)} aria-label={`${tr('Open the project')}: ${p.title}`} title={tr('Open the project')}>
                          <HardHat size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section>
                <h3>{tr('Tenders in this group')}</h3>
                <ul className="nw-tenders">
                  {NODES.filter((n) => n.ring === ringId && n.kind === 'tender').map((t) => {
                    const to = LINKS.find((l) => l.t === t.id && (l.kind === 'won' || l.kind === 'rec'));
                    const who = to ? NODES.find((n) => n.id === to.s) : undefined;
                    return (
                      <li key={t.id}>
                        <span>
                          <b className="mono">{t.label}</b>
                          <span>{t.sub}</span>
                        </span>
                        <span className={`nw-state ${t.state ?? 'won'}`}>
                          {who ? (t.state ? tr('Recommended: {s}', { s: who.short ?? who.label }) : tr('Won: {s}', { s: who.short ?? who.label })) : stateOf(t)}
                        </span>
                        {t.tid ? (
                          <button className="nw-file" onClick={() => onOpenFile(t.tid)} aria-label={`${tr('Open tender file')} ${t.label}`} title={tr('Open tender file')}>
                            <ArrowUpRight size={14} className="flip" />
                          </button>
                        ) : (
                          <span />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
              <p className="nw-sample">
                <Info size={14} />
                <span>
                  {tr('A short sample group. The full view, with the rotation table, link evidence and name matching, is built out for the Southern substations group.')}{' '}
                  <button className="nw-more" onClick={() => openRing('south')}>
                    {tr('Show Southern substations')}
                  </button>
                </span>
              </p>
            </div>
          )}

          <div className="nw-d-foot">
            {lead && (
              <button className="btn primary" onClick={() => onOpenFile(lead.tid)}>
                {tr('Open tender file {t}', { t: lead.label })} <ArrowUpRight size={14} className="flip" />
              </button>
            )}
            <button className="btn" onClick={() => go('ask')}>
              <MessagesSquare size={14} />
              {tr('Ask about this group')}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
