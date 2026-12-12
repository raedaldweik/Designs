import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Wallet, X } from 'lucide-react';
import { markProps, TipRow, useChartTip } from '../components/charts/tip';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, PageHead, SimTag } from '../components/ui';
import { ministryById } from '../data/ministries';
import { SECTION_PHOTO } from '../data/photos';
import { SPEND } from '../data/spend';
import { BASE, DRIVERS, isMinistry, project, sameScenario, scopeOf, TRACK, type Scenario } from '../data/spending';
import { fmtPct, iqd, usd } from '../lib/format';
import { tr } from '../lib/i18n';
import { useNav, type Query, type SpendingView } from '../lib/route';
import { ptsBare } from './spending/fmt';
import { Levers } from './spending/Levers';
import { Ministries } from './spending/Ministries';
import { Projection, ProjectionKey } from './spending/Projection';

/** A figure beside the page title: label, numeral and a quieter note. */
function Fig({ label, value, note, keyed }: { label: ReactNode; value: ReactNode; note?: ReactNode; keyed?: boolean }) {
  return (
    <div className={`sp-fig ${keyed ? 'is-key' : ''}`}>
      <span className="sp-fig-label">{label}</span>
      <b className="num">{value}</b>
      {note && <span className="sp-fig-note">{note}</span>}
    </div>
  );
}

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
      <PageHead
        photo={SECTION_PHOTO.spending}
        icon={Wallet}
        crumb={[tr('Spending'), tr('Budget and forecast')]}
        title={tr('2026 investment budget')}
        quiet={m ? `· ${name}` : undefined}
        lede={tr('Paid to date against the plan agreed with the Ministry of Finance, and where spending is likely to land by 31 December. Move a lever to test a decision against the forecast.')}
      >
        <div className="sp-figs">
          <Fig label={m ? tr('Allocation') : tr('Budget')} value={<Money bn={s.allocated} />} note={usd(s.allocated)} />
          <Fig keyed label={tr('Paid to 9 Dec')} value={fmtPct(s.paidShare, 1)} note={iqd(s.paid)} />
          <Fig label={tr('Behind plan today')} value={ptsBare(s.gapPts)} note={iqd(Math.round(s.gapIqd))} />
          <Fig label={tr('Days left in 2026')} value={SPEND.daysLeft} note={tr('to 31 December')} />
        </div>
      </PageHead>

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
              <footer className="sp-proj-foot">
                <p>
                  <AiTag kind="ml" label={tr('Forecast model')} />
                  <span>
                    {tr('A model estimate with its range: likely {v}, between {a} and {b}.', {
                      v: fmtPct(s.yearEnd[1]),
                      a: fmtPct(s.yearEnd[0]),
                      b: fmtPct(s.yearEnd[2]),
                    })}
                  </span>
                  <button className="sp-uses" {...markProps<HTMLButtonElement>(tip, drivers, { place: 'over' })}>
                    {tr('What it uses')}
                  </button>
                </p>
                <p>
                  <SimTag label={tr('Illustrative')} />
                  <span>{tr("Model accuracy shown for the demo: last year's estimate was {n} points off.", { n: track.toFixed(1) })}</span>
                </p>
              </footer>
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
