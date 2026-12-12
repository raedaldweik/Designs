import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Money } from '../components/ui';
import { INDICATORS } from '../data/indicators';
import { ministryById, TOTALS } from '../data/ministries';
import { T1162 } from '../data/imaging';
import { nextStep, STAGE_SPLIT, stageGroup, TENDERS, type StageGroup } from '../data/tenders';
import { fmtInt, iqd } from '../lib/format';
import { L } from '../lib/i18n';
import { factsOf, WHY } from './tenders/plain';
import { signedIdx } from './tenders/data';

const STATUS: Record<StageGroup, string> = {
  open: L('Being evaluated', 'قيد التحليل'),
  award: L('Awaiting signature', 'بانتظار التوقيع'),
  signed: L('Signed', 'موقَّع'),
};
const AWARD = STAGE_SPLIT.find((s) => s.id === 'award')!;
/** the six most common reasons, by number of tenders */
const REASONS = [...INDICATORS].filter((i) => WHY[i.id]).sort((a, b) => b.count - a.count).slice(0, 6);
const TOP = REASONS[0].count;

type Filter = 'all' | 'award' | 'signed';

/** What if prices were held to similar contracts: one slider, one answer. */
function WhatIf() {
  const [scope, setScope] = useState<'one' | 'all'>('all');
  const [allow, setAllow] = useState(10);
  const m = useMemo(() => {
    const pick = scope === 'one' ? TENDERS.filter((t) => t.id === T1162.id) : TENDERS.filter((t) => t.preSignature && t.price > 100);
    const now = pick.reduce((s, t) => s + t.value, 0);
    const capped = pick.reduce((s, t) => s + Math.min(t.value, ((t.value * 100) / t.price) * (1 + allow / 100)), 0);
    return { n: pick.length, now, capped, saved: now - capped };
  }, [scope, allow]);
  const w = (v: number) => `${(v / m.now) * 100}%`;

  return (
    <section className="c13">
      <header>
        <h2>{L('What if prices were held to similar contracts?', 'ماذا لو قُيّدت الأسعار بأسعار العقود المماثلة؟')}</h2>
        <span className="sp" />
        <div className="seg13" role="group" aria-label={L('Tenders in the what-if', 'المناقصات في السيناريو')}>
          <button aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
            {L('All not yet signed', 'كل ما لم يوقَّع')}
          </button>
          <button aria-pressed={scope === 'one'} onClick={() => setScope('one')}>
            {L('MRI and CT tender', 'مناقصة الرنين والمفراس')}
          </button>
        </div>
      </header>
      <div className="c13-body wi13">
        <div>
          <p className="wi13-k">{L('Could be saved', 'يمكن توفير')}</p>
          <p className="wi13-big num" aria-live="polite">
            <Money bn={m.saved} />
          </p>
          <p className="wi13-sub">
            {scope === 'one' ? T1162.shortTitle : L(`across ${m.n} tenders in this list`, `في ${m.n} مناقصات من هذه القائمة`)}
          </p>
        </div>
        <div>
          <label className="wi13-ctl" htmlFor="wi13-r">
            <span>{L('Allow prices above similar contracts by', 'السماح بزيادة السعر على العقود المماثلة بنسبة')}</span>
            <b className="num">+{allow}%</b>
          </label>
          <input
            id="wi13-r"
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
          <div className="b13">
            <span className="bl">{L('Price now', 'السعر الحالي')}</span>
            <span className="bt">
              <i className="is-mute" style={{ width: '100%' }} />
            </span>
            <span className="bv num">{iqd(m.now)}</span>
            <span className="bl">{L('With the limit', 'مع السقف')}</span>
            <span className="bt">
              <i style={{ width: w(m.capped) }} />
            </span>
            <span className="bv num">{iqd(m.capped)}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Tenders, for someone who has a minute: how many stand out, why, what it could save, and which ones. A row opens
 * the tender.
 */
export function Tenders({ onOpen }: { onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const rows = TENDERS.filter((t) => filter === 'all' || (filter === 'signed') === (stageGroup(t) === 'signed'));

  return (
    <div className="view v13">
      <header className="h13">
        <div className="h13-t">
          <h1>{L('Which contracts need a second look?', 'أي العقود تحتاج إلى نظرة ثانية؟')}</h1>
          <p>
            {L(
              'Every tender is compared with similar contracts, its bidders and its own documents. The ones that stand out are flagged.',
              'تُقارن كل مناقصة بالعقود المماثلة وبمقدّمي عطاءاتها ووثائقها، وتوضع ملاحظة على ما يلفت النظر منها.',
            )}
          </p>
        </div>
        <dl className="k13">
          <div>
            <dt>{L('Tenders checked, 2026', 'مناقصات دُقّقت في 2026')}</dt>
            <dd className="v num">{fmtInt(TOTALS.tenders)}</dd>
            <dd className="n">{L('all ministries', 'جميع الوزارات')}</dd>
          </div>
          <div>
            <dt>{L('Flagged', 'عليها ملاحظات')}</dt>
            <dd className="v num is-warn">{fmtInt(TOTALS.flagged)}</dd>
            <dd className="n num">{iqd(TOTALS.flaggedValue)}</dd>
          </div>
          <div>
            <dt>{L('Of those, awaiting signature', 'منها بانتظار التوقيع')}</dt>
            <dd className="v num">{fmtInt(AWARD.n)}</dd>
            <dd className="n num">{L(`${iqd(AWARD.value)} can still be changed`, `${iqd(AWARD.value)} ما زال قابلاً للتغيير`)}</dd>
          </div>
        </dl>
      </header>

      <div className="row13 tn13-mid">
        <section className="c13">
          <header>
            <h2>{L('Why tenders are flagged', 'أسباب الملاحظات على المناقصات')}</h2>
            <span>{L('Most common reasons, tenders in 2026', 'أكثر الأسباب شيوعاً، مناقصات 2026')}</span>
          </header>
          <div className="c13-body">
            <div className="b13 tn13-why">
              {REASONS.map((r) => (
                <div key={r.id} style={{ display: 'contents' }}>
                  <span className="bl">{WHY[r.id]}</span>
                  <span className="bt">
                    <i style={{ width: `${(r.count / TOP) * 100}%` }} />
                  </span>
                  <span className="bv num">{fmtInt(r.count)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
        <WhatIf />
      </div>

      <section className="c13 fit-grow">
        <header>
          <h2>{L('Flagged tenders', 'المناقصات التي عليها ملاحظات')}</h2>
          <span>{L(`${TENDERS.length} examples of ${fmtInt(TOTALS.flagged)}`, `${TENDERS.length} مثالاً من ${fmtInt(TOTALS.flagged)}`)}</span>
          <span className="sp" />
          <div className="seg13" role="group" aria-label={L('Filter', 'تصفية')}>
            <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              {L('All', 'الكل')}
            </button>
            <button aria-pressed={filter === 'award'} onClick={() => setFilter('award')}>
              {L('Not yet signed', 'لم توقَّع بعد')}
            </button>
            <button aria-pressed={filter === 'signed'} onClick={() => setFilter('signed')}>
              {L('Signed', 'موقَّعة')}
            </button>
          </div>
        </header>
        <div className="c13-body is-scroll fit-scroll" tabIndex={0}>
          <table className="t13">
            <thead>
              <tr>
                <th>{L('Risk', 'الخطورة')}</th>
                <th>{L('Tender', 'المناقصة')}</th>
                <th className="r">{L('Value', 'القيمة')}</th>
                <th className="r">{L('Price vs similar', 'السعر مقابل المماثل')}</th>
                <th>{L('Bids', 'العطاءات')}</th>
                <th>{L('Main reason', 'السبب الرئيس')}</th>
                <th>{L('Status', 'الحالة')}</th>
                <th aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const g = stageGroup(t);
                const f = factsOf(t);
                return (
                  <tr
                    key={t.id}
                    tabIndex={0}
                    onClick={() => onOpen(t.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onOpen(t.id);
                    }}
                  >
                    <td>
                      <span className={`risk num ${t.score >= 80 ? 'is-hi' : 'is-mid'}`}>{t.score}</span>
                    </td>
                    <td>
                      <span className="name">
                        <b>{t.title}</b>
                        <small>{ministryById(t.ministry)?.name}</small>
                      </span>
                    </td>
                    <td className="r val num">{iqd(t.value)}</td>
                    <td className={`r num ${t.price > 113 ? 'up' : 'flat'}`}>{signedIdx(t.price)}</td>
                    <td>{f.bids}</td>
                    <td>{WHY[t.flags[0]]}</td>
                    <td>
                      <span className={`st is-${g}`} title={nextStep(t)}>
                        <i />
                        {STATUS[g]}
                      </span>
                    </td>
                    <td className="r go">
                      <ChevronRight size={16} className="flip13" aria-hidden="true" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
