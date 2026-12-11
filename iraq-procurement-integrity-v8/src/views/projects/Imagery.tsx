import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { ChevronDown, Columns2, FileCheck2, Info, Pause, Play, ScanSearch } from 'lucide-react';
import { useSize } from '../../components/ui';
import { CAVEAT, CERT6, SCENE_DATES, type Track } from '../../data/projects';
import type { Project } from '../../data/spend';
import { WASIT } from '../../data/story';
import { AR, tr } from '../../lib/i18n';
import { qty } from './fmt';
import { paintBase, paintMonth, sceneOf, viewOf, type Mark, type Scene } from './scene';

/* the ground textures take a moment to make, so each is made once per project for the whole session */
const GROUND = new Map<string, HTMLCanvasElement>();
const groundOf = (id: string, scene: Scene) => {
  let g = GROUND.get(id);
  if (!g) {
    g = scene.ground();
    GROUND.set(id, g);
  }
  return g;
};
/** a counted object's place, so the same unit can be found in two scenes */
const where = (m: Mark) => JSON.stringify(m.circle ?? m.rect ?? m.poly);

/**
 * The imagery of one site: the monthly scenes drawn from the project's layout, the outlines of what the model counted,
 * a swipe between two scenes with the units new since the earlier one outlined in gold, and a strip of the six scenes
 * with, in Wasit, certificate 6 in its place between them.
 */
