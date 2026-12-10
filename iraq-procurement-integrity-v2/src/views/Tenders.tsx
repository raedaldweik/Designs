import { useMemo, useState } from 'react';
import { ChevronRight, CircleDot, Eye, FileSearch, Hand, Search, Wrench } from 'lucide-react';
import { MinistryLogo } from '../components/ministry';
import { Metric, Money, PageHead, Score, Seg, SevChip } from '../components/ui';
import { caseByTender, OPEN_CASES } from '../data/cases';
import { FAMILY_LABEL, FAMILY_ORDER, familyOf, indicatorById, type Family } from '../data/indicators';
import { ministryById, TOTALS } from '../data/ministries';
import { nextStep, STAGE_SPLIT, stageGroup, TENDERS, type StageGroup } from '../data/tenders';
import { fmtInt, fmtPct, iqd, type Severity } from '../lib/format';
import { tr } from '../lib/i18n';

const GROUP_ICON: Record<StageGroup, typeof Hand> = { open: Wrench, award: Hand, signed: Eye };
const SEVS: Severity[] = ['critical', 'high', 'medium'];

/**
 * The worklist. An officer starts here: which tenders carry an indicator, how far along each one is,
 * and therefore what can still be done about it.
 */
export function Tenders({ onOpen, onOpenCases }: { onOpen: (id: string) => void; onOpenCases: () => void }) {
  const [group, setGroup] = useState<StageGroup | 'all'>('all');
  const [family, setFamily] = useState<Family | 'all'>('all');
  const [sev, setSev] = useState<Severity | 'all'>('all');
  const [sort, setSort] = useState<'score' | 'value'>('score');
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return TENDERS.filter((t) => group === 'all' || stageGroup(t) === group)
      .filter((t) => family === 'all' || t.flags.some((f) => familyOf(f) === family))
      .filter((t) => sev === 'all' || t.sev === sev)
      .filter((t) => !needle || `${t.title} ${t.id} ${ministryById(t.ministry).name} ${t.place}`.toLowerCase().includes(needle))
      .sort((a, b) => (sort === 'score' ? b.score - a.score : b.value - a.value));
  }, [group, family, sev, sort, q]);

  const maxValue = Math.max(...STAGE_SPLIT.map((s) => s.value));
  const award = STAGE_SPLIT.find((s) => s.id === 'award')!;
  const filtered = group !== 'all' || family !== 'all' || sev !== 'all' || q.trim() !== '';

  return (
    <div className="view tenders">
      <PageHead
        icon={FileSearch}
        crumb={[tr('Tenders'), tr('Worklist')]}
        title={tr('Flagged tenders')}
        lede={tr('{n} tenders with one or more indicators in 2026. {m} are awarded and pending signature.', { n: fmtInt(TOTALS.flagged), m: award.n })}
      >
        <Metric label={tr('Flagged value')} value={<Money bn={TOTALS.flaggedValue} />} />
        <Metric label={tr('Share of contract value')} value={fmtPct(TOTALS.flaggedValue / TOTALS.value, 1)} />
        <Metric label={tr('With an open case')} value={OPEN_CASES} />
      </PageHead>

      {/* ── how far along they are: the stage decides the remedy ── */}
      <div className="tn-stages" role="group" aria-label={tr('Filter by stage')}>
        {STAGE_SPLIT.map((s) => {
          const I = GROUP_ICON[s.id];
          const on = group === s.id;
          return (
            <button key={s.id} className={`panel tn-stage ${s.id === 'award' ? 'is-key' : ''} ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setGroup(on ? 'all' : s.id)}>
              <span className="tn-stage-top">
                <span className="tn-stage-label">{s.label}</span>
                <span className="tn-can">
                  <I size={12} strokeWidth={2.2} />
                  {s.can}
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

      {/* ── the worklist ── */}
      <section className="panel tn-list">
        <header className="tn-tools">
          <h2>
            {tr('Worklist')}
            <span className="sub">{tr('{a} sample records of {b}', { a: TENDERS.length, b: fmtInt(TOTALS.flagged) })}</span>
          </h2>
          <span className="sp" />
          <label className="tn-search">
            <Search size={14} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search tender, ministry or place')} aria-label={tr('Search tender, ministry or place')} />
          </label>
        </header>
        <div className="tn-filters">
          <div className="tn-filter">
            <span>{tr('Indicator family')}</span>
            <Seg
              label={tr('Indicator family')}
              value={family}
              onChange={setFamily}
              options={[{ v: 'all' as const, label: tr('All') }, ...FAMILY_ORDER.map((f) => ({ v: f, label: FAMILY_LABEL[f] }))]}
            />
          </div>
          <div className="tn-filter">
            <span>{tr('Risk')}</span>
            <Seg
              label={tr('Risk')}
              value={sev}
              onChange={setSev}
              options={[{ v: 'all' as const, label: tr('All') }, ...SEVS.map((s) => ({ v: s, label: <SevChip sev={s} /> }))]}
            />
          </div>
          <span className="sp" />
          <div className="tn-filter">
            <span>{tr('Sort')}</span>
            <Seg
              label={tr('Sort')}
              value={sort}
              onChange={setSort}
              options={[
                { v: 'score', label: tr('Risk score') },
                { v: 'value', label: tr('Value') },
              ]}
            />
          </div>
        </div>

        <div className="tf-tablewrap">
          <table className="tf-table tn-table">
            <thead>
              <tr>
                <th className="r">{tr('Score')}</th>
                <th>{tr('Tender')}</th>
                <th>{tr('Ministry')}</th>
                <th className="r">{tr('Value')}</th>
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
                  <tr key={t.id} onClick={() => onOpen(t.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(t.id)}>
                    <td className="r">
                      <Score value={t.score} size={19} />
                    </td>
                    <td className="wrap tn-name">
                      <b>{t.title}</b>
                      <span>
                        <span className="mono">{t.id}</span> · {t.place}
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
                        <span className={`chip sev ${t.sev}`}>{first.name}</span>
                        {t.flags.length > 1 && <em className="num en">+{t.flags.length - 1}</em>}
                      </span>
                      <span>{t.lead}</span>
                    </td>
                    <td className="wrap tn-do">
                      <b className={g.id}>
                        <I size={12} strokeWidth={2.2} />
                        {g.can}
                      </b>
                      <span>
                        {t.stage} · {nextStep(t)}
                      </span>
                    </td>
                    <td>
                      {c ? (
                        <span className="tn-case">
                          <span className="mono">{c.id}</span>
                          <span className={`chip ${c.referred ? 'blue' : ''}`}>{c.stage}</span>
                        </span>
                      ) : (
                        <span className="tn-nocase">
                          <CircleDot size={12} />
                          {tr('Not opened')}
                        </span>
                      )}
                    </td>
                    <td className="tn-go">
                      <ChevronRight size={16} className="flip" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <p className="tn-empty">{tr('No sample record matches these filters.')}</p>}
        </div>
        <footer className="tn-foot">
          <span>
            {filtered
              ? tr('{a} of {b} sample records shown.', { a: rows.length, b: TENDERS.length })
              : tr('The complete evidence view is built out for the first record; the others open a short summary.')}
          </span>
          <span className="sp" />
          <button className="btn ghost sm" onClick={onOpenCases}>
            {tr('Go to cases')} <ChevronRight size={13} className="flip" />
          </button>
        </footer>
      </section>
    </div>
  );
}
