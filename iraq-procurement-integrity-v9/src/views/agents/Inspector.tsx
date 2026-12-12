import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight, Banknote, MessagesSquare, Satellite, Scale, Workflow, X } from 'lucide-react';
import {
  AGENTS, CLAIMS, COORD, REQUEST, SOURCES, agentById, toolById, type Agent, type AgentId, type KV, type SourceId, type Tool,
} from '../../data/agentrun';
import { WASIT } from '../../data/story';
import { tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { clock, agentSt, coordSt, reconSt, toolSt, type St } from './run';
import { AGENT_ICON, MarkChip, MARK_META, SOURCE_ICON, Status, srcState, type Sel } from './Canvas';

/** The detail of what is selected on the canvas: an agent's task, its tool calls, its sources and its finding;
    the coordinator's plan; a source and who read it; the claims set side by side; the request. */
export function Inspector({ sel, t, onSel }: { sel: Exclude<Sel, null>; t: number; onSel: (s: Sel) => void }) {
  const [kind, id] = sel.includes(':') ? (sel.split(':') as [string, string]) : [sel, ''];
  let body: ReactNode = null;
  let head: { icon: typeof X; name: string; st?: St; stLabel?: string; sub?: string } = { icon: Workflow, name: '' };

  if (kind === 'request') {
    head = { icon: Banknote, name: `${tr('Payment request')} ${REQUEST.id}`, sub: REQUEST.title };
    body = <RequestBody />;
  } else if (kind === 'coord') {
    head = { icon: Workflow, name: COORD.name, st: coordSt(t), sub: COORD.role };
    body = <CoordBody t={t} onSel={onSel} />;
  } else if (kind === 'recon') {
    head = { icon: Scale, name: tr('Reconciliation'), st: reconSt(t), sub: tr('The findings set side by side') };
    body = <ReconBody t={t} />;
  } else if (kind === 'src') {
    const s = SOURCES[id as SourceId];
    head = { icon: SOURCE_ICON[s.kind], name: s.name, sub: tr('Source') };
    body = <SourceBody id={id as SourceId} t={t} onSel={onSel} />;
  } else {
    const tool = kind === 'tool' ? toolById(id) : undefined;
    const a = agentById((tool?.agent ?? kind) as AgentId);
    head = { icon: AGENT_ICON[a.id], name: a.name, st: agentSt(t, a), sub: a.role };
    body = <AgentBody a={a} t={t} focus={tool?.id} onSel={onSel} />;
  }
  const I = head.icon;
  return (
    <>
      <header className="ag-ins-head">
        <span className="ag-ic is-gold">
          <I size={15} />
        </span>
        <div className="ag-ins-title">
          <h2 id="ag-side-h">{head.name}</h2>
          {head.sub && <span>{head.sub}</span>}
        </div>
        {head.st && <Status st={head.st} />}
        <button type="button" className="ag-x" onClick={() => onSel(null)} aria-label={tr('Back to the briefing')} title={tr('Back to the briefing')}>
          <X size={15} />
        </button>
      </header>
      <div className="ag-ins-body fit-scroll" tabIndex={0} aria-label={tr('Detail of {x}', { x: head.name })}>
        {body}
      </div>
      <footer className="ag-ins-foot">
        <button type="button" className="btn ghost sm" onClick={() => onSel(null)}>
          <ArrowLeft size={13} className="flip" /> {tr('Back to the briefing')}
        </button>
      </footer>
    </>
  );
}

function Pairs({ rows, code }: { rows: KV[]; code?: boolean }) {
  return (
    <dl className={`ag-kv ${code ? 'is-code' : ''}`}>
      {rows.map((r) => (
        <div key={r.k}>
          <dt dir={code ? 'auto' : undefined}>{r.k}</dt>
          <dd>{r.v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Go({ to, children }: { to: { tab: Parameters<ReturnType<typeof useNav>['go']>[0]; id?: string; sub?: string; q?: Record<string, string> }; children: ReactNode }) {
  const { go } = useNav();
  return (
    <button type="button" className="ag-link" onClick={() => go(to.tab, to.id ?? null, to.sub ?? null, to.q)}>
      {children} <ArrowUpRight size={12} className="flip" />
    </button>
  );
}

function Illustrative() {
  return <span className="ag-illus">{tr('Illustrative')}</span>;
}

function ToolCard({ x, t, focus }: { x: Tool; t: number; focus: boolean }) {
  const st = toolSt(t, x);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (focus) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [focus]);
  return (
    <li ref={ref} className={`ag-call is-${st} ${focus ? 'is-focus' : ''}`}>
      <div className="ag-call-head">
        <code dir="ltr">{x.name}</code>
        <span className="ag-call-time num" dir="ltr">
          {clock(x.span[0])}–{clock(x.span[1])}
        </span>
        <Status st={st} />
      </div>
      <div className="ag-io">
        <span className="ag-io-k">{tr('Input')}</span>
        <Pairs rows={x.input} code />
      </div>
      <div className={`ag-io ${st === 'done' ? '' : 'is-pending'}`}>
        <span className="ag-io-k">{tr('Output')}</span>
        {st === 'done' ? <Pairs rows={x.output} code /> : <span className="ag-io-wait">{st === 'run' ? tr('Running') : tr('Not called yet')}</span>}
      </div>
      {x.reads.length > 0 && (
        <div className="ag-call-reads">
          {tr('Reads')}: {x.reads.map((s) => SOURCES[s].name).join(' · ')}
        </div>
      )}
    </li>
  );
}

function AgentBody({ a, t, focus, onSel }: { a: Agent; t: number; focus?: string; onSel: (s: Sel) => void }) {
  const st = agentSt(t, a);
  return (
    <>
      <section className="ag-sec">
        <h3>{tr('Task from the coordinator')}</h3>
        <p>{a.task}</p>
      </section>
      <section className="ag-sec">
        <h3>
          {tr('Tool calls')} <span className="num">{a.tools.length}</span>
        </h3>
        {st === 'wait' && <p className="ag-note">{a.wait!.long}</p>}
        <ol className="ag-calls">
          {a.tools.map((x) => (
            <ToolCard key={x.id} x={x} t={t} focus={focus === x.id} />
          ))}
        </ol>
      </section>
      <section className="ag-sec">
        <h3>{tr('Sources')}</h3>
        <ul className="ag-srcs">
          {a.sources.map((s) => {
            const src = SOURCES[s];
            const I = SOURCE_ICON[src.kind];
            return (
              <li key={s}>
                <button type="button" className="ag-src-row" onClick={() => onSel(`src:${s}`)}>
                  <I size={13} aria-hidden="true" />
                  <b>{src.name}</b>
                </button>
                <Pairs rows={src.refs} />
                <Go to={src.link.to}>{src.link.label}</Go>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="ag-sec">
        <h3>{tr('Finding returned')}</h3>
        {st === 'done' ? (
          <>
            <p className="ag-finding">{a.finding}</p>
            <p className="ag-conf">
              {a.conf !== null ? (
                <>
                  {tr('Confidence')} <b className="num">{Math.round(a.conf * 100)}%</b> <Illustrative />
                  <span className="ag-conf-note">{a.confNote}</span>
                </>
              ) : (
                <span className="ag-conf-note">{a.confNote}</span>
              )}
            </p>
          </>
        ) : (
          <p className="ag-muted">{tr('Nothing returned yet')}</p>
        )}
      </section>
    </>
  );
}

function CoordBody({ t, onSel }: { t: number; onSel: (s: Sel) => void }) {
  return (
    <>
      <section className="ag-sec">
        <h3>{tr('The request')}</h3>
        <p>{COORD.task}</p>
      </section>
      <section className="ag-sec">
        <h3>{tr('The plan')}</h3>
        <ol className="ag-plan">
          {AGENTS.map((a) => {
            const I = AGENT_ICON[a.id];
            return (
              <li key={a.id}>
                <button type="button" className="ag-plan-row" onClick={() => onSel(a.id)}>
                  <I size={13} aria-hidden="true" />
                  <b>{a.name}</b>
                  <Status st={agentSt(t, a)} />
                </button>
                <p>{a.task}</p>
              </li>
            );
          })}
        </ol>
        <p className="ag-then">{COORD.then}</p>
      </section>
      <section className="ag-sec">
        <h3>{tr('What it did')}</h3>
        <ol className="ag-acts">
          {COORD.acts.map((x) => {
            const st: St = t < x.span[0] ? 'idle' : t < x.span[1] ? 'run' : 'done';
            return (
              <li key={x.label} className={`is-${st}`}>
                <span className="num" dir="ltr">
                  {clock(x.span[0])}
                </span>
                <span>{x.label}</span>
                <Status st={st} />
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}

function ReconBody({ t }: { t: number }) {
  const marked = CLAIMS.filter((c) => t >= c.at);
  return (
    <>
      <section className="ag-sec">
        <p>{tr('The coordinator sets what each agent returned against the others and marks where they agree and where they differ. A difference is a question to verify, not a finding.')}</p>
        {marked.length > 0 && (
          <p className="ag-sum">
            {(['gap', 'person', 'agree', 'clear'] as const).map((m) => {
              const n = marked.filter((c) => c.mark === m).length;
              return n ? (
                <span key={m}>
                  <b className="num">{n}</b> {MARK_META[m].label}
                </span>
              ) : null;
            })}
          </p>
        )}
      </section>
      <ol className="ag-claims">
        {CLAIMS.map((c) => {
          const ready = t >= c.ready;
          const on = t >= c.at;
          return (
            <li key={c.id} className={`ag-claim ${ready ? '' : 'is-wait'}`}>
              <div className="ag-claim-head">
                <b>{c.label}</b>
                {on ? <MarkChip mark={c.mark} /> : <span className="ag-muted">{ready ? tr('Not compared yet') : tr('Waiting for findings')}</span>}
              </div>
              {ready && (
                <ul className="ag-claim-sides">
                  {[c.a, c.b].filter((s): s is NonNullable<typeof s> => !!s).map((s, i) => {
                    const I = AGENT_ICON[s.by];
                    return (
                      <li key={i}>
                        <I size={12} aria-hidden="true" />
                        <span>{s.long}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {on && (
                <p className="ag-claim-note">
                  <b>{c.result}.</b> {c.note}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

function SourceBody({ id, t, onSel }: { id: SourceId; t: number; onSel: (s: Sel) => void }) {
  const s = SOURCES[id];
  const users = AGENTS.filter((a) => a.sources.includes(id));
  const st = srcState(t, id);
  return (
    <>
      <section className="ag-sec">
        <Pairs rows={s.refs} />
        <Go to={s.link.to}>{s.link.label}</Go>
      </section>
      <section className="ag-sec">
        <h3>{tr('Read by')}</h3>
        <ul className="ag-plan">
          {users.map((a) => {
            const I = AGENT_ICON[a.id];
            return (
              <li key={a.id}>
                <button type="button" className="ag-plan-row" onClick={() => onSel(a.id)}>
                  <I size={13} aria-hidden="true" />
                  <b>{a.name}</b>
                  <Status st={st === 'run' ? 'run' : st === 'done' ? 'done' : 'idle'} label={st === 'run' ? tr('Reading') : st === 'done' ? tr('Already read') : tr('Not read yet')} />
                </button>
                <p>
                  {a.tools
                    .filter((x) => x.reads.includes(id))
                    .map((x) => x.name)
                    .map((n) => (
                      <code key={n} dir="ltr" className="ag-inline-code">
                        {n}
                      </code>
                    ))}
                </p>
              </li>
            );
          })}
        </ul>
      </section>
      {s.kind === 'scene' && <p className="ag-muted ag-sec">{WASIT.caveat}</p>}
    </>
  );
}

function RequestBody() {
  const rows: KV[] = [
    { k: tr('Amount'), v: REQUEST.amount },
    { k: tr('Raised on'), v: `${tr('Certificate 6')} · ${WASIT.certificate.date}` },
    { k: tr('Contract'), v: REQUEST.contract },
    { k: tr('Contractor'), v: REQUEST.contractor },
    { k: tr('Status'), v: REQUEST.status },
  ];
  return (
    <>
      <section className="ag-sec">
        <Pairs rows={rows} />
      </section>
      <section className="ag-sec">
        <h3>{tr('Where this came from')}</h3>
        <p>
          <MessagesSquare size={13} className="ag-inl-ic" aria-hidden="true" /> {tr('Asked in Ask')}: {REQUEST.ask}
        </p>
        <div className="ag-links">
          <Go to={{ tab: 'ask', q: { q: 'exposure' } }}>{tr('Open the question')}</Go>
          <Go to={{ tab: 'projects', id: REQUEST.project }}>
            <Satellite size={12} aria-hidden="true" /> {tr('Open the project')}
          </Go>
        </div>
      </section>
    </>
  );
}
