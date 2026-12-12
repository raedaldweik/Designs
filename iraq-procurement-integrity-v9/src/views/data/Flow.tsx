import { useEffect, useMemo, useRef } from 'react';
import { ChevronRight, TriangleAlert } from 'lucide-react';
import { useSize } from '../../components/ui';
import { SOURCES } from '../../data/spend';
import { OUT_IDS, OUTPUTS, SOURCE_META, SOURCE_SHORT, SOURCE_STEPS, SOURCE_WEIGHT, STEP_IDS, STEP_LABEL, KEY_IDS, KEY_SHORT, LOAD, type OutId, type StepId } from '../../data/foundation';
import { EXPOSURE, WASIT } from '../../data/story';
import { tr } from '../../lib/i18n';
import { fmtInt } from '../../lib/format';
import { OUT_ICON, SRC_ICON, STEP_ICON, WASIT_OUTS, WASIT_SOURCE, type Lit, type NodeKey } from './flowModel';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const f = (v: number) => v.toFixed(1);

/** The flow laid out from the start edge (left in English, right in Arabic); the drawing is mirrored for Arabic. */
type Geo = {
  W: number; H: number; hh: number; tall: boolean;
  srcX0: number; srcW: number; srcH: number; laneY: number[];
  st: number[]; pw: number; z1: number;
  jX0: number; jW: number; jY0: number; jY1: number; jIn: number[]; jOut: number[];
  outX0: number; outW: number; outH: number; outY: number[];
};
function layout(W: number, H: number): Geo {
  const pad = 14;
  const tall = H >= 420;
  const hh = tall ? 60 : 42;
  const top = hh + 6;
  const bot = H - 6;
  const span = bot - top;
  const srcW = clamp(W * 0.2, 170, 258);
  const outW = clamp(W * 0.2, 170, 250);
  const fan = clamp(W * 0.06, 44, 104);
  const jW = clamp(W * 0.12, 104, 164);
  const conv = clamp(W * 0.045, 30, 80);
  const gapS = clamp(W * 0.018, 12, 28);
  const srcX0 = pad;
  const outX0 = W - pad - outW;
  const jX0 = outX0 - fan - jW;
  const z0 = srcX0 + srcW + gapS;
  const z1 = jX0 - conv;
  const cell = (z1 - z0) / 4;
  const slot = span / SOURCES.length;
  const oslot = span / OUT_IDS.length;
  // the record is a capsule in the middle; on a tall screen the lines draw into it like a funnel
  const jH = Math.min(span * 0.9, 400);
  const jY0 = top + (span - jH) / 2;
  const jY1 = jY0 + jH;
  return {
    W, H, hh, tall,
    srcX0, srcW, srcH: Math.min(slot - 4, 50), laneY: range(SOURCES.length).map((i) => top + slot * (i + 0.5)),
    st: range(4).map((k) => z0 + cell * (k + 0.5)), pw: Math.min(104, cell - 8), z1,
    jX0, jW, jY0, jY1,
    jIn: range(SOURCES.length).map((i) => jY0 + 20 + ((jY1 - jY0 - 40) * i) / (SOURCES.length - 1)),
    jOut: range(OUT_IDS.length).map((k) => jY0 + 28 + ((jY1 - jY0 - 56) * k) / (OUT_IDS.length - 1)),
    outX0, outW, outH: Math.min(oslot - 8, 62), outY: range(OUT_IDS.length).map((k) => top + oslot * (k + 0.5)),
  };
}

const lanePath = (g: Geo, i: number) => {
  const mx = (g.z1 + g.jX0) / 2;
  const y = g.laneY[i];
  return `M${f(g.srcX0 + g.srcW)},${f(y)} H${f(g.z1)} C${f(mx)},${f(y)} ${f(mx)},${f(g.jIn[i])} ${f(g.jX0)},${f(g.jIn[i])}`;
};
const fanPath = (g: Geo, k: number) => {
  const x1 = g.jX0 + g.jW;
  const mx = (x1 + g.outX0) / 2;
  return `M${f(x1)},${f(g.jOut[k])} C${f(mx)},${f(g.jOut[k])} ${f(mx)},${f(g.outY[k])} ${f(g.outX0)},${f(g.outY[k])}`;
};
/** rough length, to keep the records moving at one speed */
const laneLen = (g: Geo, i: number) => g.z1 - g.srcX0 - g.srcW + Math.hypot(g.jX0 - g.z1, g.jIn[i] - g.laneY[i]);
const fanLen = (g: Geo, k: number) => Math.hypot(g.outX0 - g.jX0 - g.jW, g.outY[k] - g.jOut[k]);
const SPEED = 92; // px a second

