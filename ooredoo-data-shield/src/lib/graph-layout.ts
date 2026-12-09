import type { GraphData, GraphNode, GraphNodeType } from './types';

/**
 * A small force layout for the graph view: about a hundred nodes, settled once and then drawn.
 * It is deterministic (same graph and canvas give the same picture) and keeps nodes that were
 * already on screen close to where they were, so a new answer rearranges the graph instead of
 * replacing it.
 */

export interface Pt {
  x: number;
  y: number;
}

export const NODE_R: Record<GraphNodeType, number> = {
  Subscriber: 17,
  Device: 11,
  Ticket: 11,
  Payment: 5.5,
  Plan: 14,
  Region: 14,
};

export const isHub = (t: GraphNodeType) => t === 'Plan' || t === 'Region';

/** Width of a plan or region pill for its label. */
export function hubWidth(label: string): number {
  return Math.round(Math.max(66, 40 + label.length * 6.6));
}

/** The box a node keeps clear around its centre: half width, room above, room below. */
function box(n: GraphNode): { hw: number; up: number; down: number } {
  if (isHub(n.type)) return { hw: hubWidth(n.label) / 2 + 5, up: 19, down: 19 };
  const r = NODE_R[n.type];
  if (n.type === 'Subscriber') return { hw: 33, up: r + 5, down: r + 20 };
  return { hw: r + 4, up: r + 4, down: r + 4 };
}

