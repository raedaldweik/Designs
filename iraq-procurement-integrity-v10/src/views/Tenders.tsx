import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUpRight, Building2, ChevronDown, ChevronUp, FileSearch, Flag, HardHat, Info, Layers, MessagesSquare, Scale, Search, Stamp, Tags, X } from 'lucide-react';
import { useNav, type Query } from '../lib/route';
import { ScoreRing } from '../components/charts/Charts';
import { markProps, TipRow, useChartTip, type ChartTip } from '../components/charts/tip';
import { Drawer } from '../components/Drawer';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Empty, Money, PageHead, Score, Seg, SevChip } from '../components/ui';
import { govById } from '../data/governorates';
import { FAMILY_LABEL, FAMILY_ORDER, familyOf, indicatorById, METHOD_LABEL, type Family } from '../data/indicators';
import { MINISTRIES, ministryById, TOTALS } from '../data/ministries';
import { PROJECTS } from '../data/spend';
import { tenderRecord } from '../data/tenderRecords';
import { T1162 } from '../data/imaging';
import { HERO, HERO_ID, HIGH_SCORE, nextStep, PRICE_BAND_LABEL, PRICE_LINES_PAST, PRICE_RANGE, priceBand, STAGE_SPLIT, stageGroup, TENDERS, type PriceBand, type StageGroup, type Tender } from '../data/tenders';
import { fmtInt, fmtPct, iqd, SEV_LABEL, usd, type Severity } from '../lib/format';
import { AR, L, tr } from '../lib/i18n';
import { firmName, iso, signedIdx as idx } from './tenders/data';
import { BAND_TONE, PriceField } from './tenders/PriceField';
import { Featured } from './tenders/Featured';
import { SqlPeek } from './tenders/SqlPeek';
import { askAbout } from './chat/askAbout';

const GROUP_ICON: Record<StageGroup, typeof Scale> = { open: Scale, award: Stamp, signed: HardHat };
const SEVS: Severity[] = ['critical', 'high', 'medium'];
const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;
/** score thresholds the address may carry, each with national stage figures behind it */
const SCORE_STEPS = [HIGH_SCORE];
/** who the award is going to, or went to, where the sample names them */
const partyOf = (t: Tender) => (t.id === HERO_ID ? HERO.bids[0].name : t.id === T1162.id ? firmName(T1162.bidder) : tenderRecord(t.id)?.contractor);
const pct = (v: number) => iso(fmtPct(v, 0));
/** "+31%" or "−18%": a price index against the median of similar purchases */
export const signedIdx = idx;
/** the project in delivery that a signed tender became, where the sample follows it */
export const projectOfTender = (id: string) => PROJECTS.find((p) => p.contractId === id);

/** A short window (a laptop less the browser's own bars): heads and tools fold to one line so the rows get the height. */
const SHORT = '(min-width: 1181px) and (min-height: 600px) and (max-height: 820px)';
export function useShortWindow() {
  const [on, setOn] = useState(() => window.matchMedia(SHORT).matches);
  useEffect(() => {
    const m = window.matchMedia(SHORT);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return on;
}

/**
 * A preview opened from a list is a step in the history, so the browser's Back closes it before it leaves the page.
 * The list as it was stays one step back; the preview's own step is marked, so closing it goes back to the list.
 */
export function stepPreview(open: boolean, change: () => void) {
  const ours = !open || window.history.state?.preview;
  if (!open) window.history.pushState(null, '', window.location.href);
  change();
  if (ours) window.history.replaceState({ preview: true }, '', window.location.href);
}
export function closePreview(fallback: () => void) {
  if (window.history.state?.preview) window.history.back();
  else fallback();
}

/** A search box with a way to empty it: the × button, or Escape. */
export function SearchBox({ value, onChange, placeholder, label, className = '' }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; className?: string }) {
  const box = useRef<HTMLInputElement>(null);
  return (
    <div className={`tn-search ${className}`} onClick={() => box.current?.focus()}>
      <Search size={14} aria-hidden="true" />
      <input
        ref={box}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.stopPropagation();
            onChange('');
          }
        }}
        placeholder={placeholder}
        aria-label={label}
      />
      {value && (
        <button
          className="tn-clear"
          aria-label={tr('Clear the search')}
          title={tr('Clear the search')}
          onClick={(e) => {
            e.stopPropagation();
            onChange('');
            box.current?.focus();
          }}
        >
          <X size={13} strokeWidth={2.4} />
        </button>
      )}
    </div>
  );
}

