import { useId, useMemo } from 'react';
import night from '../assets/geo/iraq-night.jpg';
import { arc, COUNTRY, GOV_FEATURES, IMAGE_BOX, makeProjection, pathFor, polyline, tint } from '../lib/geo';
import { GOVERNORATES, NEIGHBOURS } from '../data/governorates';
import { RIVERS } from '../data/rivers';
import { SEV_LABEL, type Severity } from '../lib/format';
import { AR, tr } from '../lib/i18n';

export type MapPin = { id: string; n?: number; lon: number; lat: number; sev: Severity; title?: string; sub?: string };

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
  onHoverGov?: (id: string | null, e?: React.MouseEvent) => void;
  /** artwork mode: imagery, border and rivers only */
  art?: boolean;
};

const BAGHDAD: [number, number] = [44.37, 33.31];

/**
 * Iraq at night. The base is NASA's Black Marble composite, toned to neutral black with gold lights,
 * in the same Mercator projection as the vector layers drawn over it.
 */
export function IraqMap({ w, h, pad = 18, values, pins = [], selected, onSelect, flows, labels, context, hoverGov, onHoverGov, art }: Props) {
  const uid = useId().replace(/:/g, '');
  const geo = useMemo(() => {
    if (w < 40 || h < 40) return null;
    const proj = makeProjection(w, h, pad);
    const path = pathFor(proj);
    const P = (ll: [number, number]) => proj(ll) as [number, number];
    const govs = GOV_FEATURES.map((f) => {
      const id = String(f.id);
      const g = GOVERNORATES.find((x) => x.id === id);
      return { id, d: path(f) ?? '', c: path.centroid(f), area: path.area(f), name: g?.name ?? f.properties.name };
    });
    const [ix0, iy0] = P([IMAGE_BOX.west, IMAGE_BOX.north]);
    const [ix1, iy1] = P([IMAGE_BOX.east, IMAGE_BOX.south]);
    return {
      P,
      country: path(COUNTRY) ?? '',
      govs,
      img: { x: ix0, y: iy0, w: ix1 - ix0, h: iy1 - iy0 },
      rivers: RIVERS.map((r) => ({ name: r.name, rank: r.rank, d: r.lines.map((l) => polyline(l.map(P))).join('') })),
      scale: Math.sqrt(path.area(COUNTRY)),
    };
  }, [w, h, pad]);

  if (!geo) return null;
  const { P, country, govs, img, rivers, scale } = geo;
  const k = Math.max(0.7, Math.min(1.5, scale / 420)); // size marks to the map
  const pk = Math.max(0.94, Math.min(1.2, k)); // pins stay legible on a small map
  const origin = P(BAGHDAD);
  const sel = pins.find((p) => p.id === selected);

  return (
    <div className={`iraq-wrap ${art ? 'is-art' : ''}`} style={{ width: w, height: h }}>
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
          <filter id={`${uid}glow`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation={5 * k} />
          </filter>
          <filter id={`${uid}soft`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={2.2 * k} />
          </filter>
          <clipPath id={`${uid}clip`}>
            <path d={country} />
          </clipPath>
        </defs>

        <g mask={`url(#${uid}mask)`} pointerEvents="none">
          <image className="night" href={night} x={img.x} y={img.y} width={img.w} height={img.h} preserveAspectRatio="none" />
          {/* everything outside the border steps back */}
          <path className="veil" fillRule="evenodd" d={`M${img.x} ${img.y}h${img.w}v${img.h}h${-img.w}Z${country}`} />
        </g>

        {context && (
          <g className="ctx">
            {NEIGHBOURS.map((n) => {
              const [x, y] = P([n.lon, n.lat]);
              // a label that would sit half under a pane is dropped rather than clipped
              const half = n.name.length * 5.2;
              const [pt, pr, pb, pl] = typeof pad === 'number' ? [pad, pad, pad, pad] : pad;
              if (x - half < pl || x + half > w - pr || y - 14 < pt - 30 || y > h - pb + 40) return null;
              return (
                <text key={n.name} x={x} y={y}>
                  {n.name}
                </text>
              );
            })}
          </g>
        )}

        <g className="govs">
          {govs.map((g) => (
            <path
              key={g.id}
              d={g.d}
              fillOpacity={values ? tint(values[g.id] ?? 0) : 0.02}
              className={hoverGov === g.id ? 'on' : ''}
              onMouseMove={onHoverGov ? (e) => onHoverGov(g.id, e) : undefined}
              onMouseLeave={onHoverGov ? () => onHoverGov(null) : undefined}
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

        {labels && (
          <g className="gov-labels" pointerEvents="none">
            {govs
              .filter((g) => g.area > scale * scale * 0.012)
              .map((g) => (
                <text key={g.id} x={g.c[0]} y={g.c[1]} fontSize={Math.max(7.5, Math.min(10, 8.5 * k))}>
                  {g.name}
                </text>
              ))}
          </g>
        )}

        {flows && (
          <g className="flows" pointerEvents="none">
            {pins.map((p) => {
              const to = P([p.lon, p.lat]);
              if (Math.hypot(to[0] - origin[0], to[1] - origin[1]) < 14) return null;
              return <path key={p.id} d={arc(origin, to, to[0] < origin[0] ? -0.2 : 0.2)} className={p.id === selected ? 'on' : ''} />;
            })}
          </g>
        )}

        {!art && pins.length > 0 && (
          <g className="pins">
            {[...pins]
              .sort((a, b) => (a.id === selected ? 1 : b.id === selected ? -1 : (b.n ?? 0) - (a.n ?? 0)))
              .map((p) => {
                const [x, y] = P([p.lon, p.lat]);
                const on = p.id === selected;
                return (
                  <g
                    key={p.id}
                    transform={`translate(${x} ${y})`}
                    className={`pin ${p.sev} ${on ? 'on' : ''}`}
                    onClick={() => onSelect?.(p.id)}
                    role="button"
                    tabIndex={0}
                    aria-label={`${p.title ?? p.id}, ${SEV_LABEL[p.sev]}`}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect?.(p.id)}
                  >
                    {(p.sev === 'critical' || on) && <circle r={10 * pk} className="pulse" />}
                    <circle r={(on ? 13 : 10.5) * pk} className="disc" />
                    <text dy="0.36em" fontSize={(on ? 12 : 10.5) * pk}>
                      {p.n}
                    </text>
                  </g>
                );
              })}
          </g>
        )}

        {sel?.title &&
          (() => {
            const [x, y] = P([sel.lon, sel.lat]);
            const tw = Math.min(260, Math.max(160, sel.title.length * 6.6 + 28));
            // the label opens towards whichever side has room between the panes
            const padRight = typeof pad === 'number' ? pad : pad[1];
            const left = x + 22 * pk + tw > w - padRight;
            const tx = left ? x - 22 * pk - tw : x + 22 * pk;
            return (
              <g className="pin-label" transform={`translate(${tx} ${y - 23})`} pointerEvents="none">
                <rect width={tw} height={46} rx={10} />
                <text x={AR ? tw - 13 : 13} y={19} className="t" textAnchor={AR ? 'end' : 'start'}>
                  {sel.title.length > 36 ? sel.title.slice(0, 35) + '…' : sel.title}
                </text>
                <text x={AR ? tw - 13 : 13} y={34} className="s" textAnchor={AR ? 'end' : 'start'}>
                  {sel.sub}
                </text>
              </g>
            );
          })()}
      </svg>
    </div>
  );
}
