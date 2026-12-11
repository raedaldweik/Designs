import { useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Gavel, Info, ListChecks, PenLine, Radar, Scale, ScanText, ShieldCheck, Undo2, UserCheck, Waypoints, Workflow, Wrench } from 'lucide-react';
import type { Decisions } from '../App';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Metric, Money, PageHead, Panel, Photo, Score, SevChip, SimTag, useNow, type AiKind } from '../components/ui';
import { ACTIVE_STAGE, AGENTS, APPROVALS, MEDIAN_DAYS_TO_RESOLVE, OPEN_CASES, PIPELINE_DAYS, REGISTER, RESOLVED_YTD, STAGE_COUNTS, STAGES, STEPS, type Approval } from '../data/cases';
import { ministryById, TOTALS } from '../data/ministries';
import { HERO, tenderById } from '../data/tenders';
import { arCount, baghdadTime, countdown, daysLong, daysShort, iqd, SEV_LABEL, sevOf } from '../lib/format';
import { AR, tr } from '../lib/i18n';
import { AgentRun } from './AgentRun';
import { photoForMinistry, SECTION_PHOTO } from '../data/photos';

const ICON = { workflow: Workflow, radar: Radar, scan: ScanText, scale: Scale, network: Waypoints, pen: PenLine } as const;
const STEP_ICON: Record<string, typeof Workflow> = Object.fromEntries(AGENTS.map((a) => [a.name, ICON[a.icon as keyof typeof ICON]]));
type Case = (typeof REGISTER)[number];

const pendingLine = (n: number, d: string) =>
  AR ? `${arCount(n, 'قرار واحد', 'قراران', 'قرارات', 'قراراً')} بانتظار البتّ. أقرب موعد خلال ${d}.` : `${n} ${n === 1 ? 'decision' : 'decisions'} pending. Nearest deadline in ${d}.`;
const waiting = (n: number) =>
  n === 0 ? tr('All decisions taken') : AR ? `بانتظار ${arCount(n, 'قرار واحد', 'قرارين', 'قرارات', 'قراراً')}` : `Waiting on ${n} ${n === 1 ? 'decision' : 'decisions'}`;

/**
 * The case desk. An officer asks three things here, in this order: what needs my decision,
 * where does every case stand, and what was found on the one I have open.
 */
