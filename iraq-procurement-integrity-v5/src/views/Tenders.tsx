import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUpRight, Building2, Check, ChevronDown, ChevronUp, CircleDot, Eye, FileSearch, Flag, Hand, Image as ImageIcon, Info, MapPinned, Search, Wrench, X } from 'lucide-react';
import type { Query } from '../App';
import { ScoreRing } from '../components/charts/Charts';
import { Drawer } from '../components/Drawer';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Empty, Money, PageHead, Photo, Score, Seg, SevChip } from '../components/ui';
import { APPROVALS, caseByTender, heroStanding, OPEN_CASES, outcomeOf } from '../data/cases';
import { GOVERNORATES, govById } from '../data/governorates';
import { FAMILY_LABEL, FAMILY_ORDER, familyOf, indicatorById, METHOD_LABEL, type Family } from '../data/indicators';
import { MINISTRIES, ministryById, TOTALS } from '../data/ministries';
import { tenderRecord } from '../data/tenderRecords';
import { HERO, HERO_ID, nextStep, STAGE_SPLIT, stageGroup, TENDERS, type StageGroup, type Tender } from '../data/tenders';
import { fmtInt, fmtPct, iqd, usd, type Severity } from '../lib/format';
import { AR, tr } from '../lib/i18n';
import { useSession } from '../lib/session';
import { photoForMinistry, SECTION_PHOTO } from '../data/photos';

const GROUP_ICON: Record<StageGroup, typeof Hand> = { open: Wrench, award: Hand, signed: Eye };
const SEVS: Severity[] = ['critical', 'high', 'medium'];
const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;
/** who the award is going to, or went to, where the sample names them */
const partyOf = (t: Tender) => (t.id === HERO_ID ? HERO.bids[0].name : tenderRecord(t.id)?.contractor);

/**
 * The worklist. An officer starts here: which tenders carry an indicator, how far along each one is,
 * and therefore what can still be done about it. Its filters live in the address, so a figure on
 * another page can open the list already narrowed, and Back returns to it as it was left.
 */