/** A list filter as a drop-down: its icon, its value, and the chevron at the end of the box, the same for every one. */
export function Pick({ icon: I, label, value, onChange, children }: { icon: typeof Scale; label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="tn-pick">
      <I size={14} aria-hidden="true" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown size={14} className="tn-pick-chev" aria-hidden="true" />
    </label>
  );
}

/** What a tender's price readout says: the index, the band, and what the usual range is. */
function priceTip(t: Tender) {
  const band = priceBand(t.price);
  return (
    <>
      <b>{tr('Price against similar purchases')}</b>
      <TipRow color={band === 'far' ? 'var(--sev-critical)' : band === 'within' ? 'var(--text-2)' : 'var(--sev-medium)'} label={tr('This tender')} value={<bdi className="num">{signedIdx(t.price)}</bdi>} />
      <TipRow color="rgb(var(--tint) / .35)" label={tr('Usual range')} value={<bdi className="num">{signedIdx(PRICE_RANGE.lo)} … {signedIdx(PRICE_RANGE.hi)}</bdi>} />
      <TipRow label={tr('Result')} value={PRICE_BAND_LABEL[band]} />
      <div className="tip-act">{tr('Against the median of similar purchases, adjusted for region and date')}</div>
    </>
  );
}

/**
 * Where a price sits among similar purchases: the usual range as a band, their median as a tick, this tender as a dot.
 * Drawn left to right in both languages, as a number line.
 */
export function PriceStrip({ t, tip, wide = false }: { t: Tender; tip: ChartTip; wide?: boolean }) {
  const band = priceBand(t.price);
  const w = wide ? 320 : 108;
  const h = wide ? 30 : 12;
  const lo = 70;
  const hi = 150;
  const x = (v: number) => 5 + ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (w - 10);
  const label = `${tr('Price against similar purchases')}: ${signedIdx(t.price)}, ${PRICE_BAND_LABEL[band]}`;
  return (
    <span className={`tn-price ${band} ${wide ? 'wide' : ''}`} {...markProps<HTMLSpanElement>(tip, () => priceTip(t), { role: 'img', label })}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <line x1={5} x2={w - 5} y1={h / 2} y2={h / 2} className="tp-track" />
        <rect x={x(PRICE_RANGE.lo)} y={h / 2 - (wide ? 7 : 4)} width={x(PRICE_RANGE.hi) - x(PRICE_RANGE.lo)} height={wide ? 14 : 8} rx={wide ? 4 : 3} className="tp-band" />
        <line x1={x(100)} x2={x(100)} y1={h / 2 - (wide ? 9 : 5)} y2={h / 2 + (wide ? 9 : 5)} className="tp-mid" />
        <circle cx={x(t.price)} cy={h / 2} r={wide ? 6 : 4} className="tp-dot" />
      </svg>
    </span>
  );
}

/**
 * The tenders page. At the top, procurement intelligence: four national figures, every tender in the worklist
 * against the usual price range, and the one tender to look at first. Underneath, the worklist on a solid panel.
 * The filters live in the address, so a figure on another page can open the list already narrowed, and Back
 * returns to it as it was left.
 */
