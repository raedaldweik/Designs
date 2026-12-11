import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, CalendarClock, Check, ChevronDown, Download, Flag, Gavel, Info, ListChecks, PenLine, Radar, Scale, ScanText, ShieldCheck, Undo2, UserCheck, Waypoints, Workflow, Wrench } from 'lucide-react';
import { MinistryLogo } from '../components/ministry';
import { AiTag, PageHead, Panel, Photo, Score, SevChip, SimTag, tabKeys, useNow, type AiKind } from '../components/ui';
import { ACTIVE_STAGE, AGENTS, APPROVALS, CASE_STAGE, MEDIAN_DAYS_TO_RESOLVE, OPEN_CASES, outcomeOf, PIPELINE_DAYS, REGISTER, RESOLVED_YTD, RUN_LEAD_MIN, STAGE_COUNTS, STAGES, stepMinute, STEPS, type Approval } from '../data/cases';
import { indicatorById } from '../data/indicators';
import { ministryById } from '../data/ministries';
import { HERO, nextStep, tenderById } from '../data/tenders';
import { saveCsv } from '../lib/export';
import { arCount, baghdadTime, countdown, dayMonth, daysLong, daysShort, iqd, SEV_LABEL, sevOf, stamp } from '../lib/format';
import { AR, tr } from '../lib/i18n';
import { DEMO_START } from '../lib/now';
import { OFFICER, useSession, type Ruling, type Verdict } from '../lib/session';
import { AgentRun } from './AgentRun';
import { photoForMinistry, SECTION_PHOTO } from '../data/photos';

const ICON = { workflow: Workflow, radar: Radar, scan: ScanText, scale: Scale, network: Waypoints, pen: PenLine } as const;
const STEP_ICON: Record<string, typeof Workflow> = Object.fromEntries(AGENTS.map((a) => [a.name, ICON[a.icon as keyof typeof ICON]]));
type Case = (typeof REGISTER)[number];

const pendingLine = (n: number, d: string) =>
  AR ? `${arCount(n, 'قرار واحد', 'قراران', 'قرارات', 'قراراً')} بانتظار الموافقة. أقرب موعد خلال ${d}.` : `${n} ${n === 1 ? 'decision' : 'decisions'} pending. Nearest deadline in ${d}.`;
const waiting = (n: number) =>
  n === 0 ? tr('All decisions taken') : AR ? `بانتظار ${arCount(n, 'قرار واحد', 'قرارين', 'قرارات', 'قراراً')}` : `Waiting on ${n} ${n === 1 ? 'decision' : 'decisions'}`;

/**
 * The case desk. An officer asks three things here, in this order: what needs my decision,
 * where does every case stand, and what was found on the one I have open.
 */
