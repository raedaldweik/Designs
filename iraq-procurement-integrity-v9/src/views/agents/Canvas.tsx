import type { CSSProperties } from 'react';
import { ArrowUpRight, Banknote, Building2, CircleCheck, CircleDashed, FileCheck2, FileText, Hourglass, Network, PenLine, ScanText, Workflow } from 'lucide-react';
import { Tech } from '../../components/tech';
import { useSize } from '../../components/ui';
import { AGENTS, HANDOFFS, SPECIALISTS, T_END, spanById, type AgentId, type Span } from '../../data/agentrun';
import { ASSESSMENT, T1162 } from '../../data/imaging';
import { AR, tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { agentLine, agentSt, draftedAt, handToWriterSt, stOf, toolSt, toolsOf, type St } from './run';

/* ───────── marks and words ───────── */

export const AGENT_ICON: Record<AgentId, typeof Banknote> = { coord: Workflow, doc: ScanText, price: Banknote, reg: Building2, graph: Network, writer: PenLine };
/** the product each agent's tools run on; every agent's own model is Gemini */
export const AGENT_TECH: Record<AgentId, string[]> = { coord: ['ADK', 'Gemini'], doc: ['Document AI'], price: ['BigQuery'], reg: ['BigQuery'], graph: ['BigQuery Graph'], writer: ['Gemini'] };
export const ST_LABEL: Record<St, string> = { idle: tr('Not started'), run: tr('Running'), wait: tr('Waiting'), done: tr('Done') };

/** A state as a mark: each has its own shape (dashed ring, pulsing dot, hourglass, tick), and a word for assistive technology. */
export function StMark({ st, size = 14 }: { st: St; size?: number }) {
  return (
    <span className={`ag9-mark is-${st}`} title={ST_LABEL[st]}>
      {st === 'run' ? <i className="ag9-pulse" aria-hidden="true" /> : st === 'wait' ? <Hourglass size={size} aria-hidden="true" /> : st === 'done' ? <CircleCheck size={size} aria-hidden="true" /> : <CircleDashed size={size} aria-hidden="true" />}
      <span className="vh">{ST_LABEL[st]}</span>
    </span>
  );
}

/* ───────── layout, in design units, scaled to the box ───────── */

type Box = { x: number; y: number; w: number; h: number };
const BASE_W = 880;
const MIN_H = 440;
const K_MIN = 0.74;
const K_MAX = 1.3;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function layout(W: number, H: number, rtl: boolean) {
  const P = 12;
  const c1 = clamp(W * 0.212, 188, 220);
  const c3 = clamp(W * 0.235, 206, 240);
  const c2 = clamp(W * 0.385, 330, 390);
  const gx = (W - 2 * P - c1 - c2 - c3) / 2;
  const x1 = P;
  const x2 = x1 + c1 + gx;
  const x3 = x2 + c2 + gx;
  const gy = clamp(H * 0.056, 24, 36);
  const ch = clamp((H - 2 * P - 3 * gy) / 4, 86, 108);
  const y0 = (H - (4 * ch + 3 * gy)) / 2;
  const cards: Box[] = SPECIALISTS.map((_, i) => ({ x: x2, y: y0 + i * (ch + gy), w: c2, h: ch }));

  const coordH = clamp(H * 0.31, 138, 156);
  const coord: Box = { x: x1, y: H / 2 - coordH / 2, w: c1, h: coordH };
  const inH = 76;
  const input: Box = { x: x1, y: Math.max(P, coord.y - clamp(H * 0.09, 30, 56) - inH), w: c1, h: inH };
  const legend: Box = { x: x1, y: coord.y + coordH + 26, w: c1, h: Math.max(0, H - P - (coord.y + coordH + 26)) };

  const writerH = clamp(H * 0.36, 162, 178);
  const writer: Box = { x: x3, y: H / 2 - writerH / 2, w: c3, h: writerH };
  const outH = 70;
  const output: Box = { x: x3, y: Math.min(H - P - outH, writer.y + writerH + clamp(H * 0.08, 28, 52)), w: c3, h: outH };

  const m = (b: Box): Box => (rtl ? { ...b, x: W - b.x - b.w } : b);
  return { W, H, gy, cards: cards.map(m), coord: m(coord), input: m(input), legend: m(legend), writer: m(writer), output: m(output), rtl };
}
type Lay = ReturnType<typeof layout>;

/* ───────── edges ───────── */

const f = (n: number) => n.toFixed(1);
/** a curve leaving one box by the side that faces the other and entering it the same way */
function across(a: Box, ay: number, b: Box, by: number) {
  const right = a.x + a.w / 2 < b.x + b.w / 2;
  const x1 = right ? a.x + a.w : a.x;
  const x2 = right ? b.x : b.x + b.w;
  const mx = (x1 + x2) / 2;
  return `M${f(x1)},${f(ay)} C${f(mx)},${f(ay)} ${f(mx)},${f(by)} ${f(x2)},${f(by)}`;
}
const down = (x: number, y1: number, y2: number) => `M${f(x)},${f(y1)} V${f(y2)}`;

/** idle: dashed and quiet · ready: a result waits in the session · run: flowing · done: settled */
type ESt = St | 'ready';
function Edge({ d, st, motion }: { d: string; st: ESt; motion: boolean }) {
  return (
    <g className={`ag9-edge is-${st}`}>
      <path d={d} className="ag9-e-base" />
      {st === 'run' && motion && (
        <>
          <path d={d} className="ag9-e-flow" />
          {[0, 0.55].map((b) => (
            <circle key={b} r={2.8} className="ag9-e-dot">
              <animateMotion dur="1.1s" begin={`${-b}s`} repeatCount="indefinite" path={d} />
            </circle>
          ))}
        </>
      )}
    </g>
  );
}

function Edges({ L, t, motion }: { L: Lay; t: number; motion: boolean }) {
  const cy = (b: Box) => b.y + b.h / 2;
  const cx = (b: Box) => b.x + b.w / 2;
  const spread = (i: number, gap: number) => (i - 1.5) * gap;
  const plan = spanById('c2').span[1];
  const out: { key: string; d: string; st: ESt }[] = [];
  out.push({ key: 'in', d: down(cx(L.input), L.input.y + L.input.h, L.coord.y), st: stOf(t, [0, 0.4]) });
  SPECIALISTS.forEach((id, i) => {
    const c = L.cards[i];
    out.push({ key: `to-${id}`, d: across(L.coord, cy(L.coord) + spread(i, 16), c, cy(c)), st: stOf(t, [plan - 0.2, AGENTS[id].span[0] + 0.5]) });
    const back = AGENTS[id].span[1];
    const hand = handToWriterSt(t);
    out.push({ key: `from-${id}`, d: across(c, cy(c), L.writer, cy(L.writer) + spread(i, 16)), st: t < back ? 'idle' : hand === 'idle' ? 'ready' : hand });
  });
  HANDOFFS.forEach((h) => {
    const a = L.cards[SPECIALISTS.indexOf(h.from)];
    const b = L.cards[SPECIALISTS.indexOf(h.to)];
    const x = L.rtl ? a.x + a.w - 30 : a.x + 30;
    out.push({ key: `hand-${h.from}`, d: down(x, a.y + a.h, b.y), st: stOf(t, h.at as Span) });
  });
  out.push({ key: 'out', d: down(cx(L.writer), L.writer.y + L.writer.h, L.output.y), st: stOf(t, spanById('w3').span) });
  return (
    <svg className="ag9-edges" width={L.W} height={L.H} aria-hidden="true">
      {out.map((e) => (
        <Edge key={e.key} d={e.d} st={e.st} motion={motion} />
      ))}
    </svg>
  );
}

/* ───────── nodes ───────── */

const pos = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h });