export function CaseDesk({
  decisions, setDecisions, onOpenFile, onOpenNetwork,
}: { decisions: Decisions; setDecisions: (f: (d: Decisions) => Decisions) => void; onOpenFile: (tenderId: string) => void; onOpenNetwork: () => void }) {
  const now = useNow();
  const left = countdown((HERO.deadline - now) / 1000);
  const pending = APPROVALS.filter((a) => !decisions[a.id]);
  const [sel, setSel] = useState(REGISTER[0].id);
  const c = REGISTER.find((x) => x.id === sel)!;
  const pipe = [...STAGE_COUNTS.map((s, i) => ({ label: s.stage, n: s.n, note: tr('median {d} in stage', { d: daysShort(PIPELINE_DAYS[i]) }), done: false })), { label: tr('Resolved in 2026'), n: RESOLVED_YTD, note: tr('median {d} from detection', { d: daysShort(MEDIAN_DAYS_TO_RESOLVE) }), done: true }];
  const maxN = Math.max(...pipe.map((s) => s.n));

  return (
    <div className="view cases">
      <PageHead
        photo={SECTION_PHOTO.cases}
        icon={Gavel}
        crumb={[tr('Cases'), tr('Duty officer')]}
        title={tr('Case management')}
        lede={pending.length ? pendingLine(pending.length, daysLong(left.d)) : tr('No decisions pending.')}
      >
        <Metric label={tr('Open cases')} value={OPEN_CASES} />
        <Metric label={tr('Median days to resolve')} value={MEDIAN_DAYS_TO_RESOLVE} />
        <Metric label={tr('Value protected in 2026')} value={<Money bn={TOTALS.protectedValue} />} />
      </PageHead>

      {/* ── where every case stands ── */}
      <ol className="cd-pipe">
        {pipe.map((s, i) => (
          <li key={s.label} className={`panel ${s.done ? 'done' : ''}`}>
            <span className="cd-pipe-top">
              <span>{s.label}</span>
              {i < pipe.length - 1 && <ArrowRight size={14} className="flip" />}
            </span>
            <b className="num">{s.n}</b>
            <span className="cd-pipe-note">{s.note}</span>
            <span className="cd-pipe-bar">
              <i style={{ width: `${(s.n / maxN) * 100}%` }} />
            </span>
          </li>
        ))}
      </ol>

      <div className="cd-body">
        {/* ── the queue ── */}
        <aside className="panel cd-queue">
          <header className="ph">
            <h2>
              {tr('Case queue')}
              <span className="sub">{tr('{a} sample cases of {b}', { a: REGISTER.length, b: OPEN_CASES })}</span>
            </h2>
          </header>
          <ul>
            {REGISTER.map((r) => (
              <li key={r.id}>
                <button className={r.id === sel ? 'on' : ''} onClick={() => setSel(r.id)}>
                  <MinistryLogo id={r.ministry} size={30} />
                  <span className="cq-main">
                    <b>{r.title}</b>
                    <span>
                      <span className="mono">{r.id}</span> · {r.owner}
                    </span>
                    <span className="cq-tags">
                      <span className={`chip ${r.referred ? 'blue' : ''}`}>{r.stage}</span>
                      {r.id === HERO.caseId && pending.length > 0 && <span className="chip warn">{tr('{n} to decide', { n: pending.length })}</span>}
                    </span>
                  </span>
                  <span className={`cq-due ${r.urgent ? 'bad' : ''}`}>
                    <Score value={r.score} size={15} />
                    <span>{r.due}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* ── the open case ── */}
        <div className="cd-file" key={c.id}>
          {c.id === HERO.caseId ? (
            <HeroCase c={c} now={now} decisions={decisions} setDecisions={setDecisions} onOpenFile={onOpenFile} onOpenNetwork={onOpenNetwork} />
          ) : (
            <SampleCase c={c} onOpenFile={onOpenFile} onOpenHero={() => setSel(REGISTER[0].id)} />
          )}
        </div>
      </div>
    </div>
  );
}

function CaseHead({ c, children }: { c: Case; children?: React.ReactNode }) {
  return (
    <section className="panel raised cd-casehead">
      <Photo id={photoForMinistry(c.ministry)} className="card-photo" />
      <div className="cd-title">
        <div className="cd-id">
          <span className="mono">{c.id}</span>
          <i />
          <span>{c.stage}</span>
          <i />
          <span>{tr('Officer {name}', { name: c.owner })}</span>
        </div>
        <h2 className="display">{c.title}</h2>
        <div className="cd-meta">
          <MinistryLogo id={c.ministry} size={28} />
          <span>
            {ministryById(c.ministry).name} · {iqd(c.value)}
          </span>
          <SevChip sev={sevOf(c.score)} label={`${SEV_LABEL[sevOf(c.score)]} · ${c.score}`} />
        </div>
      </div>
      {children}
    </section>
  );
}

/** When each decision was taken, kept for the session so the audit trail shows a fixed time. */
const STAMPS = new Map<string, string>();
type CaseView = 'run' | 'decide' | 'audit';

function HeroCase({
  c, now, decisions, setDecisions, onOpenFile, onOpenNetwork,
}: { c: Case; now: number; decisions: Decisions; setDecisions: (f: (d: Decisions) => Decisions) => void; onOpenFile: (tenderId: string) => void; onOpenNetwork: () => void }) {
  const left = countdown((HERO.deadline - now) / 1000);
  const pending = APPROVALS.filter((a) => !decisions[a.id]);
  const [view, setView] = useState<CaseView>('run');
  const [open, setOpen] = useState<string>(APPROVALS[0].id);
  const [tech, setTech] = useState(false);
  const views: { id: CaseView; label: string; icon: typeof Workflow }[] = [
    { id: 'run', label: tr('Agent run'), icon: Workflow },
    { id: 'decide', label: tr('Decisions'), icon: Gavel },
    { id: 'audit', label: tr('Audit trail'), icon: ListChecks },
  ];
  /* what the specialists reported, each with the place to check it */
  const found = [
    { step: STEPS[2], to: tr('See the document'), go: () => onOpenFile(c.tender) },
    { step: STEPS[3], to: tr('See the prices'), go: () => onOpenFile(c.tender) },
    { step: STEPS[4], to: tr('Open the network'), go: onOpenNetwork },
  ];
  const decided = APPROVALS.filter((a) => decisions[a.id]);

  return (
    <>
      <CaseHead c={c}>
        <div className="cd-clock">
          <span className="label">{tr('Objection period closes in')}</span>
          <b className="num">
            {AR ? (
              <>
                {daysLong(left.d)} <span className="en">{left.clock}</span>
              </>
            ) : (
              <>
                {left.d}
                <small>d</small> {left.clock}
              </>
            )}
          </b>
          <span className="cd-until">{tr('12 Dec 2026 · last day for objections before signature')}</span>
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
          <button className="btn gold" onClick={() => onOpenFile(c.tender)}>
            {tr('Open tender file')} <ArrowUpRight size={14} className="flip" />
          </button>
        </div>
      </CaseHead>

      {/* three views of one case: how the review ran, what the officer decides, and the record of both */}
      <div className="tabs" role="tablist" aria-label={tr('Case views')}>
        {views.map((v) => (
          <button key={v.id} role="tab" id={`cd-tab-${v.id}`} aria-selected={view === v.id} aria-controls="cd-view" onClick={() => setView(v.id)}>
            <v.icon size={15} strokeWidth={1.9} />
            {v.label}
            {v.id === 'decide' && pending.length > 0 && <span className="count num">{pending.length}</span>}
          </button>
        ))}
      </div>

      <div id="cd-view" role="tabpanel" aria-labelledby={`cd-tab-${view}`} className="cd-view" key={view}>
        {view === 'run' && <AgentRun pending={pending.length} tech={tech} onTech={() => setTech((t) => !t)} onDecide={() => setView('decide')} />}

        {view === 'decide' && (
          <div className="cd-two">
            {/* ── decisions ── */}
            <section className="panel raised cd-dec">
              <header className="ph">
                <h3 className="serif">{tr('Pending decisions')}</h3>
                <span className="sp" />
                <span className={`chip ${pending.length ? 'warn' : 'ok'}`}>{pending.length ? tr('{n} pending', { n: pending.length }) : tr('All decided')}</span>
              </header>
              <div className="dec-list">
                {APPROVALS.map((a) => (
                  <DecisionCard
                    key={a.id}
                    a={a}
                    open={open === a.id}
                    onToggle={() => setOpen(open === a.id ? '' : a.id)}
                    state={decisions[a.id]}
                    onDecide={(s) => {
                      STAMPS.set(a.id, baghdadTime(new Date(now)).time);
                      setDecisions((d) => ({ ...d, [a.id]: s }));
                      const next = APPROVALS.find((x) => x.id !== a.id && !decisions[x.id]);
                      if (next) setOpen(next.id);
                    }}
                    onUndo={() => {
                      STAMPS.delete(a.id);
                      setDecisions((d) => {
                        const n = { ...d };
                        delete n[a.id];
                        return n;
                      });
                    }}
                  />
                ))}
              </div>
            </section>

            {/* ── findings ── */}
            <section className="panel cd-found">
              <header className="ph">
                <h3 className="serif">{tr('Review observations')}</h3>
                <span className="sp" />
                <span className="muted small">{tr('3 observations with source references')}</span>
              </header>
              <ul>
                {found.map(({ step, to, go }) => {
                  const I = STEP_ICON[step.agent] ?? Workflow;
                  return (
                    <li key={step.t}>
                      <span className={`run-ico ${step.kind}`}>
                        <I size={15} strokeWidth={1.8} />
                      </span>
                      <div>
                        <b>{step.title}</b>
                        <p>{step.body}</p>
                        <div className="tools">
                          {step.facts?.map((f) => (
                            <span key={f.k} className="fact">
                              {f.k} <b className="num">{f.v}</b>
                            </span>
                          ))}
                        </div>
                      </div>
                      <button className="btn ghost sm" onClick={go}>
                        {to} <ArrowUpRight size={12} className="flip" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="lead-note cd-hitl">
                <ShieldCheck size={14} />
                <span>
                  <b>{tr('Officer approval required.')}</b> {tr('Agents read, compare and draft. Letters, holds and referrals are issued only after approval by a named officer.')}
                </span>
              </p>
            </section>
          </div>
        )}

        {/* ── the record: every agent step and every officer decision, in order ── */}
        {view === 'audit' && (
          <Panel
            className="cd-run"
            serif
            title={tr('Audit trail')}
            sub={tr('{a} agent steps · {b} of {c} decisions taken', { a: STEPS.length, b: decided.length, c: APPROVALS.length })}
            right={
              <>
                <SimTag label={tr('Scripted run')} />
                <button className="btn sm" aria-pressed={tech} onClick={() => setTech((t) => !t)}>
                  <Wrench size={12} /> {tech ? tr('Hide tools') : tr('Show tools')}
                </button>
              </>
            }
          >
            <ol className="run-list">
              {STEPS.map((s) => {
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
                        {s.needs && <span className="chip warn">{tr('Needs approval')}</span>}
                      </div>
                      <b>{s.title}</b>
                      <p>{s.body}</p>
                      {(tech || s.facts) && (
                        <div className="tools">
                          {tech && s.tools.map((x) => <code key={x}>{x}</code>)}
                          {s.facts?.map((f) => (
                            <span key={f.k} className="fact">
                              {f.k} <b className="num">{f.v}</b>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
              {decided.map((a) => (
                <li key={a.id}>
                  <time className="mono">{STAMPS.get(a.id) ?? baghdadTime(new Date(now)).time}</time>
                  <span className="run-ico agent">
                    <UserCheck size={14} strokeWidth={1.8} />
                  </span>
                  <div className="run-body">
                    <div className="run-who">
                      <span className="label">{tr('Duty officer')}</span>
                      <AiTag kind="human" />
                      <span className={`chip ${decisions[a.id] === 'approved' ? 'ok' : ''}`}>{decisions[a.id] === 'approved' ? tr('Approved') : tr('Sent back')}</span>
                    </div>
                    <b>{a.title}</b>
                    <p>{decisions[a.id] === 'approved' ? a.effect : tr('Returned to {name} for revision. Nothing was issued.', { name: a.by })}</p>
                  </div>
                </li>
              ))}
              <li className="wait">
                <time className="mono">{tr('now')}</time>
                <span className="run-ico agent">
                  <UserCheck size={14} strokeWidth={1.8} />
                </span>
                <div className="run-body run-wait">
                  <b>{waiting(pending.length)}</b>
                  <p>{pending.length ? tr('No letter, hold or referral will be issued until an officer approves it.') : tr('The hold, the letter and the referral are recorded in the tender file.')}</p>
                </div>
              </li>
            </ol>
          </Panel>
        )}
      </div>
    </>
  );
}

/** The other sample cases: enough to show where each one stands. */
function SampleCase({ c, onOpenFile, onOpenHero }: { c: Case; onOpenFile: (tenderId: string) => void; onOpenHero: () => void }) {
  const t = tenderById(c.tender);
  return (
    <>
      <CaseHead c={c}>
        <div className="cd-stage">
          <button className="btn gold" onClick={() => onOpenFile(c.tender)}>
            {tr('Open tender file')} <ArrowUpRight size={14} className="flip" />
          </button>
        </div>
      </CaseHead>
      <section className="panel cd-facts">
        <div>
          <span>{tr('Stage')}</span>
          <b>{c.stage}</b>
        </div>
        <div>
          <span>{tr('Officer')}</span>
          <b>{c.owner}</b>
        </div>
        <div>
          <span>{tr('Open for')}</span>
          <b className="num">{daysLong(c.age)}</b>
        </div>
        <div>
          <span>{tr('Deadline')}</span>
          <b className={c.urgent ? 'bad' : ''}>{c.due}</b>
        </div>
        {t && (
          <div className="wide">
            <span>{tr('Primary indicator')}</span>
            <b>{t.lead}</b>
          </div>
        )}
      </section>
      <div className="panel sum-note">
        <Info size={15} />
        <div>
          <b>{tr('This is a short sample case.')}</b>
          <span>{tr('Decisions, observations and the record of each step are built out for one case in this demonstration.')}</span>
        </div>
        <button className="btn gold" onClick={onOpenHero}>
          {tr('Open the full case')} <ArrowRight size={14} className="flip" />
        </button>
      </div>
    </>
  );
}

function DecisionCard({
  a, open, onToggle, state, onDecide, onUndo,
}: { a: Approval; open: boolean; onToggle: () => void; state?: 'approved' | 'returned'; onDecide: (s: 'approved' | 'returned') => void; onUndo: () => void }) {
  // nothing is chosen for the officer: the recommendation is shown, the choice is theirs
  const [pick, setPick] = useState('');
  const unchosen = !!a.options && !pick;
  if (state) {
    return (
      <div className={`dec done ${state}`}>
        <span className="dec-stamp">{state === 'approved' ? <Check size={14} strokeWidth={2.6} /> : <Undo2 size={14} />}</span>
        <div>
          <b>{a.title}</b>
          <span>{tr(state === 'approved' ? 'Approved by the duty officer · {t}' : 'Sent back by the duty officer · {t}', { t: STAMPS.get(a.id) ?? '' })}</span>
        </div>
        <button className="btn ghost sm" onClick={onUndo}>
          {tr('Undo')}
        </button>
      </div>
    );
  }
  return (
    <div className={`dec ${open ? 'open' : ''}`}>
      <button className="dec-head" onClick={onToggle} aria-expanded={open}>
        <div>
          <b>{a.title}</b>
          <span>{tr('Proposed by {name}', { name: a.by })}</span>
        </div>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="dec-body">
          <p>{a.summary}</p>
          {a.options && (
            <div className="opts" role="radiogroup" aria-label={tr('Options')}>
              {a.options.map((o) => (
                <button key={o.k} role="radio" aria-checked={pick === o.k} className={pick === o.k ? 'on' : ''} onClick={() => setPick(o.k)}>
                  <i>{o.k}</i>
                  <span>
                    <b>
                      {o.name}
                      {o.rec && <em>{tr('Recommended')}</em>}
                    </b>
                    <span>{o.detail}</span>
                  </span>
                  <span className="fit">
                    <b className="num">{o.fit}</b>
                    {tr('fit')}
                  </span>
                </button>
              ))}
              <p className="opts-note">{tr('Fit rates each option from 0 to 100 against review time, cost to the ministry and legal exposure.')}</p>
            </div>
          )}
          {a.ar && (
            <div className="dec-letter" lang="ar" dir="rtl">
              <span className="label">{tr('Draft letter, as it would be sent')}</span>
              {a.ar}
            </div>
          )}
          <div className="dec-effect">
            <span className="label">{tr('On approval')}</span>
            {a.effect}
          </div>
          <div className="dec-actions">
            <button className="btn primary" disabled={unchosen} onClick={() => onDecide('approved')}>
              {unchosen ? (
                tr('Select an option to approve')
              ) : (
                <>
                  <Check size={14} /> {a.cta}
                  {a.options ? ` ${pick}` : ''}
                </>
              )}
            </button>
            <button className="btn" onClick={() => onDecide('returned')}>
              {tr('Send back')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
