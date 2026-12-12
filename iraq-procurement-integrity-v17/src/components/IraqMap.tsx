import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Landmark } from 'lucide-react';
import night from '../assets/geo/iraq-night.jpg';
import day from '../assets/geo/iraq-day.webp';
import { arc, COUNTRY, DAY_BOX, fitView, GOV_FEATURES, IMAGE_BOX, type MapView, pathFor, polyline, projectionAt, tint } from '../lib/geo';
import { GOVERNORATES, NEIGHBOURS } from '../data/governorates';
import { RIVERS } from '../data/rivers';
import { SEV_LABEL, type Severity } from '../lib/format';
import { AR, tr } from '../lib/i18n';

export type MapPin = { id: string; n?: number; lon: number; lat: number; sev: Severity; title?: string; sub?: string };
/** A point on the screen, where a tooltip for a mark opens: the pointer, or the middle of a mark that has the keyboard focus. */
export type MapPoint = { clientX: number; clientY: number };
/** A box, in the map's own pixels, that labels keep clear of: a legend or a control drawn over the map. */
export type MapBox = [number, number, number, number];
/** The fill strength of each of the four classes the governorates are drawn in; the legend draws the same four.
    The steps are spaced so that neighbouring classes stay apart, and the relief still shows through the strongest. */
export const MAP_STEPS = [0.04, 0.16, 0.3, 0.46];
const stepOf = (v: number) => MAP_STEPS[Math.max(0, Math.min(3, Math.floor(v * 4)))];

