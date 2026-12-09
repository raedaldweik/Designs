import { useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, PenLine, Radar, RotateCcw, Scale, ScanText, ShieldCheck, Undo2, UserCheck, Waypoints, Workflow } from 'lucide-react';
import type { Decisions } from '../App';
import { MinistryGlyph } from '../components/ministry';
import { AiTag, Money, Panel, Score, SevChip, SimTag, useNow, type AiKind } from '../components/ui';
import { ACTIVE_STAGE, AGENTS, APPROVALS, OPEN_CASES, REGISTER, RESOLVED_YTD, STAGE_COUNTS, STAGES, STEPS, type Approval } from '../data/cases';
import { HERO, HERO_ID, tenderById } from '../data/tenders';
import { baghdadTime, countdown, iqd, sevOf } from '../lib/format';

const ICON = { workflow: Workflow, radar: Radar, scan: ScanText, scale: Scale, network: Waypoints, pen: PenLine } as const;
const STEP_ICON: Record<string, typeof Workflow> = { Sentinel: Radar, 'Case Coordinator': Workflow, 'Document Analyst': ScanText, 'Price Benchmarker': Scale, 'Network Analyst': Waypoints, 'Case Writer': PenLine };

export function CaseDesk({ decisions, setDecisions, onOpenFile }: { decisions: Decisions; setDecisions: (f: (d: Decisions) => Decisions) => void; onOpenFile: () => void }) {
  const now = useNow();
  const t = tenderById(HERO_ID)!;
  const left = countdown((HERO.deadline - now) / 1000);
  const pending = APPROVALS.filter((a) => !decisions[a.id]);
  const [open, setOpen] = useState<string>(APPROVALS[0].id);
  const [steps, setSteps] = useState(STEPS.length);

  const replay = () => {
    setSteps(0);
    STEPS.forEach((_, i) => setTimeout(() => setSteps(i + 1), 450 * (i + 1)));
  };

  return (
    <div className="view cases">
      <header className="cd-head">
        <div className="cd-title">
          <div className="eyebrow">
            Active case · <span className="mono">{HERO.caseId}</span> · Pre-signature playbook
          </div>
          <h1 className="display">{t.title.replace(' · Package 4', '')}</h1>
          <div className="cd-meta">
            <MinistryGlyph id="moe" size={24} />
            Ministry of Electricity · {iqd(t.value)}
            <SevChip sev={t.sev} label={`Critical · ${t.score}`} />
          </div>
        </div>
        <div className="cd-clock">
          <span className="label">Objection period closes in</span>
          <b className="num">
            {left.d}
            <small>d</small> {left.clock}
          </b>
          <span className="muted small">Signature planned 13 Dec · a hold keeps every option open</span>
        </div>
        <div className="cd-stage">
          <ol>
            {STAGES.map((s, i) => (
              <li key={s} className={i < ACTIVE_STAGE ? 'done' : i === ACTIVE_STAGE ? 'now' : ''}>
                <i>{i < ACTIVE_STAGE && <Check size={11} strokeWidth={3} />}</i>
                {s}
              </li>
            ))}
          </ol>
          <button className="btn gold" onClick={onOpenFile}>
            Open tender file <ArrowUpRight size={14} />
          </button>
        </div>
      </header>

      <div className="cd-grid">
        {/* ── agent team ── */}
        <aside className="cd-team">
          <header className="ph" style={{ paddingLeft: 0, paddingRight: 0 }}>
            <h3>Agent team</h3>
            <span className="sp" />
            <AiTag kind="agent" label={`${AGENTS.length} agents`} />
          </header>
          <ul>
            {AGENTS.map((a) => {
              const I = ICON[a.icon as keyof typeof ICON];
              return (
                <li key={a.id} className={a.tone}>
                  <span className="ag-ico">
                    <I size={15} strokeWidth={1.8} />
                  </span>
                  <div>
                    <div className="ag-top">
                      <b>{a.name}</b>
                      <span className={`ag-state ${a.tone}`}>{a.state}</span>
                    </div>
                    <p>{a.role}</p>
                    <div className="tools">
                      {a.tools.map((x) => (
                        <code key={x}>{x}</code>
                      ))}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="lead-note cd-hitl">
            <ShieldCheck size={14} />
            <span>
              <b>An officer decides.</b> Agents read, compare and draft. Anything that leaves the platform, a letter, a hold or a referral, waits for a named officer.
            </span>
          </p>
        </aside>

        {/* ── the run ── */}
        <Panel
          className="cd-run"
          title="Agent run"
          sub={`${STEPS.length} steps · 14 tool calls · 21 minutes`}
          right={
            <>
              <SimTag label="Scripted run" />
              <button className="btn sm" onClick={replay}>
                <RotateCcw size={12} /> Replay
              </button>
            </>
          }
        >
          <ol className="run-list">
            {STEPS.slice(0, steps).map((s) => {
              const I = STEP_ICON[s.agent] ?? Workflow;
              return (
                <li key={s.t}>
                  <time className="mono">{s.t}</time>
                  <span className={`run-ico ${s.kind}`}>
                    <I size={14} strokeWidth={1.8} />
                  </span>
                  <div className="run-body">
                    <div className="run-who">
                      <span className="label">{s.agent}</span>
                      <AiTag kind={s.kind as AiKind} />
                      {s.needs && <span className="chip warn">Needs approval</span>}
                    </div>
                    <b>{s.title}</b>
                    <p>{s.body}</p>
                    <div className="tools">
                      {s.tools.map((x) => (
                        <code key={x}>{x}</code>
                      ))}
                      {s.facts?.map((f) => (
                        <span key={f.k} className="fact">
                          {f.k} <b className="num">{f.v}</b>
                        </span>
                      ))}
                    </div>
                  </div>
                </li>
              );
            })}
            {steps === STEPS.length && (
              <li className="wait">
                <time className="mono">now</time>
                <span className="run-ico agent">
                  <UserCheck size={14} strokeWidth={1.8} />
                </span>
                <div className="run-body run-wait">
                  <b>{pending.length ? `Waiting on ${pending.length} ${pending.length === 1 ? 'decision' : 'decisions'}` : 'All decisions taken'}</b>
                  <p>{pending.length ? 'No letter, hold or referral will be issued until an officer approves it.' : 'The hold, the letter and the referral are recorded in the tender file.'}</p>
                </div>
              </li>
            )}
          </ol>
        </Panel>

        {/* ── decisions ── */}
        <section className="panel raised cd-dec">
          <header className="ph">
            <h3 className="serif">Awaiting your decision</h3>
            <span className="sp" />
            <span className={`chip ${pending.length ? 'warn' : 'ok'}`}>{pending.length ? `${pending.length} pending` : 'All decided'}</span>
          </header>
          <div className="dec-list">
            {APPROVALS.map((a) => (
              <DecisionCard
                key={a.id}
                a={a}
                open={open === a.id}
                onToggle={() => setOpen(open === a.id ? '' : a.id)}
                state={decisions[a.id]}
                now={now}
                onDecide={(s) => {
                  setDecisions((d) => ({ ...d, [a.id]: s }));
                  const next = APPROVALS.find((x) => x.id !== a.id && !decisions[x.id]);
                  if (next) setOpen(next.id);
                }}
                onUndo={() =>
                  setDecisions((d) => {
                    const n = { ...d };
                    delete n[a.id];
                    return n;
                  })
                }
              />
            ))}
          </div>
        </section>
      </div>

      {/* ── register ── */}
      <Panel className="bare cd-reg" serif title="Case register" sub={`${OPEN_CASES} open · ${RESOLVED_YTD} resolved in 2026`} right={<AiTag kind="sql" label="Register" />}>
        <div className="reg-stages">
          {STAGE_COUNTS.map((s) => (
            <div key={s.stage}>
              <b className="num">{s.n}</b>
              <span>{s.stage}</span>
              <i style={{ width: `${(s.n / 58) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="tf-tablewrap">
          <table className="tf-table reg-table">
            <thead>
              <tr>
                <th>Case</th>
                <th>Subject</th>
                <th>Ministry</th>
                <th>Stage</th>
                <th>Officer</th>
                <th className="r">Open for</th>
                <th className="r">Value</th>
                <th className="r">Score</th>
                <th>Deadline</th>
              </tr>
            </thead>
            <tbody>
              {REGISTER.map((c, i) => (
                <tr key={c.id} className={i === 0 ? 'win' : ''}>
                  <td className="mono">{c.id}</td>
                  <td>
                    <b style={{ fontWeight: 600 }}>{c.title}</b>
                  </td>
                  <td>{c.ministry}</td>
                  <td>
                    <span className={`chip ${c.stage === 'Referred' ? 'blue' : ''}`}>{c.stage}</span>
                  </td>
                  <td>{c.owner}</td>
                  <td className="r num">{c.age} d</td>
                  <td className="r num">
                    <Money bn={c.value} prefix={false} />
                  </td>
                  <td className="r">
                    <Score value={c.score} size={14} />
                  </td>
                  <td className={sevOf(c.score) === 'critical' && c.due.includes('days') ? 'bad' : ''}>{c.due}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function DecisionCard({
  a, open, onToggle, state, onDecide, onUndo, now,
}: { a: Approval; open: boolean; onToggle: () => void; state?: 'approved' | 'returned'; onDecide: (s: 'approved' | 'returned') => void; onUndo: () => void; now: number }) {
  const [pick, setPick] = useState(a.options?.find((o) => o.rec)?.k ?? '');
  if (state) {
    return (
      <div className={`dec done ${state}`}>
        <span className="dec-stamp">{state === 'approved' ? <Check size={14} strokeWidth={2.6} /> : <Undo2 size={14} />}</span>
        <div>
          <b>{a.title}</b>
          <span>
            {state === 'approved' ? 'Approved' : 'Sent back'} by the duty officer · {baghdadTime(new Date(now)).time}
          </span>
        </div>
        <button className="btn ghost sm" onClick={onUndo}>
          Undo
        </button>
      </div>
    );
  }
  return (
    <div className={`dec ${open ? 'open' : ''}`}>
      <button className="dec-head" onClick={onToggle} aria-expanded={open}>
        <div>
          <b>{a.title}</b>
          <span>Proposed by {a.by}</span>
        </div>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="dec-body">
          <p>{a.summary}</p>
          {a.options && (
            <div className="opts" role="radiogroup" aria-label="Options">
              {a.options.map((o) => (
                <button key={o.k} role="radio" aria-checked={pick === o.k} className={pick === o.k ? 'on' : ''} onClick={() => setPick(o.k)}>
                  <i>{o.k}</i>
                  <span>
                    <b>
                      {o.name}
                      {o.rec && <em>Recommended</em>}
                    </b>
                    <span>{o.detail}</span>
                  </span>
                  <span className="fit">
                    <b className="num">{o.fit}</b>
                    fit
                  </span>
                </button>
              ))}
            </div>
          )}
          {a.ar && (
            <div className="dec-letter ar" lang="ar">
              {a.ar}
            </div>
          )}
          <div className="dec-effect">
            <span className="label">On approval</span>
            {a.effect}
          </div>
          <div className="dec-actions">
            <button className="btn primary" onClick={() => onDecide('approved')}>
              <Check size={14} /> {a.cta}
              {a.options ? ` ${pick}` : ''}
            </button>
            <button className="btn" onClick={() => onDecide('returned')}>
              Send back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
