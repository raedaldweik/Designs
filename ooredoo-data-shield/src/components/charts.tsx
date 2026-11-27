'use client';

import { useId, useState } from 'react';
import { cx, num, pct } from '@/lib/format';

export interface Segment {
  key: string;
  label: string;
  value: number;
  color: string;
}

interface Tip {
  x: number;
  y: number;
  label: string;
  value: string;
}

export function VizTip({ tip }: { tip: Tip | null }) {
  if (!tip) return null;
  return (
    <div className="viz-tip" style={{ left: tip.x, top: tip.y }} role="status">
      <b>{tip.label}</b> <span>· {tip.value}</span>
    </div>
  );
}

/**
 * Part-to-whole ring. Segments are separated by a 2px surface gap (no strokes
 * around marks); the legend beside it carries identity and every value.
 */
export function Donut({
  segments,
  size = 172,
  thickness = 17,
  hot,
  onHot,
  children,
  label,
}: {
  segments: Segment[];
  size?: number;
  thickness?: number;
  hot?: string | null;
  onHot?: (key: string | null) => void;
  children?: React.ReactNode;
  label: string;
}) {
  const [tip, setTip] = useState<Tip | null>(null);
  const total = segments.reduce((a, s) => a + s.value, 0);
  const r = (size - thickness) / 2 - 3;
  const c = 2 * Math.PI * r;
  const gap = segments.filter((s) => s.value > 0).length > 1 ? 2.5 : 0;
  let acc = 0;
  const id = useId();
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
        <defs>
          <filter id={`${id}-glow`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.055)" strokeWidth={thickness} />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {total > 0 &&
            segments.map((s) => {
              if (s.value <= 0) return null;
              const len = Math.max(0.5, (s.value / total) * c - gap);
              const offset = -acc;
              acc += (s.value / total) * c;
              const dim = hot && hot !== s.key;
              return (
                <g key={s.key} style={{ opacity: dim ? 0.3 : 1, transition: 'opacity .18s' }}>
                  <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={thickness}
                    strokeDasharray={`${len} ${c - len}`}
                    strokeDashoffset={offset}
                    filter={`url(#${id}-glow)`}
                    opacity={hot === s.key ? 0.75 : 0.32}
                  />
                  <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={hot === s.key ? thickness + 3 : thickness}
                    strokeDasharray={`${len} ${c - len}`}
                    strokeDashoffset={offset}
                    style={{ transition: 'stroke-width .18s, stroke-dasharray .5s cubic-bezier(.2,.7,.2,1)', cursor: 'default' }}
                    tabIndex={0}
                    aria-label={`${s.label}: ${num(s.value)} (${pct(s.value / total)})`}
                    onMouseMove={(e) => {
                      onHot?.(s.key);
                      setTip({ x: e.clientX, y: e.clientY, label: s.label, value: `${num(s.value)} · ${pct(s.value / total)}` });
                    }}
                    onMouseLeave={() => {
                      onHot?.(null);
                      setTip(null);
                    }}
                    onFocus={() => onHot?.(s.key)}
                    onBlur={() => onHot?.(null)}
                  />
                </g>
              );
            })}
        </g>
      </svg>
      <div className="donut-center">{children}</div>
      <VizTip tip={tip} />
    </div>
  );
}

/** Single ratio against its limit (scan / transform progress). */
export function ProgressRing({
  value,
  size = 150,
  thickness = 10,
  tone = 'brand',
  children,
  label,
  live,
}: {
  value: number;
  size?: number;
  thickness?: number;
  tone?: 'brand' | 'ok' | 'info';
  children?: React.ReactNode;
  label: string;
  live?: boolean;
}) {
  const id = useId();
  const v = Math.max(0, Math.min(1, value || 0));
  const r = (size - thickness) / 2 - 4;
  const c = 2 * Math.PI * r;
  const stops =
    tone === 'ok' ? ['#1fa37f', '#5fe9c2'] : tone === 'info' ? ['#2f6fd6', '#8ec0ff'] : ['#c8103b', '#ff5c85'];
  const track = tone === 'ok' ? 'rgba(54,213,170,0.13)' : tone === 'info' ? 'rgba(89,157,255,0.14)' : 'rgba(240,24,73,0.14)';
  return (
    <div className={cx('ring', live && v < 1 && 'live')} style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v * 100)}
        aria-label={label}
      >
        <defs>
          <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={stops[0]} />
            <stop offset="1" stopColor={stops[1]} />
          </linearGradient>
          <filter id={`${id}-b`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={thickness} />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#${id}-g)`}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v)}
            filter={`url(#${id}-b)`}
            opacity={0.55}
            style={{ transition: 'stroke-dashoffset .5s cubic-bezier(.2,.7,.2,1)' }}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#${id}-g)`}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v)}
            style={{ transition: 'stroke-dashoffset .5s cubic-bezier(.2,.7,.2,1)' }}
          />
        </g>
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  );
}

