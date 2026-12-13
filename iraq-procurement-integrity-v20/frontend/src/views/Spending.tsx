import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Banknote, CalendarClock, Landmark, LineChart, TrendingDown, X } from 'lucide-react';
import { Head14 } from '../components/Head14';
import { hint } from '../components/HoverTip';
import { askGemini } from './GeminiDock';
import { markProps, TipRow, useChartTip } from '../components/charts/tip';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, SimTag } from '../components/ui';
import { ministryById } from '../data/ministries';
import { SPEND } from '../data/spend';
import { BASE, DRIVERS, isMinistry, project, sameScenario, scopeOf, TRACK, type Scenario } from '../data/spending';
import { fmtPct, iqd, usd } from '../lib/format';
import { L, tr } from '../lib/i18n';
import { useNav, type Query, type SpendingView } from '../lib/route';
import { ptsBare } from './spending/fmt';
import { Levers } from './spending/Levers';
import { Ministries } from './spending/Ministries';
import { Projection, ProjectionKey } from './spending/Projection';

/** A figure beside the page title: label, numeral and a quieter note. */
/**
 * The 2026 investment budget on one page: what has been paid against the plan, the forecast to 31 December as a
 * fan, the levers that bend it, and the 12 ministries, any one of which scopes the projection. The old addresses
 * #spending/forecast and #spending/whatif open the same page; whatif puts the keyboard on the first lever.
 */
