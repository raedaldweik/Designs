import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronRight, ChevronUp, CircleDot, Eye, FileSearch, Flag, Hand, Image as ImageIcon, Info, Search, Wrench } from 'lucide-react';
import { ScoreRing } from '../components/charts/Charts';
import { Drawer } from '../components/Drawer';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Empty, Metric, Money, PageHead, Photo, Score, Seg, SevChip } from '../components/ui';
import { caseByTender, OPEN_CASES } from '../data/cases';
import { FAMILY_LABEL, FAMILY_ORDER, familyOf, indicatorById, METHOD_LABEL, type Family } from '../data/indicators';
import { ministryById, TOTALS } from '../data/ministries';
import { nextStep, STAGE_SPLIT, stageGroup, TENDERS, type StageGroup, type Tender } from '../data/tenders';
import { fmtInt, fmtPct, iqd, usd, type Severity } from '../lib/format';
import { tr } from '../lib/i18n';
import { photoForMinistry, SECTION_PHOTO } from '../data/photos';

const GROUP_ICON: Record<StageGroup, typeof Hand> = { open: Wrench, award: Hand, signed: Eye };
const SEVS: Severity[] = ['critical', 'high', 'medium'];
const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;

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
  const [peek, setPeek] = useState<string | null>(null); // the record open in the preview drawer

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
  const clear = () => {
    setGroup('all');
    setFamily('all');
    setSev('all');
    setQ('');
  };

  return (
    <div className="view tenders">
      <PageHead
        photo={SECTION_PHOTO.tender}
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
                  <tr key={t.id} className={peek === t.id ? 'on' : ''} onClick={() => setPeek(t.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && setPeek(t.id)}>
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
              : tr('Select a row to preview it. The complete evidence view is built out for the first record; the others open a short summary.')}
          </span>
          <span className="sp" />
          <button className="btn ghost sm" onClick={onOpenCases}>
            {tr('Go to cases')} <ChevronRight size={13} className="flip" />
          </button>
        </footer>
      </section>

      {peek && (
        <TenderPreview
          t={TENDERS.find((t) => t.id === peek)!}
          rows={rows}
          onStep={setPeek}
          onClose={() => setPeek(null)}
          onOpen={onOpen}
          onOpenCases={onOpenCases}
        />
      )}
    </div>
  );
}

/** One worklist record, read beside the list: enough to decide whether to open the file. */
function TenderPreview({
  t, rows, onStep, onClose, onOpen, onOpenCases,
}: {
  t: Tender; rows: Tender[]; onStep: (id: string) => void; onClose: () => void; onOpen: (id: string) => void; onOpenCases: () => void;
}) {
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
          {c && (
            <button className="btn" onClick={onOpenCases}>
              {tr('Go to cases')}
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
              <span className="chip">{t.stage}</span>
            </span>
          </div>
        </div>

        <div className={`pv-can ${g.id}`}>
          <I size={15} strokeWidth={2.1} />
          <span>
            <b>{g.can}</b>
            <span>{nextStep(t)}</span>
          </span>
        </div>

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
              <CircleDot size={13} /> {tr('Not opened')}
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