export function CaseDesk({
  caseId, view, onCase, onOpenFile, onOpenNetwork,
}: {
  /** the case that is open, and which of its views; both come from the address */
  caseId: string | null;
  view: string | null;
  onCase: (id: string, view?: string | null) => void;
  onOpenFile: (tenderId: string, tab?: string) => void;
  onOpenNetwork: () => void;
}) {
  const now = useNow();
  const { rulings } = useSession();
  const left = countdown((HERO.deadline - now) / 1000);
  const pending = APPROVALS.filter((a) => !rulings[a.id]);
  const c = REGISTER.find((x) => x.id === caseId) ?? REGISTER[0];
  const referred = rulings.refer?.verdict === 'approved';
  const stageOf = (r: Case) => (r.id === HERO.caseId && referred ? CASE_STAGE.referred : r.stage);
  const pipe = [...STAGE_COUNTS.map((s, i) => ({ label: s.stage, n: s.n, note: tr('median {d} in stage', { d: daysShort(PIPELINE_DAYS[i]) }), done: false })), { label: tr('Resolved in 2026'), n: RESOLVED_YTD, note: tr('median {d} from detection', { d: daysShort(MEDIAN_DAYS_TO_RESOLVE) }), done: true }];
  const maxN = Math.max(...pipe.map((s) => s.n));

  return (
    <div className="view cases">
      <PageHead
        photo={SECTION_PHOTO.cases}
        icon={Gavel}
        crumb={[tr('Cases'), <span className="mono">{c.id}</span>]}
        title={tr('Case management')}
        lede={pending.length ? pendingLine(pending.length, daysLong(left.d)) : tr('No decisions pending.')}
      >
        {/* ── where every case stands ── */}
        <ol className="cd-pipe" aria-label={tr('Cases by stage')}>
          {pipe.map((s) => (
            <li key={s.label} className={`panel ${s.done ? 'done' : ''}`}>
              <span className="cd-pipe-top">{s.label}</span>
              <b className="num">{s.n}</b>
              <span className="cd-pipe-note">{s.note}</span>
              <span className="cd-pipe-bar">
                <i style={{ width: `${(s.n / maxN) * 100}%` }} />
              </span>
            </li>
          ))}
        </ol>
      </PageHead>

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
                <button className={r.id === c.id ? 'on' : ''} aria-pressed={r.id === c.id} onClick={() => onCase(r.id)}>
                  <MinistryLogo id={r.ministry} size={30} />
                  <span className="cq-main">
                    <b>{r.title}</b>
                    <span>
                      <span className="mono">{r.id}</span> · {r.owner}
                    </span>
                    <span className="cq-tags">
                      <span className={`chip ${r.referred || (r.id === HERO.caseId && referred) ? 'blue' : ''}`}>{stageOf(r)}</span>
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
            <HeroCase c={c} now={now} view={view} onView={(v) => onCase(c.id, v)} onOpenFile={onOpenFile} onOpenNetwork={onOpenNetwork} />
          ) : (
            <SampleCase c={c} onOpenFile={onOpenFile} onOpenHero={() => onCase(REGISTER[0].id)} />
          )}
        </div>
      </div>
    </div>
  );
}

