/**
 * Doha West Bay skyline as architectural line-art (original vector artwork, drawn for this interface).
 * Stylised rather than literal: a cylinder-and-dome tower, a hyperboloid tower, twin spires, a stepped
 * pyramid and a dhow on the water give the silhouette its character without tracing real buildings.
 */
import { useId } from 'react';

type B = { x: number; w: number; h: number; k?: 'box' | 'dome' | 'waist' | 'spire' | 'step' | 'slant' | 'crown' };

const BASE = 250;
const BUILDINGS: B[] = [
  { x: 40, w: 30, h: 46 }, { x: 78, w: 22, h: 70, k: 'slant' }, { x: 108, w: 34, h: 54 }, { x: 150, w: 26, h: 96, k: 'crown' },
  { x: 186, w: 40, h: 62 }, { x: 236, w: 24, h: 118, k: 'spire' }, { x: 268, w: 24, h: 118, k: 'spire' }, { x: 302, w: 46, h: 74 },
  { x: 358, w: 30, h: 138, k: 'slant' }, { x: 398, w: 38, h: 92 }, { x: 446, w: 44, h: 176, k: 'dome' }, { x: 502, w: 30, h: 110 },
  { x: 542, w: 56, h: 204, k: 'waist' }, { x: 610, w: 30, h: 128, k: 'crown' }, { x: 650, w: 40, h: 150 }, { x: 700, w: 26, h: 188, k: 'spire' },
  { x: 736, w: 46, h: 112 }, { x: 792, w: 32, h: 164, k: 'slant' }, { x: 834, w: 28, h: 98 }, { x: 872, w: 50, h: 132, k: 'crown' },
  { x: 932, w: 26, h: 84 }, { x: 968, w: 36, h: 106, k: 'slant' }, { x: 1014, w: 30, h: 66 }, { x: 1054, w: 96, h: 58, k: 'step' },
  { x: 1162, w: 28, h: 48 }, { x: 1198, w: 40, h: 36 },
];

function outline(b: B): string {
  const { x, w, h } = b;
  const t = BASE - h;
  const r = x + w;
  switch (b.k) {
    case 'dome':
      return `M${x},${BASE} V${t + w * 0.42} Q${x},${t} ${x + w / 2},${t} Q${r},${t} ${r},${t + w * 0.42} V${BASE} M${x + w / 2},${t} V${t - 26}`;
    case 'waist':
      return `M${x},${BASE} C${x + w * 0.2},${BASE - h * 0.35} ${x + w * 0.2},${BASE - h * 0.65} ${x + 4},${t} H${r - 4} C${r - w * 0.2},${BASE - h * 0.65} ${r - w * 0.2},${BASE - h * 0.35} ${r},${BASE}`;
    case 'spire':
      return `M${x},${BASE} V${t + 16} L${x + w / 2},${t} L${r},${t + 16} V${BASE} M${x + w / 2},${t} V${t - 18}`;
    case 'slant':
      return `M${x},${BASE} V${t + 14} L${r},${t} V${BASE}`;
    case 'crown':
      return `M${x},${BASE} V${t + 8} H${x + w * 0.2} V${t} H${r - w * 0.2} V${t + 8} H${r} V${BASE}`;
    case 'step':
      return `M${x},${BASE} L${x + w * 0.16},${BASE - h * 0.34} H${x + w * 0.3} L${x + w * 0.4},${BASE - h * 0.68} H${x + w * 0.46} L${x + w / 2},${t} L${x + w * 0.54},${BASE - h * 0.68} H${x + w * 0.6} L${x + w * 0.7},${BASE - h * 0.34} H${x + w * 0.84} L${r},${BASE}`;
    default:
      return `M${x},${BASE} V${t} H${r} V${BASE}`;
  }
}

export function Skyline({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={className} viewBox="0 0 1600 330" preserveAspectRatio="xMidYMax meet" aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}f`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e3cfa0" stopOpacity="0.16" />
          <stop offset="1" stopColor="#e3cfa0" stopOpacity="0" />
        </linearGradient>
        <pattern id={`${id}w`} width="6" height="7" patternUnits="userSpaceOnUse">
          <rect x="1.5" y="2" width="2.2" height="2.6" fill="#f1dfb5" opacity="0.55" />
        </pattern>
        <linearGradient id={`${id}h`} x1="0" x2="1">
          <stop offset="0" stopColor="#e3cfa0" stopOpacity="0" />
          <stop offset="0.2" stopColor="#e3cfa0" stopOpacity="0.7" />
          <stop offset="0.8" stopColor="#e3cfa0" stopOpacity="0.7" />
          <stop offset="1" stopColor="#e3cfa0" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}m`}>
          <rect x="0" y={BASE} width="1600" height="80" fill={`url(#${id}r)`} />
        </mask>
      </defs>

      <g id={`${id}city`} fill="none" stroke="#e3cfa0" strokeWidth="1" strokeLinejoin="round" vectorEffect="non-scaling-stroke">
        {BUILDINGS.map((b, i) => (
          <g key={i}>
            <path d={outline(b) + (b.k === 'step' || b.k === 'waist' ? '' : ' Z')} fill={`url(#${id}f)`} strokeOpacity={0.62} />
            {b.k !== 'step' && <path d={outline(b) + ' Z'} fill={`url(#${id}w)`} stroke="none" opacity={0.2 + ((i * 37) % 5) * 0.07} />}
            {b.k === 'waist' &&
              [0.2, 0.4, 0.6, 0.8].map((t) => (
                <path key={t} d={`M${b.x + 3},${BASE - b.h * t} L${b.x + b.w - 3},${BASE - b.h * (t + 0.18)} M${b.x + b.w - 3},${BASE - b.h * t} L${b.x + 3},${BASE - b.h * (t + 0.18)}`} strokeOpacity={0.28} />
              ))}
          </g>
        ))}
        {/* dhow */}
        <g strokeOpacity={0.75}>
          <path d="M1330,246 Q1372,262 1436,246 L1428,254 Q1378,264 1340,254 Z" fill={`url(#${id}f)`} />
          <path d="M1384,246 V180 M1384,184 L1432,238 H1384 M1384,196 L1352,236 H1384" />
        </g>
      </g>
      {/* waterline and reflection */}
      <rect x="0" y={BASE} width="1600" height="1" fill={`url(#${id}h)`} />
      <g mask={`url(#${id}m)`} opacity="0.5">
        <use href={`#${id}city`} transform={`translate(0 ${BASE * 2}) scale(1 -1)`} />
      </g>
    </svg>
  );
}