export function Imagery({
  p,
  t,
  month,
  before,
  onPick,
  onBefore,
  onAcross,
}: {
  p: Project;
  t: Track;
  /** the scene shown; the later one when comparing */
  month: number;
  /** the earlier scene of a comparison, or null for one scene */
  before: number | null;
  onPick: (i: number) => void;
  onBefore: (i: number | null) => void;
  /** compare the scenes either side of the certificate: Wasit only */
  onAcross?: () => void;
}) {
  const [box, { w, h }] = useSize<HTMLDivElement>();
  const [strip, { w: sw, h: sh }] = useSize<HTMLDivElement>();
  const after = useRef<HTMLCanvasElement>(null);
  const earlier = useRef<HTMLCanvasElement>(null);
  const thumbs = useRef<(HTMLCanvasElement | null)[]>([]);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const [marks, setMarks] = useState(true);
  const [cut, setCut] = useState(50);
  const [playing, setPlaying] = useState(false);
  const last = SCENE_DATES.length - 1;
  const compare = before !== null;
  const b0 = before ?? 0;
  const wasit = p.id === WASIT.project;
  const certAfter = Math.ceil(CERT6.at);
  const across = compare && b0 === certAfter - 1 && month === certAfter;

  const scene = useMemo(() => sceneOf(p, t), [p, t]);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const base = useMemo(() => (w < 40 || h < 40 ? null : paintBase(scene, groundOf(p.id, scene), w, h, dpr)), [scene, p.id, w, h, dpr]);

  useEffect(() => {
    if (!base) return;
    const jobs: [HTMLCanvasElement | null, number][] = [[after.current, month]];
    if (compare) jobs.push([earlier.current, b0]);
    for (const [c, i] of jobs) {
      if (!c) continue;
      c.width = base.width;
      c.height = base.height;
      paintMonth(c, base, scene, i, w, h, dpr);
    }
  }, [base, scene, month, compare, b0, w, h, dpr]);

  // the strip's thumbnails: the six scenes at the size of their cells, drawn again when the strip changes size
  useEffect(() => {
    const first = thumbs.current[0];
    const tw = first?.clientWidth ?? 0;
    const th = first?.clientHeight ?? 0;
    if (tw < 8 || th < 8) return;
    const tb = paintBase(scene, groundOf(p.id, scene), tw, th, dpr);
    thumbs.current.forEach((c, i) => {
      if (!c) return;
      c.width = tb.width;
      c.height = tb.height;
      paintMonth(c, tb, scene, i, tw, th, dpr);
    });
  }, [scene, p.id, dpr, sw, sh]);

  // play through the scenes, once; when comparing, from the one after the earlier scene
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    if (!playing) return;
    if (month >= last) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => pick.current(month + 1), 900);
    return () => clearTimeout(id);
  }, [playing, month, last]);
  const play = () => {
    if (playing) return setPlaying(false);
    if (month >= last) onPick(compare ? Math.min(last, b0 + 1) : 0);
    setPlaying(true);
  };
  const choose = (i: number) => {
    setPlaying(false);
    onPick(i);
  };
  const startCompare = (b: number | null) => {
    setPlaying(false);
    setCut(50);
    onBefore(b);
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
  // the strip: arrow keys move through the scenes, which run left to right in both languages
  const stripKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = cells.current.findIndex((c) => c === document.activeElement);
    if (at < 0) return;
    const to = e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowRight' ? at + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
    if (to === null || to < 0 || to > last) return;
    e.preventDefault();
    choose(to);
    cells.current[to]?.focus();
  };

  const v = w > 0 && h > 0 ? viewOf(w, h) : null;
  const msAfter: Mark[] = useMemo(() => scene.marks(month), [scene, month]);
  const msBefore: Mark[] = useMemo(() => (compare ? scene.marks(b0) : []), [scene, compare, b0]);
  const had = useMemo(() => new Set(msBefore.filter((m) => m.state === 'seen').map(where)), [msBefore]);
  const seen = t.seen[month];
  const cert = t.certUnits[month];
  const finalCert = t.certUnits[last];
  // the certificates claim more than is seen: their count is shown beside the one in the scene
  const ahead = finalCert > t.seen[last] + (p.kind === 'road' ? 0.5 : 0);
  const date = SCENE_DATES[month];
  const unchanged = p.lastChange && month > 0 && t.built[month] === t.built[month - 1];
  const unit = p.kind === 'pivots' ? tr('{u} running', { u: p.measure.unit }) : p.measure.unit;
  const change = seen - t.seen[b0];
  const caveat = wasit ? WASIT.caveat : CAVEAT[p.kind];
  const resolution = p.kind === 'pivots' || p.kind === 'road' ? tr('10 m resolution') : tr('50 cm resolution');

  const draw = (ms: Mark[], cls: (m: Mark) => string | null) =>
    ms.map((m, k) => {
      const c = cls(m);
      if (!c) return null;
      return m.circle ? (
        <circle key={k} className={c} cx={m.circle[0]} cy={m.circle[1]} r={m.circle[2]} vectorEffect="non-scaling-stroke" />
      ) : m.rect ? (
        <rect key={k} className={c} x={m.rect[0]} y={m.rect[1]} width={m.rect[2]} height={m.rect[3]} vectorEffect="non-scaling-stroke" />
      ) : m.poly ? (
        <polygon key={k} className={c} points={m.poly.map((q) => q.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />
      ) : null;
    });

  return (
    <section className="panel raised pj-img" data-tour="project-imagery" aria-label={tr('Imagery of the site')}>
      <header className="ph">
        <h2>
          {tr('Imagery of the site')}
          <span className="sub">{compare ? tr('Scenes of {a} and {b}', { a: SCENE_DATES[b0].long, b: date.long }) : tr('Scene of {d}', { d: date.long })}</span>
        </h2>
        <span className="sp" />
        <button className={`btn sm pj-toggle ${marks ? 'on' : ''}`} aria-pressed={marks} onClick={() => setMarks((m) => !m)}>
          <ScanSearch size={14} />
          {tr('Detections')}
        </button>
        <button className={`btn sm pj-toggle ${compare ? 'on' : ''}`} aria-pressed={compare} onClick={() => startCompare(compare ? null : 0)}>
          <Columns2 size={14} />
          {compare && b0 > 0 ? tr('Compare with {d}', { d: SCENE_DATES[b0].short }) : tr('Compare with July')}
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
        {compare && <canvas ref={earlier} aria-hidden="true" style={{ width: w, height: h, clipPath: `inset(0 ${100 - cut}% 0 0)` }} />}

        {marks &&
          v &&
          (compare ? (
            <Fragment key={`${b0}-${month}`}>
              <svg className="pj-marks" viewBox={v.box.join(' ')} preserveAspectRatio="none" aria-hidden="true" style={{ clipPath: `inset(0 ${100 - cut}% 0 0)` }}>
                {/* on the earlier side, where the new units will be */}
                {draw(msAfter, (m) => (m.state !== 'seen' ? null : had.has(where(m)) ? 'kept' : 'to-come'))}
              </svg>
              <svg className="pj-marks" viewBox={v.box.join(' ')} preserveAspectRatio="none" aria-hidden="true" style={{ clipPath: `inset(0 0 0 ${cut}%)` }}>
                {draw(msAfter, (m) => (m.state === 'seen' ? (had.has(where(m)) ? 'kept' : 'new') : m.state))}
              </svg>
            </Fragment>
          ) : (
            <svg className="pj-marks" viewBox={v.box.join(' ')} preserveAspectRatio="none" aria-hidden="true">
              {draw(msAfter, (m) => m.state)}
            </svg>
          ))}

        {/* what the model counted in this scene, or what changed between the two */}
        {compare ? (
          <div className="pj-plate pj-count pj-change" aria-live="polite">
            <span className="pj-plate-k">{tr('Change since {d}', { d: SCENE_DATES[b0].short })}</span>
            <span className="pj-count-row">
              <b className="num" dir="ltr">
                {change > 0 ? `+${qty(p, change)}` : qty(p, change)}
              </b>
              <span>{unit}</span>
            </span>
            <span className="pj-plate-s">
              {tr('{n} on {d}', { n: qty(p, t.seen[b0]), d: SCENE_DATES[b0].short })} · {tr('{n} on {d}', { n: qty(p, seen), d: date.short })}
            </span>
            {change === 0 && p.lastChange && <span className="pj-plate-warn">{tr('No change since {d}', { d: p.lastChange })}</span>}
          </div>
        ) : (
          <div className="pj-plate pj-count" aria-live="polite">
            <span className="pj-plate-k">{tr('Counted on {d}', { d: date.short })}</span>
            <span className="pj-count-row">
              <b className="num">{qty(p, seen)}</b>
              <span>{tr('of {n}', { n: qty(p, p.measure.of) })}</span>
            </span>
            <span className="pj-plate-s">{unit}</span>
            {ahead && (
              <span className="pj-plate-cert">
                {wasit && month === last
                  ? tr('Certificate {n} lists {m} installed', { n: WASIT.certificate.no, m: WASIT.unitsCertified })
                  : tr('Certificates to date list {n}', { n: qty(p, cert) })}
              </span>
            )}
            {unchanged && <span className="pj-plate-warn">{tr('No change since {d}', { d: p.lastChange! })}</span>}
          </div>
        )}

        {marks && (
          <div className="pj-plate pj-key" aria-hidden="true">
            {compare ? (
              <>
                <span>
                  <i className="new" />
                  {tr('New since {d}', { d: SCENE_DATES[b0].short })}
                </span>
                <span>
                  <i className="kept" />
                  {tr('Seen on both dates')}
                </span>
              </>
            ) : (
              <span>
                <i className="seen" />
                {tr('Counted by the model')}
              </span>
            )}
            {ahead && (
              <span>
                <i className="cert" />
                {tr('Certified, not seen')}
              </span>
            )}
            {!compare && (
              <span>
                <i className="plan" />
                {tr('In the contract')}
              </span>
            )}
          </div>
        )}

        <div className="pj-plate pj-caption">
          <b>{tr('Illustrative imagery')}</b>
          <span>{compare ? resolution : `${resolution} · ${date.long}`}</span>
        </div>

        {compare && (
          <>
            <label className="pj-side pj-side-a" onPointerDown={(e) => e.stopPropagation()}>
              <span className="vh">{tr('Earlier scene')}</span>
              <select value={b0} onChange={(e) => onBefore(Number(e.target.value))}>
                {SCENE_DATES.slice(0, month).map((d, i) => (
                  <option key={i} value={i}>
                    {d.long}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} aria-hidden="true" />
            </label>
            <label className="pj-side pj-side-b" onPointerDown={(e) => e.stopPropagation()}>
              <span className="vh">{tr('Later scene')}</span>
              <select value={month} onChange={(e) => choose(Number(e.target.value))}>
                {SCENE_DATES.map((d, i) =>
                  i > b0 ? (
                    <option key={i} value={i}>
                      {d.long}
                    </option>
                  ) : null,
                )}
              </select>
              <ChevronDown size={13} aria-hidden="true" />
            </label>
            <div className="pj-cut" style={{ left: `${cut}%` }}>
              <div
                className="pj-cut-knob"
                role="slider"
                tabIndex={0}
                aria-label={tr('Comparison divider')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(cut)}
                aria-valuetext={tr('{a} on the left, {b} on the right', { a: SCENE_DATES[b0].long, b: date.long })}
                onKeyDown={cutKeys}
              >
                <span aria-hidden="true">‹ ›</span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* what imagery of these works cannot show */}
      <p className="pj-caveat">
        <Info size={14} aria-hidden="true" />
        <span>{caveat}</span>
      </p>

      {/* the six scenes: time runs left to right in both languages, as on the charts */}
      <div className="pj-strip" dir="ltr">
        <button className="pj-play" onClick={play} aria-label={playing ? tr('Pause') : tr('Play the six scenes')} title={playing ? tr('Pause') : tr('Play the six scenes')}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <div className="pj-cells" ref={strip} role="group" aria-label={tr('Scene dates')} onKeyDown={stripKeys}>
          {SCENE_DATES.map((d, i) => {
            const isBefore = compare && i === b0;
            const inRange = compare && i > b0 && i < month;
            return (
              <Fragment key={i}>
                {wasit && onAcross && i === certAfter && (
                  <button className={`pj-cert ${across ? 'on' : ''}`} onClick={onAcross} aria-pressed={across} dir={AR ? 'rtl' : 'ltr'}>
                    <FileCheck2 size={14} aria-hidden="true" />
                    <b>{tr('Certificate {n}', { n: WASIT.certificate.no })}</b>
                    <small>{CERT6.short}</small>
                    <small>{tr('{n} installed', { n: WASIT.unitsCertified })}</small>
                    <span className="vh">{tr('Select to compare the scenes either side of it')}</span>
                  </button>
                )}
                <button
                  ref={(el) => {
                    cells.current[i] = el;
                  }}
                  className={`pj-cell ${i === month ? 'on' : ''} ${isBefore ? 'is-before' : ''} ${inRange ? 'in-range' : ''}`}
                  aria-pressed={i === month || isBefore}
                  tabIndex={i === month ? 0 : -1}
                  onClick={() => choose(i)}
                  dir={AR ? 'rtl' : 'ltr'}
                >
                  <canvas
                    ref={(el) => {
                      thumbs.current[i] = el;
                    }}
                    className="pj-thumb"
                    aria-hidden="true"
                  />
                  <span className="pj-cell-t">
                    <b>{d.short}</b>
                    <small className="num">
                      {qty(p, t.seen[i])} {tr('of {n}', { n: qty(p, p.measure.of) })}
                    </small>
                    <span className="vh"> {p.measure.unit}</span>
                  </span>
                  {compare && (isBefore || i === month) && <span className="pj-cell-tag">{isBefore ? tr('Before') : tr('After')}</span>}
                </button>
              </Fragment>
            );
          })}
        </div>
      </div>
    </section>
  );
}
