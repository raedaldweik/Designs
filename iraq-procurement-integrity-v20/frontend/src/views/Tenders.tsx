import { BarHead } from '../components/BarHead';
import { hint } from '../components/HoverTip';
import { askGemini } from './GeminiDock';
import { T1162 } from '../data/imaging';
import { useMemo, useState, type UIEvent } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronsUpDown, FileSearch, PenLine, ScanText, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Money } from '../components/ui';
import { INDICATORS } from '../data/indicators';
import { MINISTRIES, ministryById, TOTALS } from '../data/ministries';
import { rowById } from '../data/tenderList';
import { BOOT, online } from '../lib/api';
import { STAGE_SPLIT, type StageGroup } from '../data/tenders';
import { fmtInt, iqd } from '../lib/format';
import { L } from '../lib/i18n';
import { useNav } from '../lib/route';
import { TenderModal, type ModalTab } from './TenderModal';
import { signedIdx } from './tenders/data';
import { dayMonthOf } from './tenders/detail';
import { WHY } from './tenders/plain';
import { useTender, useTenderList, type Filters, type List, type Period, type Risk, type Size, type SortKey } from './tenders/live';

export const STATUS: Record<StageGroup, string> = {
  open: L('Being evaluated', 'قيد التحليل'),
  award: L('Awaiting signature', 'بانتظار التوقيع'),
  signed: L('Signed', 'موقَّع'),
};
const AWARD = STAGE_SPLIT.find((s) => s.id === 'award')!;
/** the six most common reasons, by number of tenders in 2026 */
const REASONS = [...INDICATORS].filter((i) => WHY[i.id]).sort((a, b) => b.count - a.count).slice(0, 6);
const TOP_REASON = REASONS[0].count;
/** the six ministries with the most money in flagged tenders */
const BY_MIN = [...MINISTRIES].sort((a, b) => b.flaggedValue - a.flaggedValue).slice(0, 6);
const TOP_MIN = BY_MIN[0].flaggedValue;
/** every reason the checks can give, most common first */
const ALL_REASONS = [...INDICATORS].filter((i) => WHY[i.id]).sort((a, b) => b.count - a.count);
const DOCS = BOOT?.documents ?? { count: 96400, pages: 1900000 };
const PERIODS: [Period, string][] = [
  ['all', L('All', 'الكل')],
  ['2026', '2026'],
  ['q4', L('Q4', 'الربع الرابع')],
  ['30d', L('Last 30 days', 'آخر 30 يوماً')],
];

function Sel<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <span className={`fb14-sel ${value !== options[0][0] ? 'is-on' : ''}`}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </span>
  );
}

