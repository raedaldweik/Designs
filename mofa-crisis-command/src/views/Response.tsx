import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  ArrowUpRight, Ban, Check, ChevronDown, Code2, Crosshair, FileText, Package, Plane, Radar, RotateCcw, ShieldCheck, UserCheck, UsersRound, Workflow,
} from 'lucide-react';
import {
  ADVISORY, AGENTS, AID_PACKAGE, APPROVALS, EVAC_OPTIONS, GANTT, READINESS, SITREP, SMS, TRACE, agentById, type AgentId, type Approval, type TraceStep,
} from '../data/agents';
import { HERO_ID, STAGES, crisisById } from '../data/crises';
import { AiTag, Flag, Panel, Seg, SevChip, SimTag, useNow } from '../components/ui';
import { SegBar, Sparkline } from '../components/charts/Charts';
import { dohaClock, fmtInt, tPlus, tPlusMin } from '../lib/format';
import type { Decisions } from '../App';
import aircraft from '../assets/mofa/evacuation-aircraft@2x.jpg';

const ICON: Record<AgentId, typeof Radar> = {
  coordinator: Workflow, sentinel: Radar, exposure: Crosshair, consular: UsersRound, logistics: Plane, relief: Package, briefing: FileText, human: UserCheck,
};

function Avatar({ id, size = 30 }: { id: AgentId; size?: number }) {
  const a = agentById(id);
  const I = ICON[id];
  return (
    <span className={`avatar ${id === 'human' ? 'human' : ''}`} style={{ width: size, height: size, ['--a' as string]: a.color }}>
      <I size={size * 0.5} strokeWidth={2} />
    </span>
  );
}

const LOAD = Date.now();