export type FlowProps = {
  sel: NodeKey | null;
  tracing: boolean;
  lit: Lit;
  paused: boolean;
  /** the step of the Wasit path being pointed at in the inspector, 1 to 7 */
  pathHot: number | null;
  onHover: (k: NodeKey | null) => void;
  onPick: (k: NodeKey) => void;
};

/**
 * Ten sources, each on its own line through the steps it passes, joined into one record and carried on to the
 * pages that use it. Records travel the lines as gold particles. Pointing at a node lights its paths.
 */
export function Flow({ sel, tracing, lit, paused, pathHot, onHover, onPick }: FlowProps) {
  const [box, size] = useSize<HTMLDivElement>();
  const svg = useRef<SVGSVGElement>(null);
  const g = useMemo(() => (size.w > 200 && size.h > 160 ? layout(size.w, size.h) : null), [size.w, size.h]);

  useEffect(() => {
    const s = svg.current;
    if (!s) return;
    if (paused) s.pauseAnimations();
    else s.unpauseAnimations();
  }, [paused, g, tracing]);

  const laneOn = (id: string) => (lit ? lit.lanes.has(id) : true);
  const stepOn = (id: StepId) => (lit ? lit.steps.has(id) : true);
  const outOn = (id: OutId) => (lit ? lit.outs.has(id) : true);
  const dimCls = (on: boolean) => (lit ? (on ? 'is-lit' : 'is-dim') : '');
  const hov = (k: NodeKey) => ({
    onMouseEnter: () => onHover(k),
    onMouseLeave: () => onHover(null),
    onFocus: () => onHover(k),
    onBlur: () => onHover(null),
    onClick: () => onPick(k),
    'aria-pressed': sel === k,
  });
  const wi = SOURCES.findIndex((s) => s.id === WASIT_SOURCE);
  const badge = (n: number, x: number, y: number) => (
    <span key={`b${n}-${x}-${y}`} className={`df-badge num ${pathHot === n ? 'is-hot' : ''}`} style={{ insetInlineStart: x - 9, top: y - 9 }} aria-hidden="true">
      {n}
    </span>
  );

  return (
    <div ref={box} className={`df-flow ${lit ? 'has-lit' : ''} ${tracing ? 'is-tracing' : ''}`}>
      {g && (
        <>
          {/* the steps: a band each, named at the top */}
          {STEP_IDS.map((t, k) => {
            const I = STEP_ICON[t];
            const join = t === 'join';
            const x = join ? g.jX0 - 6 : g.st[k] - g.pw / 2;
            const w = join ? g.jW + 12 : g.pw;
            return (
              <button key={t} className={`df-pillar ${join ? 'is-join' : ''} ${dimCls(stepOn(t))} ${sel === `step.${t}` ? 'on' : ''}`} style={{ insetInlineStart: x, width: w, height: g.H }} {...hov(`step.${t}`)}>
                <span className="df-pillar-head" style={{ height: g.hh }}>
                  {g.tall && <I size={15} strokeWidth={1.9} aria-hidden="true" />}
                  <b>{STEP_LABEL[t]}</b>
                </span>
                {join && (
                  <span className="df-join" style={{ top: g.jY0, height: g.jY1 - g.jY0 }}>
                    <span className="df-join-h">{tr('One record per contract')}</span>
                    {KEY_IDS.map((key) => (
                      <span key={key} className="df-key">
                        {KEY_SHORT[key]}
                      </span>
                    ))}
                    {g.jY1 - g.jY0 > 250 && <span className="df-join-f num">{tr('{n} rows this morning', { n: fmtInt(LOAD.rows) })}</span>}
                  </span>
                )}
              </button>
            );
          })}
          {range(4).map((k) => (
            <ChevronRight key={k} className="df-chev flip" size={13} strokeWidth={2} aria-hidden="true" style={{ insetInlineStart: (k < 3 ? (g.st[k] + g.st[k + 1]) / 2 : (g.st[3] + g.jX0) / 2) - 6.5, top: g.hh / 2 - 6.5 }} />
          ))}
          <span className="df-cap" style={{ insetInlineStart: g.srcX0, width: g.srcW, height: g.hh }}>
            {tr('10 sources, each kept by its owner')}
          </span>
          <span className="df-cap" style={{ insetInlineStart: g.outX0, width: g.outW, height: g.hh }}>
            {tr('Where it is used')}
          </span>

          {/* the lines, the stations and the records travelling them */}
          <svg ref={svg} className="df-svg" width={g.W} height={g.H} viewBox={`0 0 ${g.W} ${g.H}`} aria-hidden="true">
            <defs>
              <radialGradient id="df-dot">
                <stop offset="0" stopColor="#fff7df" />
                <stop offset="0.35" stopColor="#ead7a4" />
                <stop offset="0.7" stopColor="rgb(201 164 92 / 0.55)" />
                <stop offset="1" stopColor="rgb(201 164 92 / 0)" />
              </radialGradient>
              <radialGradient id="df-mark">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset="0.3" stopColor="#f3e3b6" />
                <stop offset="0.6" stopColor="rgb(201 164 92 / 0.5)" />
                <stop offset="1" stopColor="rgb(201 164 92 / 0)" />
              </radialGradient>
            </defs>
            {SOURCES.map((s, i) => {
              const d = lanePath(g, i);
              const on = laneOn(s.id);
              return (
                <g key={s.id} className={`df-lane ${dimCls(on)} ${tracing && s.id === WASIT_SOURCE ? 'is-path' : ''}`}>
                  <path d={d} className="glow" />
                  <path d={d} className="ln" />
                </g>
              );
            })}
            {OUT_IDS.map((o, k) => {
              const d = fanPath(g, k);
              return (
                <g key={o} className={`df-lane is-fan ${dimCls(outOn(o))} ${tracing && WASIT_OUTS.includes(o) ? 'is-path' : ''}`}>
                  <path d={d} className="glow" />
                  <path d={d} className="ln" />
                </g>
              );
            })}
            {/* stations: where a step works on a source's records */}
            {SOURCES.map((s, i) =>
              (['ingest', 'quality', 'extract', 'match'] as StepId[]).map((t, k) => {
                if (!SOURCE_STEPS[s.id].includes(t)) return null;
                const warn = t === 'quality' && SOURCE_META[s.id].warn;
                const on = laneOn(s.id) && stepOn(t);
                const x = g.st[k];
                const y = g.laneY[i];
                return warn ? (
                  <path key={`${s.id}-${t}`} className={`df-st warn ${dimCls(on)}`} d={`M${f(x)},${f(y - 5.5)} L${f(x + 5.5)},${f(y + 4.5)} L${f(x - 5.5)},${f(y + 4.5)} Z`} />
                ) : (
                  <circle key={`${s.id}-${t}`} className={`df-st ${dimCls(on)}`} cx={x} cy={y} r={3.6} />
                );
              }),
            )}
            {/* records on the move */}
            <g className="df-recs">
              {SOURCES.map((s, i) => {
                const d = lanePath(g, i);
                const dur = laneLen(g, i) / SPEED;
                const n = SOURCE_WEIGHT[s.id];
                return (
                  <g key={s.id} className={dimCls(laneOn(s.id))}>
                    {range(n).map((j) => (
                      <circle key={j} r={4} fill="url(#df-dot)">
                        <animateMotion dur={`${dur.toFixed(2)}s`} begin={`-${((dur * j) / n + i * 0.61).toFixed(2)}s`} repeatCount="indefinite" path={d} />
                      </circle>
                    ))}
                  </g>
                );
              })}
              {OUT_IDS.map((o, k) => {
                const d = fanPath(g, k);
                const dur = Math.max(1.4, fanLen(g, k) / SPEED);
                return (
                  <g key={o} className={dimCls(outOn(o))}>
                    {range(2).map((j) => (
                      <circle key={j} r={4} fill="url(#df-dot)">
                        <animateMotion dur={`${dur.toFixed(2)}s`} begin={`-${((dur * j) / 2 + k * 0.43).toFixed(2)}s`} repeatCount="indefinite" path={d} />
                      </circle>
                    ))}
                  </g>
                );
              })}
            </g>
            {/* certificate 6, from the scan to three pages: one record that splits at the join */}
            {tracing &&
              WASIT_OUTS.map((o) => {
                const k = OUT_IDS.indexOf(o);
                const d = `${lanePath(g, wi)} L${f(g.jX0 + g.jW)},${f(g.jOut[k])} ${fanPath(g, k).replace(/^M[^C]+/, '')}`;
                const dur = (laneLen(g, wi) + g.jW + fanLen(g, k)) / (SPEED * 0.9);
                return (
                  <circle key={o} className="df-mark" r={6.5} fill="url(#df-mark)">
                    <animateMotion dur={`${dur.toFixed(2)}s`} begin="0s" repeatCount="indefinite" path={d} />
                  </circle>
                );
              })}
          </svg>

          {/* the sources */}
          {SOURCES.map((s, i) => {
            const I = SRC_ICON[s.kind];
            const m = SOURCE_META[s.id];
            const two = g.srcH >= 36;
            const wasit = tracing && s.id === WASIT_SOURCE;
            return (
              <button
                key={s.id}
                className={`df-node df-src ${dimCls(laneOn(s.id))} ${sel === `src.${s.id}` ? 'on' : ''} ${wasit ? 'is-path' : ''}`}
                style={{ insetInlineStart: g.srcX0, top: g.laneY[i] - g.srcH / 2, width: g.srcW, height: g.srcH }}
                {...hov(`src.${s.id}`)}
              >
                <span className="df-ic">
                  <I size={14} strokeWidth={1.9} aria-hidden="true" />
                  {m.warn && (
                    <span className="df-warn">
                      <TriangleAlert size={11} strokeWidth={2.4} aria-hidden="true" />
                      <span className="vh">{tr('1 warning')}</span>
                    </span>
                  )}
                </span>
                <span className="df-node-main">
                  <b>{SOURCE_SHORT[s.id]}</b>
                  {two && <small>{wasit ? tr('Certificate 6, filed 2 Dec 2026') : `${m.count} · ${s.refreshed}`}</small>}
                </span>
              </button>
            );
          })}

          {/* the pages */}
          {OUT_IDS.map((o, k) => {
            const I = OUT_ICON[o];
            const out = OUTPUTS[o];
            const two = g.outH >= 34;
            const wasit = tracing && WASIT_OUTS.includes(o);
            const note = wasit
              ? o === 'projects'
                ? tr('{s} running, {c} certified', { c: WASIT.unitsCertified, s: WASIT.unitsSeen })
                : o === 'ask'
                  ? tr('First of {n} projects', { n: EXPOSURE.projects })
                  : tr('{r}, simulated', { r: WASIT.request.id })
              : out.shows;
            return (
              <button
                key={o}
                className={`df-node df-out ${dimCls(outOn(o))} ${sel === `out.${o}` ? 'on' : ''} ${wasit ? 'is-path' : ''}`}
                style={{ insetInlineStart: g.outX0, top: g.outY[k] - g.outH / 2, width: g.outW, height: g.outH }}
                {...hov(`out.${o}`)}
              >
                <span className="df-ic" aria-hidden="true">
                  <I size={14} strokeWidth={1.9} />
                </span>
                <span className="df-node-main">
                  <b>{out.page}</b>
                  {two && <small>{note}</small>}
                </span>
              </button>
            );
          })}

          {/* the steps of certificate 6, numbered as the inspector lists them */}
          {tracing && (
            <>
              {badge(1, g.srcX0 + g.srcW, g.laneY[wi] - g.srcH / 2)}
              {range(4).map((k) => badge(k + 2, g.st[k], g.laneY[wi] - 13))}
              {badge(6, g.jX0 + g.jW / 2, g.jY0)}
              {WASIT_OUTS.map((o) => badge(7, g.outX0, g.outY[OUT_IDS.indexOf(o)] - g.outH / 2))}
            </>
          )}
        </>
      )}
    </div>
  );
}
