import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../../context/AppContext';
import { STUDIO_TEXT as TX } from '../../data/studio';
import { Segmented, SimBadge } from '../ui';

// One hue. Emphasis is a darker step of the same lapis, and the emphasised bars
// also carry a direct value label, so emphasis never rests on colour alone.
const BAR = '#6a89ba';
const BAR_HL = '#1f4b8f';
const FONT = "'Manrope Variable', 'Tajawal', sans-serif";
const fmt = (v) => v.toLocaleString('en-US');

/** Round axis ticks: four or five even steps that clear the tallest value. */
function niceTicks(max) {
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 3, 5, 10].map((m) => m * pow).find((v) => v >= raw);
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

function Tip({ active, payload, unit, sim }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="chart-tip">
      <div className="tip-label num">{row.label}</div>
      <div><span className="tip-val num">{fmt(row.v)}</span> {unit} <span style={{ color: 'var(--text-faint)' }}>· {sim}</span></div>
    </div>
  );
}

/** The measured series for the investigation: Earth Engine / FIRMS numbers, never model estimates. */
export default function QuantView({ c }) {
  const { t, dir } = useApp();
  const [mode, setMode] = useState('chart');
  const ch = c.chart;
  const data = ch.rows.map((r) => ({ ...r, label: typeof r.x === 'string' ? r.x : t(r.x) }));
  const anyHl = data.some((d) => d.hl);
  const max = Math.max(...data.map((d) => d.v), ch.ref?.v ?? 0);
  const unit = t(ch.unit);
  const ticks = niceTicks(max);

  return (
    <div className="view-fill">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-15 font-extrabold text-ink leading-snug">{t(ch.title)}</h3>
          <p className="text-12 text-ink-dim mt-0.5">{t(ch.sub)}</p>
        </div>
        <div className="flex items-center gap-2">
          <SimBadge small values />
          <Segmented
            options={[{ id: 'chart', label: t(TX.showChart) }, { id: 'table', label: t(TX.showTable) }]}
            value={mode} onChange={setMode} label={t(TX.viewLabel)}
          />
        </div>
      </div>

      {mode === 'chart' ? (
        <div dir="ltr" className="chart-box view-main rounded-xl bg-white/70 border border-black/[0.06]">
          <div>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 18, right: 16, bottom: 4, left: 0 }} barCategoryGap="22%">
              <CartesianGrid vertical={false} stroke="rgba(15,23,42,0.08)" />
              <XAxis
                dataKey="label" tickLine={false} axisLine={{ stroke: 'rgba(15,23,42,0.22)' }}
                tick={{ fontSize: 12, fill: '#475569', fontFamily: FONT, fontWeight: 600 }} interval={0}
              />
              <YAxis
                width={48} tickLine={false} axisLine={false} domain={[0, ticks[ticks.length - 1]]} ticks={ticks}
                tick={{ fontSize: 11.5, fill: '#6b778a', fontFamily: FONT }} tickFormatter={fmt}
              />
              <Tooltip content={<Tip unit={unit} sim={t({ ar: 'محاكاة', en: 'simulated' })} />} cursor={{ fill: 'rgba(31,75,143,0.07)' }} />
              {ch.ref && (
                <ReferenceLine
                  y={ch.ref.v} stroke="#7a5618" strokeDasharray="6 4" strokeWidth={1.5}
                  label={{ value: t(ch.ref.label), position: 'insideTopRight', fill: '#7a5618', fontSize: 12, fontWeight: 800, fontFamily: FONT }}
                />
              )}
              <Bar dataKey="v" radius={[4, 4, 0, 0]} maxBarSize={52} isAnimationActive={false}>
                {data.map((d, i) => <Cell key={i} fill={d.hl || !anyHl ? BAR_HL : BAR} fillOpacity={!anyHl ? 0.72 : 1} />)}
                <LabelList
                  dataKey="v" position="top"
                  content={({ x, y, width, value, index }) =>
                    data[index].hl ? (
                      <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={12.5} fontWeight={800} fill="#0a1628" fontFamily={FONT}>
                        {fmt(value)}
                      </text>
                    ) : null
                  }
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="view-main rounded-xl bg-white/70 border border-black/[0.06] px-3 py-2 overflow-auto">
          <table className="data-table">
            <thead>
              <tr><th>{t(ch.xLabel)}</th><th>{t(ch.yLabel)}</th></tr>
            </thead>
            <tbody>
              {data.map((d, i) => (
                <tr key={i} className={d.hl ? 'hl' : ''}>
                  <td className="num">{d.label}</td>
                  <td className="num" dir="ltr" style={{ textAlign: dir === 'rtl' ? 'right' : 'left' }}>{fmt(d.v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {ch.tiles.map((tile, i) => (
          <div key={i} className="q-tile">
            <div className="v num">{tile.v}</div>
            <div className="t">{t(tile.t)}</div>
            <div className="s">{t(tile.s)}</div>
          </div>
        ))}
      </div>
      <p className="canvas-note">{t(ch.note)}</p>
    </div>
  );
}