export type CanvasProps = { t: number; sel: string | null; onSel: (id: string | null) => void; motion: boolean; onOpen: () => void };

function Card({ id, box, t, sel, onSel, wide }: { id: AgentId; box: Box; t: number; sel: string | null; onSel: (id: string) => void; wide?: boolean }) {
  const a = AGENTS[id];
  const st = agentSt(t, id);
  const I = AGENT_ICON[id];
  const selSpan = sel ? spanById(sel) : null;
  const on = selSpan?.agent === id;
  const line = agentLine(t, id);
  const tools = toolsOf(id);
  return (
    <div className={`ag9-card is-${st} ${on ? 'is-sel' : ''} ${wide ? 'is-wide' : 'is-tall'}`} style={pos(box)}>
      <button
        type="button"
        className="ag9-card-hit"
        disabled={st === 'idle'}
        aria-pressed={on && selSpan?.id === id}
        aria-label={`${a.name}, ${ST_LABEL[st]}: ${line}`}
        onClick={() => onSel(id)}
      />
      <div className="ag9-card-head">
        <span className="ag9-card-ic">
          <I size={15} aria-hidden="true" />
        </span>
        <b>{a.name}</b>
        {wide && (
          <span className="ag9-card-tech">
            {AGENT_TECH[id].map((n) => (
              <Tech key={n} name={n} state="simulated" compact />
            ))}
          </span>
        )}
      </div>
      {!wide && (
        <div className="ag9-card-tech">
          {AGENT_TECH[id].map((n) => (
            <Tech key={n} name={n} state="simulated" compact />
          ))}
        </div>
      )}
      <div className="ag9-card-line">
        <StMark st={st} size={13} />
        <span>{line}</span>
      </div>
      <div className="ag9-card-tools">
        {tools.map((x) => {
          const s = toolSt(t, x.spans);
          const last = [...x.spans].reverse().find((y) => t >= y.span[0]);
          const chipOn = !!selSpan && x.spans.some((y) => y.id === selSpan.id);
          return (
            <button
              key={x.name}
              type="button"
              className={`ag9-tool is-${s.st} ${chipOn ? 'is-sel' : ''}`}
              disabled={!last}
              onClick={() => last && onSel(last.id)}
              title={x.spans[0].product ? `${x.name} · ${x.spans[0].product}` : x.name}
              aria-label={`${x.name}, ${ST_LABEL[s.st]}${x.spans.length > 1 ? `, ${s.done} / ${x.spans.length}` : ''}`}
            >
              <code dir="ltr">{x.name}</code>
              {x.spans.length > 1 && <small className="num">{s.st === 'idle' ? `×${x.spans.length}` : `${s.done}/${x.spans.length}`}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Canvas({ t, sel, onSel, motion, onOpen }: CanvasProps) {
  const { go } = useNav();
  const [ref, size] = useSize<HTMLDivElement>();
  const k = size.w ? clamp(Math.min(size.w / BASE_W, size.h / MIN_H), K_MIN, K_MAX) : 1;
  const W = size.w / k;
  const H = size.h / k;
  const L = size.w ? layout(W, H, AR) : null;
  const drafted = draftedAt(t);
  const w1 = spanById('w1').span;
  const w2 = spanById('w2').span;
  const outSt: St = t < w1[0] ? 'idle' : t >= T_END ? 'done' : 'run';
  const outLine =
    t < w1[0]
      ? tr('Not started')
      : t < w1[1]
        ? tr('Drafting · {n} of 5', { n: drafted })
        : t < w2[1]
          ? tr('Checking the citations')
          : t < T_END
            ? tr('Saving')
            : tr('Ready to decide');

  return (
    <div className="ag9-stage-box" ref={ref}>
      {L && (
        <div className="ag9-stage" style={{ width: W, height: H, transform: `scale(${k})` }}>
          <Edges L={L} t={t} motion={motion} />

          <button type="button" className="ag9-input" style={pos(L.input)} onClick={() => go('tender', T1162.id)} title={tr('Open the tender file')}>
            <FileText size={17} aria-hidden="true" />
            <span>
              <b dir="ltr">{T1162.id}</b>
              <small>{T1162.shortTitle}</small>
            </span>
            <ArrowUpRight size={14} className="flip ag9-input-go" aria-hidden="true" />
          </button>

          <Card id="coord" box={L.coord} t={t} sel={sel} onSel={onSel} />
          {SPECIALISTS.map((id, i) => (
            <Card key={id} id={id} box={L.cards[i]} t={t} sel={sel} onSel={onSel} wide />
          ))}
          <Card id="writer" box={L.writer} t={t} sel={sel} onSel={onSel} />

          {HANDOFFS.map((h) => {
            const a = L.cards[SPECIALISTS.indexOf(h.from)];
            const st = stOf(t, h.at as Span);
            const style: CSSProperties = { top: a.y + a.h, height: L.gy, [L.rtl ? 'right' : 'left']: L.rtl ? L.W - (a.x + a.w - 42) : a.x + 42 };
            return (
              <span key={h.from} className={`ag9-hand is-${st}`} style={style}>
                {h.label}
              </span>
            );
          })}

          <button type="button" className={`ag9-output is-${outSt}`} style={pos(L.output)} disabled={t < w1[0]} onClick={onOpen} aria-label={`${tr('Open the assessment')} ${ASSESSMENT.id}, ${outLine}`}>
            <FileCheck2 size={18} aria-hidden="true" />
            <span>
              <b dir="ltr">{ASSESSMENT.id}</b>
              <small>
                <StMark st={outSt} size={12} />
                {outLine}
              </small>
            </span>
          </button>

          {L.legend.h > 70 && (
            <div className="ag9-legend" style={pos(L.legend)}>
              <span className="ag9-legend-row">
                {(['run', 'wait', 'done'] as St[]).map((s) => (
                  <span key={s}>
                    <StMark st={s} size={13} /> {ST_LABEL[s]}
                  </span>
                ))}
              </span>
              <p>{tr('Select an agent or a tool to open it in the trace.')}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
