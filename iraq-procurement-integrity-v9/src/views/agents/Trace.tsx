import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { ArrowUpRight, Bot, Hourglass, Sparkles, Wrench, X } from 'lucide-react';
import { Tech, TechBar } from '../../components/tech';
import { AGENTS, ORDER, SOURCES, T_END, citeByN, depthOf, type KV, type TraceSpan } from '../../data/agentrun';
import { AR, tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { StMark } from './Canvas';
import { agentLine, agentSt, clock, secs, spanSt } from './run';

const KIND_ICON = { agent: Bot, tool: Wrench, llm: Sparkles, wait: Hourglass } as const;
const KIND_LABEL = { agent: tr('Agent'), tool: tr('Tool call'), llm: tr('Model call'), wait: tr('Wait') } as const;

/** the call as code: name(arguments) */
function Call({ s }: { s: TraceSpan }) {
  if (s.kind === 'agent')
    return (
      <>
        <code dir="ltr" className="ag9-code">
          {s.name}
        </code>
        <span className="ag9-row-who">{AGENTS[s.agent].name}</span>
      </>
    );
  return (
    <code dir="ltr" className="ag9-code">
      {s.name}
      <span className="ag9-args">({s.args})</span>
    </code>
  );
}

function Kv({ rows }: { rows: KV[] }) {
  return (
    <dl className="ag9-kv">
      {rows.map((r) => (
        <div key={r.k}>
          <dt>
            <code dir="ltr">{r.k}</code>
          </dt>
          <dd>{r.code ? <code dir="ltr">{r.v}</code> : <bdi>{r.v}</bdi>}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What the selected span took in, what it gave back, and the sources it supplied to the assessment. */
function Detail({ s, t, cite, onClose }: { s: TraceSpan; t: number; cite: number | null; onClose: () => void }) {
  const { go } = useNav();
  const st = spanSt(t, s);
  const back = st === 'done';
  const dur = (back ? s.span[1] : t) - s.span[0];
  return (
    <div className="ag9-det" role="region" aria-label={tr('Span detail')}>
      <div className="ag9-det-meta">
        <span>
          {KIND_LABEL[s.kind]} · {tr('started {t}', { t: clock(s.span[0]) })} · <span className="num">{secs(dur, AR)}</span>
          {!back && <> · {st === 'wait' ? tr('Waiting') : tr('Running')}</>}
        </span>
        {s.product && <Tech name={s.product} state="simulated" compact />}
        <button type="button" className="ag9-det-x" onClick={onClose} aria-label={tr('Close the detail')} title={tr('Close the detail')}>
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <section>
        <h3>{tr('Input')}</h3>
        <Kv rows={s.input} />
        {s.sql && (
          <pre className="ag9-sql" dir="ltr" tabIndex={0} aria-label={tr('Query sent')}>
            <code>{s.sql}</code>
          </pre>
        )}
      </section>
      <section>
        <h3>{tr('Output')}</h3>
        {back ? (
          <>
            <Kv rows={s.output} />
            {s.table && (
              <div className="ag9-tbl-wrap">
                <table className="ag9-tbl">
                  <thead>
                    <tr>
                      {s.table.cols.map((c) => (
                        <th key={c} scope="col">
                          {/^[a-z_]+$/.test(c) ? <code dir="ltr">{c}</code> : c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.table.rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((c, j) => (
                          <td key={j}>
                            <bdi>{c}</bdi>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {s.table.note && <small>{s.table.note}</small>}
              </div>
            )}
          </>
        ) : (
          <p className="ag9-det-none">{st === 'wait' ? tr('Waiting for another agent') : tr('Nothing returned yet')}</p>
        )}
      </section>
      {s.cites.length > 0 && (
        <section>
          <h3>{tr('Sources cited in the assessment')}</h3>
          <ul className="ag9-srcs">
            {s.cites.map((n) => {
              const c = citeByN(n);
              const src = SOURCES[c.source];
              return (
                <li key={n} className={cite === n ? 'is-on' : ''}>
                  <span className="ag9-cite is-ok num" aria-hidden="true">
                    {n}
                  </span>
                  <span className="ag9-src-main">
                    <b>{c.at}</b>
                    <span>
                      {src.name} · <code dir="ltr">{src.where}</code>
                    </span>
                  </span>
                  <button type="button" className="ag9-src-go" onClick={() => go(src.link.to.tab, src.link.to.id ?? null, src.link.to.sub ?? null, src.link.to.q)}>
                    {src.link.label}
                    <ArrowUpRight size={13} className="flip" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

/**
 * The run as an ADK trace: the coordinator, each agent under it, and each tool or model call under its agent.
 * Rows appear as their span starts; each shows the call with its arguments, what came back, how long it took,
 * where it sits in the run, and the citations it supplies. One row at a time opens its detail.
 */
export function Trace({ t, sel, cite, onSel, playing }: { t: number; sel: string | null; cite: number | null; onSel: (id: string | null) => void; playing: boolean }) {
  const list = useRef<HTMLOListElement>(null);
  const touched = useRef(0);
  const rows = ORDER.filter((s) => t >= s.span[0]);
  const newest = rows.reduce<TraceSpan | null>((a, s) => (!a || s.span[0] > a.span[0] ? s : a), null);

  // while the run plays, the newest span stays in view, unless the reader has just scrolled the list themselves
  useEffect(() => {
    const box = list.current;
    if (!box || !playing || sel || !newest || Date.now() - touched.current < 2500) return;
    const el = box.querySelector<HTMLElement>(`[data-span="${newest.id}"]`);
    if (!el) return;
    const top = el.offsetTop - box.offsetTop;
    const bottom = top + el.offsetHeight;
    if (bottom > box.scrollTop + box.clientHeight - 8) box.scrollTo({ top: bottom - box.clientHeight + 24, behavior: 'smooth' });
    else if (top < box.scrollTop) box.scrollTo({ top: top - 8, behavior: 'smooth' });
  }, [newest?.id, playing, sel]); // eslint-disable-line react-hooks/exhaustive-deps

  // a span picked on the canvas or from a citation is brought into view with its detail
  useLayoutEffect(() => {
    const box = list.current;
    if (!box || !sel) return;
    const el = box.querySelector<HTMLElement>(`[data-span="${sel}"]`);
    if (!el) return;
    const top = el.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + Math.min(el.offsetHeight, box.clientHeight * 0.8) > box.scrollTop + box.clientHeight) box.scrollTo({ top: Math.max(0, top - 10) });
  }, [sel, cite]);

  const total = ORDER.length;
  return (
    <section className="panel ag9-trace" aria-labelledby="ag9-trace-h">
      <header className="ag9-tr-head">
        <div className="ag9-tr-title">
          <h2 id="ag9-trace-h">{tr('Execution trace')}</h2>
          <span className="ag9-tr-count num">
            {tr('{n} of {m} spans', { n: rows.length, m: total })} · {clock(t)}
          </span>
        </div>
        <TechBar
          items={[
            { name: 'Agent Development Kit', state: 'simulated' },
            { name: 'Agent Runtime', state: 'simulated' },
          ]}
        />
        <p className="ag9-tr-note">{tr('A scripted run on synthetic data. No service is called.')}</p>
      </header>

      <div className="ag9-tr-cols" aria-hidden="true">
        <span>{tr('Span')}</span>
        <span>{tr('Duration')}</span>
        <span className="ag9-tr-axis" dir="ltr">
          <span>{clock(0)}</span>
          <span>{clock(T_END)}</span>
        </span>
      </div>

      <ol
        className="ag9-tr-list fit-scroll"
        ref={list}
        onWheel={() => (touched.current = Date.now())}
        onTouchMove={() => (touched.current = Date.now())}
        onKeyDown={(e) => e.key === 'Escape' && sel && onSel(null)}
      >
        {rows.map((s) => {
          const st = s.kind === 'agent' ? agentSt(t, s.agent) : spanSt(t, s);
          const I = KIND_ICON[s.kind];
          const on = sel === s.id;
          const dur = (st === 'done' ? s.span[1] : t) - s.span[0];
          const depth = depthOf(s);
          const what = st === 'done' ? s.result : s.kind === 'agent' ? agentLine(t, s.agent) : st === 'wait' ? AGENTS[s.agent].wait?.what : (s.doing ?? AGENTS[s.agent].role);
          const bar: CSSProperties = { '--a': s.span[0] / T_END, '--w': Math.max(0.004, (Math.min(t, s.span[1]) - s.span[0]) / T_END) } as CSSProperties;
          return (
            <li key={s.id} data-span={s.id} className={`ag9-li is-${s.kind} ${on ? 'is-open' : ''}`} style={{ '--d': depth } as CSSProperties}>
              <button type="button" className={`ag9-row is-${st} ${on ? 'is-sel' : ''}`} aria-expanded={on} onClick={() => onSel(on ? null : s.id)}>
                <span className="ag9-row-ic" title={KIND_LABEL[s.kind]}>
                  <I size={14} aria-hidden="true" />
                  <span className="vh">{KIND_LABEL[s.kind]}</span>
                </span>
                <span className="ag9-row-main">
                  <span className="ag9-row-call">
                    <Call s={s} />
                  </span>
                  <span className="ag9-row-res">
                    {st !== 'done' && <StMark st={st} size={12} />}
                    <span className="ag9-row-what">{what}</span>
                    {st === 'done' &&
                      s.cites.map((n) => (
                        <span key={n} className="ag9-cite is-ok num" title={citeByN(n).at}>
                          {n}
                        </span>
                      ))}
                  </span>
                </span>
                <span className={`ag9-row-dur num ${st !== 'done' ? 'is-now' : ''}`}>{secs(dur, AR)}</span>
                <span className="ag9-wf" dir="ltr" aria-hidden="true">
                  <i style={bar} className={`is-${s.kind} st-${st}`} />
                </span>
              </button>
              {on && <Detail s={s} t={t} cite={cite} onClose={() => onSel(null)} />}
            </li>
          );
        })}
      </ol>
      {rows.length === 0 && <p className="ag9-tr-empty">{tr('The trace fills as the run plays.')}</p>}
    </section>
  );
}
