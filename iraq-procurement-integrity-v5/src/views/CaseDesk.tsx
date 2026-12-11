import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, CalendarClock, Check, ChevronDown, Download, Flag, Gavel, Info, ListChecks, ListFilter, PenLine, Radar, RotateCcw, Scale, ScanText, ShieldCheck, Undo2, UserCheck, Waypoints, Workflow, Wrench, X } from 'lucide-react';
import { markProps, TipRow, useChartTip } from '../components/charts/tip';
import { MinistryLogo } from '../components/ministry';
import { AiTag, PageHead, Panel, Photo, Score, SevChip, SimTag, tabKeys, useNow, type AiKind } from '../components/ui';
import { ACTIVE_STAGE, AGENTS, APPROVALS, CASE_STAGE, decidedTitle, MEDIAN_DAYS_TO_RESOLVE, OPEN_CASES, outcomeOf, PIPELINE_DAYS, REGISTER, RESOLVED_YTD, RUN_LEAD_MIN, STAGE_COUNTS, STAGES, stepMinute, STEPS, type Approval } from '../data/cases';
import { BRIEF_DECISIONS } from '../data/analytics';
import { indicatorById } from '../data/indicators';
import { ministryById } from '../data/ministries';
import { HERO, nextStep, tenderById } from '../data/tenders';
import { saveCsv } from '../lib/export';
import { arCount, baghdadTime, countdown, dayMonth, daysLong, daysShort, daysWithin, fmtPct, iqd, SEV_LABEL, sevOf, stamp } from '../lib/format';
import { AR, tr } from '../lib/i18n';
import { DEMO_START } from '../lib/now';
import { OFFICER, useSession, type LogEntry, type Ruling, type Verdict } from '../lib/session';
import { AgentRun } from './AgentRun';
import { photoForMinistry, SECTION_PHOTO } from '../data/photos';

const ICON = { workflow: Workflow, radar: Radar, scan: ScanText, scale: Scale, network: Waypoints, pen: PenLine } as const;
const STEP_ICON: Record<string, typeof Workflow> = Object.fromEntries(AGENTS.map((a) => [a.name, ICON[a.icon as keyof typeof ICON]]));
type Case = (typeof REGISTER)[number];

