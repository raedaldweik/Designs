import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

/*
 * Bar3D: the reports' signature isometric bar (front, side and top faces, sheen,
 * shadow, staggered pop-in), ported from Nabd and re-keyed to lapis. Bars named in
 * `highlight` take the gold ramp; `referenceY` draws a dashed line with its label.
 * The chart is always laid out left to right, like every chart in FUSION.
 */
export const RAMPS = {
  lapis: ['#c3d7f3', '#7aa3db', '#2a5aa3', '#12305f'],
  gold: ['#ffe1a8', '#ebbf6a', '#b8862e', '#7a571a'],
};

export function fmt3d(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (a >= 1e4) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  if (a > 0 && a < 10 && v !== Math.round(v)) return v.toFixed(1);
  return Math.round(v).toLocaleString('en-US');
}

function niceCeil(v) {
  if (v <= 0) return 1;
  const exp = Math.floor(Math.log10(v));
  const f = v / 10 ** exp;
  const nf = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find((x) => f <= x);
  return nf * 10 ** exp;
}

const truncate = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function Gradients({ uid, name, s }) {
  return (
    <>
      <linearGradient id={`b3f-${name}-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={s[0]} /><stop offset="55%" stopColor={s[1]} /><stop offset="100%" stopColor={s[2]} />
      </linearGradient>
      <linearGradient id={`b3s-${name}-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={s[1]} /><stop offset="60%" stopColor={s[2]} /><stop offset="100%" stopColor={s[3]} />
      </linearGradient>
      <radialGradient id={`b3t-${name}-${uid}`} cx="35%" cy="30%" r="80%">
        <stop offset="0%" stopColor={s[0]} /><stop offset="55%" stopColor={s[1]} /><stop offset="100%" stopColor={s[2]} />
      </radialGradient>
    </>
  );
}

export function Bar3D({ data, seriesLabel = '', highlight = [], referenceY = null, referenceLabel = '', maxBars = 24, height = 250, label }) {
  const uid = useId().replace(/[:]/g, '');
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(640);
  const [tip, setTip] = useState(null);

  // Laid out in real pixels, so the labels stay legible at any card width.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const measure = () => setWidth(Math.max(260, Math.round(el.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const items = useMemo(
    () => (data || []).filter((d) => d && d.value != null && Number.isFinite(d.value)).slice(0, maxBars),
    [data, maxBars],
  );
  if (!items.length) return null;
  const hot = new Set((highlight || []).map(String));

  const VB = { w: width, h: height };
  const padL = 42, padR = 16, padT = 30, padB = 34;
  const chartW = VB.w - padL - padR;
  const chartH = VB.h - padT - padB;
  const n = items.length;
  const BAR_W = Math.max(8, Math.min(58, (chartW * 0.6) / n));
  const CAT_GAP = (chartW - n * BAR_W) / (n + 1);
  const pitch = BAR_W + CAT_GAP;
  const ISO_X = Math.max(3, BAR_W * 0.16);
  const ISO_Y = Math.max(4, BAR_W * 0.2);
  const maxV = niceCeil(Math.max(...items.map((d) => d.value), referenceY ?? 0, 0) || 1);
  const baseY = padT + chartH;
  const gridSteps = 4;
  const refY = referenceY != null ? baseY - (referenceY / maxV) * chartH : null;
  // When bars get close, label every k-th category and only the bars that matter.
  const longest = Math.max(...items.map((d) => String(d.label).length));
  const every = Math.max(1, Math.ceil((Math.min(longest, 10) * 6.4 + 8) / pitch));
  const peak = Math.max(...items.map((d) => d.value));
  const showValue = (d) => pitch >= 34 || hot.has(String(d.label)) || (!hot.size && d.value === peak);

  const showTip = (clientX, d) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    setTip({ x: Math.max(4, Math.min(clientX - rect.left + 14, rect.width - 170)), label: d.label, value: d.value, gold: hot.has(String(d.label)) });
  };

  return (
    <div ref={wrapRef} dir="ltr" style={{ position: 'relative', width: '100%' }}>
      <svg viewBox={`0 0 ${VB.w} ${VB.h}`} width={VB.w} height={VB.h} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={label}>
        <defs>
          <radialGradient id={`b3sh-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000" stopOpacity="0.65" /><stop offset="60%" stopColor="#000" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#000" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`b3sheen-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.7" /><stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <Gradients uid={uid} name="lapis" s={RAMPS.lapis} />
          <Gradients uid={uid} name="gold" s={RAMPS.gold} />
        </defs>

        {Array.from({ length: gridSteps + 1 }, (_, i) => {
          const y = padT + chartH - (chartH * i) / gridSteps;
          return (
            <g key={i}>
              <line x1={padL} x2={padL + chartW} y1={y} y2={y} className="v3d-grid-line" />
              <text x={padL - 7} y={y + 3.5} textAnchor="end" className="v3d-y-label">{fmt3d((maxV * i) / gridSteps)}</text>
            </g>
          );
        })}

        {refY != null && <line x1={padL} x2={padL + chartW} y1={refY} y2={refY} className="v3d-ref-line" pointerEvents="none" />}

        {items.map((d, ci) => {
          const name = hot.has(String(d.label)) ? 'gold' : 'lapis';
          const s = RAMPS[name];
          const barX = padL + CAT_GAP + ci * pitch;
          const barH = Math.max(0, (d.value / maxV) * chartH);
          const barY = baseY - barH;
          return (
            <g key={ci}>
              <g className="v3d-stack-group v3d-bar-group" style={{ animationDelay: `${0.1 + ci * 0.05}s` }}
                tabIndex={0} role="img" aria-label={`${d.label}: ${d.value.toLocaleString('en-US')} ${seriesLabel}`}
                onMouseMove={(e) => showTip(e.clientX, d)} onMouseLeave={() => setTip(null)}
                onFocus={(e) => { const r = e.currentTarget.getBoundingClientRect(); showTip(r.left + r.width / 2, d); }} onBlur={() => setTip(null)}>
                <ellipse cx={barX + BAR_W / 2 + ISO_X / 2} cy={baseY + ISO_Y * 0.5 + 1} rx={BAR_W * 0.62} ry={ISO_Y * 0.6} fill={`url(#b3sh-${uid})`} opacity="0.45" />
                <polygon fill={`url(#b3s-${name}-${uid})`} stroke={s[3]} strokeWidth="0.3" strokeOpacity="0.45"
                  points={`${barX + BAR_W},${baseY} ${barX + BAR_W + ISO_X},${baseY - ISO_Y} ${barX + BAR_W + ISO_X},${barY - ISO_Y} ${barX + BAR_W},${barY}`} />
                <rect x={barX} y={barY} width={BAR_W} height={barH} fill={`url(#b3f-${name}-${uid})`} stroke={s[2]} strokeWidth="0.3" strokeOpacity="0.4" />
                <rect x={barX} y={barY} width={Math.max(1.5, BAR_W * 0.05)} height={barH} fill={`url(#b3sheen-${uid})`} opacity="0.6" />
                <polygon fill={`url(#b3t-${name}-${uid})`} stroke={s[2]} strokeWidth="0.3" strokeOpacity="0.45"
                  points={`${barX},${barY} ${barX + BAR_W},${barY} ${barX + BAR_W + ISO_X},${barY - ISO_Y} ${barX + ISO_X},${barY - ISO_Y}`} />
                {showValue(d) && (
                  <text x={barX + BAR_W / 2 + ISO_X / 2} y={barY - ISO_Y - 5} textAnchor="middle" className="v3d-bar-total">{fmt3d(d.value)}</text>
                )}
                <rect className="v3d-hit" x={barX - CAT_GAP / 2} y={padT} width={pitch} height={chartH + ISO_Y + 4} />
              </g>
              {ci % every === 0 && (
                <text x={barX + BAR_W / 2 + ISO_X / 2} y={baseY + 20} textAnchor="middle" className="v3d-axis-label">
                  {truncate(String(d.label), 10)}
                </text>
              )}
            </g>
          );
        })}

      </svg>

      {refY != null && (
        <div className="v3d-legend" dir="auto">
          <svg width="26" height="6" aria-hidden="true"><line x1="0" x2="26" y1="3" y2="3" className="v3d-ref-line" /></svg>
          <span>{referenceLabel || fmt3d(referenceY)}</span>
        </div>
      )}

      {tip && (
        <div className="v3d-tooltip" style={{ left: tip.x, top: 6 }}>
          <div className="v3d-tooltip-title">{tip.label}</div>
          <div className="v3d-tooltip-row">
            <span className="v3d-tooltip-dot" style={{ background: tip.gold ? RAMPS.gold[2] : RAMPS.lapis[2] }} />
            <span>{seriesLabel}</span>
            <span className="v3d-tooltip-val">{tip.value.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
          </div>
        </div>
      )}
    </div>
  );
}
