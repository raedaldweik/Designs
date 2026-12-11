import type { CSSProperties, ReactNode } from 'react';
import {
  Banknote, Building2, CircleCheck, CircleDashed, FileText, Hourglass, Database, Satellite, ScanText, ScrollText, ShieldCheck, TriangleAlert, UserCheck, Workflow, Scale, Image,
} from 'lucide-react';
import { SimTag, useSize } from '../../components/ui';
import {
  AGENTS, BRIEF, CLAIMS, DELEGATE, FIG, HANDOFF, RECON, REQUEST, SOURCES, T_END, agentById, type AgentId, type Claim, type Mark, type SourceId, type Span,
} from '../../data/agentrun';
import { AR, tr } from '../../lib/i18n';
import { baghdadTime } from '../../lib/format';
import { OFFICER } from '../../lib/session';
import { agentSt, briefSt, coordAct, coordSt, reconSt, requestSt, stOf, toolSt, useVerdict, type St } from './run';

/* ───────── marks and states, always with a word ───────── */

export const AGENT_ICON: Record<AgentId, typeof Banknote> = { doc: ScanText, img: Satellite, fin: Banknote, reg: Building2 };
export const SOURCE_ICON = { doc: FileText, scene: Image, records: Database } as const;
export const ST_LABEL: Record<St, string> = { idle: tr('Idle'), run: tr('Running'), wait: tr('Waiting'), done: tr('Done') };
export const MARK_META: Record<Mark, { label: string; icon: typeof Banknote }> = {
  gap: { label: tr('To verify'), icon: TriangleAlert },
  agree: { label: tr('Consistent'), icon: CircleCheck },
  person: { label: tr('With a person'), icon: UserCheck },
  clear: { label: tr('Nothing adverse'), icon: ShieldCheck },
};

/** A state as a mark and a word. On a narrow node the word is kept for assistive technology and the tooltip,
    and the mark alone shows: each state has its own shape (dashed ring, pulsing dot, hourglass, tick). */
export function Status({ st, label, compact }: { st: St; label?: string; compact?: boolean }) {
  const word = label ?? ST_LABEL[st];
  return (
    <span className={`ag-st is-${st} ${compact ? 'is-compact' : ''}`} title={compact ? word : undefined}>
      {st === 'run' ? <i className="ag-pulse" aria-hidden="true" /> : st === 'wait' ? <Hourglass size={12} aria-hidden="true" /> : st === 'done' ? <CircleCheck size={12} aria-hidden="true" /> : <CircleDashed size={12} aria-hidden="true" />}
      <span className={compact ? 'vh' : undefined}>{word}</span>
    </span>
  );
}

export function MarkChip({ mark, label }: { mark: Mark; label?: string }) {
  const m = MARK_META[mark];
  const I = m.icon;
  return (
    <span className={`ag-mark is-${mark}`}>
      <I size={12} strokeWidth={2.2} aria-hidden="true" />
      {label ?? m.label}
    </span>
  );
}

/* ───────── layout ───────── */

type Box = { x: number; y: number; w: number; h: number };
const PX = 16;
const PY = 12;
/** the canvas is laid out in design units at this size or larger, then scaled to its box */
const BASE_W = 900;
const MIN_H = 405;
const K_MAX = 1.3;

