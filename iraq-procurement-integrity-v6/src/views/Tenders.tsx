import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUpRight, Building2, Check, ChevronDown, ChevronUp, FileSearch, Flag, HardHat, Image as ImageIcon, Info, Layers, MapPinned, MessagesSquare, Scale, Search, Stamp, Tags, X } from 'lucide-react';
import { useNav, type Query } from '../lib/route';
import { ScoreRing } from '../components/charts/Charts';
import { markProps, TipRow, useChartTip, type ChartTip } from '../components/charts/tip';
import { Drawer } from '../components/Drawer';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Empty, Money, PageHead, Photo, Score, Seg, SevChip } from '../components/ui';
import { GOVERNORATES, govById } from '../data/governorates';
import { FAMILY_LABEL, FAMILY_ORDER, familyOf, indicatorById, METHOD_LABEL, type Family } from '../data/indicators';
import { MINISTRIES, ministryById, TOTALS } from '../data/ministries';
import { PROJECTS } from '../data/spend';
import { tenderRecord } from '../data/tenderRecords';
import { HERO, HERO_ID, HIGH_SCORE, nextStep, PRICE_BAND_LABEL, PRICE_LINES_PAST, PRICE_RANGE, priceBand, STAGE_SPLIT, STAGE_SPLIT_HIGH, stageGroup, TENDERS, type StageGroup, type Tender } from '../data/tenders';
import { fmtInt, fmtPct, iqd, usd, type Severity } from '../lib/format';
import { AR, tr } from '../lib/i18n';
import { photoForMinistry, SECTION_PHOTO } from '../data/photos';

const GROUP_ICON: Record<StageGroup, typeof Scale> = { open: Scale, award: Stamp, signed: HardHat };
const SEVS: Severity[] = ['critical', 'high', 'medium'];
const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;
/** score thresholds the address may carry, each with national stage figures behind it */
const SCORE_STEPS = [HIGH_SCORE];
/** who the award is going to, or went to, where the sample names them */
const partyOf = (t: Tender) => (t.id === HERO_ID ? HERO.bids[0].name : tenderRecord(t.id)?.contractor);
/** In Arabic a signed percentage after Arabic words keeps its sign before the digits only inside a left-to-right isolate. */
const iso = (s: string) => (AR ? `⁦${s}⁩` : s);
const pct = (v: number) => iso(fmtPct(v, 0));
/** "+31%" or "−18%": a price index against the median of similar purchases */
export const signedIdx = (v: number) => `${v >= 100 ? '+' : '−'}${Math.abs(v - 100)}%`;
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
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" dir="ltr">
        <line x1={5} x2={w - 5} y1={h / 2} y2={h / 2} className="tp-track" />
        <rect x={x(PRICE_RANGE.lo)} y={h / 2 - (wide ? 7 : 4)} width={x(PRICE_RANGE.hi) - x(PRICE_RANGE.lo)} height={wide ? 14 : 8} rx={wide ? 4 : 3} className="tp-band" />
        <line x1={x(100)} x2={x(100)} y1={h / 2 - (wide ? 9 : 5)} y2={h / 2 + (wide ? 9 : 5)} className="tp-mid" />
        <circle cx={x(t.price)} cy={h / 2} r={wide ? 6 : 4} className="tp-dot" />
      </svg>
    </span>
  );
}

/**
 * The tenders that carry a risk indicator, for review. Each shows how far along it is, what comes next and how its
 * price compares with similar purchases. The filters live in the address, so a figure on another page can open the
 * list already narrowed, and Back returns to it as it was left.
 */