/** What if prices were held to similar contracts: one slider over the tenders in view that are not yet signed. */
function WhatIf({ list }: { list: List }) {
  const [allow, setAllow] = useState(10);
  const m = list.cap(allow);
  return (
    <section className="c13">
      <header>
        <h2>{L('What if prices were capped?', 'ماذا لو وُضع سقف للأسعار؟')}</h2>
        <span>{L(`${fmtInt(m.n)} unsigned`, `${fmtInt(m.n)} لم توقَّع`)}</span>
      </header>
      <div className="c13-body wi14">
        <label className="wi13-ctl" htmlFor="wi14-r">
          <span>{L('Allow above similar contracts', 'السماح فوق العقود المماثلة')}</span>
          <b className="num">+{allow}%</b>
        </label>
        <input
          id="wi14-r"
          className="wi13-range"
          type="range"
          min={0}
          max={40}
          step={5}
          value={allow}
          onChange={(e) => setAllow(+e.target.value)}
          style={{ ['--v' as string]: `${(allow / 40) * 100}%` }}
          aria-valuetext={`+${allow}%`}
        />
        <div className="wi14-out">
          <div>
            <p className="wi13-k">{L('Would be saved', 'سيُوفَّر')}</p>
            <p className="wi13-big num" aria-live="polite">
              <Money bn={m.saved} />
            </p>
          </div>
          <div className="b13">
            <span className="bl">{L('Now', 'الآن')}</span>
            <span className="bt" {...hint(L('Now', 'الآن'), [[L('Not yet signed, priced above similar contracts', 'لم توقَّع بعد وسعرها فوق العقود المماثلة'), String(m.n)], [L('At the prices bid', 'بالأسعار المقدَّمة'), iqd(m.now)]])}>
              <i className="is-mute" style={{ width: '100%' }} />
            </span>
            <span className="bv num">{iqd(m.now)}</span>
            <span className="bl">{L('Capped', 'مع السقف')}</span>
            <span className="bt" {...hint(L('Capped', 'مع السقف'), [[L('Allowed above similar contracts', 'المسموح فوق العقود المماثلة'), `+${allow}%`], [L('The same tenders would cost', 'كلفة المناقصات نفسها'), iqd(m.capped)], [L('Saved', 'التوفير'), iqd(m.saved)]])}>
              <i style={{ width: m.now ? `${(m.capped / m.now) * 100}%` : 0 }} />
            </span>
            <span className="bv num">{iqd(m.capped)}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Tenders: the country's flagged contracts as a working dashboard. A filter bar, the national figures, two charts
 * that filter the list when clicked, a price-cap what-if over what is in view, and the list. A row opens the
 * tender as a pop-up, with its documents and its bidders inside.
 */
export function Tenders({ openId, sub }: { openId: string | null; sub: string | null }) {
  const { route, go, stay } = useNav();
  const [q, setQ] = useState('');
  const [period, setPeriod] = useState<Period>('all');
  const [ministry, setMinistry] = useState('all');
  const [reason, setReason] = useState('all');
  const [risk, setRisk] = useState<Risk>('all');
  const [status, setStatus] = useState<'all' | StageGroup>(route.q.status === 'award' ? 'award' : 'all');
  const [size, setSize] = useState<Size>('all');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'score', dir: -1 });

  const filters = useMemo<Filters>(() => ({ q, period, ministry, reason, risk, status, size }), [q, period, ministry, reason, risk, status, size]);
  const list = useTenderList(filters, sort);
  const rows = list.rows;
  /** nearing the foot of the list brings the next rows */
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (list.more && el.scrollHeight - el.scrollTop - el.clientHeight < 240) list.more();
  };
  const dirty = q !== '' || period !== 'all' || ministry !== 'all' || reason !== 'all' || risk !== 'all' || status !== 'all' || size !== 'all';
  const reset = () => {
    setQ('');
    setPeriod('all');
    setMinistry('all');
    setReason('all');
    setRisk('all');
    setStatus('all');
    setSize('all');
  };
  const open = (id: string) => go('tender', id);
  const by = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: -1 }));
  const Th = ({ k, children, r }: { k: SortKey; children: string; r?: boolean }) => (
    <th className={r ? 'r' : ''} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button className={`th14 ${sort.key === k ? 'is-on' : ''}`} onClick={() => by(k)}>
        {children}
        {sort.key === k ? sort.dir === 1 ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" /> : <ChevronsUpDown size={12} aria-hidden="true" />}
      </button>
    </th>
  );
  const one = useTender(openId);
  // a sample tender opens at once from the build; any other opens as soon as the database answers
  const openRow = openId ? (rowById(openId) ?? rows.find((r) => r.id === openId) ?? one.live?.row ?? null) : null;

  return (
    <div className="view v13 tn14">
      <header className="h14">
        <BarHead
          title={L('Which contracts need a second look?', 'أي العقود تحتاج إلى نظرة ثانية؟')}
          sub={L('Notice, bid and award records · scored every night · Wed 9 Dec 2026', 'سجلات الإعلان والعطاءات والإحالة · تقييم كل ليلة · الأربعاء 9 كانون الأول 2026')}
        />
        <div className="fb14" role="search" aria-label={L('Filter the tenders', 'تصفية المناقصات')}>
          <div className="seg13" role="group" aria-label={L('Notice published', 'تاريخ الإعلان')}>
            {PERIODS.map(([p, l]) => (
              <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)}>
                {l}
              </button>
            ))}
          </div>
          <label className="fb14-search">
            <Search size={14} aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Search tender, number, place', 'ابحث عن مناقصة أو رقم أو مكان')} aria-label={L('Search tenders', 'البحث في المناقصات')} />
          </label>
          <Sel
            label={L('Ministry', 'الوزارة')}
            value={ministry}
            onChange={setMinistry}
            options={[['all', L('All ministries', 'كل الوزارات')], ...MINISTRIES.map((m): [string, string] => [m.id, m.short])]}
          />
          <Sel
            label={L('Reason', 'السبب')}
            value={reason}
            onChange={setReason}
            options={[['all', L('All reasons', 'كل الأسباب')], ...ALL_REASONS.map((i): [string, string] => [i.id, WHY[i.id]])]}
          />
          <Sel
            label={L('Risk', 'الخطورة')}
            value={risk}
            onChange={setRisk}
            options={[
              ['all', L('All risk levels', 'كل مستويات الخطورة')],
              ['high', L('High, 80 and above', 'عالية، 80 فأكثر')],
              ['mid', L('Medium, 60 to 79', 'متوسطة، 60 إلى 79')],
              ['low', L('Lower, under 60', 'أدنى، أقل من 60')],
            ]}
          />
          <Sel
            label={L('Status', 'الحالة')}
            value={status}
            onChange={setStatus}
            options={[['all', L('All statuses', 'كل الحالات')], ['open', STATUS.open], ['award', STATUS.award], ['signed', STATUS.signed]]}
          />
          <Sel
            label={L('Value', 'القيمة')}
            value={size}
            onChange={setSize}
            options={[
              ['all', L('Any value', 'أي قيمة')],
              ['big', L('IQD 50 bn and above', '50 مليار د.ع فأكثر')],
              ['mid', L('IQD 10 to 50 bn', '10 إلى 50 مليار د.ع')],
              ['small', L('Under IQD 10 bn', 'أقل من 10 مليارات د.ع')],
            ]}
          />
          <button className="fb14-reset" onClick={reset} disabled={!dirty}>
            {L('Reset', 'إعادة ضبط')}
          </button>
        </div>
      </header>

      <section className="ks14" aria-label={L('National figures', 'أرقام وطنية')}>
        <button
          style={{ ['--kc' as string]: 'var(--k-blue)' }}
          onClick={reset}
          {...hint(L('Tenders checked in 2026', 'مناقصة دُقّقت في 2026'), [L('Every tender published in 2026 is scored on its notice, its bids and its award.', 'كل مناقصة أُعلنت في 2026 تُقيَّم بحسب إعلانها وعطاءاتها وإحالتها.')], L('Click to clear the filters', 'انقر لمسح التصفية'))}
        >
          <span className="ks14-ic" aria-hidden="true">
            <FileSearch size={21} strokeWidth={1.8} />
          </span>
          <span className="ks14-t">
            <span className="ks14-v num">{fmtInt(TOTALS.tenders)}</span>
            <span className="ks14-l">{L('Tenders checked in 2026', 'مناقصة دُقّقت في 2026')}</span>
          </span>
        </button>
        <button
          style={{ ['--kc' as string]: 'var(--k-teal)' }}
          onClick={() => go('tender', T1162.id, 'documents')}
          {...hint(L('Pages read by AI', 'صفحة قرأها الذكاء الاصطناعي'), [L('Scanned Arabic and English tender documents, read page by page.', 'وثائق مناقصات ممسوحة ضوئياً بالعربية والإنجليزية، تُقرأ صفحة صفحة.')], L('Click to see one tender’s documents', 'انقر لعرض وثائق إحدى المناقصات'))}
        >
          <span className="ks14-ic" aria-hidden="true">
            <ScanText size={21} strokeWidth={1.8} />
          </span>
          <span className="ks14-t">
            <span className="ks14-v num">
              {L(`${(DOCS.pages / 1e6).toFixed(1)} m`, `${(DOCS.pages / 1e6).toFixed(1)} مليون`)}
              <span className="ks14-chip">{L(`${fmtInt(DOCS.count)} documents`, `${fmtInt(DOCS.count)} وثيقة`)}</span>
            </span>
            <span className="ks14-l">{L('Pages read by AI', 'صفحة قرأها الذكاء الاصطناعي')}</span>
          </span>
        </button>
        <button
          style={{ ['--kc' as string]: 'var(--k-amber)' }}
          onClick={() => askGemini({ id: 'singlebid' })}
          {...hint(L('Flagged by AI', 'عليها ملاحظات'), [[L('Their value', 'قيمتها'), iqd(TOTALS.flaggedValue)], L('Tenders with at least one reason to look. A flag is not a finding.', 'مناقصات فيها سبب واحد على الأقل للنظر. الملاحظة ليست إثباتاً.')], L('Click to ask the assistant', 'انقر لسؤال المساعد'))}
        >
          <span className="ks14-ic" aria-hidden="true">
            <ShieldAlert size={21} strokeWidth={1.8} />
          </span>
          <span className="ks14-t">
            <span className="ks14-v num">
              {fmtInt(TOTALS.flagged)}
              <span className="ks14-chip">{iqd(TOTALS.flaggedValue)}</span>
            </span>
            <span className="ks14-l">{L('Flagged by AI', 'عليها ملاحظات')}</span>
          </span>
        </button>
        <button
          style={{ ['--kc' as string]: 'var(--k-red)' }}
          className={status === 'award' ? 'is-on' : ''}
          aria-pressed={status === 'award'}
          onClick={() => setStatus(status === 'award' ? 'all' : 'award')}
          {...hint(L('Can still be stopped', 'يمكن إيقافها قبل التوقيع'), [[L('Their value', 'قيمتها'), iqd(AWARD.value)], L('Flagged tenders that are awaiting signature.', 'مناقصات عليها ملاحظات وبانتظار التوقيع.')], L('Click to filter the list', 'انقر لتصفية القائمة'))}
        >
          <span className="ks14-ic" aria-hidden="true">
            <PenLine size={21} strokeWidth={1.8} />
          </span>
          <span className="ks14-t">
            <span className="ks14-v num">
              {fmtInt(AWARD.n)}
              <span className="ks14-chip">{iqd(AWARD.value)}</span>
            </span>
            <span className="ks14-l">{L('Can still be stopped', 'يمكن إيقافها قبل التوقيع')}</span>
          </span>
        </button>
        <button
          style={{ ['--kc' as string]: 'var(--k-green)' }}
          onClick={() => askGemini({ id: 'savings' })}
          {...hint(L('Stopped or repriced in 2026', 'أُوقف أو أُعيد تسعيره في 2026'), [L('Value of flagged tenders that were cancelled, re-tendered or signed at a lower price this year.', 'قيمة مناقصات عليها ملاحظات أُلغيت أو أُعيد إعلانها أو وُقّعت بسعر أقل هذه السنة.')], L('Click to ask the assistant', 'انقر لسؤال المساعد'))}
        >
          <span className="ks14-ic" aria-hidden="true">
            <ShieldCheck size={21} strokeWidth={1.8} />
          </span>
          <span className="ks14-t">
            <span className="ks14-v num">
              <Money bn={TOTALS.protectedValue} />
            </span>
            <span className="ks14-l">{L('Stopped or repriced in 2026', 'أُوقف أو أُعيد تسعيره في 2026')}</span>
          </span>
        </button>
      </section>

      <div className="row13 tn14-mid">
        <section className="c13">
          <header>
            <h2>{L('Why tenders are flagged', 'أسباب الملاحظات')}</h2>
            <span>{L('2026 · click to filter', '2026 · انقر للتصفية')}</span>
          </header>
          <div className="c13-body">
            <div className="b14">
              {REASONS.map((r) => (
                <button key={r.id} aria-pressed={reason === r.id} onClick={() => setReason(reason === r.id ? 'all' : r.id)}>
                  <span className="bl">{WHY[r.id]}</span>
                  <span className="bt">
                    <i style={{ width: `${(r.count / TOP_REASON) * 100}%` }} />
                  </span>
                  <span className="bv num">{fmtInt(r.count)}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
        <section className="c13">
          <header>
            <h2>{L('Flagged value by ministry', 'قيمة الملاحظات بحسب الوزارة')}</h2>
            <span>{L('IQD bn · click to filter', 'مليار د.ع · انقر للتصفية')}</span>
          </header>
          <div className="c13-body">
            <div className="vc18" role="group" aria-label={L('Flagged value by ministry', 'قيمة الملاحظات بحسب الوزارة')}>
              {BY_MIN.map((m, k) => {
                const on = ministry === m.id;
                return (
                  <button
                    key={m.id}
                    className="vc18-c"
                    style={{ ['--v' as string]: m.flaggedValue / TOP_MIN, ['--k' as string]: k }}
                    aria-pressed={on}
                    onClick={() => setMinistry(on ? 'all' : m.id)}
                    {...hint(m.short, [[L('Flagged value', 'قيمة الملاحظات'), iqd(m.flaggedValue)]], on ? L('Click to show all', 'انقر لعرض الكل') : L('Click to filter the list', 'انقر لتصفية القائمة'))}
                  >
                    <b className="num">{fmtInt(m.flaggedValue)}</b>
                    <span className="vc18-bar">
                      <i />
                    </span>
                    <span className="vc18-l">{m.short}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
        <WhatIf list={list} />
      </div>

      <section className="c13 fit-grow">
        <header>
          <h2>{L('Flagged tenders', 'المناقصات التي عليها ملاحظات')}</h2>
          <span>{online() ? L('Every tender the checks flagged, from the database', 'كل مناقصة أشّرتها الفحوص، من قاعدة البيانات') : L(`The ${fmtInt(list.total)} with the highest risk, of ${fmtInt(TOTALS.flagged)}`, `الأعلى خطورة: ${fmtInt(list.total)} من ${fmtInt(TOTALS.flagged)}`)}</span>
          <span className="sp" />
          <p className="fb14-count num" aria-live="polite">
            <b>{fmtInt(list.total)}</b> {dirty ? L(`of ${fmtInt(TOTALS.flagged)} match`, `من ${fmtInt(TOTALS.flagged)} مطابقة`) : L('tenders', 'مناقصة')} · <b>{iqd(list.value)}</b>
          </p>
        </header>
        <div className={`c13-body is-scroll fit-scroll ${list.loading ? 'is-loading' : ''}`} tabIndex={0} onScroll={onScroll}>
          <table className="t13">
            <thead>
              <tr>
                <Th k="score">{L('Risk', 'الخطورة')}</Th>
                <th>{L('Tender', 'المناقصة')}</th>
                <Th k="value" r>
                  {L('Value', 'القيمة')}
                </Th>
                <Th k="price" r>
                  {L('Price vs similar', 'السعر مقابل المماثل')}
                </Th>
                <Th k="bids" r>
                  {L('Bids', 'العطاءات')}
                </Th>
                <th>{L('Main reason', 'السبب الرئيس')}</th>
                <Th k="published">{L('Notice', 'الإعلان')}</Th>
                <th>{L('Status', 'الحالة')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr
                  key={t.id}
                  tabIndex={0}
                  onClick={() => open(t.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') open(t.id);
                  }}
                >
                  <td>
                    <span className={`risk num ${t.score >= 80 ? 'is-hi' : t.score >= 60 ? 'is-mid' : 'is-lo'}`}>{t.score}</span>
                  </td>
                  <td>
                    <span className="name">
                      <b>{t.title}</b>
                      <small>
                        {ministryById(t.ministry)?.short} · <bdi>{t.id}</bdi>
                      </small>
                    </span>
                  </td>
                  <td className="r val num">{iqd(t.value)}</td>
                  <td className={`r num ${t.price > 113 ? 'up' : 'flat'}`}>{signedIdx(t.price)}</td>
                  <td className="r num">{t.bids}</td>
                  <td>{WHY[t.flags[0]]}</td>
                  <td className="num when">{dayMonthOf(t.published)}</td>
                  <td>
                    <span className={`st is-${t.group}`}>
                      <i />
                      {STATUS[t.group]}
                    </span>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr className="is-empty">
                  <td colSpan={8}>{list.loading ? L('Loading…', 'جارٍ التحميل…') : L('No tender matches these filters.', 'لا مناقصة تطابق هذه التصفية.')}</td>
                </tr>
              )}
              {list.more && (
                <tr className="is-more">
                  <td colSpan={8}>
                    <button className="more20" onClick={list.more} disabled={list.loading}>
                      {L(`Show more · ${fmtInt(rows.length)} of ${fmtInt(list.total)} shown`, `عرض المزيد · ${fmtInt(rows.length)} من ${fmtInt(list.total)} معروضة`)}
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {openRow && <TenderModal row={openRow} live={one.live} onRecord={one.record} onWithdraw={one.withdraw} tab={(sub as ModalTab) ?? 'summary'} onTab={(t) => stay('tender', openRow.id, t === 'summary' ? null : t)} onClose={() => go('tender')} />}
    </div>
  );
}