const pendingLine = (n: number, d: string) =>
  AR ? `${arCount(n, 'قرار واحد', 'قراران', 'قرارات', 'قراراً')} بانتظارك على ملف واحد. أقرب موعد خلال ${d}.` : `${n} ${n === 1 ? 'decision' : 'decisions'} waiting for you on 1 case, due in ${d}.`;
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
  const { rulings, requested } = useSession();
  const left = countdown((HERO.deadline - now) / 1000);
  const pending = APPROVALS.filter((a) => !rulings[a.id]);
  const c = REGISTER.find((x) => x.id === caseId) ?? REGISTER[0];
  const referred = rulings.refer?.verdict === 'approved';
  const stageOf = (r: Case) => (r.id === HERO.caseId && referred ? CASE_STAGE.signing : r.stage);
  /* which of the four stage tiles a case is counted under */
  const tileOf = (r: Case) => (r.referred || (r.id === HERO.caseId && referred) ? 3 : r.stage === CASE_STAGE.triage ? 1 : 2);
  /* the tiles follow what was done today: a case asked for joins triage, an approved referral moves one case on */
  const moved = [requested.length, 0, referred ? -1 : 0, referred ? 1 : 0];
  const pipe = STAGE_COUNTS.map((s, i) => ({ label: s.stage, n: s.n + moved[i], note: tr('median {d} in stage', { d: daysShort(PIPELINE_DAYS[i]) }) }));
  const maxN = Math.max(RESOLVED_YTD, ...pipe.map((s) => s.n));
  const [only, setOnly] = useState<number | null>(null); // the stage the queue is narrowed to
  const asked = requested.map((tid) => tenderById(tid)).filter((t) => !!t);
  const rows = REGISTER.filter((r) => only == null || tileOf(r) === only);
  const shownAsked = only == null || only === 0 ? asked : [];
  const tip = useChartTip();
  const openNow = pipe.reduce((a, s) => a + s.n, 0);
  const inSample = (i: number) => REGISTER.filter((r) => tileOf(r) === i).length + (i === 0 ? asked.length : 0);

  return (
    <div className="view cases">
      <PageHead
        photo={SECTION_PHOTO.cases}
        icon={Gavel}
        crumb={[tr('Cases'), <span className="mono">{c.id}</span>]}
        title={tr('Case management')}
        lede={pending.length ? pendingLine(pending.length, daysWithin(left.d)) : tr('No decisions pending.')}
      >
        {/* ── where every case stands ── */}
        <ol className="cd-pipe" aria-label={tr('Cases by stage')}>
          {pipe.map((s, i) => (
            <li key={s.label}>
              <button
                className={`panel cd-tile ${only === i ? 'on' : ''}`}
                aria-pressed={only === i}
                {...markProps<HTMLButtonElement>(
                  tip,
                  () => (
                    <>
                      <b>{s.label}</b>
                      <TipRow color="var(--gold)" label={tr('Open cases at this stage')} value={<bdi className="num">{s.n}</bdi>} on />
                      <TipRow label={tr('Share of open cases')} value={<bdi className="num">{fmtPct(s.n / openNow)}</bdi>} />
                      <TipRow label={tr('Median time in stage')} value={daysLong(PIPELINE_DAYS[i])} />
                      <TipRow label={tr('In this sample')} value={<bdi className="num">{inSample(i)}</bdi>} />
                      <div className="tip-act">{only === i ? tr('Select to show every stage') : tr('Select to show this stage in the queue')}</div>
                    </>
                  ),
                  { place: 'beside', onSelect: () => setOnly(only === i ? null : i) },
                )}
              >
                <span className="cd-pipe-top">{s.label}</span>
                <b className="num">{s.n}</b>
                <span className="cd-pipe-note">{s.note}</span>
                <span className="cd-pipe-bar">
                  <i style={{ width: `${(s.n / maxN) * 100}%` }} />
                </span>
              </button>
            </li>
          ))}
          {/* closed cases are a total, not a stage of the queue */}
          <li
            className="cd-tile done"
            {...markProps<HTMLLIElement>(tip, () => (
              <>
                <b>{tr('Resolved in 2026')}</b>
                <TipRow label={tr('Cases closed')} value={<bdi className="num">{RESOLVED_YTD}</bdi>} />
                <TipRow label={tr('Median from detection to close')} value={daysLong(MEDIAN_DAYS_TO_RESOLVE)} />
                <div className="tip-hint">{tr('A total beside the stages; closed cases are not in the queue')}</div>
              </>
            ), { place: 'beside' })}
          >
            <span className="cd-pipe-top">{tr('Resolved in 2026')}</span>
            <b className="num">{RESOLVED_YTD}</b>
            <span className="cd-pipe-note">{tr('median {d} from detection', { d: daysShort(MEDIAN_DAYS_TO_RESOLVE) })}</span>
          </li>
        </ol>
        {tip.el}
      </PageHead>

      <div className="cd-body fit-grow">
        {/* ── the queue ── */}
        <aside className="panel cd-queue">
          <header className="ph">
            <h2>
              {tr('Case queue')}
              <span className="sub">{tr('{a} sample cases of {b}', { a: REGISTER.length + asked.length, b: OPEN_CASES + asked.length })}</span>
            </h2>
          </header>
          {only != null && (
            <p className="cq-only">
              <ListFilter size={12} />
              <span>{pipe[only].label}</span>
              <button className="btn ghost sm" onClick={() => setOnly(null)}>
                <X size={12} /> {tr('Show all')}
              </button>
            </p>
          )}
          <ul className="cq-list scroll-cue">
            {shownAsked.map((t) => (
              <li key={t.id}>
                <button className="cq-asked" onClick={() => onOpenFile(t.id)} title={tr('Open tender file')}>
                  <MinistryLogo id={t.ministry} size={30} />
                  <span className="cq-main">
                    <b>{t.title}</b>
                    <span>
                      <bdi className="mono">{t.id}</bdi> · {tr('asked for by {name}', { name: OFFICER.name })}
                    </span>
                    <span className="cq-tags">
                      <span className="chip">{CASE_STAGE.await}</span>
                      <span className="chip">{tr('Requested today')}</span>
                    </span>
                  </span>
                  <span className="cq-due">
                    <Score value={t.score} size={15} />
                    <span>{tr('No number yet')}</span>
                  </span>
                </button>
              </li>
            ))}
            {rows.length + shownAsked.length === 0 && only != null && (
              <li className="cq-none">
                <b>{tr('None of the {n} cases at this stage is in the sample', { n: pipe[only].n })}</b>
                <span>{only === 0 ? tr('A tender sent for review from the worklist or a tender file joins this stage and shows here.') : tr('The queue shows {a} of {b} open cases.', { a: REGISTER.length + asked.length, b: OPEN_CASES + asked.length })}</span>
                <button className="btn sm" onClick={() => setOnly(null)}>
                  {tr('Show all')}
                </button>
              </li>
            )}
            {rows.map((r) => (
              <li key={r.id}>
                <button className={r.id === c.id ? 'on' : ''} aria-pressed={r.id === c.id} onClick={() => onCase(r.id)}>
                  <MinistryLogo id={r.ministry} size={30} />
                  <span className="cq-main">
                    <b>{r.title}</b>
                    <span>
                      <bdi className="mono">{r.id}</bdi> · {r.owner}
                    </span>
                    <span className="cq-tags">
                      <span className={`chip ${r.referred || (r.id === HERO.caseId && referred) ? 'blue' : ''}`}>{stageOf(r)}</span>
                      {r.id === HERO.caseId && pending.length > 0 && <span className="chip warn">{tr('{n} to decide', { n: pending.length })}</span>}
                      {r.id !== HERO.caseId && BRIEF_DECISIONS.some((d) => d.caseId === r.id) && <span className="chip">{tr('Decision due')}</span>}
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
  const { rulings, log, rule, unrule } = useSession();
  const left = countdown((HERO.deadline - now) / 1000);
  const pending = APPROVALS.filter((a) => !rulings[a.id]);
  const view: CaseView = (address && VIEW_OF[address]) || 'run';
  const setView = (v: CaseView) => onView(ADDRESS_OF[v]);
  // arriving to decide: the case comes to the top of the screen, title first, with the decisions under it
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (view === 'decide') tabs.current?.closest('.cd-casehead')?.scrollIntoView({ block: 'start' });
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

  /* the officer's entries, oldest first. Nothing is ever taken out: a withdrawal is an entry of its own. */
  const entries = log
    .map((e, i) => {
      const a = APPROVALS.find((x) => x.id === e.rid);
      if (!a) return null;
      const after = log.slice(i + 1).find((x) => x.rid === e.rid);
      return { ...entryText(a, e), e, a, key: `${e.rid}-${e.at}-${e.act}`, withdrawnAt: e.act !== 'withdrawn' && after?.act === 'withdrawn' ? after.at : null };
    })
    .filter((x) => !!x);
  const withdrawn = log.filter((e) => e.act === 'withdrawn').length;
  /* a decision sent back for revision issued nothing, so it is not in force */
  const inForce = decided.filter((a) => rulings[a.id]!.verdict === 'approved').length;
  const sentBack = decided.length - inForce;
  /* the record as rows, for the screen and for the file an auditor takes away */
  const record = [
    ...STEPS.map((x) => ({ at: stepAt(x.t), who: x.agent, role: tr('Agent'), what: x.title, detail: x.body, note: '' })),
    ...entries.map((x) => ({ at: x.e.at, who: OFFICER.name, role: OFFICER.role, what: `${x.verb}: ${x.title}`, detail: x.detail, note: x.e.note })),
  ];

  return (
    <>
      <CaseHead c={c} stage={referred ? CASE_STAGE.signing : undefined}>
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
          <span className="cd-until">{tr('13 Dec 2026 · last day for objections before signature')}</span>
        </div>
        <button className="btn gold cd-open" onClick={() => onOpenFile(c.tender)}>
          {tr('Open tender file')} <ArrowUpRight size={14} className="flip" />
        </button>
        {/* the case's three views, and where the case stands in the process */}
        <div className="cd-headbar">
          <div className="tabs cd-tabs" role="tablist" aria-label={tr('Case views')} ref={tabs} onKeyDown={tabKeys}>
            {views.map((v) => (
              <button key={v.id} role="tab" id={`cd-tab-${v.id}`} aria-selected={view === v.id} tabIndex={view === v.id ? 0 : -1} aria-controls="cd-view" onClick={() => setView(v.id)}>
                <v.icon size={15} strokeWidth={1.9} />
                {v.label}
                {v.id === 'decide' && pending.length > 0 && <span className="count num">{pending.length}</span>}
              </button>
            ))}
          </div>
          <ol className="cd-stage" aria-label={tr('Stage of the case')}>
            {STAGES.map((s, i) => (
              <li key={s} className={i < stage ? 'done' : i === stage ? 'now' : ''} aria-current={i === stage ? 'step' : undefined}>
                <i>{i < stage && <Check size={11} strokeWidth={3} />}</i>
                {s}
              </li>
            ))}
          </ol>
        </div>
      </CaseHead>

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
              <div className="dec-list scroll-cue">
                {APPROVALS.map((a) => (
                  <DecisionCard
                    key={a.id}
                    a={a}
                    now={now}
                    open={open === a.id}
                    onToggle={() => setOpen(open === a.id ? '' : a.id)}
                    ruling={rulings[a.id]}
                    past={log.filter((e) => e.rid === a.id)}
                    onRule={(r) => {
                      rule(a.id, r);
                      const next = APPROVALS.find((x) => x.id !== a.id && !rulings[x.id]);
                      if (next) setOpen(next.id);
                    }}
                    onWithdraw={(reason) => {
                      unrule(a.id, reason);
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

            {/* ── findings, with the dates the approved decisions set ── */}
            <section className="panel cd-found">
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
              <header className="ph">
                <h3 className="serif">{tr('Review observations')}</h3>
                <span className="sp" />
                <span className="muted small">{tr('3 observations with source references')}</span>
              </header>
              <ul className="cd-found-list scroll-cue">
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
            sub={`${tr('{d} · {a} agent steps · {b} of {c} decisions in force', { d: stamp(DEMO_START).split(/[,،]/)[0], a: STEPS.length, b: inForce, c: APPROVALS.length })}${sentBack ? ` · ${tr('{n} sent back', { n: sentBack })}` : ''}${withdrawn ? ` · ${tr('{n} withdrawn', { n: withdrawn })}` : ''}`}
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
            <ol className="run-list dated scroll-cue" tabIndex={0} aria-label={tr('Audit trail')}>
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
              {entries.map((x) => (
                <li key={x.key} className={x.e.act === 'withdrawn' ? 'is-withdrawal' : ''}>
                  <time className="mono" title={stamp(x.e.at)}>
                    {baghdadTime(new Date(x.e.at)).time}
                  </time>
                  <span className="run-ico agent">{x.e.act === 'withdrawn' ? <RotateCcw size={14} strokeWidth={1.8} /> : <UserCheck size={14} strokeWidth={1.8} />}</span>
                  <div className="run-body">
                    <div className="run-who">
                      <span className="label">
                        {OFFICER.name} · {OFFICER.role}
                      </span>
                      <AiTag kind="human" />
                      <span className={`chip ${x.e.act === 'approved' ? 'ok' : ''}`}>{x.verb}</span>
                      {x.withdrawnAt != null && <span className="chip">{tr('Withdrawn at {t}', { t: baghdadTime(new Date(x.withdrawnAt)).time })}</span>}
                    </div>
                    <b>{x.title}</b>
                    <p>{x.detail}</p>
                    <p className="run-note">
                      <span>{x.e.act === 'withdrawn' ? tr('Reason') : tr('Note')}</span> {x.e.note}
                    </p>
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
                  <p>{pending.length ? tr('No letter, hold or referral will be issued until an officer approves it.') : tr('The record is complete to this point. The next entries are the replies and dates listed under What happens next on the Decisions tab.')}</p>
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
  /* the decision the weekly brief lists for this case, which its own officer takes */
  const ask = BRIEF_DECISIONS.find((d) => d.caseId === c.id && !d.approval);
  return (
    <>
      <CaseHead c={c}>
        <button className="btn gold cd-open" onClick={() => onOpenFile(c.tender)}>
          {tr('Open tender file')} <ArrowUpRight size={14} className="flip" />
        </button>
      </CaseHead>
      <div className="cd-view cd-sample scroll-cue">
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
      {ask && (
        <section className="panel cd-ask">
          <header className="ph">
            <Gavel size={15} />
            <h3 className="serif">{tr('Decision due')}</h3>
            <span className="sp" />
            <span className="chip warn">{tr('Due {d}', { d: ask.due })}</span>
          </header>
          <b className="cd-ask-title">{ask.title}</b>
          <dl>
            <div>
              <dt>{tr('Asked')}</dt>
              <dd>{ask.ask}</dd>
            </div>
            <div>
              <dt>{tr('Recommended')}</dt>
              <dd>{ask.rec}</dd>
            </div>
            <div>
              <dt>{tr('Basis')}</dt>
              <dd>{ask.basis}</dd>
            </div>
            <div>
              <dt>{tr('Owner')}</dt>
              <dd>{ask.owner}</dd>
            </div>
          </dl>
        </section>
      )}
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
      </div>
    </>
  );
}

/** How one entry of the officer's record reads: what was done, to which action, and what it set in motion. */
function entryText(a: Approval, e: LogEntry): { verb: string; title: string; detail: string } {
  const ruled = { verdict: e.act === 'withdrawn' ? (e.of ?? 'approved') : e.act, option: e.option };
  const title = decidedTitle(a, ruled);
  if (e.act === 'approved') return { verb: tr('Approved'), title, detail: outcomeOf(a, e.option).done };
  if (e.act === 'returned') return { verb: tr('Sent back'), title, detail: tr('Returned to {name} for revision. Nothing was issued.', { name: a.by }) };
  return e.of === 'returned'
    ? { verb: tr('Sending back withdrawn'), title, detail: tr('The proposal is open for decision again.') }
    : { verb: tr('Approval withdrawn'), title, detail: `${a.undone} ${tr('The action is open for decision again.')}` };
}

const RETURN_REASONS = () => [tr('Evidence is incomplete'), tr('Wording needs revision'), tr('A different option is preferred')];
const WITHDRAW_REASONS = () => [tr('Approved in error'), tr('New information received'), tr('Another option is now preferred')];

/**
 * One proposed action. The officer reads it, chooses, and then confirms on a second step that states
 * what will happen, on whose authority and with what note. Nothing is recorded before that step.
 */
function DecisionCard({
  a, now, open, onToggle, ruling, past, onRule, onWithdraw,
}: { a: Approval; now: number; open: boolean; onToggle: () => void; ruling?: Ruling; /** earlier entries on this action */ past: LogEntry[]; onRule: (r: Ruling) => void; onWithdraw: (reason: string) => void }) {
  // nothing is chosen for the officer: the recommendation is shown, the choice is theirs
  const [pick, setPick] = useState('');
  const [step, setStep] = useState<Verdict | null>(null); // the confirmation being shown
  const [note, setNote] = useState('');
  const [letter, setLetter] = useState(a.ar ?? '');
  const [undoing, setUndoing] = useState(false); // the withdrawal form is open
  const [why, setWhy] = useState('');
  const unchosen = !!a.options && !pick;
  const chosen = a.options?.find((o) => o.id === pick);
  const out = outcomeOf(a, pick);
  /* what approving would set in motion: the chosen option's own effect where there are options */
  const effect = chosen?.effect ?? a.effect;
  const cta = chosen ? tr('Approve option {k}: {name}', { k: chosen.k, name: chosen.name }) : a.cta;
  const clock = (t: number) => baghdadTime(new Date(t)).time;

  if (ruling) {
    const done = outcomeOf(a, ruling.option);
    const ok = ruling.verdict === 'approved';
    return (
      <div className={`dec done ${ruling.verdict} ${undoing ? 'undoing' : ''}`}>
        <span className="dec-stamp">{ok ? <Check size={14} strokeWidth={2.6} /> : <Undo2 size={14} />}</span>
        <div>
          <b>{decidedTitle(a, ruling)}</b>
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
        {!undoing && (
          <button className="btn ghost sm" onClick={() => setUndoing(true)} title={tr('Withdraw this decision. It stays in the record, and the withdrawal is added with its reason.')}>
            {tr('Withdraw decision')}
          </button>
        )}
        {undoing && (
          <div className="dec-undo" role="group" aria-label={tr('Withdraw this decision')}>
            <b>{ok ? tr('Withdraw this approval') : tr('Withdraw the sending back')}</b>
            <p>{ok ? a.undone : tr('The proposal is open for decision again.')}</p>
            <label className="dec-note">
              <span>
                {tr('Reason for withdrawing')} <em>{tr('required')}</em>
              </span>
              <textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={2} autoFocus />
            </label>
            <div className="dec-reasons" role="group" aria-label={tr('Common reasons')}>
              {WITHDRAW_REASONS().map((r) => (
                <button key={r} className="chip" onClick={() => setWhy(r)}>
                  {r}
                </button>
              ))}
            </div>
            <div className="dec-actions">
              <button
                className="btn primary"
                disabled={!why.trim()}
                onClick={() => {
                  onWithdraw(why.trim());
                  // back to the choice, with nothing carried over from the decision that was withdrawn
                  setUndoing(false);
                  setWhy('');
                  setStep(null);
                  setPick('');
                  setNote('');
                }}
              >
                <RotateCcw size={14} /> {tr('Confirm withdrawal')}
              </button>
              <button
                className="btn"
                onClick={() => {
                  setUndoing(false);
                  setWhy('');
                }}
              >
                {tr('Keep the decision')}
              </button>
              <span className="dec-fine">{tr('The decision stays in the audit trail. The withdrawal is added after it with this reason, your name and the time.')}</span>
            </div>
          </div>
        )}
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
                <b>{ok && chosen?.instead ? chosen.name : a.title}</b>
                {ok && chosen && (
                  <span>
                    {tr('Option {k}', { k: chosen.k })} · {chosen.instead ? tr('chosen in place of the recommended option') : chosen.name}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt>{tr('Takes effect')}</dt>
              <dd>
                {ok ? (
                  <>
                    {effect}.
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
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              ref={(el) => {
                // the confirmation replaces the choice: bring it into view with the note ready
                if (el && !el.dataset.seen) {
                  el.dataset.seen = '1';
                  el.closest('.dec-note')?.scrollIntoView({ block: 'nearest' });
                  el.focus({ preventScroll: true });
                }
              }}
              rows={3}
              placeholder={ok ? (chosen?.instead && !chosen.note ? tr('State why this option is taken in place of the recommended one') : undefined) : tr('What should be revised before this comes back')}
            />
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
            <span className="dec-fine">{tr('Recorded in the audit trail under your name. It can be withdrawn with a reason; the decision and its withdrawal both stay in the record.')}</span>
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
          {past.length > 0 && (
            <p className="dec-past">
              <RotateCcw size={12} />
              <span>
                {tr('Earlier today on this action')}:{' '}
                {past
                  .map((e) => `${e.act === 'approved' ? tr('approved at {t}', { t: clock(e.at) }) : e.act === 'returned' ? tr('sent back at {t}', { t: clock(e.at) }) : tr('withdrawn at {t}', { t: clock(e.at) })}`)
                  .join(AR ? '، ' : ', ')}
                . {tr('All of it is in the audit trail.')}
              </span>
            </p>
          )}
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
                    <span className="fit-n">
                      {tr('Fit')}{' '}
                      <bdi>
                        <b className="num">{o.fit}</b> / 100
                      </bdi>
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
            {unchosen ? tr('Each option sets something different in motion. Select one to see it.') : effect}
          </div>
          <div className="dec-actions">
            <button
              className="btn primary"
              disabled={unchosen}
              onClick={() => {
                setNote(chosen ? chosen.note : a.note);
                setStep('approved');
              }}
            >
              {unchosen ? (
                tr('Select an option to approve')
              ) : (
                <>
                  <Check size={14} /> {cta}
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
