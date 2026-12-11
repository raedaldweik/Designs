import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Gauge, PenLine, Radar, RotateCcw, Scale, ScanText, UserCheck, Waypoints, Workflow, Wrench } from 'lucide-react';
import { AiTag, SimTag, useSize, type AiKind } from '../components/ui';
import { AGENTS, STEPS } from '../data/cases';
import { tr } from '../lib/i18n';

type NodeId = 'sentinel' | 'coord' | 'reader' | 'price' | 'graph' | 'score' | 'writer' | 'officer';
type NodeState = 'idle' | 'run' | 'done';

const ICON = { workflow: Workflow, radar: Radar, scan: ScanText, scale: Scale, network: Waypoints, pen: PenLine } as const;
const agentOf = (id: string) => AGENTS.find((a) => a.id === id)!;

/** Where each participant sits: six columns left to right, the three specialists stacked in the third. */
const NODES: { id: NodeId; col: number; row: number; step?: number }[] = [
  { id: 'sentinel', col: 1, row: 2, step: 0 },
  { id: 'coord', col: 2, row: 2, step: 1 },
  { id: 'reader', col: 3, row: 1, step: 2 },
  { id: 'price', col: 3, row: 2, step: 3 },
  { id: 'graph', col: 3, row: 3, step: 4 },
  { id: 'score', col: 4, row: 2, step: 5 },
  { id: 'writer', col: 5, row: 2, step: 6 },
  { id: 'officer', col: 6, row: 2 },
];
/** A hand-off, and the number of completed steps after which it has happened. */
const EDGES: { from: NodeId; to: NodeId; after: number; fan?: number }[] = [
  { from: 'sentinel', to: 'coord', after: 1 },
  { from: 'coord', to: 'reader', after: 2, fan: -1 },
  { from: 'coord', to: 'price', after: 2, fan: 0 },
  { from: 'coord', to: 'graph', after: 2, fan: 1 },
  { from: 'reader', to: 'score', after: 3, fan: -1 },
  { from: 'price', to: 'score', after: 4, fan: 0 },
  { from: 'graph', to: 'score', after: 5, fan: 1 },
  { from: 'score', to: 'writer', after: 6 },
  { from: 'writer', to: 'officer', after: 7 },
];
const PHASES = [tr('Detect'), tr('Plan'), tr('Gather evidence'), tr('Score'), tr('Draft'), tr('Decide')];
const LAST = STEPS.length; // the position after the final step: the run is waiting on the officer

function stateOf(id: NodeId, done: number): NodeState {
  switch (id) {
    case 'sentinel':
      return done >= 1 ? 'done' : 'run';
    case 'coord':
      return done >= 2 ? 'done' : done === 1 ? 'run' : 'idle';
    case 'reader':
      return done >= 3 ? 'done' : done === 2 ? 'run' : 'idle';
    case 'price':
      return done >= 4 ? 'done' : done >= 2 ? 'run' : 'idle';
    case 'graph':
      return done >= 5 ? 'done' : done >= 2 ? 'run' : 'idle';
    case 'score':
      return done >= 6 ? 'done' : done === 5 ? 'run' : 'idle';
    case 'writer':
      return done >= 7 ? 'done' : done === 6 ? 'run' : 'idle';
    case 'officer':
      return done >= 7 ? 'run' : 'idle';
  }
}

/** Counts a displayed number towards its target, so the score is seen to rise. */
function useCount(target: number) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (start === target) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = target;
      setV(target);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      const x = Math.round(start + (target - start) * (1 - Math.pow(1 - k, 3)));
      from.current = x;
      setV(x);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

type Wire = { d: string; x: number; y: number };

/**
 * The review as a diagram: who handed what to whom, in order, ending at the officer.
 * The same steps are listed underneath, so the sequence never depends on the drawing.
 */