const CHARGE: Record<GraphNodeType, number> = { Subscriber: 3.4, Device: 1.15, Ticket: 1.15, Payment: 0.75, Plan: 3.8, Region: 3.8 };

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function layout(g: GraphData, w: number, h: number, prev?: Map<string, Pt>): Map<string, Pt> {
  const out = new Map<string, Pt>();
  const n = g.nodes.length;
  if (!n || w < 40 || h < 40) return out;

  const idx = new Map<string, number>();
  g.nodes.forEach((nd, i) => idx.set(nd.id, i));
  const links = g.edges
    .map((e) => ({ a: idx.get(e.s), b: idx.get(e.t), hub: e.type === 'OnPlan' || e.type === 'LivesIn', pay: e.type === 'Paid' }))
    .filter((l): l is { a: number; b: number; hub: boolean; pay: boolean } => l.a !== undefined && l.b !== undefined);

  const boxes = g.nodes.map(box);
  const q = g.nodes.map((nd) => CHARGE[nd.type]);
  const cx = w / 2;
  const cy = h / 2;
  const padX = 22;
  const padTop = 16;
  const padBottom = 18;
  // room per node decides how long the springs are: a sparse answer opens up, a dense one tightens
  const room = Math.sqrt((w * h) / Math.max(n, 12));
  const s = Math.min(1.5, Math.max(0.72, room / 74));
  const leafLen = 46 * s;
  const payLen = 37 * s;
  const hubLen = Math.min(w * 0.24, 168 * s);

  // start: hubs on an ellipse, subscribers on a wider one, leaves next to the node they hang off
  const parent = new Array<number>(n).fill(-1);
  for (const l of links) if (!l.hub) parent[l.b] = l.a;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const hubs = g.nodes.map((nd, i) => (isHub(nd.type) ? i : -1)).filter((i) => i >= 0);
  const subs = g.nodes.map((nd, i) => (nd.type === 'Subscriber' ? i : -1)).filter((i) => i >= 0);
  hubs.forEach((i, k) => {
    const a = (k / Math.max(1, hubs.length)) * Math.PI * 2 + 0.6;
    x[i] = cx + Math.cos(a) * w * 0.2;
    y[i] = cy + Math.sin(a) * h * 0.2;
  });
  subs.forEach((i, k) => {
    const a = (k / Math.max(1, subs.length)) * Math.PI * 2 - 0.4;
    x[i] = cx + Math.cos(a) * w * 0.34;
    y[i] = cy + Math.sin(a) * h * 0.32;
  });
  g.nodes.forEach((nd, i) => {
    const r = rng(hash(nd.id));
    const p = prev?.get(nd.id);
    if (p) {
      x[i] = p.x;
      y[i] = p.y;
    } else if (parent[i] >= 0) {
      const a = r() * Math.PI * 2;
      const from = prev?.get(g.nodes[parent[i]].id);
      x[i] = (from ? from.x : x[parent[i]]) + Math.cos(a) * leafLen;
      y[i] = (from ? from.y : y[parent[i]]) + Math.sin(a) * leafLen;
    } else {
      x[i] += (r() - 0.5) * 30;
      y[i] += (r() - 0.5) * 30;
    }
  });

  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const ITER = 340;
  for (let it = 0; it < ITER; it++) {
    const alpha = Math.pow(1 - it / ITER, 1.4);

    // every node pushes every other node away
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = x[i] - x[j];
        let dy = y[i] - y[j];
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) {
          dx = ((i * 7 + j) % 5) - 2 || 1;
          dy = ((i + j * 3) % 5) - 2 || 1;
          d2 = dx * dx + dy * dy;
        }
        if (d2 > 90000) continue;
        const f = (alpha * 520 * s * s * q[i] * q[j]) / Math.max(d2, 140);
        const d = Math.sqrt(d2);
        const fx = (dx / d) * f;
        const fy = (dy / d) * f;
        vx[i] += fx;
        vy[i] += fy;
        vx[j] -= fx;
        vy[j] -= fy;
      }
    }

    // relationships pull their two ends to a comfortable length
    for (const l of links) {
      const dx = x[l.b] - x[l.a];
      const dy = y[l.b] - y[l.a];
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const len = l.hub ? hubLen : l.pay ? payLen : leafLen;
      const k = (l.hub ? 0.045 : 0.42) * alpha;
      const m = ((d - len) / d) * k;
      // a leaf follows its subscriber; a subscriber and its hub share the move
      const wa = l.hub ? 0.5 : 0.14;
      vx[l.a] += dx * m * wa;
      vy[l.a] += dy * m * wa;
      vx[l.b] -= dx * m * (1 - wa);
      vy[l.b] -= dy * m * (1 - wa);
    }

    // a light pull to the middle, stronger on the short axis so a wide canvas fills sideways
    for (let i = 0; i < n; i++) {
      vx[i] += (cx - x[i]) * 0.0042 * alpha * (h / w);
      vy[i] += (cy - y[i]) * 0.0062 * alpha * (w / h);
    }

    for (let i = 0; i < n; i++) {
      vx[i] *= 0.58;
      vy[i] *= 0.58;
      x[i] += Math.max(-26, Math.min(26, vx[i]));
      y[i] += Math.max(-26, Math.min(26, vy[i]));
    }

    // boxes never overlap, and nothing leaves the canvas
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const ox = boxes[i].hw + boxes[j].hw - Math.abs(x[i] - x[j]);
          if (ox <= 0) continue;
          const above = y[i] < y[j];
          const oy = (above ? boxes[i].down + boxes[j].up : boxes[i].up + boxes[j].down) - Math.abs(y[i] - y[j]);
          if (oy <= 0) continue;
          if (ox < oy) {
            const push = (ox / 2) * (x[i] < x[j] ? -1 : 1);
            x[i] += push;
            x[j] -= push;
          } else {
            const push = (oy / 2) * (above ? -1 : 1);
            y[i] += push;
            y[j] -= push;
          }
        }
      }
      for (let i = 0; i < n; i++) {
        x[i] = Math.max(padX + boxes[i].hw, Math.min(w - padX - boxes[i].hw, x[i]));
        y[i] = Math.max(padTop + boxes[i].up, Math.min(h - padBottom - boxes[i].down, y[i]));
      }
    }
  }

  // The forces settle into a round shape. Open it out to the canvas: subscribers and hubs move apart,
  // and whatever hangs off a subscriber travels with it, so each cluster keeps its shape.
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    x0 = Math.min(x0, x[i] - boxes[i].hw);
    x1 = Math.max(x1, x[i] + boxes[i].hw);
    y0 = Math.min(y0, y[i] - boxes[i].up);
    y1 = Math.max(y1, y[i] + boxes[i].down);
  }
  // a handful of nodes stays together in the middle; a full canvas is allowed to open right out
  const open = Math.max(0, Math.min(1, (n - 14) / 30));
  const sx = Math.max(1, Math.min(1 + 0.9 * open, (w - padX * 2 - 70) / Math.max(1, x1 - x0 - 70)));
  const sy = Math.max(1, Math.min(1 + 0.4 * open, (h - padTop - padBottom - 70) / Math.max(1, y1 - y0 - 70)));
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const nx = new Float64Array(n);
  const ny = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (parent[i] >= 0) continue;
    nx[i] = cx + (x[i] - mx) * sx;
    ny[i] = cy + (y[i] - my) * sy;
  }
  for (let i = 0; i < n; i++) {
    if (parent[i] < 0) continue;
    nx[i] = x[i] + (nx[parent[i]] - x[parent[i]]);
    ny[i] = y[i] + (ny[parent[i]] - y[parent[i]]);
  }
  x.set(nx);
  y.set(ny);
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const ox = boxes[i].hw + boxes[j].hw - Math.abs(x[i] - x[j]);
        if (ox <= 0) continue;
        const above = y[i] < y[j];
        const oy = (above ? boxes[i].down + boxes[j].up : boxes[i].up + boxes[j].down) - Math.abs(y[i] - y[j]);
        if (oy <= 0) continue;
        if (ox < oy) {
          const push = (ox / 2) * (x[i] < x[j] ? -1 : 1);
          x[i] += push;
          x[j] -= push;
        } else {
          const push = (oy / 2) * (above ? -1 : 1);
          y[i] += push;
          y[j] -= push;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      x[i] = Math.max(padX + boxes[i].hw, Math.min(w - padX - boxes[i].hw, x[i]));
      y[i] = Math.max(padTop + boxes[i].up, Math.min(h - padBottom - boxes[i].down, y[i]));
    }
  }

  g.nodes.forEach((nd, i) => out.set(nd.id, { x: Math.round(x[i] * 10) / 10, y: Math.round(y[i] * 10) / 10 }));
  return out;
}