export function Response({
  decisions, setDecisions, onOpenFile,
}: {
  decisions: Decisions; setDecisions: Dispatch<SetStateAction<Decisions>>; onOpenFile: () => void;
}) {
  const hero = crisisById(HERO_ID)!;
  const now = useNow();
  const elapsedMin = hero.detectedMinsAgo + (now - LOAD) / 60000;
  const [visible, setVisible] = useState(TRACE.length);
  const [replaying, setReplaying] = useState(false);
  const [openSql, setOpenSql] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>('evac');
  const [evac, setEvac] = useState('A');
  const [lang, setLang] = useState<'en' | 'ar'>('ar');
  const scroller = useRef<HTMLDivElement>(null);

  /* replay: reveal the run step by step */
  useEffect(() => {
    if (!replaying) return;
    if (visible >= TRACE.length) {
      setReplaying(false);
      return;
    }
    const id = window.setTimeout(() => setVisible((v) => v + 1), visible === 0 ? 350 : 620);
    return () => window.clearTimeout(id);
  }, [replaying, visible]);

  /* human decisions append to the run */
  const steps = useMemo(() => {
    const base: (TraceStep & { live?: boolean; rejected?: boolean })[] = TRACE.slice(0, visible);
    if (visible < TRACE.length) return base;
    const decided = APPROVALS.filter((a) => decisions[a.id]).sort((a, b) => decisions[a.id]!.at - decisions[b.id]!.at);
    for (const a of decided) {
      const d = decisions[a.id]!;
      const t = hero.detectedMinsAgo + (d.at - LOAD) / 60000;
      base.push({ t, agent: 'human', kind: 'human', title: `${d.state === 'approved' ? 'Approved' : 'Rejected'}: ${a.title}`, detail: d.state === 'approved' ? a.effect + '.' : 'Returned to the agent with a request to revise.', live: true, rejected: d.state === 'rejected' });
      if (d.state === 'approved') base.push({ t: t + 0.2, agent: a.after.agent, kind: 'agent', title: a.after.title, detail: a.after.detail, tools: a.after.tools, live: true });
    }
    return base;
  }, [visible, decisions, hero.detectedMinsAgo]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: replaying || steps.length > TRACE.length ? 'smooth' : 'auto' });
  }, [steps.length, replaying]);

  const pending = APPROVALS.filter((a) => !decisions[a.id]);
  const decide = (a: Approval, state: 'approved' | 'rejected') => {
    setDecisions((d) => ({ ...d, [a.id]: { state, at: Date.now() } }));
    setOpen(pending.find((p) => p.id !== a.id)?.id ?? null);
  };
  const approved = (id: string) => decisions[id]?.state === 'approved';
  const stage = Math.min(STAGES.length - 1, hero.stage + (approved('evac') || approved('aid') ? 1 : 0));

  const agentStatus = (id: AgentId): { text: string; cls: string } => {
    const own = APPROVALS.filter((a) => a.agent === id);
    if (own.some((a) => !decisions[a.id])) return { text: 'Awaiting approval', cls: 'warn' };
    if (own.some((a) => approved(a.id))) return { text: 'Executing', cls: 'live' };
    if (id === 'coordinator') return { text: pending.length ? 'Orchestrating' : 'Monitoring', cls: 'live' };
    if (id === 'sentinel') return { text: 'Watching aftershocks', cls: 'live' };
    return { text: 'Idle', cls: '' };
  };

  const cit = hero.citizens;
  const checkin = [
    { key: 'Confirmed safe', value: cit.safe, color: 'var(--c-aqua)' },
    { key: 'Contacted', value: cit.contacted, color: 'var(--c-blue)' },
    { key: 'Needs help', value: cit.assist, color: 'var(--c-gold)' },
    { key: 'Not reached', value: cit.unreachable, color: 'var(--c-rose)' },
  ];
  const responses = useMemo(() => Array.from({ length: 24 }, (_, i) => Math.round((cit.safe + cit.assist + cit.contacted) * (1 - Math.exp(-i / 5.5)))), [cit]);

  return (
    <div className="view response">
      {/* mission header: who, how long, how far */}
      <header className="resp-hero">
        <div className="resp-id">
          <p className="eyebrow">Active response · {hero.id} · playbook SOP-NAT-02</p>
          <h1 className="display">{hero.title}</h1>
          <p className="resp-where"><Flag iso2={hero.iso2} size={18} />{hero.place} · sudden-onset natural disaster <SevChip sev={hero.severity} /></p>
        </div>
        <div className="resp-clock ticks">
          <span className="label">Since first signal</span>
          <b className="num">{tPlus(elapsedMin * 60)}</b>
        </div>
        <div className="resp-stage">
          <ol className="stepper">
            {STAGES.map((s, i) => (
              <li key={s} className={i < stage ? 'done' : i === stage ? 'now' : ''}>
                <i>{i < stage && <Check size={10} strokeWidth={3.2} />}</i>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <button className="btn gold" onClick={onOpenFile}>Open crisis file <ArrowUpRight size={14} /></button>
        </div>
      </header>

      <div className="resp-grid">
        {/* agent team */}
        <Panel className="team bare" title="Agent team" right={<AiTag kind="agent" label="7 agents" />}>
          <ul className="team-list">
            {AGENTS.map((a) => {
              const st = agentStatus(a.id);
              return (
                <li key={a.id} className={a.id === 'coordinator' ? 'lead' : ''}>
                  <Avatar id={a.id} />
                  <div>
                    <div className="t-top"><b>{a.name}</b><span className={`chip ${st.cls}`}>{st.text}</span></div>
                    <span>{a.role}</span>
                    <div className="tools">{a.tools.map((t) => <code key={t}>{t}</code>)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="guard">
            <ShieldCheck size={16} />
            <span><b>Human in the loop.</b> Agents read, analyse and draft. Anything that leaves the building — a message, a booking, a payment — waits for a named officer.</span>
          </div>
        </Panel>

        {/* live trace */}
        <Panel
          className="trace"
          title="Agent run"
          sub={`${steps.length} steps · ${new Set(steps.flatMap((s) => s.tools ?? [])).size} tool calls`}
          right={
            <>
              <SimTag label="Scripted run" />
              <button className="btn sm" onClick={() => { setVisible(0); setReplaying(true); }} disabled={replaying}>
                <RotateCcw size={12} /> {replaying ? 'Replaying…' : 'Replay run'}
              </button>
            </>
          }
        >
          <div className="trace-scroll" ref={scroller}>
            <ol className="trace-list">
              {steps.map((s, i) => {
                const a = agentById(s.agent);
                const ap = s.approval ? decisions[s.approval] : undefined;
                return (
                  <li key={i} className={`${s.kind} ${s.live ? 'livestep' : ''}`} style={{ ['--a' as string]: a.color }}>
                    <time className="num">{s.live ? dohaClock(hero.detectedMinsAgo - s.t, LOAD) : tPlusMin(s.t)}</time>
                    <Avatar id={s.agent} size={28} />
                    <div className="step">
                      <div className="step-h">
                        <span className="who">{a.name}</span>
                        <AiTag kind={s.kind} label={s.kind === 'sql' ? 'SQL' : s.kind === 'ml' ? 'ML' : undefined} />
                        {s.approval && (
                          <span className={`chip ${ap ? (ap.state === 'approved' ? 'ok' : 'warn') : 'warn'}`}>
                            {ap ? (ap.state === 'approved' ? 'Approved' : 'Rejected') : 'Needs approval'}
                          </span>
                        )}
                      </div>
                      <b>{s.title}</b>
                      <p>{s.detail}</p>
                      {(s.tools || s.out) && (
                        <div className="step-meta">
                          {s.tools?.map((t) => <code key={t}>{t}</code>)}
                          {s.out?.map(([k, v]) => <span className="kv" key={k}>{k}<b>{v}</b></span>)}
                          {s.sql && (
                            <button className="sql-toggle" onClick={() => setOpenSql(openSql === i ? null : i)}>
                              <Code2 size={12} /> {openSql === i ? 'Hide' : 'View'} SQL
                            </button>
                          )}
                        </div>
                      )}
                      {s.sql && openSql === i && <pre className="codeblock">{s.sql}</pre>}
                    </div>
                  </li>
                );
              })}
              {!replaying && (
                <li className="agent waiting" style={{ ['--a' as string]: agentById('coordinator').color }}>
                  <time className="num">now</time>
                  <Avatar id="coordinator" size={28} />
                  <div className="step">
                    <b>{pending.length ? `Waiting on ${pending.length} decision${pending.length > 1 ? 's' : ''}` : 'All decisions taken — executing the plan'}</b>
                    <p>{pending.length ? 'No further external action will be taken until an officer approves.' : 'Agents are carrying out approved actions and will report on each milestone.'}</p>
                  </div>
                </li>
              )}
            </ol>
          </div>
        </Panel>

        {/* approvals */}
        <Panel className="approvals raised" title="Awaiting your decision" right={<span className={`chip ${pending.length ? 'warn' : 'ok'}`}>{pending.length ? `${pending.length} pending` : 'All clear'}</span>}>
          <div className="ap-list">
            {APPROVALS.map((a) => {
              const d = decisions[a.id];
              const isOpen = open === a.id;
              return (
                <article key={a.id} className={`ap ${d ? d.state : ''} ${isOpen ? 'open' : ''}`}>
                  <button className="ap-h" onClick={() => setOpen(isOpen ? null : a.id)} aria-expanded={isOpen}>
                    <Avatar id={a.agent} size={26} />
                    <span>
                      <b>{a.title}</b>
                      <small>Proposed by {agentById(a.agent).name}</small>
                    </span>
                    {d ? <span className={`chip ${d.state === 'approved' ? 'ok' : 'warn'}`}>{d.state === 'approved' ? <Check size={11} strokeWidth={3} /> : <Ban size={11} />}{d.state === 'approved' ? 'Approved' : 'Rejected'}</span> : <ChevronDown size={15} className="chev" />}
                  </button>
                  {isOpen && (
                    <div className="ap-body">
                      <p>{a.summary}</p>

                      {a.id === 'evac' && (
                        <div className="opts" role="radiogroup" aria-label="Evacuation options">
                          {EVAC_OPTIONS.map((o) => (
                            <button key={o.id} role="radio" aria-checked={evac === o.id} className={evac === o.id ? 'on' : ''} onClick={() => setEvac(o.id)} disabled={!!d}>
                              <span className="opt-id">{o.id}</span>
                              <span className="opt-main">
                                <b>{o.name}{o.recommended && <em>Recommended</em>}</b>
                                <small>{o.detail}</small>
                                <small className="opt-facts"><span>{o.eta}</span><span>{o.cost}</span><span>{o.risk}</span></small>
                              </span>
                              <span className="opt-score"><b className="num">{o.score}</b><small>fit</small></span>
                            </button>
                          ))}
                        </div>
                      )}

                      {a.id === 'aid' && (
                        <table className="ans-table pkg">
                          <tbody>
                            {AID_PACKAGE.map((p) => (
                              <tr key={p.item}>
                                <td><b>{p.item}</b><small>{p.detail}</small></td>
                                <td className="r num">${p.usd.toFixed(1)}M</td>
                              </tr>
                            ))}
                            <tr className="total"><td>Total</td><td className="r num">${AID_PACKAGE.reduce((s, p) => s + p.usd, 0).toFixed(1)}M</td></tr>
                          </tbody>
                        </table>
                      )}

                      {(a.id === 'advisory' || a.id === 'sitrep') && (
                        <div className="draft">
                          <div className="draft-h">
                            <AiTag kind="genai" label="Draft" />
                            <span className="sp" />
                            <Seg value={lang} onChange={setLang} options={[{ v: 'ar', label: 'عربي' }, { v: 'en', label: 'EN' }]} />
                          </div>
                          {a.id === 'advisory' ? (
                            <p className={lang === 'ar' ? 'ar' : ''} lang={lang}>{ADVISORY[lang]}</p>
                          ) : (
                            <ul className={`keypoints ${lang === 'ar' ? 'ar' : ''}`} lang={lang}>
                              {SITREP[lang].map((x) => <li key={x}>{x}</li>)}
                            </ul>
                          )}
                        </div>
                      )}

                      <div className="ap-effect"><span className="label">On approval</span>{a.effect}</div>
                      {!d ? (
                        <div className="ap-actions">
                          <button className="btn primary" onClick={() => decide(a, 'approved')}><Check size={14} strokeWidth={2.6} /> Approve{a.id === 'evac' ? ` option ${evac}` : ''}</button>
                          <button className="btn" onClick={() => decide(a, 'rejected')}>Send back</button>
                        </div>
                      ) : (
                        <div className="ap-done">{d.state === 'approved' ? 'Approved' : 'Sent back'} by duty officer · {dohaClock(0, d.at)} AST · recorded in the audit log</div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </Panel>
      </div>

      <div className="resp-bottom">
        <section className="panel fleet">
          <span className="ready-img" style={{ backgroundImage: `url(${aircraft})` }} />
          <div className="fleet-body">
            <span className="label">Evacuation readiness</span>
            <span className="ready-row">
              <b className="num">{Math.round(READINESS.pct * 100)}%</b>
              <span className="meter mint"><i style={{ width: `${READINESS.pct * 100}%` }} /></span>
            </span>
            <ul className="ready-list">
              {READINESS.items.map((x) => <li key={x.k}><span>{x.k}</span><b>{x.v}</b></li>)}
            </ul>
          </div>
        </section>

        <Panel className="bare" title="Citizen check-in" sub={`${fmtInt(cit.inArea)} citizens · sent ${tPlusMin(12.8)}`} right={<AiTag kind="sql" label="Registry" />}>
          <div className="pb checkin">
            <SegBar parts={checkin} tall fmt={fmtInt} labelFor={(p) => fmtInt(p.value)} />
            <div className="legend">{checkin.map((p) => <span key={p.key}><i style={{ background: p.color }} />{p.key}</span>)}</div>
            <div className="checkin-row">
              <div>
                <span className="label">Replies since send</span>
                <Sparkline data={responses} color="var(--c-aqua)" height={44} />
              </div>
              <blockquote className="sms" lang="ar">
                <span className="ar">{SMS.ar}</span>
              </blockquote>
            </div>
          </div>
        </Panel>

        <Panel className="bare" title="Next 24 hours" sub="planned movements" right={<AiTag kind="agent" label="Plan" />}>
          <div className="pb gantt">
            {GANTT.map((g) => {
              const on = approved(g.lane === 'evac' ? 'evac' : 'aid');
              return (
                <div className="g-row" key={g.key}>
                  <span>{g.key}</span>
                  <div className="g-track">
                    <i
                      className={`${g.lane} ${on ? 'on' : ''}`}
                      style={{ left: `${(g.from / 24) * 100}%`, width: `${((g.to - g.from) / 24) * 100}%` }}
                      title={`${g.note} · +${g.from} h to +${g.to} h${on ? '' : ' · pending approval'}`}
                    />
                  </div>
                </div>
              );
            })}
            <div className="g-axis"><span /> <div><em>Now</em><em>+6 h</em><em>+12 h</em><em>+18 h</em><em>+24 h</em></div></div>
            <div className="legend">
              <span><i style={{ background: 'var(--c-orange)' }} />Relief</span>
              <span><i style={{ background: 'var(--c-blue)' }} />Evacuation</span>
              <span><i className="pend" />Pending approval</span>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