export function AgentRun({ pending, tech, onTech, onDecide }: { pending: number; tech: boolean; onTech: () => void; onDecide: () => void }) {
  const [sel, setSel] = useState(LAST); // the step in view; LAST is the officer
  const [playing, setPlaying] = useState(false);
  const timers = useRef<number[]>([]);
  const stop = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setPlaying(false);
  };
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const replay = () => {
    stop();
    setSel(-1);
    setPlaying(true);
    for (let i = 0; i <= LAST; i++)
      timers.current.push(
        window.setTimeout(() => {
          setSel(i);
          if (i === LAST) setPlaying(false);
        }, 1100 * (i + 1)),
      );
  };
  const done = Math.min(sel + 1, LAST); // steps completed at the moment in view
  const score = useCount(done >= 6 ? 94 : 71);

  // wires are drawn between the measured cards, so they follow the layout in either direction
  const [wrap, size] = useSize<HTMLDivElement>();
  const refs = useRef<Partial<Record<NodeId, HTMLDivElement | null>>>({});
  const [wires, setWires] = useState<Wire[]>([]);
  useLayoutEffect(() => {
    const host = wrap.current;
    if (!host || !size.w) return;
    const o = host.getBoundingClientRect();
    const box = (id: NodeId) => {
      const r = refs.current[id]!.getBoundingClientRect();
      return { l: r.left - o.left, r: r.right - o.left, cx: r.left - o.left + r.width / 2, cy: r.top - o.top + r.height / 2 };
    };
    setWires(
      EDGES.map((e) => {
        const a = box(e.from);
        const b = box(e.to);
        const fwd = a.cx < b.cx;
        const sx = fwd ? a.r : a.l;
        const ex = fwd ? b.l : b.r;
        // three wires leaving or entering one card are spread so they do not share a point
        const sy = a.cy + (e.from === 'coord' ? (e.fan ?? 0) * 12 : 0);
        const ey = b.cy + (e.to === 'score' ? (e.fan ?? 0) * 12 : 0);
        const mx = (sx + ex) / 2;
        return { d: `M${sx} ${sy} C${mx} ${sy} ${mx} ${ey} ${ex} ${ey}`, x: ex, y: ey };
      }),
    );
  }, [size.w, size.h, tech, wrap]);

  const step = sel >= 0 && sel < LAST ? STEPS[sel] : null;
  const StepIcon = step ? ICON[(AGENTS.find((a) => a.name === step.agent)?.icon ?? 'workflow') as keyof typeof ICON] : UserCheck;

  return (
    <section className="panel agent-run">
      <header className="ph">
        <h3 className="serif">
          {tr('Agent run')}
          <span className="sub">{tr('{n} steps · 21 minutes', { n: STEPS.length })}</span>
        </h3>
        <span className="sp" />
        <SimTag label={tr('Scripted run')} />
        <button className="btn sm" aria-pressed={tech} onClick={onTech}>
          <Wrench size={12} /> {tech ? tr('Hide tools') : tr('Show tools')}
        </button>
        <button className="btn sm gold" onClick={replay}>
          <RotateCcw size={12} /> {tr('Replay')}
        </button>
      </header>

      <div className="ar-phases" aria-hidden="true">
        {PHASES.map((p, i) => (
          <span key={p}>
            <i className="num">{i + 1}</i>
            {p}
          </span>
        ))}
      </div>

      <div className={`ar-map ${tech ? 'tech' : ''}`} ref={wrap} role="group" aria-label={tr('Agents and hand-offs')}>
        <svg className="ar-wires" width={size.w} height={size.h} aria-hidden="true">
          {wires.map((w, i) => {
            const on = done >= EDGES[i].after;
            return (
              <g key={i} className={on ? 'on' : ''}>
                <path d={w.d} className="base" />
                <path d={w.d} className="live" pathLength={1} />
                <circle cx={w.x} cy={w.y} r={3.2} />
              </g>
            );
          })}
        </svg>
        {NODES.map((n) => {
          const st = stateOf(n.id, done);
          const place = { gridColumn: n.col, gridRow: n.row };
          const ref = (el: HTMLDivElement | null) => {
            refs.current[n.id] = el;
          };
          if (n.id === 'score')
            return (
              <div key={n.id} ref={ref} className={`ar-node score ${st}`} style={place}>
                <span className="ar-top">
                  <span className="ar-ico">
                    <Gauge size={15} strokeWidth={1.8} />
                  </span>
                  <b>{tr('Risk score')}</b>
                </span>
                <span className={`ar-score num ${done >= 6 ? 'critical' : 'high'}`}>{score}</span>
                <span className="ar-out show">{done >= 6 ? tr('With the award data') : tr('Tender-stage indicators')}</span>
              </div>
            );
          if (n.id === 'officer')
            return (
              <div key={n.id} ref={ref} className={`ar-node officer ${st}`} style={place}>
                <span className="ar-top">
                  <span className="ar-ico">
                    <UserCheck size={15} strokeWidth={1.8} />
                  </span>
                  <b>{tr('Duty officer')}</b>
                </span>
                <span className="ar-state">{st === 'idle' ? tr('Not yet involved') : pending ? tr('{n} to decide', { n: pending }) : tr('All decided')}</span>
                <button className="btn sm primary" onClick={onDecide} disabled={st === 'idle'}>
                  {tr('Review decisions')} <ArrowRight size={12} className="flip" />
                </button>
              </div>
            );
          const a = agentOf(n.id);
          const I = ICON[a.icon as keyof typeof ICON];
          const s = STEPS[n.step!];
          return (
            <div
              key={n.id}
              ref={ref}
              className={`ar-node ${st} ${sel === n.step ? 'is-sel' : ''}`}
              style={place}
              title={a.role}
              role="button"
              tabIndex={0}
              aria-pressed={sel === n.step}
              aria-label={`${a.name}: ${s.title}`}
              onClick={() => {
                stop();
                setSel(n.step!);
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                stop();
                setSel(n.step!);
              }}
            >
              <span className="ar-top">
                <span className="ar-ico">
                  <I size={15} strokeWidth={1.8} />
                </span>
                <b>{a.name}</b>
              </span>
              <span className="ar-state">
                {st === 'done' && <Check size={11} strokeWidth={2.8} />}
                {st === 'done' ? tr('Reported') : st === 'run' ? (n.id === 'sentinel' ? a.state : tr('Working')) : tr('Queued')}
              </span>
              <span className={`ar-out ${st === 'done' ? 'show' : ''}`}>{s.title}</span>
              {tech && (
                <span className="ar-tools">
                  {a.tools.map((x) => (
                    <code key={x}>{x}</code>
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <ol className="ar-steps" aria-label={tr('Steps of the run')}>
        {STEPS.map((s, i) => (
          <li key={s.t} className={i < done ? 'past' : ''}>
            <button
              aria-current={sel === i ? 'step' : undefined}
              onClick={() => {
                stop();
                setSel(i);
              }}
            >
              <time className="mono">{s.t}</time>
              <span>{s.agent}</span>
            </button>
          </li>
        ))}
        <li className={done >= LAST ? 'past' : ''}>
          <button
            aria-current={sel === LAST ? 'step' : undefined}
            onClick={() => {
              stop();
              setSel(LAST);
            }}
          >
            <time className="mono">{tr('now')}</time>
            <span>{tr('Duty officer')}</span>
          </button>
        </li>
      </ol>

      <div className="ar-detail" aria-live={playing ? 'off' : 'polite'}>
        <span className={`run-ico ${step?.kind ?? 'agent'}`}>
          <StepIcon size={16} strokeWidth={1.8} />
        </span>
        {step ? (
          <div className="ar-detail-body">
            <div className="run-who">
              <span className="label">{step.agent}</span>
              <AiTag kind={step.kind as AiKind} />
              {step.needs && <span className="chip warn">{tr('Needs approval')}</span>}
            </div>
            <b>{step.title}</b>
            <p>{step.body}</p>
            {(tech || step.facts) && (
              <div className="tools">
                {tech && step.tools.map((x) => <code key={x}>{x}</code>)}
                {step.facts?.map((f) => (
                  <span key={f.k} className="fact">
                    {f.k} <b className="num">{f.v}</b>
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : sel < 0 ? (
          <div className="ar-detail-body">
            <div className="run-who">
              <span className="label">{agentOf('sentinel').name}</span>
              <AiTag kind="agent" />
            </div>
            <b>{agentOf('sentinel').state}</b>
            <p>{agentOf('sentinel').role}</p>
          </div>
        ) : (
          <div className="ar-detail-body">
            <div className="run-who">
              <span className="label">{tr('Duty officer')}</span>
              <AiTag kind="human" />
            </div>
            <b>{pending ? tr('The run stops here until an officer decides') : tr('All decisions taken')}</b>
            <p>{pending ? tr('No letter, hold or referral will be issued until an officer approves it.') : tr('The hold, the letter and the referral are recorded in the tender file.')}</p>
          </div>
        )}
        {sel === LAST && pending > 0 && (
          <button className="btn gold" onClick={onDecide}>
            {tr('Review decisions')} <ArrowRight size={14} className="flip" />
          </button>
        )}
      </div>
    </section>
  );
}