/** Ranked horizontal bars: one series, one hue; values in text tokens at the tip. */
export function RankBars({
  rows,
  color = '#eb5a72',
  format = num,
  max,
}: {
  rows: { key: string; label: React.ReactNode; value: number; note?: string }[];
  color?: string;
  format?: (n: number) => string;
  max?: number;
}) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="rankbars">
      {rows.map((r) => (
        <div key={r.key} className="rankbar" title={r.note}>
          <div className="rb-label">{r.label}</div>
          <div className="rb-track">
            <i style={{ width: `${Math.max(0.6, (r.value / top) * 100)}%`, background: color }} />
          </div>
          <div className="rb-val tnum">{format(r.value)}</div>
        </div>
      ))}
    </div>
  );
}

/** Paired bars comparing two groups on one shared axis (e.g. churn rate high vs low). */
export function PairBars({
  rows,
  aLabel,
  bLabel,
  aColor = '#eb5a72',
  bColor = '#338ced',
  format = (n: number) => pct(n),
}: {
  rows: { key: string; label: string; a: number; b: number; note?: string }[];
  aLabel: string;
  bLabel: string;
  aColor?: string;
  bColor?: string;
  format?: (n: number) => string;
}) {
  const top = Math.max(0.0001, ...rows.flatMap((r) => [r.a, r.b]));
  return (
    <div className="pairbars">
      <div className="pb-legend">
        <span>
          <i style={{ background: aColor }} />
          {aLabel}
        </span>
        <span>
          <i style={{ background: bColor }} />
          {bLabel}
        </span>
      </div>
      {rows.map((r) => (
        <div key={r.key} className="pb-row" title={r.note}>
          <div className="pb-label">{r.label}</div>
          <div className="pb-bars">
            <div className="pb-line">
              <div className="pb-track">
                <i style={{ width: `${(r.a / top) * 100}%`, background: aColor }} />
              </div>
              <span className="tnum">{format(r.a)}</span>
            </div>
            <div className="pb-line">
              <div className="pb-track">
                <i style={{ width: `${(r.b / top) * 100}%`, background: bColor }} />
              </div>
              <span className="tnum">{format(r.b)}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Vertical columns for a short ordered category list (single series, single hue). */
export function Columns({
  rows,
  color = '#eb5a72',
  format = (n: number) => pct(n),
  height = 150,
}: {
  rows: { key: string; label: string; value: number; sub?: string }[];
  color?: string;
  format?: (n: number) => string;
  height?: number;
}) {
  const [tip, setTip] = useState<Tip | null>(null);
  const top = Math.max(0.0001, ...rows.map((r) => r.value));
  return (
    <div className="columns" style={{ height: height + 44 }}>
      {rows.map((r) => (
        <div
          key={r.key}
          className="colm"
          tabIndex={0}
          aria-label={`${r.label}: ${format(r.value)}${r.sub ? `, ${r.sub}` : ''}`}
          onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, label: r.label, value: `${format(r.value)}${r.sub ? ` · ${r.sub}` : ''}` })}
          onMouseLeave={() => setTip(null)}
        >
          <span className="colm-val tnum">{format(r.value)}</span>
          <div className="colm-slot" style={{ height }}>
            <i style={{ height: `${Math.max(1.5, (r.value / top) * 100)}%`, background: color }} />
          </div>
          <span className="colm-label">{r.label}</span>
        </div>
      ))}
      <VizTip tip={tip} />
    </div>
  );
}
