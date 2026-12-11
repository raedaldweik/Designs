import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { Columns2, Pause, Play, ScanSearch } from 'lucide-react';
import { useSize } from '../../components/ui';
import { SCENE_DATES, type Track } from '../../data/projects';
import type { Project } from '../../data/spend';
import { fmtPct } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { paintBase, paintMonth, sceneOf, viewOf, type Mark } from './scene';

/** a quantity as the page writes it: kilometres to one decimal, everything else whole */
export const qty = (p: Project, v: number) => (p.kind === 'road' ? v.toFixed(1).replace(/\.0$/, '') : String(Math.round(v)));

/* the ground textures take a moment to make, so each is made once per project for the whole session */
const GROUND = new Map<string, HTMLCanvasElement>();

/**
 * The imagery of one site: the monthly scenes drawn from the project's layout, a month slider, the outlines of what
 * the model counted, and a swipe between the first scene and the one chosen.
 */
export function Imagery({ p, t, month, onMonth }: { p: Project; t: Track; month: number; onMonth: (i: number) => void }) {
  const [box, { w, h }] = useSize<HTMLDivElement>();
  const after = useRef<HTMLCanvasElement>(null);
  const before = useRef<HTMLCanvasElement>(null);
  const [marks, setMarks] = useState(true);
  const [compare, setCompare] = useState(false);
  const [cut, setCut] = useState(50);
  const [playing, setPlaying] = useState(false);
  const last = SCENE_DATES.length - 1;

  const scene = useMemo(() => sceneOf(p, t), [p, t]);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const base = useMemo(() => {
    if (w < 40 || h < 40) return null;
    let g = GROUND.get(p.id);
    if (!g) {
      g = scene.ground();
      GROUND.set(p.id, g);
    }
    return paintBase(scene, g, w, h, dpr);
  }, [scene, p.id, w, h, dpr]);

  useEffect(() => {
    if (!base) return;
    for (const [ref, i] of [[after, month], [before, 0]] as const) {
      const c = ref.current;
      if (!c) continue;
      c.width = base.width;
      c.height = base.height;
      paintMonth(c, base, scene, i, w, h, dpr);
    }
  }, [base, scene, month, compare, w, h, dpr]);

  // play through the six scenes, once
  useEffect(() => {
    if (!playing) return;
    if (month >= last) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => onMonth(month + 1), 900);
    return () => clearTimeout(id);
  }, [playing, month, last, onMonth]);
  const play = () => {
    if (playing) return setPlaying(false);
    if (month >= last) onMonth(0);
    setPlaying(true);
  };

  // the swipe follows the pointer while it is held down
  const drag = useRef(false);
  const cutAt = (e: RPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setCut(Math.max(2, Math.min(98, ((e.clientX - r.left) / r.width) * 100)));
  };
  const cutKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 20 : 5;
    const to = e.key === 'ArrowLeft' ? cut - step : e.key === 'ArrowRight' ? cut + step : e.key === 'Home' ? 2 : e.key === 'End' ? 98 : null;
    if (to === null) return;
    e.preventDefault();
    setCut(Math.max(2, Math.min(98, to)));
  };

  const v = w > 0 && h > 0 ? viewOf(w, h) : null;
  const ms: Mark[] = useMemo(() => scene.marks(month), [scene, month]);
  const seen = t.seen[month];
  const cert = t.certUnits[month];
  const finalCert = t.certUnits[last];
  // a count beside its certificate where the certificates claim more than is seen; beside the contract otherwise
  const ahead = finalCert > t.seen[last] + (p.kind === 'road' ? 0.5 : 0);
  const date = SCENE_DATES[month];
  const unchanged = p.lastChange && month > 0 && t.built[month] === t.built[month - 1];

  return (
    <section className="panel raised pj-img" data-tour="project-imagery" aria-label={tr('Imagery of the site')}>
      <header className="ph">
        <h2>
          {tr('Imagery of the site')}
          <span className="sub">{tr('Scene of {d}', { d: date.long })}</span>
        </h2>
        <span className="sp" />
        <button className={`btn sm pj-toggle ${marks ? 'on' : ''}`} aria-pressed={marks} onClick={() => setMarks((m) => !m)}>
          <ScanSearch size={14} />
          {tr('Detections')}
        </button>
        <button
          className={`btn sm pj-toggle ${compare ? 'on' : ''}`}
          aria-pressed={compare}
          onClick={() => {
            setCompare((c) => !c);
            setCut(50);
            if (!compare && month === 0) onMonth(last);
          }}
        >
          <Columns2 size={14} />
          {tr('Compare with June')}
        </button>
      </header>

      <div
        className={`pj-scene ${compare ? 'is-compare' : ''}`}
        ref={box}
        onPointerDown={
          compare
            ? (e) => {
                drag.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                cutAt(e);
              }
            : undefined
        }
        onPointerMove={compare ? (e) => drag.current && cutAt(e) : undefined}
        onPointerUp={() => (drag.current = false)}
      >
        <canvas ref={after} role="img" aria-label={tr('Illustrative scene of the site on {d}: {n} {u} seen', { d: date.long, n: qty(p, seen), u: p.measure.unit })} style={{ width: w, height: h }} />
        {compare && <canvas ref={before} className="pj-before" aria-hidden="true" style={{ width: w, height: h, clipPath: `inset(0 ${100 - cut}% 0 0)` }} />}

        {marks && v && (
          <svg className="pj-marks" viewBox={v.box.join(' ')} preserveAspectRatio="none" aria-hidden="true" style={compare ? { clipPath: `inset(0 0 0 ${cut}%)` } : undefined}>
            {ms.map((m, k) =>
              m.circle ? (
                <circle key={k} className={m.state} cx={m.circle[0]} cy={m.circle[1]} r={m.circle[2]} vectorEffect="non-scaling-stroke" />
              ) : m.rect ? (
                <rect key={k} className={m.state} x={m.rect[0]} y={m.rect[1]} width={m.rect[2]} height={m.rect[3]} vectorEffect="non-scaling-stroke" />
              ) : m.poly ? (
                <polygon key={k} className={m.state} points={m.poly.map((q) => q.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />
              ) : null,
            )}
          </svg>
        )}

        {/* what the model counted in this scene */}
        <div className="pj-plate pj-count" aria-live="polite">
          <span className="pj-plate-k">{tr('Counted in this scene')}</span>
          <span className="pj-count-row">
            <b className="num">{qty(p, seen)}</b>
            <span>{ahead ? tr('of {n} certified', { n: qty(p, cert) }) : tr('of {n} in the contract', { n: qty(p, p.measure.of) })}</span>
          </span>
          <span className="pj-plate-s">
            {p.measure.unit}
            {ahead && <> · {tr('{n} in the contract', { n: qty(p, p.measure.of) })}</>}
          </span>
          {unchanged && <span className="pj-plate-warn">{tr('No change since {d}', { d: p.lastChange! })}</span>}
        </div>

        {marks && (
          <div className="pj-plate pj-key" aria-hidden={compare}>
            <span>
              <i className="seen" />
              {tr('Counted by the model')}
            </span>
            {ahead && (
              <span>
                <i className="cert" />
                {tr('Certified, not seen')}
              </span>
            )}
            <span>
              <i className="plan" />
              {tr('In the contract')}
            </span>
          </div>
        )}

        <div className="pj-plate pj-caption">
          <b>{tr('Illustrative imagery')}</b>
          <span>
            {tr('10 m resolution')} · {date.long}
          </span>
        </div>

        {compare && (
          <>
            <span className="pj-side pj-side-a">{SCENE_DATES[0].long}</span>
            <span className="pj-side pj-side-b">{date.long}</span>
            <div className="pj-cut" style={{ left: `${cut}%` }}>
              <div
                className="pj-cut-knob"
                role="slider"
                tabIndex={0}
                aria-label={tr('Comparison divider')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(cut)}
                aria-valuetext={tr('{a} on the left, {b} on the right', { a: SCENE_DATES[0].long, b: date.long })}
                onKeyDown={cutKeys}
              >
                <span aria-hidden="true">‹ ›</span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* the six scenes: time runs left to right in both languages, as on the charts */}
      <div className="pj-months" dir="ltr">
        <button className="pj-play" onClick={play} aria-label={playing ? tr('Pause') : tr('Play the six scenes')} title={playing ? tr('Pause') : tr('Play the six scenes')}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <div className="pj-track">
          <input
            type="range"
            min={0}
            max={last}
            step={1}
            value={month}
            onChange={(e) => {
              setPlaying(false);
              onMonth(Number(e.target.value));
            }}
            aria-label={tr('Scene date')}
            aria-valuetext={`${date.long}: ${tr('{p} built', { p: fmtPct(t.built[month]) })}`}
            style={{ '--at': `${(month / last) * 100}%` } as CSSProperties}
          />
          <div className="pj-ticks" aria-hidden="true">
            {SCENE_DATES.map((d, i) => (
              <span key={i} className={i === month ? 'on' : ''} style={{ left: `${(i / last) * 100}%` }} onClick={() => onMonth(i)} dir={AR ? 'rtl' : 'ltr'}>
                <b>{d.short}</b>
                <small className="num">{tr('{p} built', { p: fmtPct(t.built[i]) })}</small>
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