export function Tenders({ scope, onScope, onOpen }: { scope: Query; onScope: (q: Query) => void; onOpen: (id: string) => void }) {
  const short = useShortWindow();
  const tip = useChartTip();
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
    const text = (t: Tender) => `${t.title} ${t.id} ${ministryById(t.ministry).name} ${t.place} ${govById(t.gov)?.name ?? ''} ${partyOf(t) ?? ''} ${t.flags.map((f) => indicatorById(f).name).join(' ')}`.toLowerCase();
    return TENDERS.filter((t) => group === 'all' || stageGroup(t) === group)
      .filter((t) => family === 'all' || t.flags.some((f) => familyOf(f) === family))
      .filter((t) => sev === 'all' || t.sev === sev)
      .filter((t) => !score || t.score >= score)
      .filter((t) => !gov || t.gov === gov)
      .filter((t) => !min || t.ministry === min)
      .filter((t) => !needle || text(t).includes(needle))
      .sort((a, b) => (sort === 'score' ? b.score - a.score : sort === 'price' ? b.price - a.price : b.value - a.value));
  }, [group, family, sev, score, gov, min, sort, q]);

  /* the national figures behind each stage card: all tenders with an indicator, or those at the score asked for */
  const figs = STAGE_SPLIT.map((s) => ({ ...s, ...(score ? STAGE_SPLIT_HIGH[s.id] : { n: s.n, value: s.value }) }));
  const allN = figs.reduce((a, s) => a + s.n, 0);
  const allValue = figs.reduce((a, s) => a + s.value, 0);
  const filtered = group !== 'all' || family !== 'all' || sev !== 'all' || !!score || !!gov || !!min || q.trim() !== '';
  const clear = () => onScope(sort !== 'score' ? { sort } : {});
  const byName = <T extends { name: string }>(xs: T[]) => [...xs].sort((a, b) => a.name.localeCompare(b.name, AR ? 'ar' : 'en'));
  const applied = [
    ...(group !== 'all' ? [{ key: 'stage', k: tr('Stage'), v: STAGE_SPLIT.find((x) => x.id === group)!.label }] : []),
    ...(score ? [{ key: 'score', k: tr('Score'), v: tr('{n} or above', { n: score }) }] : []),
    ...(gov ? [{ key: 'gov', k: tr('Governorate'), v: govById(gov)!.name }] : []),
    ...(min ? [{ key: 'min', k: tr('Ministry'), v: ministryById(min).short }] : []),
  ];
  const count = tr('{a} sample records of {b}', { a: TENDERS.length, b: fmtInt(TOTALS.flagged) });

  const familyPick = short ? (
    <Pick icon={Layers} label={tr('Indicator family')} value={family === 'all' ? '' : family} onChange={(v) => set('fam', v)}>
      <option value="">{tr('All indicator families')}</option>
      {FAMILY_ORDER.map((f) => (
        <option key={f} value={f}>
          {FAMILY_LABEL[f]}
        </option>
      ))}
    </Pick>
  ) : (
    <div className="tn-filter">
      <span>{tr('Indicator family')}</span>
      <Seg label={tr('Indicator family')} value={family} onChange={(v) => set('fam', v)} options={[{ v: 'all' as const, label: tr('All') }, ...FAMILY_ORDER.map((f) => ({ v: f, label: FAMILY_LABEL[f] }))]} />
    </div>
  );
  const riskSeg = (
    <div className="tn-filter">
      {!short && <span>{tr('Risk')}</span>}
      <Seg label={tr('Risk')} value={sev} onChange={(v) => set('risk', v)} options={[{ v: 'all' as const, label: tr('All') }, ...SEVS.map((x) => ({ v: x, label: <SevChip sev={x} /> }))]} />
    </div>
  );
  const chips = applied.map((f) => (
    <button key={f.key} className="tn-applied" onClick={() => set(f.key, '')} title={tr('Remove this filter')}>
      <span>{f.k}</span>
      {f.v}
      <X size={13} strokeWidth={2.4} />
    </button>
  ));
  const scopePicks = (
    <>
      <Pick icon={MapPinned} label={tr('Governorate')} value={gov ?? ''} onChange={(v) => set('gov', v)}>
        <option value="">{tr('All governorates')}</option>
        {byName(GOVERNORATES).map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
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
    </>
  );
  const sortBtn = (key: 'score' | 'value' | 'price', label: string, title: string) => (
    <button className="th-sort" onClick={() => set('sort', key === 'score' ? '' : key)} title={title}>
      {label}
      <ArrowDown size={11} strokeWidth={2.6} />
    </button>
  );

  return (
    <div className={`view tenders ${short ? 'is-short' : ''}`}>
      <PageHead
        photo={SECTION_PHOTO.tender}
        icon={FileSearch}
        crumb={[tr('Tenders'), tr('Risk indicators and prices')]}
        title={tr('Tenders')}
        lede={tr('{n} tenders in 2026 carry one or more risk indicators for review, worth {v} or {p} of contract value. Unit prices are compared with {l} price lines from past contracts.', {
          n: fmtInt(TOTALS.flagged),
          v: iqd(TOTALS.flaggedValue),
          p: fmtPct(TOTALS.flaggedValue / TOTALS.value, 1),
          l: PRICE_LINES_PAST,
        })}
      >
        {/* ── how far along they are: before award, before signature, or in delivery ── */}
        <div className="tn-stages" role="group" aria-label={tr('Filter by stage')}>
          {figs.map((s) => {
            const I = GROUP_ICON[s.id];
            const on = group === s.id;
            const key = s.id === 'award';
            const node = () => (
              <>
                <b>{s.label}</b>
                <TipRow label={score ? tr('Tenders scoring {n} or above', { n: score }) : tr('Tenders with indicators')} value={tr('{a} of {b}', { a: fmtInt(s.n), b: fmtInt(allN) })} />
                <TipRow label={tr('Share of the count')} value={pct(s.n / allN)} />
                <TipRow label={tr('Value')} value={iqd(s.value)} />
                <TipRow label={tr('Share of the value')} value={pct(s.value / allValue)} />
                <div className="tip-act">{on ? tr('Select again to show every stage') : tr('Select to show only this stage')}</div>
              </>
            );
            return (
              <button
                key={s.id}
                className={`panel tn-stage ${key ? 'is-key' : ''} ${on ? 'on' : ''}`}
                aria-pressed={on}
                {...markProps<HTMLButtonElement>(tip, node, { place: 'beside', onSelect: () => set('stage', on ? 'all' : s.id) })}
              >
                <span className="tn-stage-top">
                  <span className="tn-stage-label">
                    {key && <i className="tn-key" aria-hidden="true" />}
                    {s.label}
                  </span>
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
                    <span className="tn-unit">{tr('tenders')} · </span>
                    {iqd(s.value)}
                  </span>
                </span>
                {/* the stage's share of the value */}
                <span className="tn-stage-bar">
                  <i style={{ width: `${(s.value / allValue) * 100}%` }} />
                </span>
              </button>
            );
          })}
          {tip.el}
        </div>
      </PageHead>

      {/* ── the list ── */}
      <section className="panel tn-list fit-grow">
        {short ? (
          // a short window: every filter on the search row
          <>
            <header className="tn-tools is-one">
              <h2>{tr('For review')}</h2>
              {familyPick}
              {riskSeg}
              <span className="sp" />
              {scopePicks}
            </header>
            {chips.length > 0 && <div className="tn-filters is-chips">{chips}</div>}
          </>
        ) : (
          <>
            <header className="tn-tools">
              <h2>
                {tr('For review')}
                <span className="sub">{count}</span>
              </h2>
              <span className="sp" />
              {scopePicks}
            </header>
            <div className="tn-filters">
              {familyPick}
              {riskSeg}
              {chips}
            </div>
          </>
        )}

        <div className="tf-tablewrap tn-scroll scroll-cue" tabIndex={0} role="group" aria-label={tr('Tenders for review')}>
          <table className="tf-table tn-table">
            {/* set widths, so the columns stay where they are whatever the filters leave */}
            <colgroup>
              <col className="c-score" />
              <col className="c-name" />
              <col className="c-min" />
              <col className="c-value" />
              <col className="c-why" />
              <col className="c-price" />
              <col className="c-do" />
              <col className="c-go" />
            </colgroup>
            <thead>
              <tr>
                <th className="r" aria-sort={sort === 'score' ? 'descending' : 'none'}>
                  {sortBtn('score', tr('Score'), tr('Sort by risk score'))}
                </th>
                <th>{tr('Tender')}</th>
                <th>{tr('Ministry')}</th>
                <th className="r" aria-sort={sort === 'value' ? 'descending' : 'none'}>
                  {sortBtn('value', tr('Value, IQD'), tr('Sort by value'))}
                </th>
                <th>{tr('Primary indicator')}</th>
                <th aria-sort={sort === 'price' ? 'descending' : 'none'}>{sortBtn('price', tr('Price vs similar'), tr('Sort by price against similar purchases'))}</th>
                <th>{tr('Next step')}</th>
                <th>
                  <span className="vh">{tr('Open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const g = STAGE_SPLIT.find((s) => s.id === stageGroup(t))!;
                const I = GROUP_ICON[g.id];
                const first = indicatorById(t.flags[0]);
                const band = priceBand(t.price);
                const doing = `${t.stage} · ${nextStep(t)}`;
                return (
                  <tr key={t.id} className={peek === t.id ? 'on' : ''} onClick={() => toPeek(t.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && toPeek(t.id)}>
                    <td className="r">
                      <Score value={t.score} size={19} />
                    </td>
                    <td className="wrap tn-name">
                      <b title={t.title}>{t.title}</b>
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
                      <span title={t.lead}>{t.lead}</span>
                    </td>
                    <td className="tn-pricecell">
                      <b className={`num ${band}`}>
                        <bdi>{signedIdx(t.price)}</bdi>
                      </b>
                      <PriceStrip t={t} tip={ptip} />
                    </td>
                    <td className="wrap tn-do">
                      <b className={g.id}>
                        <I size={12} strokeWidth={2.2} />
                        {g.can}
                      </b>
                      <span title={doing}>{doing}</span>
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
          {ptip.el}
          {rows.length === 0 && <Empty icon={Search} title={tr('No tender matches')} text={tr('Nothing in the sample fits these filters.')} action={tr('Clear filters')} onAction={clear} />}
        </div>
        <footer className="tn-foot">
          <span>
            {filtered
              ? tr('{a} of {b} sample records shown.', { a: rows.length, b: TENDERS.length })
              : short
                ? `${count}. ${tr('Select a row to preview it, or its arrow to open the tender file.')}`
                : tr('Select a row to preview it, or its arrow to open the tender file. Bids, the line-by-line price benchmark, the document and bidder links are built out for the first record.')}
          </span>
          <span className="sp" />
          <span className="tn-foot-note">
            <Info size={12} />
            {tr('Indicators are for review. They do not establish wrongdoing.')}
          </span>
        </footer>
      </section>

      {peek && <TenderPreview t={TENDERS.find((t) => t.id === peek)!} rows={rows} onStep={toPeek} onClose={() => closePreview(() => set('p', ''))} onOpen={onOpen} />}
    </div>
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
          <button className="btn" onClick={() => go('ask')}>
            <MessagesSquare size={14} />
            {tr('Ask about this tender')}
          </button>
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
              <span>{tr('Usual range {a} to {b}, adjusted for region and date', { a: iso(signedIdx(PRICE_RANGE.lo)), b: iso(signedIdx(PRICE_RANGE.hi)) })}</span>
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