function CaseHead({ c, stage, children }: { c: Case; stage?: string; children?: React.ReactNode }) {
  return (
    <section className="panel raised cd-casehead">
      <Photo id={photoForMinistry(c.ministry)} className="card-photo" />
      <div className="cd-title">
        <div className="cd-id">
          <span className="mono">{c.id}</span>
          <i />
          <span>{stage ?? c.stage}</span>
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

type CaseView = 'run' | 'decide' | 'audit';
const VIEW_OF: Record<string, CaseView> = { decisions: 'decide', audit: 'audit' };
const ADDRESS_OF: Record<CaseView, string | null> = { run: null, decide: 'decisions', audit: 'audit' };
/** When a step of the agent run happened, on the demonstration's clock. */
const stepAt = (t: string) => DEMO_START + (stepMinute(t) - RUN_LEAD_MIN) * 60000;

function HeroCase({
  c, now, view: address, onView, onOpenFile, onOpenNetwork,
}: { c: Case; now: number; view: string | null; onView: (v: string | null) => void; onOpenFile: (tenderId: string, tab?: string) => void; onOpenNetwork: () => void }) {
  const { rulings, rule, unrule } = useSession();
  const left = countdown((HERO.deadline - now) / 1000);
  const pending = APPROVALS.filter((a) => !rulings[a.id]);
  const view: CaseView = (address && VIEW_OF[address]) || 'run';
  const setView = (v: CaseView) => onView(ADDRESS_OF[v]);
  // arriving to decide: the decisions come into view under the bar, past the page head
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (view === 'decide') tabs.current?.scrollIntoView({ block: 'start' });
    // only on arrival: changing tabs afterwards leaves the page where it is
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [open, setOpen] = useState<string>((APPROVALS.find((a) => !rulings[a.id]) ?? APPROVALS[0]).id);
  const [tech, setTech] = useState(false);
  const views: { id: CaseView; label: string; icon: typeof Workflow }[] = [
    { id: 'run', label: tr('Agent run'), icon: Workflow },
    { id: 'decide', label: tr('Decisions'), icon: Gavel },
    { id: 'audit', label: tr('Audit trail'), icon: ListChecks },
  ];
  /* what the specialists reported, each with the place to check it */
  const found = [
    { step: STEPS[2], to: tr('See the document'), go: () => onOpenFile(c.tender, 'doc') },
    { step: STEPS[3], to: tr('See the prices'), go: () => onOpenFile(c.tender, 'bids') },
    { step: STEPS[4], to: tr('Open the network'), go: onOpenNetwork },
  ];
  const decided = APPROVALS.filter((a) => rulings[a.id]).sort((x, y) => rulings[x.id]!.at - rulings[y.id]!.at);
  const referred = rulings.refer?.verdict === 'approved';
  const stage = referred ? ACTIVE_STAGE + 1 : ACTIVE_STAGE;
  /* the dates that now matter, from the decisions approved so far */
  const follow = decided.filter((a) => rulings[a.id]!.verdict === 'approved').flatMap((a) => outcomeOf(a, rulings[a.id]!.option).next);

  /* the record as rows, for the screen and for the file an auditor takes away */
  const record = [
    ...STEPS.map((x) => ({ at: stepAt(x.t), who: x.agent, role: tr('Agent'), what: x.title, detail: x.body, note: '' })),
    ...decided.map((a) => {
      const r = rulings[a.id]!;
      const out = outcomeOf(a, r.option);
      return {
        at: r.at,
        who: OFFICER.name,
        role: OFFICER.role,
        what: `${r.verdict === 'approved' ? tr('Approved') : tr('Sent back')}: ${a.title}${out.name ? ` · ${out.name}` : ''}`,
        detail: r.verdict === 'approved' ? out.done : tr('Returned to {name} for revision. Nothing was issued.', { name: a.by }),
        note: r.note,
      };
    }),
  ];

  return (
    <>
      <CaseHead c={c} stage={referred ? CASE_STAGE.referred : undefined}>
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
              <li key={s} className={i < stage ? 'done' : i === stage ? 'now' : ''}>
                <i>{i < stage && <Check size={11} strokeWidth={3} />}</i>
                {s}
              </li>
            ))}
          </ol>
          <button className="btn gold" onClick={() => onOpenFile(c.tender)}>
            {tr('Open tender file')} <ArrowUpRight size={14} className="flip" />
          </button>
        </div>
        {follow.length > 0 && (
          <ul className="cd-follow" aria-label={tr('What happens next')}>
            <li className="cd-follow-h">
              <CalendarClock size={14} />
              {tr('What happens next')}
            </li>
            {follow.map((f) => (
              <li key={f.label}>
                <span>{f.label}</span>
                <b>{f.when}</b>
              </li>
            ))}
          </ul>
        )}
      </CaseHead>

      {/* three views of one case: how the review ran, what the officer decides, and the record of both */}
      <div className="tabs cd-tabs" role="tablist" aria-label={tr('Case views')} ref={tabs} onKeyDown={tabKeys}>
        {views.map((v) => (
          <button key={v.id} role="tab" id={`cd-tab-${v.id}`} aria-selected={view === v.id} tabIndex={view === v.id ? 0 : -1} aria-controls="cd-view" onClick={() => setView(v.id)}>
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
                <h3 className="serif">{pending.length ? tr('Pending decisions') : tr('Decisions')}</h3>
                <span className="sp" />
                <span className={`chip ${pending.length ? 'warn' : 'ok'}`}>{pending.length ? tr('{n} pending', { n: pending.length }) : tr('All decided')}</span>
              </header>
              <div className="dec-list">
                {APPROVALS.map((a) => (
                  <DecisionCard
                    key={a.id}
                    a={a}
                    now={now}
                    open={open === a.id}
                    onToggle={() => setOpen(open === a.id ? '' : a.id)}
                    ruling={rulings[a.id]}
                    onRule={(r) => {
                      rule(a.id, r);
                      const next = APPROVALS.find((x) => x.id !== a.id && !rulings[x.id]);
                      if (next) setOpen(next.id);
                    }}
                    onUndo={() => {
                      unrule(a.id);
                      setOpen(a.id);
                    }}
                  />
                ))}
              </div>
              {pending.length === 0 && (
                <p className="dec-closed">
                  <Check size={14} strokeWidth={2.4} />
                  <span>{tr('Every decision on this case is taken. Each is in the audit trail with its note and time.')}</span>
                  <button className="btn ghost sm" onClick={() => setView('audit')}>
                    {tr('Audit trail')} <ArrowUpRight size={12} className="flip" />
                  </button>
                </p>
              )}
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
            sub={tr('{d} · {a} agent steps · {b} of {c} decisions taken', { d: stamp(DEMO_START).split(/[,،]/)[0], a: STEPS.length, b: decided.length, c: APPROVALS.length })}
            right={
              <>
                <SimTag label={tr('Scripted run')} />
                <button className="btn sm" aria-pressed={tech} onClick={() => setTech((t) => !t)}>
                  <Wrench size={12} /> {tech ? tr('Hide tools') : tr('Show tools')}
                </button>
                <button
                  className="btn sm"
                  onClick={() =>
                    saveCsv(`${c.id}-audit-trail.csv`, [
                      [tr('Time (Baghdad)'), tr('By'), tr('Role'), tr('Action'), tr('Detail'), tr('Note')],
                      ...record.map((r) => [stamp(r.at), r.who, r.role, r.what, r.detail, r.note]),
                    ])
                  }
                >
                  <Download size={12} /> {tr('Export record')}
                </button>
              </>
            }
          >
            <ol className="run-list dated">
              {STEPS.map((x) => {
                const I = STEP_ICON[x.agent] ?? Workflow;
                return (
                  <li key={x.t}>
                    <time className="mono" title={stamp(stepAt(x.t))}>
                      {baghdadTime(new Date(stepAt(x.t))).time}
                    </time>
                    <span className={`run-ico ${x.kind}`}>
                      <I size={14} strokeWidth={1.8} />
                    </span>
                    <div className="run-body">
                      <div className="run-who">
                        <span className="label">{x.agent}</span>
                        <AiTag kind={x.kind as AiKind} />
                        {x.needs && <span className="chip warn">{tr('Needs approval')}</span>}
                      </div>
                      <b>{x.title}</b>
                      <p>{x.body}</p>
                      {(tech || x.facts) && (
                        <div className="tools">
                          {tech && x.tools.map((k) => <code key={k}>{k}</code>)}
                          {x.facts?.map((f) => (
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
              {decided.map((a) => {
                const r = rulings[a.id]!;
                const out = outcomeOf(a, r.option);
                return (
                  <li key={a.id}>
                    <time className="mono" title={stamp(r.at)}>
                      {baghdadTime(new Date(r.at)).time}
                    </time>
                    <span className="run-ico agent">
                      <UserCheck size={14} strokeWidth={1.8} />
                    </span>
                    <div className="run-body">
                      <div className="run-who">
                        <span className="label">
                          {OFFICER.name} · {OFFICER.role}
                        </span>
                        <AiTag kind="human" />
                        <span className={`chip ${r.verdict === 'approved' ? 'ok' : ''}`}>{r.verdict === 'approved' ? tr('Approved') : tr('Sent back')}</span>
                      </div>
                      <b>
                        {a.title}
                        {out.name && r.verdict === 'approved' ? ` · ${out.name}` : ''}
                      </b>
                      <p>{r.verdict === 'approved' ? out.done : tr('Returned to {name} for revision. Nothing was issued.', { name: a.by })}</p>
                      <p className="run-note">
                        <span>{tr('Note')}</span> {r.note}
                      </p>
                    </div>
                  </li>
                );
              })}
              <li className="wait">
                <time className="mono">{tr('now')}</time>
                <span className="run-ico agent">
                  <UserCheck size={14} strokeWidth={1.8} />
                </span>
                <div className="run-body run-wait">
                  <b>{waiting(pending.length)}</b>
                  <p>{pending.length ? tr('No letter, hold or referral will be issued until an officer approves it.') : tr('The record is complete to this point. The next entries are the replies and dates listed under What happens next.')}</p>
                </div>
              </li>
            </ol>
          </Panel>
        )}
      </div>
    </>
  );
}

/** The other sample cases: where each one stands, what raised it and what comes next. */
function SampleCase({ c, onOpenFile, onOpenHero }: { c: Case; onOpenFile: (tenderId: string) => void; onOpenHero: () => void }) {
  const t = tenderById(c.tender);
  const opened = DEMO_START - c.age * 86400000;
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
          <span>{tr('Opened')}</span>
          <b>
            {dayMonth(opened)} · {daysLong(c.age)}
          </b>
        </div>
        <div>
          <span>{tr('Deadline')}</span>
          <b className={c.urgent ? 'bad' : ''}>{c.due}</b>
        </div>
      </section>
      {t && (
        <section className="panel cd-why">
          <header className="ph">
            <h3 className="serif">{tr('Indicators on this case')}</h3>
            <span className="sp" />
            <span className="muted small">{nextStep(t)}</span>
          </header>
          <p>{t.lead}.</p>
          <ul className="pv-flags">
            {t.flags.map((f) => {
              const ind = indicatorById(f);
              return (
                <li key={f}>
                  <Flag size={12} strokeWidth={2.2} />
                  <span>
                    <b>{ind.name}</b>
                    <span>{ind.what}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <div className="panel sum-note">
        <Info size={15} />
        <div>
          <b>{tr('Agent run, decisions and audit trail')}</b>
          <span>{tr('These three views are built out for one case in this demonstration.')}</span>
        </div>
        <button className="btn gold" onClick={onOpenHero}>
          {tr('Open that case')} <ArrowUpRight size={14} className="flip" />
        </button>
      </div>
    </>
  );
}

const RETURN_REASONS = () => [tr('Evidence is incomplete'), tr('Wording needs revision'), tr('A different option is preferred')];

/**
 * One proposed action. The officer reads it, chooses, and then confirms on a second step that states
 * what will happen, on whose authority and with what note. Nothing is recorded before that step.
 */
function DecisionCard({
  a, now, open, onToggle, ruling, onRule, onUndo,
}: { a: Approval; now: number; open: boolean; onToggle: () => void; ruling?: Ruling; onRule: (r: Ruling) => void; onUndo: () => void }) {
  // nothing is chosen for the officer: the recommendation is shown, the choice is theirs
  const [pick, setPick] = useState('');
  const [step, setStep] = useState<Verdict | null>(null); // the confirmation being shown
  const [note, setNote] = useState('');
  const [letter, setLetter] = useState(a.ar ?? '');
  const unchosen = !!a.options && !pick;
  const chosen = a.options?.find((o) => o.id === pick);
  const out = outcomeOf(a, pick);

  if (ruling) {
    const done = outcomeOf(a, ruling.option);
    const ok = ruling.verdict === 'approved';
    return (
      <div className={`dec done ${ruling.verdict}`}>
        <span className="dec-stamp">{ok ? <Check size={14} strokeWidth={2.6} /> : <Undo2 size={14} />}</span>
        <div>
          <b>
            {a.title}
            {ok && done.name ? ` · ${done.name}` : ''}
          </b>
          <span>
            {tr(ok ? 'Approved by {name}, {role} · {t}' : 'Sent back by {name}, {role} · {t}', { name: OFFICER.name, role: OFFICER.role.toLowerCase(), t: stamp(ruling.at) })}
          </span>
          <span className="dec-done-what">{ok ? done.done : tr('Returned to {name} for revision. Nothing was issued.', { name: a.by })}</span>
          {ok && done.next.length > 0 && (
            <span className="dec-next">
              <CalendarClock size={12} />
              {done.next.map((f) => `${f.label}: ${f.when}`).join(' · ')}
            </span>
          )}
        </div>
        <button className="btn ghost sm" onClick={onUndo} title={tr('Withdraw this decision. The withdrawal is recorded.')}>
          {tr('Undo')}
        </button>
      </div>
    );
  }

  if (open && step) {
    const ok = step === 'approved';
    return (
      <div className="dec open confirming">
        <div className="dec-confirm" role="group" aria-label={ok ? tr('Confirm approval') : tr('Confirm sending back')}>
          <div className="dec-confirm-h">
            <button className="btn ghost sm" onClick={() => setStep(null)}>
              <ArrowLeft size={13} className="flip" /> {tr('Back')}
            </button>
            <b>{ok ? tr('Confirm approval') : tr('Confirm sending back')}</b>
          </div>
          <dl>
            <div>
              <dt>{tr('Decision')}</dt>
              <dd>
                <b>{a.title}</b>
                {ok && chosen && (
                  <span>
                    {tr('Option {k}', { k: chosen.k })} · {chosen.name}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt>{tr('Takes effect')}</dt>
              <dd>
                {ok ? (
                  <>
                    {a.effect}.
                    {out.next.map((f) => (
                      <span key={f.label}>
                        {f.label}: <b>{f.when}</b>
                      </span>
                    ))}
                  </>
                ) : (
                  tr('Returned to {name} for revision. Nothing was issued.', { name: a.by })
                )}
              </dd>
            </div>
            <div>
              <dt>{ok ? tr('Approved by') : tr('Sent back by')}</dt>
              <dd>
                <b>
                  {OFFICER.name}, {OFFICER.role.toLowerCase()}
                </b>
                <span className="num">{stamp(now)}</span>
              </dd>
            </div>
            {ok && (
              <div>
                <dt>{tr('Legal basis')}</dt>
                <dd>
                  {tr('Instructions for the Implementation of Public Contracts No. 1 of 2025.')}
                  <span>{tr('The article for each kind of action is set with the legal department at deployment.')}</span>
                </dd>
              </div>
            )}
          </dl>
          <label className="dec-note">
            <span>
              {ok ? tr('Note for the record') : tr('Reason for sending back')} <em>{tr('required')}</em>
            </span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={ok ? undefined : tr('What should be revised before this comes back')} />
          </label>
          {!ok && (
            <div className="dec-reasons" role="group" aria-label={tr('Common reasons')}>
              {RETURN_REASONS().map((r) => (
                <button key={r} className="chip" onClick={() => setNote(r)}>
                  {r}
                </button>
              ))}
            </div>
          )}
          <div className="dec-actions">
            <button className="btn primary" disabled={!note.trim()} onClick={() => onRule({ verdict: step, option: ok ? pick || undefined : undefined, optionName: ok ? chosen?.name : undefined, note: note.trim(), at: now })}>
              <Check size={14} /> {ok ? tr('Confirm approval') : tr('Confirm sending back')}
            </button>
            <span className="dec-fine">{tr('Recorded in the audit trail under your name. It can be withdrawn, and the withdrawal is recorded too.')}</span>
          </div>
        </div>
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
                <button key={o.id} role="radio" aria-checked={pick === o.id} className={pick === o.id ? 'on' : ''} onClick={() => setPick(o.id)}>
                  <i>{o.k}</i>
                  <span>
                    <b>
                      {o.name}
                      {o.rec && <em>{tr('Recommended')}</em>}
                    </b>
                    <span>{o.detail}</span>
                  </span>
                  <span className={`fit ${o.rec ? 'rec' : ''}`}>
                    <span>
                      {tr('Fit')} <b className="num">{o.fit}</b> / 100
                    </span>
                    <span className="fit-bar">
                      <i style={{ width: `${o.fit}%` }} />
                    </span>
                  </span>
                </button>
              ))}
              <p className="opts-note">{tr('Fit rates each option from 0 to 100 against review time, cost to the ministry and legal exposure.')}</p>
            </div>
          )}
          {a.ar && (
            <div className="dec-letter">
              <label>
                <span className="label">{tr('Draft letter, as it would be sent')}</span>
                <textarea lang="ar" dir="rtl" rows={2} value={letter} onChange={(e) => setLetter(e.target.value)} aria-label={tr('Draft letter, as it would be sent')} />
              </label>
              {!AR && a.en && (
                <p className="dec-letter-en">
                  <span className="label">{tr('In English')}</span>
                  {letter === a.ar ? a.en : tr('The English rendering is refreshed when the edited letter is saved.')}
                </p>
              )}
            </div>
          )}
          <div className="dec-effect">
            <span className="label">{tr('On approval')}</span>
            {a.effect}
          </div>
          <div className="dec-actions">
            <button
              className="btn primary"
              disabled={unchosen}
              onClick={() => {
                setNote(a.note);
                setStep('approved');
              }}
            >
              {unchosen ? (
                tr('Select an option to approve')
              ) : (
                <>
                  <Check size={14} /> {a.cta}
                  {chosen ? ` ${chosen.k}` : ''}
                </>
              )}
            </button>
            <button
              className="btn"
              onClick={() => {
                setNote('');
                setStep('returned');
              }}
            >
              {tr('Send back')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