export function Tenders({
  scope, onScope, onOpen, onOpenCase,
}: { scope: Query; onScope: (q: Query) => void; onOpen: (id: string) => void; onOpenCase: (caseId?: string | null) => void }) {
  const { rulings, requested } = useSession();
  const group = (STAGE_SPLIT.some((x) => x.id === scope.stage) ? scope.stage : 'all') as StageGroup | 'all';
  const family = (FAMILY_ORDER.includes(scope.fam as Family) ? scope.fam : 'all') as Family | 'all';
  const sev = (SEVS.includes(scope.risk as Severity) ? scope.risk : 'all') as Severity | 'all';
  const gov = govById(scope.gov ?? '') ? scope.gov : '';
  const min = MINISTRIES.some((m) => m.id === scope.min) ? scope.min : '';
  const sort = scope.sort === 'value' ? 'value' : 'score';
  const q = scope.q ?? '';
  /** one filter changes; the rest stay */
  const set = (key: string, v: string) => {
    const next = { ...scope };
    if (v && v !== 'all') next[key] = v;
    else delete next[key];
    onScope(next);
  };
  const [peek, setPeek] = useState<string | null>(null); // the record open in the preview drawer

  const standing = heroStanding(rulings);
  const stageOf = (t: Tender) => (t.id === HERO_ID && standing.stage) || t.stage;
  const nextOf = (t: Tender) => {
    const f = t.id === HERO_ID && standing.stage ? outcomeOf(APPROVALS[0], rulings.pause?.option).next[0] : undefined;
    return f ? `${f.label}: ${f.when}` : nextStep(t);
  };

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const text = (t: Tender) =>
      `${t.title} ${t.id} ${ministryById(t.ministry).name} ${t.place} ${govById(t.gov)?.name ?? ''} ${partyOf(t) ?? ''} ${caseByTender(t.id)?.id ?? ''} ${t.flags.map((f) => indicatorById(f).name).join(' ')}`.toLowerCase();
    return TENDERS.filter((t) => group === 'all' || stageGroup(t) === group)
      .filter((t) => family === 'all' || t.flags.some((f) => familyOf(f) === family))
      .filter((t) => sev === 'all' || t.sev === sev)
      .filter((t) => !gov || t.gov === gov)
      .filter((t) => !min || t.ministry === min)
      .filter((t) => !needle || text(t).includes(needle))
      .sort((a, b) => (sort === 'score' ? b.score - a.score : b.value - a.value));
  }, [group, family, sev, gov, min, sort, q]);

  const maxValue = Math.max(...STAGE_SPLIT.map((s) => s.value));
  const award = STAGE_SPLIT.find((s) => s.id === 'award')!;
  const filtered = group !== 'all' || family !== 'all' || sev !== 'all' || !!gov || !!min || q.trim() !== '';
  const clear = () => onScope(sort === 'value' ? { sort } : {});
  const byName = <T extends { name: string }>(xs: T[]) => [...xs].sort((a, b) => a.name.localeCompare(b.name, AR ? 'ar' : 'en'));
  const applied = [
    ...(group !== 'all' ? [{ key: 'stage', k: tr('Stage'), v: STAGE_SPLIT.find((x) => x.id === group)!.label }] : []),
    ...(gov ? [{ key: 'gov', k: tr('Governorate'), v: govById(gov)!.name }] : []),
    ...(min ? [{ key: 'min', k: tr('Ministry'), v: ministryById(min).short }] : []),
  ];

  return (
    <div className="view tenders">
      <PageHead
        photo={SECTION_PHOTO.tender}
        icon={FileSearch}
        crumb={[tr('Tenders'), tr('Worklist')]}
        title={tr('Flagged tenders')}
        lede={tr('{n} tenders with one or more indicators in 2026, worth {v} or {p} of contract value. {c} have an open case.', { n: fmtInt(TOTALS.flagged), v: iqd(TOTALS.flaggedValue), p: fmtPct(TOTALS.flaggedValue / TOTALS.value, 1), c: OPEN_CASES })}
      >
        {/* ── how far along they are: the stage decides the remedy ── */}
        <div className="tn-stages" role="group" aria-label={tr('Filter by stage')}>
          {STAGE_SPLIT.map((s) => {
            const I = GROUP_ICON[s.id];
            const on = group === s.id;
            return (
              <button key={s.id} className={`panel tn-stage ${s.id === 'award' ? 'is-key' : ''} ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set('stage', on ? 'all' : s.id)}>
                <span className="tn-stage-top">
                  <span className="tn-stage-label">{s.label}</span>
                  <span className="tn-can">
                    <I size={12} strokeWidth={2.2} />
                    {s.can}
                  </span>
                  <span className="tn-stage-on">
                    <Check size={12} strokeWidth={2.6} />
                    {tr('Filtering the list')}
                  </span>
                </span>
                <span className="tn-stage-figs">
                  <b className="num">{fmtInt(s.n)}</b>
                  <span>
                    {tr('tenders')} · {iqd(s.value)}
                  </span>
                </span>
                <span className="tn-stage-bar">
                  <i style={{ width: `${(s.value / maxValue) * 100}%` }} />
                </span>
              </button>
            );
          })}
        </div>
      </PageHead>

      {/* ── the worklist ── */}
      <section className="panel tn-list fit-grow">
        <header className="tn-tools">
          <h2>
            {tr('Worklist')}
            <span className="sub">{tr('{a} sample records of {b}', { a: TENDERS.length, b: fmtInt(TOTALS.flagged) })}</span>
          </h2>
          <span className="sp" />
          <label className="tn-pick">
            <MapPinned size={14} />
            <select aria-label={tr('Governorate')} value={gov ?? ''} onChange={(e) => set('gov', e.target.value)}>
              <option value="">{tr('All governorates')}</option>
              {byName(GOVERNORATES).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <label className="tn-pick">
            <Building2 size={14} />
            <select aria-label={tr('Ministry')} value={min ?? ''} onChange={(e) => set('min', e.target.value)}>
              <option value="">{tr('All ministries')}</option>
              {byName(MINISTRIES).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.short}
                </option>
              ))}
            </select>
          </label>
          <label className="tn-search">
            <Search size={14} />
            <input value={q} onChange={(e) => set('q', e.target.value)} placeholder={tr('Tender, company, case or indicator')} aria-label={tr('Search tender, company, case or indicator')} />
          </label>
        </header>
        <div className="tn-filters">
          <div className="tn-filter">
            <span>{tr('Indicator family')}</span>
            <Seg
              label={tr('Indicator family')}
              value={family}
              onChange={(v) => set('fam', v)}
              options={[{ v: 'all' as const, label: tr('All') }, ...FAMILY_ORDER.map((f) => ({ v: f, label: FAMILY_LABEL[f] }))]}
            />
          </div>
          <div className="tn-filter">
            <span>{tr('Risk')}</span>
            <Seg
              label={tr('Risk')}
              value={sev}
              onChange={(v) => set('risk', v)}
              options={[{ v: 'all' as const, label: tr('All') }, ...SEVS.map((x) => ({ v: x, label: <SevChip sev={x} /> }))]}
            />
          </div>
          {applied.map((f) => (
            <button key={f.key} className="tn-applied" onClick={() => set(f.key, '')} title={tr('Remove this filter')}>
              <span>{f.k}</span>
              {f.v}
              <X size={13} strokeWidth={2.4} />
            </button>
          ))}
        </div>

        <div className="tf-tablewrap tn-scroll scroll-cue">
          <table className="tf-table tn-table">
            {/* set widths, so the columns stay where they are whatever the filters leave */}
            <colgroup>
              <col className="c-score" />
              <col className="c-name" />
              <col className="c-min" />
              <col className="c-value" />
              <col className="c-why" />
              <col className="c-do" />
              <col className="c-case" />
              <col className="c-go" />
            </colgroup>
            <thead>
              <tr>
                <th className="r" aria-sort={sort === 'score' ? 'descending' : 'none'}>
                  <button className="th-sort" onClick={() => set('sort', '')} title={tr('Sort by risk score')}>
                    {tr('Score')}
                    <ArrowDown size={11} strokeWidth={2.6} />
                  </button>
                </th>
                <th>{tr('Tender')}</th>
                <th>{tr('Ministry')}</th>
                <th className="r" aria-sort={sort === 'value' ? 'descending' : 'none'}>
                  <button className="th-sort" onClick={() => set('sort', 'value')} title={tr('Sort by value')}>
                    {tr('Value, IQD')}
                    <ArrowDown size={11} strokeWidth={2.6} />
                  </button>
                </th>
                <th>{tr('Primary indicator')}</th>
                <th>{tr('Available action')}</th>
                <th>{tr('Case')}</th>
                <th>
                  <span className="vh">{tr('Open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const g = STAGE_SPLIT.find((s) => s.id === stageGroup(t))!;
                const I = GROUP_ICON[g.id];
                const c = caseByTender(t.id);
                const first = indicatorById(t.flags[0]);
                return (
                  <tr key={t.id} className={peek === t.id ? 'on' : ''} onClick={() => setPeek(t.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && setPeek(t.id)}>
                    <td className="r">
                      <Score value={t.score} size={19} />
                    </td>
                    <td className="wrap tn-name">
                      <b>{t.title}</b>
                      <span>
                        <bdi className="mono">{t.id}</bdi> · {t.place}
                      </span>
                    </td>
                    <td>
                      <span className="tn-min">
                        <MinistryLogo id={t.ministry} size={26} />
                        {ministryById(t.ministry).short}
                      </span>
                    </td>
                    <td className="r num">
                      <b>
                        <Money bn={t.value} prefix={false} />
                      </b>
                    </td>
                    <td className="wrap tn-why">
                      <span className="tn-flags">
                        <span className="chip ind">{first.name}</span>
                        {t.flags.length > 1 && <em className="num en">+{t.flags.length - 1}</em>}
                      </span>
                      <span>{t.lead}</span>
                    </td>
                    <td className="wrap tn-do">
                      <b className={g.id}>
                        <I size={12} strokeWidth={2.2} />
                        {t.id === HERO_ID && standing.stage ? standing.stage : g.can}
                      </b>
                      <span>{t.id === HERO_ID && standing.stage ? nextOf(t) : `${t.stage} · ${nextStep(t)}`}</span>
                    </td>
                    <td>
                      {c ? (
                        <button
                          className="tn-case"
                          title={tr('Open the case')}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenCase(c.id);
                          }}
                        >
                          <span className="mono">{c.id}</span>
                          <span className={`chip ${c.referred ? 'blue' : ''}`}>{c.stage}</span>
                        </button>
                      ) : requested.includes(t.id) ? (
                        <span className="tn-nocase is-asked" title={tr('A case is requested for this tender and waits in triage.')}>
                          <CircleDot size={12} />
                          {tr('Case requested')}
                        </span>
                      ) : (
                        <span className="tn-nocase">
                          <CircleDot size={12} />
                          {tr('Not opened')}
                        </span>
                      )}
                    </td>
                    <td className="tn-go">
                      <button
                        aria-label={`${tr('Open tender file')}: ${t.title}`}
                        title={tr('Open tender file')}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpen(t.id);
                        }}
                      >
                        <ArrowUpRight size={15} className="flip" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <Empty icon={Search} title={tr('No tender matches')} text={tr('Nothing in the sample fits these filters.')} action={tr('Clear filters')} onAction={clear} />}
        </div>
        <footer className="tn-foot">
          <span>
            {filtered
              ? tr('{a} of {b} sample records shown.', { a: rows.length, b: TENDERS.length })
              : tr('Select a row to preview it, or its arrow to open the tender file. Bid, document and relationship evidence is built out for the first record.')}
          </span>
        </footer>
      </section>

      {peek && (
        <TenderPreview
          t={TENDERS.find((t) => t.id === peek)!}
          rows={rows}
          onStep={setPeek}
          onClose={() => setPeek(null)}
          onOpen={onOpen}
          onOpenCase={onOpenCase}
          stage={stageOf(TENDERS.find((t) => t.id === peek)!)}
          next={nextOf(TENDERS.find((t) => t.id === peek)!)}
        />
      )}
    </div>
  );
}

/** One worklist record, read beside the list: enough to decide whether to open the file. */
function TenderPreview({
  t, rows, stage, next, onStep, onClose, onOpen, onOpenCase,
}: {
  t: Tender; rows: Tender[]; stage: string; next: string; onStep: (id: string) => void; onClose: () => void; onOpen: (id: string) => void; onOpenCase: (caseId?: string | null) => void;
}) {
  const { requested, request } = useSession();
  const asked = requested.includes(t.id);
  const party = partyOf(t);
  const at = rows.findIndex((r) => r.id === t.id);
  const g = STAGE_SPLIT.find((s) => s.id === stageGroup(t))!;
  const I = GROUP_ICON[g.id];
  const c = caseByTender(t.id);
  return (
    <Drawer
      label={tr('Tender preview')}
      icon={
        <span className="spark-badge">
          <FileSearch size={15} />
        </span>
      }
      title={tr('Tender preview')}
      onClose={onClose}
      head={
        at >= 0 && (
          <span className="pv-step">
            <span className="num">{tr('{a} of {b}', { a: at + 1, b: rows.length })}</span>
            <button className="bar-btn icon" disabled={at === 0} onClick={() => onStep(rows[at - 1].id)} aria-label={tr('Previous record')}>
              <ChevronUp size={15} />
            </button>
            <button className="bar-btn icon" disabled={at === rows.length - 1} onClick={() => onStep(rows[at + 1].id)} aria-label={tr('Next record')}>
              <ChevronDown size={15} />
            </button>
          </span>
        )
      }
      foot={
        <>
          <button className="btn primary" onClick={() => onOpen(t.id)}>
            {tr('Open tender file')} <ArrowUpRight size={14} className="flip" />
          </button>
          {c ? (
            <button className="btn" onClick={() => onOpenCase(c.id)}>
              {tr('Open the case')}
            </button>
          ) : (
            <button className="btn" disabled={asked} onClick={() => request(t.id)}>
              {asked ? tr('Case requested') : tr('Open a case')}
            </button>
          )}
        </>
      }
    >
      <div className="pv" key={t.id}>
        <div className="pv-photo">
          <Photo id={photoForMinistry(t.ministry)} />
          <span className="pv-cap">
            <ImageIcon size={12} />
            {tr('Illustrative image')}
          </span>
        </div>
        <div className="pv-who">
          <MinistryLogo id={t.ministry} size={34} />
          <span>
            <b>{ministryById(t.ministry).name}</b>
            <span>
              {t.place} · <span className="mono">{t.id}</span>
            </span>
          </span>
        </div>
        <h3 className="display">{t.title}</h3>

        <div className="pv-score">
          <ScoreRing score={t.score} size={78} />
          <div>
            <span className="pv-value">
              <Money bn={t.value} />
              <span>{usd(t.value)}</span>
            </span>
            <span className="pv-chips">
              <SevChip sev={t.sev} />
              <span className="chip">{stage}</span>
            </span>
          </div>
        </div>

        <div className={`pv-can ${g.id}`}>
          <I size={15} strokeWidth={2.1} />
          <span>
            <b>{stage !== t.stage ? stage : g.can}</b>
            <span>{next}</span>
          </span>
        </div>
        {party && (
          <p className="pv-party">
            <span>{stageGroup(t) === 'signed' ? tr('Contractor') : tr('Recommended bidder')}</span>
            <b>{party}</b>
          </p>
        )}

        <section className="pv-sec">
          <h4>{tr('Indicators raised')}</h4>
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
                  <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
                </li>
              );
            })}
          </ul>
        </section>

        <section className="pv-sec">
          <h4>{tr('Case')}</h4>
          {c ? (
            <p className="pv-case">
              <span className="mono">{c.id}</span>
              <span className={`chip ${c.referred ? 'blue' : ''}`}>{c.stage}</span>
            </p>
          ) : (
            <p className="pv-case muted">
              <CircleDot size={13} /> {asked ? tr('A case is requested for this tender and waits in triage.') : tr('Not opened')}
            </p>
          )}
        </section>

        <p className="lead-note">
          <Info size={13} />
          <span>
            <b>{tr('For review only.')}</b> {tr('Indicators do not establish wrongdoing.')}
          </span>
        </p>
      </div>
    </Drawer>
  );
}