function layout(W: number, H: number, rtl: boolean) {
  const roomy = H - MIN_H > 150;
  const h = roomy
    ? { coord: 52, agent: 56, tool: 24, tg: 6, src: 30, head: 32, row: 21 }
    : { coord: 48, agent: 52, tool: 22, tg: 5, src: 26, head: 30, row: 19 };
  const reconH = h.head + 4 * h.row + 8;
  const gx = Math.min(24, Math.max(10, W * 0.013));
  const colW = (W - 2 * PX - 3 * gx) / 4;
  const col = (i: number) => PX + i * (colW + gx);
  const toolsH = 3 * h.tool + 2 * h.tg;
  const fixed = h.coord + h.agent + toolsH + h.src + reconH;
  const minG = [26, 8, 9, 22];
  const slack = Math.max(0, H - 2 * PY - fixed - minG.reduce((a, b) => a + b, 0));
  const g = [minG[0] + slack * 0.34, minG[1] + slack * 0.05, minG[2] + slack * 0.07, minG[3] + slack * 0.3];
  const IND = 18;

  let y = PY + slack * 0.12;
  const coordW = Math.min(colW * 1.45, 330);
  const coord: Box = { x: W / 2 - coordW / 2, y, w: coordW, h: h.coord };
  const req: Box = { x: col(0), y, w: colW + Math.max(0, Math.min(26, coord.x - col(0) - colW - 48)), h: h.coord };
  const title: Box = { x: col(3), y: y - 2, w: colW, h: h.coord + 4 };
  y += h.coord + g[0];
  const agents: Box[] = AGENTS.map((_, i) => ({ x: col(i), y, w: colW, h: h.agent }));
  const spine = AGENTS.map((_, i) => col(i) + 9);
  y += h.agent + g[1];
  const tools: Box[][] = AGENTS.map((a, i) => a.tools.map((_, j) => ({ x: col(i) + IND, y: y + j * (h.tool + h.tg), w: colW - IND, h: h.tool })));
  y += toolsH + g[2];
  const srcY = y;
  // two cards in a lane share it by the length of their names
  const srcs: Box[][] = AGENTS.map((a, i) => {
    const need = a.sources.map((s) => SOURCES[s].short.length * 6.4 + 34);
    const room = colW - 6 * (a.sources.length - 1);
    const sum = need.reduce((x, y) => x + y, 0);
    let x = col(i);
    return a.sources.map((_, m) => {
      const w = (room * need[m]) / sum;
      const b = { x, y, w, h: h.src };
      x += w + 6;
      return b;
    });
  });
  y += h.src + g[3];
  const recon: Box = { x: col(0), y, w: 3 * colW + 2 * gx - 22, h: reconH };
  const brief: Box = { x: col(3), y, w: colW, h: reconH };
  const lanes: Box[] = agents.map((a) => ({ x: a.x - 4, y: a.y - 4, w: a.w + 8, h: srcY + h.src - a.y + 8 }));

  const m = (b: Box): Box => (rtl ? { ...b, x: W - b.x - b.w } : b);
  const mx = (x: number) => (rtl ? W - x : x);
  // what each tool returned fits on its chip only when it fits on every chip
  const chipRes = AGENTS.every((a) => a.tools.every((x) => x.name.length * 7.25 + x.result.length * 6.6 + 46 <= colW - IND));
  return {
    W, H, h, roomy, gx, busGap: g[2], chipRes,
    req: m(req), coord: m(coord), title: m(title), agents: agents.map(m), spine: spine.map(mx),
    tools: tools.map((r) => r.map(m)), srcs: srcs.map((r) => r.map(m)), srcY, recon: m(recon), brief: m(brief), lanes: lanes.map(m),
  };
}
type Lay = ReturnType<typeof layout>;

/* ───────── edges ───────── */

const f = (n: number) => n.toFixed(1);
const cx = (b: Box) => b.x + b.w / 2;
const cy = (b: Box) => b.y + b.h / 2;
/** a curve from one box to the next along the row, leaving and entering by the sides that face */
function across(a: Box, b: Box) {
  const right = cx(a) < cx(b);
  const x1 = right ? a.x + a.w : a.x;
  const x2 = right ? b.x : b.x + b.w;
  const y1 = cy(a);
  const y2 = cy(b);
  const mx = (x1 + x2) / 2;
  return `M${f(x1)},${f(y1)} C${f(mx)},${f(y1)} ${f(mx)},${f(y2)} ${f(x2)},${f(y2)}`;
}
/** a curve down from one point to another */
function down(x1: number, y1: number, x2: number, y2: number) {
  const my = (y1 + y2) / 2;
  return `M${f(x1)},${f(y1)} C${f(x1)},${f(my)} ${f(x2)},${f(my)} ${f(x2)},${f(y2)}`;
}
/** from the agent down its spine and along to a box beside the spine */
function branch(sx: number, y0: number, b: Box) {
  const r = 5;
  const ty = cy(b);
  const tx = Math.abs(b.x - sx) < Math.abs(b.x + b.w - sx) ? b.x : b.x + b.w;
  const d = Math.sign(tx - sx) || 1;
  return `M${f(sx)},${f(y0)} V${f(ty - r)} Q${f(sx)},${f(ty)} ${f(sx + d * r)},${f(ty)} H${f(tx)}`;
}
/** from the agent down its spine, along the gap above the sources, and into a source card from above */
function toSource(sx: number, y0: number, busY: number, b: Box) {
  const r = Math.min(4, (b.y - busY) * 0.9);
  const tx = cx(b);
  const d = Math.sign(tx - sx) || 1;
  return `M${f(sx)},${f(y0)} V${f(busY - r)} Q${f(sx)},${f(busY)} ${f(sx + d * r)},${f(busY)} H${f(tx - d * r)} Q${f(tx)},${f(busY)} ${f(tx)},${f(busY + r)} V${f(b.y)}`;
}