export function Spending({ view, q }: { view: SpendingView; q: Query }) {
  const { stay, tourOn } = useNav();
  const m = isMinistry(q.m) ? q.m : null;
  const s = scopeOf(m);
  const name = m ? ministryById(m).short : tr('All ministries');
  const [scn, setScn] = useState<Scenario>(BASE);
  const base = useMemo(() => project(s, BASE), [s]);
  const out = useMemo(() => project(s, scn), [s, scn]);
  // moving allocation works across ministries, so it has no effect on one ministry's projection
  const changed = !sameScenario(m ? { ...scn, move: 0 } : scn, BASE);
  const tip = useChartTip();

  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (view === 'whatif' && !tourOn) first.current?.focus({ preventScroll: true });
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const setMinistry = (id: string | null) => {
    const next = { ...q };
    if (id) next.m = id;
    else delete next.m;
    stay('spending', view === 'budget' ? null : view, null, next);
  };

  const track = m ? TRACK.byMinistry[m] : (TRACK.outcome - TRACK.forecast) * 100;
  const drivers = () => (
    <>
      <b>{tr('What the forecast uses')}</b>
      {DRIVERS.map((d) => (
        <TipRow key={d.id} label={d.label} value={fmtPct(d.weight)} />
      ))}
      <div className="tip-note">{tr('Illustrative weights, shown for the demo')}</div>
    </>
  );

  return (
    <div className="view spending">
      <Head14
        title={
          <>
            {L('Will the 2026 budget be spent by 31 December?', 'هل ستُصرف موازنة 2026 قبل 31 كانون الأول؟')}
            {m && <span className="h14-quiet"> · {name}</span>}
          </>
        }
        sub={L('Paid against plan · forecast to year end · Wed 9 Dec 2026', 'المصروف مقابل الخطة · توقّع نهاية السنة · الأربعاء 9 كانون الأول 2026')}
        label={L('Spending figures', 'أرقام الإنفاق')}
        kpis={[
          { icon: <Landmark size={20} />, color: 'var(--k-blue)', value: <Money bn={s.allocated} />, chip: usd(s.allocated), label: m ? L('Allocation', 'التخصيص') : L('2026 investment budget', 'الموازنة الاستثمارية 2026'), tip: hint(m ? L('Allocation', 'التخصيص') : L('2026 investment budget', 'الموازنة الاستثمارية 2026'), [[L('In US dollars', 'بالدولار الأمريكي'), usd(s.allocated)], L('What may be spent on projects this year.', 'ما يمكن صرفه على المشاريع هذه السنة.')]) },
          { icon: <Banknote size={20} />, color: 'var(--k-teal)', value: fmtPct(s.paidShare, 1), chip: iqd(s.paid), label: L('Paid to 9 December', 'المصروف حتى 9 كانون الأول'), tip: hint(L('Paid to 9 December', 'المصروف حتى 9 كانون الأول'), [[L('Paid', 'المصروف'), iqd(s.paid)], [L('Of', 'من أصل'), iqd(s.allocated)], L('Payments recorded up to 9 December.', 'المدفوعات المسجّلة حتى 9 كانون الأول.')]) },
          { icon: <TrendingDown size={20} />, color: 'var(--k-amber)', value: ptsBare(s.gapPts), chip: iqd(Math.round(s.gapIqd)), label: L('Behind the plan today', 'متأخر عن الخطة اليوم'), tip: hint(L('Behind the plan today', 'متأخر عن الخطة اليوم'), [[L('Plan for today', 'الخطة حتى اليوم'), `${(s.paidShare * 100 + s.gapPts).toFixed(1)}%`], [L('Paid', 'المصروف'), fmtPct(s.paidShare, 1)], [L('The gap in money', 'الفجوة بالمبالغ'), iqd(Math.round(s.gapIqd))]]) },
          { icon: <LineChart size={20} />, color: 'var(--k-violet)', value: fmtPct(base.yearEnd[1], 1), chip: L('forecast', 'توقّع'), label: L('Likely paid by 31 December', 'المتوقع صرفه حتى 31 كانون الأول'), onClick: () => askGemini({ id: 'yearend' }), tip: hint(L('Likely paid by 31 December', 'المتوقع صرفه حتى 31 كانون الأول'), [[L('Range', 'المدى'), `${fmtPct(base.yearEnd[0], 0)} – ${fmtPct(base.yearEnd[2], 0)}`], L('Projected from this year’s monthly payments. The what-if switches move it.', 'توقّع مبني على مدفوعات هذه السنة شهراً بشهر، ويتغيّر مع مفاتيح السيناريو.')], L('Click to ask the assistant', 'انقر لسؤال المساعد')) },
          { icon: <CalendarClock size={20} />, color: 'var(--k-blue)', value: String(SPEND.daysLeft), chip: L('days', 'يوماً'), label: L('Left in the 2026 budget year', 'المتبقي من السنة المالية 2026'), tip: hint(L('Left in the 2026 budget year', 'المتبقي من السنة المالية 2026'), [L('The 2026 budget year closes on 31 December.', 'تنتهي السنة المالية 2026 في 31 كانون الأول.')]) },
        ]}
      />

      <section className="sp-body fit-grow">
        <section className="panel sp-panel sp-proj" data-tour="spending-projection" aria-labelledby="sp-proj-h">
          <header className="ph sp-proj-head">
            <h2 id="sp-proj-h">{tr('Share of the budget paid, 2026')}</h2>
            {m ? (
              <span className="sp-scope">
                <MinistryLogo id={m} size={18} />
                <span>{name}</span>
                <button onClick={() => setMinistry(null)} aria-label={tr('Show all ministries')} title={tr('Show all ministries')}>
                  <X size={13} strokeWidth={2.2} />
                </button>
              </span>
            ) : (
              <span className="sp-scope is-all">{tr('All 12 ministries')}</span>
            )}
            <span className="sp" />
            <ProjectionKey changed={changed} />
          </header>
          <div className="sp-proj-body">
            <div className="sp-proj-main">
              <Projection s={s} base={base} out={out} changed={changed} name={name} />
            </div>
            <Levers ref={first} s={s} scn={scn} setScn={setScn} base={base} out={out} changed={changed} />
          </div>
          {tip.el}
        </section>

        <Ministries m={m} onMinistry={setMinistry} />
      </section>
    </div>
  );
}