export function Tenders({ scope, onScope, onOpen }: { scope: Query; onScope: (q: Query) => void; onOpen: (id: string) => void }) {
  const ptip = useChartTip();
  const group = (STAGE_SPLIT.some((x) => x.id === scope.stage) ? scope.stage : 'all') as StageGroup | 'all';
  const family = (FAMILY_ORDER.includes(scope.fam as Family) ? scope.fam : 'all') as Family | 'all';
  const sev = (SEVS.includes(scope.risk as Severity) ? scope.risk : 'all') as Severity | 'all';
  const gov = govById(scope.gov ?? '') ? scope.gov : '';
  const min = MINISTRIES.some((m) => m.id === scope.min) ? scope.min : '';
  const score = SCORE_STEPS.includes(Number(scope.score)) ? Number(scope.score) : 0;
  const sort = scope.sort === 'value' ? 'value' : scope.sort === 'price' ? 'price' : 'score';
  const q = scope.q ?? '';
  // the record open in the preview drawer is part of the address too
  const peek = TENDERS.some((t) => t.id === scope.p) ? scope.p : null;
  /** one filter changes; the rest stay */
  const set = (key: string, v: string) => {
    const next = { ...scope };
    if (v && v !== 'all') next[key] = v;
    else delete next[key];
    onScope(next);
  };
  const toPeek = (id: string) => stepPreview(!!peek, () => onScope({ ...scope, p: id }));

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const text = (t: Tender) => `${t.title} ${t.id} ${ministryById(t.ministry).name} ${t.place} ${govById(t.gov)?.name ?? ''} ${partyOf(t) ?? ''} ${t.flags.map((f) => indicatorById(f).name).join(' ')} ${t.id === T1162.id ? `imaging ${L('medical', 'تصوير طبي أشعة')}` : ''}`.toLowerCase();
    return TENDERS.filter((t) => group === 'all' || stageGroup(t) === group)
      .filter((t) => family === 'all' || t.flags.some((f) => familyOf(f) === family))
      .filter((t) => sev === 'all' || t.sev === sev)
      .filter((t) => !score || t.score >= score)
      .filter((t) => !gov || t.gov === gov)
      .filter((t) => !min || t.ministry === min)
      .filter((t) => !needle || text(t).includes(needle))
      .sort((a, b) => (sort === 'score' ? b.score - a.score : sort === 'price' ? b.price - a.price : b.value - a.value));
  }, [group, family, sev, score, gov, min, sort, q]);

  const filtered = group !== 'all' || family !== 'all' || sev !== 'all' || !!score || !!gov || !!min || q.trim() !== '';
  const clear = () => onScope(sort !== 'score' ? { sort } : {});
  const byName = <T extends { name: string }>(xs: T[]) => [...xs].sort((a, b) => a.name.localeCompare(b.name, AR ? 'ar' : 'en'));
  /* filters another page can set that have no control of their own here: shown as chips, each removable */
  const applied = [
    ...(sev !== 'all' ? [{ key: 'risk', k: tr('Risk'), v: SEV_LABEL[sev] }] : []),
    ...(score ? [{ key: 'score', k: tr('Score'), v: tr('{n} or above', { n: score }) }] : []),
    ...(gov ? [{ key: 'gov', k: tr('Governorate'), v: govById(gov)!.name }] : []),
  ];
  const award = STAGE_SPLIT.find((s) => s.id === 'award')!;
  const tiles = [
    { k: 'flagged', label: tr('Tenders with indicators'), v: fmtInt(TOTALS.flagged), note: tr('{v} in 2026', { v: iqd(TOTALS.flaggedValue) }) },
    { k: 'award', label: tr('Awaiting signature'), v: <Money bn={award.value} />, note: tr('{n} awards with indicators', { n: award.n }) },
    { k: 'price', label: tr('Price outliers'), v: fmtInt(indicatorById('price').count), note: tr('above comparable prices') },
    { k: 'single', label: tr('Single-bid tenders'), v: fmtInt(indicatorById('single').count), note: tr('several suppliers active') },
  ];
  const sortBtn = (key: 'score' | 'value' | 'price', label: string, title: string) => (
    <button className={`tn9-sort ${sort === key ? 'on' : ''}`} onClick={() => set('sort', key === 'score' ? '' : key)} title={title}>
      {label}
      <ArrowDown size={12} strokeWidth={2.6} />
    </button>
  );
  const inStage = (g: StageGroup | 'all') => TENDERS.filter((t) => g === 'all' || stageGroup(t) === g).length;
  const far = TENDERS.filter((t) => priceBand(t.price) === 'far').length;
  const outside = TENDERS.filter((t) => priceBand(t.price) !== 'within').length;

  return (
    <div className="view tenders tn9">
      <PageHead
        icon={FileSearch}
        crumb={[tr('Tenders'), tr('Risk indicators and prices')]}
        title={tr('Procurement intelligence')}
        lede={tr('Risk indicators and price checks on the tenders of 2026. Each indicator is for review; a person decides.')}
      >
        <ul className="tn9-kpis" aria-label={tr('National figures, 2026')}>
          {tiles.map((x) => (
            <li key={x.k} className={`glass tn9-kpi ${x.k}`}>
              <span>{x.label}</span>
              <b className="num">{x.v}</b>
              <small>{x.note}</small>
            </li>
          ))}
        </ul>
      </PageHead>

      {/* ── procurement intelligence: prices against the usual range, and the tender to look at first ── */}
      <section className="tn9-band" aria-label={tr('Procurement intelligence')} data-tour="tenders-intel">
        <div className="panel tn9-prices">
          <header className="tn9-ph">
            <h2>{tr('Prices against comparable contracts')}</h2>
            <ul className="tn9-legend" aria-label={tr('Key')}>
              <li className="range">{tr('Usual range')}</li>
              <li className="out">{tr('Outside the range')}</li>
              <li className="far">{tr('Far above the range')}</li>
              <li className="size">{tr('Size: value')}</li>
            </ul>
            <p className="tn9-ph-sub">{tr('{a} tenders in the worklist · {b} outside the usual range, {c} far above it', { a: TENDERS.length, b: outside, c: far })}</p>
          </header>
          <PriceField tenders={TENDERS} active={peek} onPick={toPeek} />
          <SqlPeek text={tr('Each unit price is checked against {l} past price lines, adjusted for region and date.', { l: PRICE_LINES_PAST })} />
        </div>
        <Featured />
      </section>

      {/* ── the worklist ── */}
      <section className="panel tn9-list fit-grow" aria-labelledby="tn9-list-title">
        <header className="tn9-tools">
          <h2 id="tn9-list-title">
            {tr('Worklist')}
            <span className="sub">{tr('{a} sample records of {b}', { a: TENDERS.length, b: fmtInt(TOTALS.flagged) })}</span>
          </h2>
          <Seg
            label={tr('Stage')}
            value={group}
            onChange={(v) => set('stage', v)}
            options={[
              { v: 'all' as const, label: <StageOpt label={tr('All')} n={inStage('all')} /> },
              ...STAGE_SPLIT.map((s) => ({ v: s.id, label: <StageOpt label={STAGE_SHORT[s.id]} n={inStage(s.id)} /> })),
            ]}
          />
          <span className="sp" />
          <Pick icon={Layers} label={tr('Indicator family')} value={family === 'all' ? '' : family} onChange={(v) => set('fam', v)}>
            <option value="">{tr('All indicator families')}</option>
            {FAMILY_ORDER.map((f) => (
              <option key={f} value={f}>
                {FAMILY_LABEL[f]}
              </option>
            ))}
          </Pick>
          <Pick icon={Building2} label={tr('Ministry')} value={min ?? ''} onChange={(v) => set('min', v)}>
            <option value="">{tr('All ministries')}</option>
            {byName(MINISTRIES).map((m) => (
              <option key={m.id} value={m.id}>
                {m.short}
              </option>
            ))}
          </Pick>
          <SearchBox value={q} onChange={(v) => set('q', v)} placeholder={tr('Tender, company or indicator')} label={tr('Search tender, company or indicator')} />
        </header>
        {applied.length > 0 && (
          <div className="tn9-chips">
            {applied.map((f) => (
              <button key={f.key} className="tn-applied" onClick={() => set(f.key, '')} title={tr('Remove this filter')}>
                <span>{f.k}</span>
                {f.v}
                <X size={13} strokeWidth={2.4} />
              </button>
            ))}
          </div>
        )}

        <div className="tn9-scroll fit-scroll scroll-cue" tabIndex={0} role="group" aria-label={tr('Tenders for review')}>
          <table className="tn9-table">
            <colgroup>
              <col className="c-score" />
              <col className="c-name" />
              <col className="c-value" />
              <col className="c-price" />
              <col className="c-why" />
              <col className="c-next" />
              <col className="c-go" />
            </colgroup>
            <thead>
              <tr>
                <th className="r" aria-sort={sort === 'score' ? 'descending' : 'none'}>
                  {sortBtn('score', tr('Score'), tr('Sort by risk score'))}
                </th>
                <th>{tr('Tender')}</th>
                <th className="r" aria-sort={sort === 'value' ? 'descending' : 'none'}>
                  {sortBtn('value', tr('Value, IQD'), tr('Sort by value'))}
                </th>
                <th aria-sort={sort === 'price' ? 'descending' : 'none'}>{sortBtn('price', tr('Price vs comparable'), tr('Sort by price against comparable contracts'))}</th>
                <th>{tr('Why it is listed')}</th>
                <th>{tr('Next step')}</th>
                <th>
                  <span className="vh">{tr('Open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const g = stageGroup(t);
                const I = GROUP_ICON[g];
                const first = indicatorById(t.flags[0]);
                const band = priceBand(t.price);
                return (
                  <tr key={t.id} className={peek === t.id ? 'on' : ''} onClick={() => toPeek(t.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && toPeek(t.id)}>
                    <td className="r">
                      <Score value={t.score} size={21} />
                    </td>
                    <td className="tn9-name">
                      <b title={t.title}>{t.title}</b>
                      <span>
                        <MinistryLogo id={t.ministry} size={18} />
                        {ministryById(t.ministry).short} · <bdi className="mono">{t.id}</bdi>
                      </span>
                    </td>
                    <td className="r num tn9-value">
                      <Money bn={t.value} prefix={false} />
                    </td>
                    <td>
                      <span className={`tn9-pc ${BAND_TONE[band]}`}>
                        <b className="num">{signedIdx(t.price)}</b>
                        <MiniStrip v={t.price} band={band} tip={ptip} title={t.title} />
                      </span>
                    </td>
                    <td className="tn9-why">
                      <span className="tn9-ind">
                        {first.name}
                        {t.flags.length > 1 && <em className="num">+{t.flags.length - 1}</em>}
                      </span>
                      <span title={t.lead}>{t.lead}</span>
                    </td>
                    <td className="tn9-next">
                      <b className={g}>
                        <I size={13} strokeWidth={2.2} />
                        {STAGE_SPLIT.find((s) => s.id === g)!.can}
                      </b>
                      <span>{nextStep(t)}</span>
                    </td>
                    <td className="tn9-go">
                      <button
                        aria-label={`${tr('Open tender file')}: ${t.title}`}
                        title={tr('Open tender file')}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpen(t.id);
                        }}
                      >
                        <ArrowUpRight size={16} className="flip" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {ptip.el}
          {rows.length === 0 && <Empty icon={Search} title={tr('No tender matches')} text={tr('Nothing in the sample fits these filters.')} action={tr('Clear filters')} onAction={clear} />}
        </div>
        <footer className="tn9-foot">
          <span>
            {filtered ? `${tr('{a} of {b} sample records shown.', { a: rows.length, b: TENDERS.length })} ` : ''}
            {tr('Select a row to preview it, or its arrow to open the tender file.')}
          </span>
          <span className="sp" />
          <span className="tn9-foot-note">
            <Info size={13} />
            {tr('Indicators are for review. They do not establish wrongdoing.')}
          </span>
        </footer>
      </section>

      {peek && <TenderPreview t={TENDERS.find((t) => t.id === peek)!} rows={rows} onStep={toPeek} onClose={() => closePreview(() => set('p', ''))} onOpen={onOpen} />}
    </div>
  );
}

/** the stage filters, short, with how many of the sample sit in each */
const STAGE_SHORT: Record<StageGroup, string> = { open: tr('Before award'), award: tr('Before signature'), signed: tr('In delivery') };
function StageOpt({ label, n }: { label: string; n: number }) {
  return (
    <>
      {label} <span className="num tn9-n">{n}</span>
    </>
  );
}

/** A price in a row: the usual range as a band, the median as a tick, the tender as a dot. A number line, so left to right. */
function MiniStrip({ v, band, tip, title }: { v: number; band: PriceBand; tip: ChartTip; title: string }) {
  const w = 96;
  const h = 14;
  const x = (p: number) => 4 + ((Math.min(150, Math.max(70, p)) - 70) / 80) * (w - 8);
  return (
    <span
      className="tn9-strip"
      {...markProps<HTMLSpanElement>(tip, () => (
        <>
          <b>{title}</b>
          <TipRow label={tr('Price against comparable contracts')} value={<bdi className="num">{signedIdx(v)}</bdi>} />
          <TipRow label={tr('Usual range')} value={<bdi className="num">{signedIdx(PRICE_RANGE.lo)} … {signedIdx(PRICE_RANGE.hi)}</bdi>} />
          <TipRow label={tr('Result')} value={PRICE_BAND_LABEL[band]} />
        </>
      ), { role: 'img', label: `${signedIdx(v)}, ${PRICE_BAND_LABEL[band]}` })}
    >
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <line x1={4} x2={w - 4} y1={h / 2} y2={h / 2} className="s-track" />
        <rect x={x(PRICE_RANGE.lo)} y={2} width={x(PRICE_RANGE.hi) - x(PRICE_RANGE.lo)} height={h - 4} rx={3} className="s-band" />
        <line x1={x(100)} x2={x(100)} y1={1} y2={h - 1} className="s-mid" />
        <circle cx={x(v)} cy={h / 2} r={4.5} className="s-dot" />
      </svg>
    </span>
  );
}

/** One record, read beside the list: enough to decide whether to open the file. */
function TenderPreview({ t, rows, onStep, onClose, onOpen }: { t: Tender; rows: Tender[]; onStep: (id: string) => void; onClose: () => void; onOpen: (id: string) => void }) {
  const { go } = useNav();
  const ptip = useChartTip();
  const party = partyOf(t);
  const at = rows.findIndex((r) => r.id === t.id);
  const g = STAGE_SPLIT.find((s) => s.id === stageGroup(t))!;
  const I = GROUP_ICON[g.id];
  const band = priceBand(t.price);
  const project = projectOfTender(t.id);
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
          <button className="btn" onClick={() => go('ask', null, null, askAbout(t.id))}>
            <MessagesSquare size={14} />
            {tr('Ask about this tender')}
          </button>
        </>
      }
    >
      <div className="pv" key={t.id}>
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
            {/* the amount reads as one figure: currency, number and unit close together, the dollar figure apart */}
            <span className="pv-value tn-pv-value">
              <b>
                <Money bn={t.value} />
              </b>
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
        {party && (
          <p className="pv-party">
            <span>{stageGroup(t) === 'signed' ? tr('Contractor') : tr('Recommended bidder')}</span>
            <b>{party}</b>
          </p>
        )}

        <section className="pv-sec">
          <h4>
            {tr('Price against similar purchases')} <AiTag kind="ml" label={tr('Price benchmark')} />
          </h4>
          <div className="tn-pv-price">
            <b className={`num ${band}`}>
              <bdi>{signedIdx(t.price)}</bdi>
            </b>
            <span>
              <b>{PRICE_BAND_LABEL[band]}</b>
              <span>{tr('Usual range {a} to {b}, adjusted for region and date', { a: signedIdx(PRICE_RANGE.lo), b: signedIdx(PRICE_RANGE.hi) })}</span>
            </span>
          </div>
          <PriceStrip t={t} tip={ptip} wide />
          {ptip.el}
          {t.id === HERO_ID && (
            <button className="pv-link" onClick={() => go('tender', t.id, 'bids')}>
              <Tags size={13} />
              {tr('Open the line-by-line price benchmark')}
              <ArrowUpRight size={12} className="flip" />
            </button>
          )}
          {t.id === T1162.id && (
            <button className="pv-link" onClick={() => go('tender', t.id, 'bids')}>
              <Tags size={13} />
              {tr('Open the prices against the 9 comparable contracts')}
              <ArrowUpRight size={12} className="flip" />
            </button>
          )}
        </section>

        {project && (
          <section className="pv-sec">
            <h4>{tr('Project in delivery')}</h4>
            <button className="pv-link pv-project" onClick={() => go('projects', project.id)}>
              <HardHat size={13} />
              <span>
                <b>{project.title}</b>
                <span>{tr('{a} paid · {b} seen from above', { a: pct(project.paid), b: pct(project.built) })}</span>
              </span>
              <ArrowUpRight size={12} className="flip" />
            </button>
          </section>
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