/** An edge: quiet before its step, flowing with travelling dots while it runs, a settled gold line after. */
function Edge({ d, st, reverse, motion, strong }: { d: string; st: St; reverse?: boolean; motion: boolean; strong?: boolean }) {
  return (
    <g className={`ag-edge is-${st} ${strong ? 'is-strong' : ''}`}>
      <path d={d} className="ag-e-base" />
      {st === 'run' && motion && (
        <>
          <path d={d} className={`ag-e-flow ${reverse ? 'is-rev' : ''}`} />
          {[0, 0.6].map((b) => (
            <circle key={b} r={2.6} className="ag-e-dot">
              <animateMotion dur="1.2s" begin={`${-b}s`} repeatCount="indefinite" path={d} keyPoints={reverse ? '1;0' : '0;1'} keyTimes="0;1" calcMode="linear" />
            </circle>
          ))}
        </>
      )}
    </g>
  );
}

/* ───────── the canvas ───────── */

export type Sel = string | null;

export function Canvas({ t, sel, onSel, motion }: { t: number; sel: Sel; onSel: (s: Sel) => void; motion: boolean }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const k = size.w ? Math.min(K_MAX, Math.max(0.8, Math.min(size.w / BASE_W, size.h / MIN_H))) : 1;
  const W = size.w / k;
  const H = size.h / k;
  const L = size.w ? layout(W, H, AR) : null;

  return (
    <div className="ag-stage-box" ref={ref}>
      {L && (
        <div className="ag-stage" style={{ width: W, height: H, transform: `scale(${k})` }}>
          <Edges L={L} t={t} motion={motion} />
          <Nodes L={L} t={t} sel={sel} onSel={onSel} />
        </div>
      )}
    </div>
  );
}

/** when the agent's sources are being read: while any of its tools that reads the source runs */
function sourceSt(t: number, agent: AgentId, s: SourceId): St {
  const ts = agentById(agent).tools.filter((x) => x.reads.includes(s));
  if (ts.some((x) => toolSt(t, x) === 'run')) return 'run';
  if (ts.some((x) => t >= x.span[0])) return 'done';
  return 'idle';
}
/** a source read by several agents shows its busiest state */
export function srcState(t: number, s: SourceId): St {
  const sts = AGENTS.filter((a) => a.sources.includes(s)).map((a) => sourceSt(t, a.id, s));
  return sts.includes('run') ? 'run' : sts.includes('done') ? 'done' : 'idle';
}

