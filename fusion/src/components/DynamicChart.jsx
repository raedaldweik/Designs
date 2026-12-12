import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { AX } from '../data/assistant';
import { Bar3D } from './Chart3D';
import MapCard from './MapCard';

/*
 * DynamicChart renders a chart spec from the assistant (its render_chart and
 * render_map tools, or a direct tool run).
 *
 * spec: { type: bar|line|area|map, title, subtitle, data:[{...}], xKey,
 *         yKeys:[{key,label,color}], stacked, highlight:[x values],
 *         referenceY, referenceLabel, footnote }
 */

// Categorical order for a second and later series; the first is always lapis.
export const PALETTE = ['#2a5aa3', '#b8862e', '#0f5f66', '#6d4fa8', '#8a6a4e', '#7a2a66'];

const AXIS_TICK = { fontSize: 10, fill: '#64748b' };
const GRID = 'rgba(15,23,42,0.07)';

function GlassTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <div className="tip-label">{label}</div>
      {payload.filter((p) => p.value != null).map((p, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: p.color || p.fill }} />
          <span style={{ color: 'var(--text-md)' }}>{p.name}</span>
          <span className="tip-val ms-auto ps-2 num">
            {typeof p.value === 'number' ? p.value.toLocaleString('en-US', { maximumFractionDigits: 2 }) : p.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function DynamicChart({ spec, height = 230 }) {
  const { t } = useApp();
  if (spec?.type === 'map') return <MapCard spec={spec} />;
  if (!spec || !Array.isArray(spec.data) || spec.data.length === 0) return null;
  const type = String(spec.type || 'bar').toLowerCase();
  const yKeys = (spec.yKeys || []).filter((k) => k && k.key).map((k, i) => ({
    key: k.key, label: k.label || k.key, color: k.color || PALETTE[i % PALETTE.length],
  }));
  if (!yKeys.length || !spec.xKey) return null;
  const multi = yKeys.length > 1;
  const data = spec.data.slice(0, 60);
  const title = spec.title || t(AX.chart);

  const frame = (inner) => (
    <div className="chart-card animate-fade-up">
      <div className="chart-title">{title}</div>
      {spec.subtitle && <div className="chart-sub">{spec.subtitle}</div>}
      <div className="chart-frame" dir="ltr">{inner}</div>
      {spec.footnote && <div className="chart-note">{spec.footnote}</div>}
    </div>
  );

  // One series of bars (or a pie, which reads better as bars) → the signature 3D bar.
  if ((type === 'bar' && !multi && !spec.stacked) || type === 'pie') {
    const k = yKeys[0];
    const rows = data.map((r) => ({ label: String(r[spec.xKey] ?? ''), value: Number(r[k.key]) })).filter((r) => Number.isFinite(r.value));
    return frame(
      <Bar3D data={rows} seriesLabel={k.label} highlight={spec.highlight} label={title}
        referenceY={typeof spec.referenceY === 'number' ? spec.referenceY : null} referenceLabel={spec.referenceLabel} height={height + 20} />,
    );
  }

  const rotate = data.length > 7 || data.some((d) => String(d[spec.xKey] ?? '').length > 8);
  const xAxis = (
    <XAxis dataKey={spec.xKey} tick={{ ...AXIS_TICK, ...(rotate ? { angle: -32, textAnchor: 'end' } : {}) }}
      height={rotate ? 58 : 24} interval={data.length > 24 ? Math.floor(data.length / 12) : 0}
      tickLine={false} axisLine={{ stroke: 'rgba(15,23,42,0.15)' }} />
  );
  const yAxis = (
    <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={44}
      domain={type === 'line' || type === 'area' ? ['auto', 'auto'] : [0, 'auto']} />
  );
  const grid = <CartesianGrid stroke={GRID} vertical={false} />;
  const tip = <Tooltip content={<GlassTooltip />} cursor={{ fill: 'rgba(31,75,143,0.05)' }} />;
  const legend = multi ? <Legend wrapperStyle={{ fontSize: 10.5 }} iconSize={9} /> : null;
  const refLine = typeof spec.referenceY === 'number' ? (
    <ReferenceLine y={spec.referenceY} stroke="#94a3b8" strokeDasharray="4 3"
      label={{ value: spec.referenceLabel || '', fontSize: 9.5, fill: '#64748b', position: 'insideTopRight' }} />
  ) : null;

  let chart;
  if (type === 'line' || type === 'area') {
    const Wrap = type === 'area' ? AreaChart : LineChart;
    chart = (
      <Wrap data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
        {grid}{xAxis}{yAxis}{tip}{legend}{refLine}
        {yKeys.map((k) => (type === 'area' ? (
          <Area key={k.key} dataKey={k.key} name={k.label} stroke={k.color} fill={k.color} fillOpacity={0.14} strokeWidth={2}
            dot={false} stackId={spec.stacked ? 'stack' : undefined} connectNulls={false} />
        ) : (
          <Line key={k.key} dataKey={k.key} name={k.label} stroke={k.color} strokeWidth={2}
            dot={data.length <= 16 ? { r: 2.6, strokeWidth: 0, fill: k.color } : false} activeDot={{ r: 4 }} connectNulls={false} />
        )))}
      </Wrap>
    );
  } else {
    chart = (
      <BarChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }} barCategoryGap="28%">
        {grid}{xAxis}{yAxis}{tip}{legend}{refLine}
        {yKeys.map((k) => (
          <Bar key={k.key} dataKey={k.key} name={k.label} fill={k.color} stackId={spec.stacked ? 'stack' : undefined}
            radius={spec.stacked ? [0, 0, 0, 0] : [4, 4, 0, 0]} maxBarSize={38} />
        ))}
      </BarChart>
    );
  }
  return frame(<ResponsiveContainer width="100%" height={height}>{chart}</ResponsiveContainer>);
}
