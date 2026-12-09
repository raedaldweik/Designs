import { useId, useMemo } from 'react';
import { arc, COUNTRY, GOV_FEATURES, lapis, makeProjection, pathFor, smooth } from '../lib/geo';
import { EUPHRATES, GOVERNORATES, NEIGHBOURS, SHATT, TIGRIS } from '../data/governorates';
import type { Severity } from '../lib/format';

export type MapPin = { id: string; n?: number; lon: number; lat: number; sev: Severity; title?: string; sub?: string };

type Props = {
  w: number;
  h: number;
  pad?: number | [number, number, number, number];
  /** 0–1 per governorate id, drives the lapis ramp */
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
  /** artwork mode: no interaction, city lights instead of pins */
  art?: boolean;
};

const BAGHDAD: [number, number] = [44.37, 33.31];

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
      return { id, d: path(f) ?? '', c: path.centroid(f), area: path.area(f), en: g?.en ?? f.properties.name, cap: g ? P([g.lon, g.lat]) : null, value: g?.value ?? 0 };
    });
    const grat: string[] = [];
    for (let lon = 38; lon <= 50; lon += 2) grat.push(smooth([28, 31, 34, 37, 39].map((lat) => P([lon, lat])), 0.5));
    for (let lat = 29; lat <= 38; lat += 2) grat.push(smooth([36, 40, 44, 48, 52].map((lon) => P([lon, lat])), 0.5));
    return {
      P,
      country: path(COUNTRY) ?? '',
      govs,
      grat,
      tigris: smooth(TIGRIS.map(P)),
      euphrates: smooth(EUPHRATES.map(P)),
      shatt: smooth(SHATT.map(P)),
      scale: Math.sqrt(path.area(COUNTRY)),
    };
  }, [w, h, pad]);

  if (!geo) return null;
  const { P, country, govs, grat, tigris, euphrates, shatt, scale } = geo;
  const k = Math.max(0.7, Math.min(1.5, scale / 420)); // size marks to the map
  const pk = Math.max(0.94, Math.min(1.2, k)); // pins stay legible on a small map
  const origin = P(BAGHDAD);
  const sel = pins.find((p) => p.id === selected);
  const maxValue = Math.max(...govs.map((g) => g.value));

  return (
    <svg className={`iraq ${art ? 'is-art' : ''}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role={art ? 'presentation' : 'group'} aria-label={art ? undefined : 'Map of Iraq by governorate'}>
      <defs>
        <pattern id={`${uid}brick`} width="26" height="16" patternUnits="userSpaceOnUse">
          <path d="M0 .5H26M0 8.500H26M.5 0V8M13.500 8V16" stroke="#cfe0ff" strokeOpacity="0.1" fill="none" />
        </pattern>
        <linearGradient id={`${uid}sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#bcd0ff" stopOpacity="0.16" />
          <stop offset="0.5" stopColor="#bcd0ff" stopOpacity="0" />
          <stop offset="1" stopColor="#000a22" stopOpacity="0.38" />
        </linearGradient>
        <linearGradient id={`${uid}river`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6e0a8" />
          <stop offset="1" stopColor="#e2b458" />
        </linearGradient>
        <filter id={`${uid}glow`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation={14 * k} />
        </filter>
        <filter id={`${uid}soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={3 * k} />
        </filter>
        <clipPath id={`${uid}clip`}>
          <path d={country} />
        </clipPath>
      </defs>

      {context && (
        <g className="ctx">
          {grat.map((d, i) => (
            <path key={i} d={d} />
          ))}
          {NEIGHBOURS.map((n) => {
            const [x, y] = P([n.lon, n.lat]);
            return (
              <text key={n.en} x={x} y={y}>
                {n.en}
              </text>
            );
          })}
        </g>
      )}

      {/* the country as a slab of glazed brick: halo, thickness, then the face */}
      <path d={country} className="halo" filter={`url(#${uid}glow)`} />
      <path d={country} className="slab" transform={`translate(0 ${9 * k})`} />
      <path d={country} className="slab s2" transform={`translate(0 ${5 * k})`} />

      <g className="govs">
        {govs.map((g) => (
          <path
            key={g.id}
            d={g.d}
            fill={lapis(values ? (values[g.id] ?? 0) : 0.34)}
            className={hoverGov === g.id ? 'on' : ''}
            onMouseMove={onHoverGov ? (e) => onHoverGov(g.id, e) : undefined}
            onMouseLeave={onHoverGov ? () => onHoverGov(null) : undefined}
          />
        ))}
      </g>
      <g clipPath={`url(#${uid}clip)`} pointerEvents="none">
        <rect width={w} height={h} fill={`url(#${uid}brick)`} />
        <rect width={w} height={h} fill={`url(#${uid}sheen)`} />
      </g>
      <path d={country} className="outline" />

      <g className="rivers" pointerEvents="none">
        {[tigris, euphrates, shatt].map((d, i) => (
          <path key={`g${i}`} d={d} className="river-glow" filter={`url(#${uid}soft)`} />
        ))}
        {[tigris, euphrates, shatt].map((d, i) => (
          <path key={i} d={d} className="river" stroke={`url(#${uid}river)`} strokeWidth={(i === 2 ? 2.2 : 1.5) * k} />
        ))}
      </g>

      {labels && (
        <g className="gov-labels" pointerEvents="none">
          {govs
            .filter((g) => g.area > scale * scale * 0.012)
            .map((g) => (
              <text key={g.id} x={g.c[0]} y={g.c[1]} fontSize={Math.max(7.5, Math.min(10, 8.5 * k))}>
                {g.en}
              </text>
            ))}
        </g>
      )}

      {art && (
        <g className="lights" pointerEvents="none">
          {govs.map((g) =>
            g.cap ? (
              <g key={g.id} transform={`translate(${g.cap[0]} ${g.cap[1]})`}>
                <circle r={(4 + 11 * Math.sqrt(g.value / maxValue)) * k} className="light-halo" />
                <circle r={(1.2 + 2.2 * Math.sqrt(g.value / maxValue)) * k} className="light" />
              </g>
            ) : null,
          )}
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
          <g transform={`translate(${origin[0]} ${origin[1]})`} className="capital" pointerEvents="none">
            <path d="M0-15 3.200-3.200 15 0 3.200 3.200 0 15-3.200 3.200-15 0-3.200-3.200Z" />
          </g>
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
                  aria-label={`${p.title ?? p.id}, ${p.sev} risk`}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect?.(p.id)}
                >
                  {(p.sev === 'critical' || on) && <circle r={10 * pk} className="pulse" />}
                  <circle r={(on ? 12.5 : 10) * pk} className="disc" />
                  <text dy="0.36em" fontSize={(on ? 11.5 : 10) * pk}>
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
          const left = x > w * 0.62;
          const tw = Math.min(250, Math.max(150, sel.title.length * 6.4 + 26));
          const tx = left ? x - 20 * pk - tw : x + 20 * pk;
          return (
            <g className="pin-label" transform={`translate(${tx} ${y - 22})`} pointerEvents="none">
              <rect width={tw} height={44} rx={9} />
              <text x={12} y={18} className="t">
                {sel.title.length > 36 ? sel.title.slice(0, 35) + '…' : sel.title}
              </text>
              <text x={12} y={33} className="s">
                {sel.sub}
              </text>
            </g>
          );
        })()}
    </svg>
  );
}