function Edges({ L, t, motion }: { L: Lay; t: number; motion: boolean }) {
  const c = L.coord;
  const xs = L.agents.map(cx);
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const busY = L.srcY - L.busGap / 2;
  const iImg = AGENTS.findIndex((a) => a.id === 'img');
  const iFin = AGENTS.findIndex((a) => a.id === 'fin');
  const ai = L.agents[iImg];
  const af = L.agents[iFin];
  const toward = Math.sign(cx(af) - cx(ai));
  const hx1 = cx(ai) + toward * ai.w * 0.3;
  const hx2 = cx(af) - toward * af.w * 0.3;
  const hy = ai.y;
  const lift = Math.min(30, (L.agents[0].y - (c.y + c.h)) * 0.55);
  const handoff = `M${f(hx1)},${f(hy)} C${f(hx1)},${f(hy - lift)} ${f(hx2)},${f(hy - lift)} ${f(hx2)},${f(hy)}`;
  const hand = stOf(t, [HANDOFF[0], HANDOFF[1] + 0.7]);
  const finDone = t >= agentById('fin').span[1];

  return (
    <svg className="ag-edges" width={L.W} height={L.H} aria-hidden="true">
      <defs>
        <radialGradient id="ag-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgb(201 164 92 / 0.16)" />
          <stop offset="100%" stopColor="rgb(201 164 92 / 0)" />
        </radialGradient>
      </defs>
      {/* the light the coordinator sits in */}
      <ellipse cx={cx(c)} cy={cy(c) + 20} rx={c.w * 0.9} ry={90} fill="url(#ag-glow)" className={`ag-halo ${coordSt(t) === 'run' ? 'is-on' : ''}`} />
      {/* each agent's lane: the agent, its tools and its sources */}
      {L.lanes.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={8} className={`ag-lane is-${agentSt(t, AGENTS[i])}`} />
      ))}

      <Edge d={across(L.req, c)} st={stOf(t, REQUEST.span)} motion={motion} strong />
      {AGENTS.map((a, i) => {
        const b = L.agents[i];
        const px = c.x + c.w * 0.16 + ((xs[i] - lo) / (hi - lo || 1)) * c.w * 0.68;
        const del: Span = [DELEGATE[0] + i * 0.35, a.span[0]];
        return <Edge key={a.id} d={down(px, c.y + c.h, cx(b), b.y)} st={stOf(t, del)} motion={motion} strong />;
      })}
      {AGENTS.map((a, i) => {
        const b = L.agents[i];
        const y0 = b.y + b.h;
        return (
          <g key={a.id}>
            {a.tools.map((x, j) => (
              <Edge key={x.id} d={branch(L.spine[i], y0, L.tools[i][j])} st={toolSt(t, x)} motion={motion} />
            ))}
            {a.sources.map((s, m) => (
              <Edge key={s} d={toSource(L.spine[i], y0, busY, L.srcs[i][m])} st={sourceSt(t, a.id, s)} motion={motion} reverse />
            ))}
          </g>
        );
      })}
      {/* findings flow down into the reconciliation */}
      {AGENTS.map((a, i) => {
        const lane = L.lanes[i];
        const x1 = cx(lane);
        const x2 = Math.min(Math.max(x1, L.recon.x + 28), L.recon.x + L.recon.w - 28);
        return <Edge key={a.id} d={down(x1, lane.y + lane.h, x2, L.recon.y)} st={stOf(t, [a.span[1], a.span[1] + 2])} motion={motion} strong />;
      })}
      {t >= HANDOFF[0] && !finDone && <Edge d={handoff} st={hand} motion={motion} />}
      <Edge d={across(L.recon, L.brief)} st={stOf(t, BRIEF)} motion={motion} strong />
      {/* the imagery result handed on to the finance agent */}
      {t >= HANDOFF[0] && !finDone && (
        <g className="ag-hand" transform={`translate(${f((hx1 + hx2) / 2)},${f(hy - lift * 0.75)})`}>
          <rect x={-46} y={-10} width={92} height={20} rx={10} />
          <text textAnchor="middle" dy="0.35em">
            {AR ? `${FIG.built} بالقيمة` : `${FIG.built} by value`}
          </text>
        </g>
      )}
    </svg>
  );
}

function pos(b: Box): CSSProperties {
  return { left: b.x, top: b.y, width: b.w, height: b.h };
}

function Node({ id, box, sel, onSel, className, label, children }: { id: string; box: Box; sel: Sel; onSel: (s: Sel) => void; className: string; label: string; children: ReactNode }) {
  const on = sel === id;
  return (
    <button type="button" className={`ag-node ${className} ${on ? 'is-sel' : ''}`} style={pos(box)} aria-pressed={on} aria-label={label} onClick={() => onSel(on ? null : id)}>
      {children}
    </button>
  );
}