type Props = {
  w: number;
  h: number;
  /** room to leave around the country: one number, or top, right, bottom, left */
  pad?: number | [number, number, number, number];
  /** 0–1 per governorate id, drives the gold tint */
  values?: Record<string, number>;
  pins?: MapPin[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  /** draw funding arcs from Baghdad to every pin */
  flows?: boolean;
  labels?: boolean;
  context?: boolean;
  hoverGov?: string | null;
  /** a governorate under the pointer or with the keyboard focus, and where to open its tooltip */
  onHoverGov?: (id: string | null, at?: MapPoint) => void;
  /** the same for a pin */
  onHoverPin?: (id: string | null, at?: MapPoint) => void;
  /** boxes the labels keep clear of */
  avoid?: MapBox[];
  /** governorate the map is zoomed to; none shows the whole country */
  focus?: string | null;
  onPickGov?: (id: string) => void;
  /** artwork mode: imagery, border and rivers only */
  art?: boolean;
  /** the colour the classes are drawn in: gold for the key measure, grey for context such as contract value */
  tone?: 'gold' | 'grey';
  /** a severity pointed at in the legend: its pins stay lit and the others step back */
  hiSev?: Severity | null;
  /** draw the pins as glowing dots in their status colour, without numbers */
  dots?: boolean;
  /** mark the capital with a lit point and its name */
  capital?: boolean;
};

const BAGHDAD: [number, number] = [44.37, 33.31];

/**
 * Iraq at night. The base is NASA's Black Marble composite, toned to neutral black with gold lights and screened over the palette's night colour,
 * in the same Mercator projection as the vector layers drawn over it.
 */
export function IraqMap({ w, h, pad = 18, values, pins = [], selected, onSelect, flows, labels, context, hoverGov, onHoverGov, onHoverPin, avoid = [], focus = null, onPickGov, art, tone = 'gold', hiSev = null, dots = false, capital = false }: Props) {
  const uid = useId().replace(/:/g, '');
  const padKey = typeof pad === 'number' ? String(pad) : pad.join();
  // where the map should rest, and the size of the country at rest (marks are sized to it)
  const target = useMemo(() => (w < 40 || h < 40 ? null : fitView(w, h, pad, focus)), [w, h, padKey, focus]);
  const home = useMemo(() => (w < 40 || h < 40 ? null : fitView(w, h, pad)), [w, h, padKey]);

  // The view glides to a new focus; a resize is followed at once.
  const [view, setView] = useState<MapView | null>(target);
  const at0 = useRef<{ view: MapView | null; focus: string | null }>({ view: target, focus });
  useEffect(() => {
    if (!target) return;
    const from = at0.current.view;
    const moved = at0.current.focus !== focus;
    at0.current.focus = focus;
    const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!from || !moved || still) {
      at0.current.view = target;
      setView(target);
      return;
    }
    // hold the point at the middle of the box, move it in a straight line on the map, and scale geometrically
    const [sx, sy] = [w / 2, h / 2];
    const c0 = [(sx - from.x) / from.k, (sy - from.y) / from.k];
    const c1 = [(sx - target.x) / target.k, (sy - target.y) / target.k];
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / 820);
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const k = from.k * Math.pow(target.k / from.k, e);
      const v = u === 1 ? target : { k, x: sx - k * (c0[0] + (c1[0] - c0[0]) * e), y: sy - k * (c0[1] + (c1[1] - c0[1]) * e) };
      at0.current.view = v;
      setView(v);
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  const geo = useMemo(() => {
    const v = view ?? target;
    if (!v || !home) return null;
    const proj = projectionAt(v);
    const path = pathFor(proj);
    const P = (ll: [number, number]) => proj(ll) as [number, number];
    const govs = GOV_FEATURES.map((f) => {
      const id = String(f.id);
      const g = GOVERNORATES.find((x) => x.id === id);
      return { id, d: path(f) ?? '', c: path.centroid(f), area: path.area(f), name: g?.name ?? f.properties.name };
    });
    const [ix0, iy0] = P([IMAGE_BOX.west, IMAGE_BOX.north]);
    const [ix1, iy1] = P([IMAGE_BOX.east, IMAGE_BOX.south]);
    const [dx0, dy0] = P([DAY_BOX.west, DAY_BOX.north]);
    const [dx1, dy1] = P([DAY_BOX.east, DAY_BOX.south]);
    return {
      P,
      country: path(COUNTRY) ?? '',
      govs,
      img: { x: ix0, y: iy0, w: ix1 - ix0, h: iy1 - iy0 },
      dayImg: { x: dx0, y: dy0, w: dx1 - dx0, h: dy1 - dy0 },
      rivers: RIVERS.map((r) => ({ name: r.name, rank: r.rank, d: r.lines.map((l) => polyline(l.map(P))).join('') })),
      scale: Math.sqrt(path.area(COUNTRY)),
      zoom: v.k / home.k,
    };
  }, [view, target, home]);

  if (!geo) return null;
  const { P, country, govs, img, dayImg, rivers, scale, zoom } = geo;
  const k = Math.max(0.7, Math.min(1.5, scale / zoom / 420)); // size marks to the map at rest, so a zoom does not swell them
  const pk = Math.max(0.94, Math.min(1.2, k)); // pins stay legible on a small map
  const origin = P(BAGHDAD);
  const sel = pins.find((p) => p.id === selected);

  // Pins that share a city are eased apart so that every number can be read and clicked.
  const spots = pins.map((p) => ({ p, at: P([p.lon, p.lat]) as [number, number] }));
  const reach = 25 * pk + 3;
  for (let pass = 0; pass < 24; pass++) {
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const a = spots[i].at;
        const b = spots[j].at;
        const dx = b[0] - a[0] || 0.01;
        const dy = b[1] - a[1] || 0.01;
        const d = Math.hypot(dx, dy);
        if (d >= reach) continue;
        const push = (reach - d) / 2;
        a[0] -= (dx / d) * push;
        a[1] -= (dy / d) * push;
        b[0] += (dx / d) * push;
        b[1] += (dy / d) * push;
      }
    }
  }
  const at = (id: string) => spots.find((s) => s.p.id === id)!.at;

  // The label of the selected pin opens beside it, on the side that stays between the panes, clear of the legend and the controls,
  // and covering the fewest other pins. A long title takes two lines.
  const hits = (b: MapBox, list: MapBox[]) => list.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
  const lines = sel?.title ? wrap(sel.title, 34) : [];
  const tip = (() => {
    if (!sel?.title) return null;
    const [x, y] = at(sel.id);
    const longest = Math.max(...lines.map((l) => l.length), (sel.sub ?? '').length * 0.92);
    const tw = Math.min(268, Math.max(160, longest * 6.6 + 28));
    const th = 31 + lines.length * 15;
    const [pt, pr, pb, pl] = typeof pad === 'number' ? [pad, pad, pad, pad] : pad;
    const off = 20 * pk;
    const sides = [
      { x: x + off, y: y - th / 2 },
      { x: x - off - tw, y: y - th / 2 },
      { x: x - off - tw, y: y - th - off * 0.6 },
      { x: x + off, y: y - th - off * 0.6 },
      { x: x - off - tw, y: y + off * 0.6 },
      { x: x + off, y: y + off * 0.6 },
      { x: x - tw / 2, y: y - th - off },
      { x: x - tw / 2, y: y + off },
      { x: x - off - tw, y: y - th - off * 2 },
      { x: x + off, y: y - th - off * 2 },
      { x: x - off * 2 - tw, y: y + off },
      { x: x - tw * 0.8, y: y + off * 1.6 },
    ].filter((c) => c.x >= pl && c.x + tw <= w - pr && c.y >= pt && c.y + th <= h - pb);
    const covered = (c: { x: number; y: number }) =>
      spots.filter((s) => s.p.id !== sel.id && s.at[0] > c.x - 13 * pk && s.at[0] < c.x + tw + 13 * pk && s.at[1] > c.y - 13 * pk && s.at[1] < c.y + th + 13 * pk).length +
      (hits([c.x, c.y, c.x + tw, c.y + th], avoid) ? 100 : 0);
    // the label never hides another pin or sits under a control: with no clear place it is left off (the brief and the tooltip say the same)
    const best = sides.map((c) => ({ c, n: covered(c) })).sort((a, b) => a.n - b.n)[0];
    if (!best || best.n > 0) return null;
    return { ...best.c, w: tw, h: th };
  })();

  // Governorate names give way to pins, to the open pin label and to each other.
  // Each tries a few spots near its centroid; one with no free spot is left off (hover still names it).
  const fs = Math.max(12, Math.min(13, 12 * k));
  const names: { id: string; name: string; x: number; y: number; from?: [number, number] }[] = [];
  const padBox = typeof pad === 'number' ? [pad, pad, pad, pad] : pad;
  if (labels) {
    const discs = art ? [] : spots.map((s) => [...s.at, 13 * pk + 3] as [number, number, number]);
    const taken: MapBox[] = [...avoid, ...(tip ? [[tip.x - 4, tip.y - 4, tip.x + tip.w + 4, tip.y + tip.h + 4] as MapBox] : [])];
    // the capital and the governorates with the most pins are named first; the rest by size
    const first = (id: string) => (id === 'IQ.BG' ? 2 : id === 'IQ.BA' ? 1 : 0);
    const big = govs.filter((g) => g.id === 'IQ.BG' || g.area > scale * scale * 0.009).sort((a, b) => first(b.id) - first(a.id) || b.area - a.area);
    for (const g of big) {
      const half = (g.name.length * fs * (AR ? 0.5 : 0.56)) / 2 + 3;
      const step = fs * 1.45;
      const tries = [
        [0, 0], [0, step], [0, -step], [half * 0.9, 0], [-half * 0.9, 0], [half * 0.9, step], [-half * 0.9, step], [half * 0.9, -step], [-half * 0.9, -step],
        [0, step * 1.9], [0, -step * 1.9], [half * 1.4, step * 1.9], [-half * 1.4, step * 1.9], [half * 1.4, -step * 1.9], [-half * 1.4, -step * 1.9], [0, step * 2.8], [0, -step * 2.8],
      ];
      for (const [dx, dy] of tries) {
        const x = g.c[0] + dx;
        const y = g.c[1] + dy;
        const box: MapBox = [x - half, y - fs, x + half, y + fs * 0.35];
        // zoomed in, a name that would sit under a pane is left off
        if (zoom > 1.01 && (box[0] < padBox[3] || box[2] > w - padBox[1] || box[1] < padBox[0] || box[3] > h - padBox[2])) continue;
        const hitsDisc = discs.some(([cx, cy, r]) => Math.hypot(cx - Math.max(box[0], Math.min(cx, box[2])), cy - Math.max(box[1], Math.min(cy, box[3]))) < r);
        const hitsBox = hits(box, taken);
        if (hitsDisc || hitsBox) continue;
        taken.push(box);
        names.push({ id: g.id, name: g.name, x, y });
        break;
      }
      if (g.id !== 'IQ.BG' || names.some((n) => n.id === g.id)) continue;
      for (const r of [52, 64, 78, 92]) {
        const spot = [-0.5, 0.5, -0.25, 0.25, -0.75, 0.75, 0, 1].map((a) => [g.c[0] + Math.cos(a * Math.PI) * r * 1.3, g.c[1] - Math.sin(a * Math.PI) * r * 0.8]).find(([x, y]) => {
          const box: MapBox = [x - half, y - fs, x + half, y + fs * 0.35];
          const out = box[0] < padBox[3] || box[2] > w - padBox[1] || box[1] < padBox[0] || box[3] > h - padBox[2];
          return !out && !hits(box, taken) && !discs.some(([cx, cy, rr]) => Math.hypot(cx - Math.max(box[0], Math.min(cx, box[2])), cy - Math.max(box[1], Math.min(cy, box[3]))) < rr);
        });
        if (!spot) continue;
        const [x, y] = spot;
        taken.push([x - half, y - fs, x + half, y + fs * 0.35]);
        names.push({ id: g.id, name: g.name, x, y, from: [g.c[0], g.c[1]] });
        break;
      }
    }
  }

  return (
    <div className={`iraq-wrap ${art ? 'is-art' : ''} ${values && !art ? `is-data tone-${tone}` : ''} ${hiSev ? 'is-hi' : ''}`} style={{ width: w, height: h }}>
      <svg className="iraq" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role={art ? 'presentation' : 'group'} aria-label={art ? undefined : tr('Map of Iraq by governorate')}>
        <defs>
          {/* the imagery dissolves into the page instead of ending at an edge */}
          <radialGradient id={`${uid}fade`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0.56" stopColor="#fff" />
            <stop offset="0.8" stopColor="#fff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id={`${uid}mask`} maskUnits="userSpaceOnUse" x={img.x} y={img.y} width={img.w} height={img.h}>
            <rect x={img.x} y={img.y} width={img.w} height={img.h} fill={`url(#${uid}fade)`} />
          </mask>
          <linearGradient id={`${uid}tone`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#35c8ff" />
            <stop offset="0.5" stopColor="#3f7dff" />
            <stop offset="1" stopColor="#7a5cff" />
          </linearGradient>
          <filter id={`${uid}glow`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation={5 * k} />
          </filter>
          <filter id={`${uid}soft`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={2.2 * k} />
          </filter>
          <filter id={`${uid}halo`} x="-150%" y="-150%" width="400%" height="400%">
            <feGaussianBlur stdDeviation={3.4 * pk} />
          </filter>
          <filter id={`${uid}lift`} x="-20%" y="-20%" width="140%" height="150%">
            <feGaussianBlur stdDeviation={9 * k} />
          </filter>
          <clipPath id={`${uid}clip`}>
            <path d={country} />
          </clipPath>
        </defs>

        {art ? (
          <g mask={`url(#${uid}mask)`} pointerEvents="none">
            <rect className="sea" x={img.x} y={img.y} width={img.w} height={img.h} />
            <image className="night" href={night} x={img.x} y={img.y} width={img.w} height={img.h} preserveAspectRatio="none" />
            {/* everything outside the border steps back */}
            <path className="veil" fillRule="evenodd" d={`M${img.x} ${img.y}h${img.w}v${img.h}h${-img.w}Z${country}`} />
          </g>
        ) : (
          /* the country by day, lifted off the page on its own shadow; the page's own landscape stays round it */
          <g className="land" pointerEvents="none">
            <path className="lift" d={country} filter={`url(#${uid}lift)`} />
            <image className="day" href={day} x={dayImg.x} y={dayImg.y} width={dayImg.w} height={dayImg.h} preserveAspectRatio="none" clipPath={`url(#${uid}clip)`} />
            <path className="shade" d={country} />
            <path className="tint" d={country} fill={`url(#${uid}tone)`} />
          </g>
        )}

        {context && (
          <g className="ctx">
            {NEIGHBOURS.map((n) => {
              const [x0, y0] = P([n.lon, n.lat]);
              // a label that would sit under a pane, the legend or a control moves a little, or is left off rather than clipped
              const half = n.name.length * (AR ? 4.6 : 3.6) + 4;
              const [pt, pr, pb, pl] = typeof pad === 'number' ? [pad, pad, pad, pad] : pad;
              const spot = [[0, 0], [0, -18], [36, 0], [-36, 0], [0, -34], [60, -10], [-60, -10]]
                .map(([dx, dy]) => [x0 + dx, y0 + dy])
                .find(([x, y]) => x - half >= pl - 2 && x + half <= w - pr + 2 && y - 13 >= pt - 6 && y + 4 <= h - pb + 6 && !hits([x - half, y - 13, x + half, y + 4], avoid));
              if (!spot) return null;
              return (
                <text key={n.name} x={spot[0]} y={spot[1]}>
                  {n.name}
                </text>
              );
            })}
          </g>
        )}

        <g className={`govs ${onPickGov ? 'pick' : ''}`}>
          {govs.map((g) => (
            <path
              key={g.id}
              d={g.d}
              fillOpacity={(values ? (art ? tint(values[g.id] ?? 0) : stepOf(values[g.id] ?? 0)) : 0.02) * (focus && focus !== g.id ? 0.4 : 1)}
              className={`${hoverGov === g.id ? 'on' : ''} ${focus && focus !== g.id ? 'dim' : ''}`}
              tabIndex={onPickGov && !art ? 0 : undefined}
              role={onPickGov && !art ? 'button' : undefined}
              aria-label={onPickGov && !art ? g.name : undefined}
              onMouseMove={onHoverGov ? (e) => onHoverGov(g.id, e) : undefined}
              onMouseLeave={onHoverGov ? () => onHoverGov(null) : undefined}
              onFocus={onHoverGov ? (e) => onHoverGov(g.id, centre(e.currentTarget, g.c)) : undefined}
              onBlur={onHoverGov ? () => onHoverGov(null) : undefined}
              onClick={onPickGov ? () => onPickGov(g.id) : undefined}
              onKeyDown={
                onPickGov
                  ? (e) => {
                      if (e.key !== 'Enter' && e.key !== ' ') return;
                      e.preventDefault();
                      onPickGov(g.id);
                    }
                  : undefined
              }
            />
          ))}
        </g>

        <g className="rivers" pointerEvents="none">
          <g clipPath={`url(#${uid}clip)`}>
            {rivers.map((r) => (
              <path key={`g${r.name}`} d={r.d} className="river-glow" filter={`url(#${uid}soft)`} strokeWidth={(r.rank === 1 ? 3.4 : 2) * k} />
            ))}
          </g>
          {rivers.map((r) => (
            <path key={r.name} d={r.d} className={`river r${r.rank}`} strokeWidth={(r.rank === 1 ? 1.15 : 0.7) * k} />
          ))}
        </g>

        <path d={country} className="outline-glow" filter={`url(#${uid}glow)`} />
        <path d={country} className="outline" />
        {focus && <path d={govs.find((g) => g.id === focus)?.d} className="gov-focus" />}

        {labels && (
          <g className="gov-labels" pointerEvents="none">
            {names.map((g) => (
              <g key={g.id}>
                {g.from && <line className="leader" x1={g.from[0]} y1={g.from[1]} x2={g.x} y2={g.y + (g.y > g.from[1] ? -fs : fs * 0.3)} />}
                <text x={g.x} y={g.y} fontSize={fs}>
                  {g.name}
                </text>
              </g>
            ))}
          </g>
        )}

        {flows && (
          <g className="flows" pointerEvents="none">
            {pins.map((p) => {
              const to = at(p.id);
              if (Math.hypot(to[0] - origin[0], to[1] - origin[1]) < 14) return null;
              return <path key={p.id} d={arc(origin, to, to[0] < origin[0] ? -0.2 : 0.2)} className={`${p.id === selected ? 'on' : ''} ${hiSev && p.sev !== hiSev ? 'dim' : ''}`} />;
            })}
          </g>
        )}

        {!art && pins.length > 0 && (
          <g className="pins">
            {[...pins]
              .sort((a, b) => (a.id === selected ? 1 : b.id === selected ? -1 : (b.n ?? 0) - (a.n ?? 0)))
              .map((p) => {
                const [x, y] = at(p.id);
                const on = p.id === selected;
                return (
                  <g
                    key={p.id}
                    transform={`translate(${x} ${y})`}
                    className={`pin ${dots ? 'dot' : ''} ${p.sev} ${on ? 'on' : ''} ${hiSev ? (p.sev === hiSev ? 'hi' : 'dim') : ''}`}
                    onClick={() => onSelect?.(p.id)}
                    role="button"
                    tabIndex={0}
                    aria-label={dots ? `${p.title ?? p.id}${p.sub ? `, ${p.sub}` : ''}` : `${p.n}. ${p.title ?? p.id}, ${SEV_LABEL[p.sev]}`}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' && e.key !== ' ') return;
                      e.preventDefault();
                      onSelect?.(p.id);
                    }}
                    onMouseMove={onHoverPin ? (e) => onHoverPin(p.id, e) : undefined}
                    onMouseLeave={onHoverPin ? () => onHoverPin(null) : undefined}
                    onFocus={onHoverPin ? (e) => onHoverPin(p.id, centre(e.currentTarget, [x, y], -14 * pk)) : undefined}
                    onBlur={onHoverPin ? () => onHoverPin(null) : undefined}
                  >
                    {dots ? (
                      <>
                        <circle r={16 * pk} className="hit" />
                        <circle r={(on ? 12 : 10) * pk} className="halo" filter={`url(#${uid}halo)`} />
                        <circle r={(on ? 6.5 : 5.4) * pk} className="core" />
                      </>
                    ) : (
                      <>
                        {(p.sev === 'critical' || on) && <circle r={10 * pk} className="pulse" />}
                        <circle r={17 * pk} className="hit" />
                        <circle r={(on ? 13 : 11) * pk} className="disc" />
                        <text dy="0.36em" fontSize={Math.max(12, (on ? 12.5 : 12) * pk)}>
                          {p.n}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}
          </g>
        )}

        {capital && (
          <g className="capital" pointerEvents="none" transform={`translate(${origin[0]} ${origin[1]})`}>
            <circle r={13 * pk} className="halo" filter={`url(#${uid}halo)`} />
            <circle r={5.5 * pk} className="core" />
          </g>
        )}

        {!dots && sel?.title && tip && (
          <g className="pin-label" transform={`translate(${tip.x} ${tip.y})`} pointerEvents="none">
            <rect width={tip.w} height={tip.h} rx={10} />
            {lines.map((l, i) => (
              <text key={i} x={AR ? tip.w - 13 : 13} y={19 + i * 15} className="t" textAnchor={AR ? 'end' : 'start'}>
                {l}
              </text>
            ))}
            <text x={AR ? tip.w - 13 : 13} y={19 + lines.length * 15} className="s" textAnchor={AR ? 'end' : 'start'}>
              {sel.sub}
            </text>
          </g>
        )}
      </svg>
      {capital && (
        <span className="cap-chip" style={{ left: origin[0] + 16 * pk, top: origin[1] }}>
          <Landmark size={14} strokeWidth={1.8} />
          {tr('Baghdad')}
        </span>
      )}
    </div>
  );
}

/** Where a tooltip opens for a mark that has the keyboard focus: a point of the map, in screen coordinates. */
function centre(el: SVGElement, c: [number, number], dy = 0): MapPoint {
  const r = (el.ownerSVGElement ?? el).getBoundingClientRect();
  return { clientX: r.left + c[0], clientY: r.top + c[1] + dy };
}

/** A title in at most two lines of about n characters, broken between words and never before a middle dot. */
function wrap(s: string, n: number): string[] {
  const t = s.replace(/ · /g, '\u00A0· ');
  if (t.length <= n) return [t];
  let cut = t.lastIndexOf(' ', n);
  if (cut < n * 0.45) cut = n;
  const a = t.slice(0, cut);
  let b = t.slice(cut).trim();
  if (b.length > n) {
    const c = b.lastIndexOf(' ', n - 1);
    b = b.slice(0, c > n * 0.45 ? c : n - 1) + (AR ? '…\u200F' : '…');
  }
  return [a, b];
}