function Nodes({ L, t, sel, onSel }: { L: Lay; t: number; sel: Sel; onSel: (s: Sel) => void }) {
  const v = useVerdict();
  const rq = t >= T_END ? 'done' : requestSt(t) === 'run' ? 'run' : 'wait';
  const rqLabel = t >= T_END ? tr('Reviewed') : rq === 'run' ? tr('Received') : tr('Under review');
  const cs = coordSt(t);
  const act = coordAct(t);
  const bs = briefSt(t);
  const briefLabel = bs !== 'done' ? (bs === 'run' ? tr('Drafting') : ST_LABEL.idle) : v.state === 'approved' ? tr('Approved') : v.state === 'returned' ? tr('Returned') : tr('Awaiting approval');
  const rs = reconSt(t);
  const marked = CLAIMS.filter((c) => c.canvas && t >= c.at);
  const counts = (['gap', 'person', 'clear', 'agree'] as Mark[])
    .map((m) => ({ m, n: marked.filter((c) => c.mark === m).length }))
    .filter((x) => x.n);

  return (
    <>
      {/* where the review starts */}
      <Node id="request" box={L.req} sel={sel} onSel={onSel} className={`ag-req is-${rq}`} label={`${tr('Payment request')} ${REQUEST.id}, ${REQUEST.amount}. ${rqLabel}`}>
        <span className="ag-ic">
          <Banknote size={14} />
        </span>
        <span className="ag-n-body">
          <span className="ag-n-top">
            <b className="ag-n-name">{tr('Payment request')}</b>
            <Status st={rq} label={rqLabel} compact />
          </span>
          <span className="ag-n-line">
            <bdi className="ag-code">{REQUEST.id}</bdi> · {REQUEST.amount}
          </span>
        </span>
      </Node>

      <Node id="coord" box={L.coord} sel={sel} onSel={onSel} className={`ag-coord is-${cs}`} label={`${tr('Coordinator')}: ${act}. ${ST_LABEL[cs]}`}>
        <span className="ag-ic is-gold">
          <Workflow size={15} />
        </span>
        <span className="ag-n-body">
          <span className="ag-n-top">
            <b className="ag-n-name">{tr('Coordinator')}</b>
            <Status st={cs} />
          </span>
          <span className="ag-n-line">{act}</span>
        </span>
      </Node>

      <div className="ag-title" style={pos(L.title)}>
        <h2 id="ag-canvas-h">{tr('Review run')}</h2>
        <SimTag label={tr('Simulated run on synthetic data')} />
        <span className="ag-hint">{tr('Select any step for its detail')}</span>
      </div>

      {AGENTS.map((a, i) => {
        const st = agentSt(t, a);
        const I = AGENT_ICON[a.id];
        const running = a.tools.find((x) => toolSt(t, x) === 'run');
        const line = st === 'done' ? a.short : st === 'wait' ? a.wait!.note : running ? `${running.name}…` : a.idle;
        const p = Math.min(1, Math.max(0, (t - a.span[0]) / (a.span[1] - a.span[0])));
        return (
          <Node key={a.id} id={a.id} box={L.agents[i]} sel={sel} onSel={onSel} className={`ag-agent is-${st}`} label={`${a.name}: ${line}. ${ST_LABEL[st]}`}>
            <span className="ag-ic">
              <I size={14} />
            </span>
            <span className="ag-n-body">
              <span className="ag-n-top">
                <b className="ag-n-name">{a.name}</b>
                <Status st={st} compact />
              </span>
              <span className={`ag-n-line ${running && st === 'run' ? 'is-code' : ''}`}>{running && st === 'run' ? <bdi>{line}</bdi> : line}</span>
            </span>
            {(st === 'run' || st === 'wait') && (
              <span className="ag-n-bar" aria-hidden="true">
                <i style={{ inlineSize: `${p * 100}%` }} />
              </span>
            )}
          </Node>
        );
      })}

      {AGENTS.map((a, i) =>
        a.tools.map((x, j) => {
          const st = toolSt(t, x);
          const fits = L.chipRes;
          return (
            <Node key={x.id} id={`tool:${x.id}`} box={L.tools[i][j]} sel={sel} onSel={onSel} className={`ag-tool is-${st}`} label={`${x.name}, ${a.name}: ${st === 'done' ? x.result : ST_LABEL[st]}`}>
              <span className="ag-t-ic" aria-hidden="true">
                {st === 'done' ? <CircleCheck size={11} /> : st === 'run' ? <i className="ag-spin" /> : <CircleDashed size={11} />}
              </span>
              <code className="ag-t-name" dir="ltr">
                {x.name}
              </code>
              {fits && <span className="ag-t-res">{st === 'done' ? x.result : ''}</span>}
            </Node>
          );
        }),
      )}

      {AGENTS.map((a, i) =>
        a.sources.map((s, m) => {
          const src = SOURCES[s];
          const st = sourceSt(t, a.id, s);
          const I = SOURCE_ICON[src.kind];
          return (
            <Node key={s} id={`src:${s}`} box={L.srcs[i][m]} sel={sel} onSel={onSel} className={`ag-src is-${st}`} label={`${src.name}. ${st === 'run' ? tr('Being read') : st === 'done' ? tr('Already read') : tr('Not read yet')}`}>
              <I size={12} aria-hidden="true" />
              <span className="ag-src-name">{src.short}</span>
            </Node>
          );
        }),
      )}

      {/* the findings set side by side */}
      <Node id="recon" box={L.recon} sel={sel} onSel={onSel} className={`ag-recon is-${rs}`} label={`${tr('Reconciliation')}: ${counts.map((x) => `${x.n} ${MARK_META[x.m].label}`).join(', ') || ST_LABEL[rs]}`}>
        <span className="ag-n-top ag-recon-top">
          <span className="ag-ic is-gold is-sm">
            <Scale size={13} />
          </span>
          <b className="ag-n-name">{tr('Reconciliation')}</b>
          <Status st={rs} label={rs === 'idle' ? tr('Collecting findings') : undefined} />
          <span className="ag-recon-sum">
            {counts.map((x) => (
              <span key={x.m}>
                <b className="num">{x.n}</b> {MARK_META[x.m].label}
              </span>
            ))}
          </span>
        </span>
        <span className="ag-rows">
          {CLAIMS.filter((c) => c.canvas).map((c) => (
            <ClaimRow key={c.id} c={c} t={t} />
          ))}
        </span>
      </Node>

      {/* the output: a briefing a person approves */}
      <Node id="brief" box={L.brief} sel={sel} onSel={onSel} className={`ag-brief is-${bs} ${v.state !== 'pending' && bs === 'done' ? `is-${v.state}` : ''}`} label={`${tr('Briefing for approval')}: ${briefLabel}`}>
        <span className="ag-paper" aria-hidden="true" />
        <span className="ag-n-top">
          <span className="ag-ic is-gold is-sm">
            <ScrollText size={13} />
          </span>
          <b className="ag-n-name">{tr('Briefing for approval')}</b>
        </span>
        <span className="ag-brief-rec">{t >= 45.5 ? tr('Hold {id} until a site visit', { id: REQUEST.id }) : ' '}</span>
        <span className="ag-brief-foot">
          <Status st={bs === 'done' && v.state === 'pending' ? 'wait' : bs} label={briefLabel} />
          {bs === 'done' && v.state === 'approved' && v.at && (
            <span className="ag-brief-who">
              {OFFICER.name} · <bdi className="num">{baghdadTime(new Date(v.at)).time}</bdi>
            </span>
          )}
        </span>
      </Node>
    </>
  );
}

function ClaimRow({ c, t }: { c: Claim; t: number }) {
  const ready = t >= c.ready;
  const marked = t >= c.at;
  const comparing = ready && !marked && t >= RECON[0];
  const waitingFor = [c.a.by, c.b?.by].filter((x): x is AgentId => !!x && t < agentById(x).span[1]);
  return (
    <span className={`ag-row ${ready ? 'is-in' : ''}`}>
      <span className="ag-row-label">{c.short ?? c.label}</span>
      {ready ? (
        <>
          <ClaimSide side={c.a} wide={!c.b} />
          {c.b && <ClaimSide side={c.b} />}
        </>
      ) : (
        <span className="ag-row-wait">{tr('Waiting for the {a}', { a: agentById(waitingFor[0] ?? c.a.by).name.toLowerCase() })}</span>
      )}
      <span className="ag-row-mark">{marked ? <MarkChip mark={c.mark} /> : comparing ? <span className="ag-cmp">{tr('Comparing')}</span> : null}</span>
    </span>
  );
}

function ClaimSide({ side, wide }: { side: { by: AgentId; text: string }; wide?: boolean }) {
  const I = AGENT_ICON[side.by];
  return (
    <span className={`ag-side-v ${wide ? 'is-wide' : ''}`} title={agentById(side.by).name}>
      <I size={11} aria-hidden="true" />
      <span>{side.text}</span>
    </span>
  );
}
