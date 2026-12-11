import { useState, type ReactNode } from 'react';
import { Building2, ChevronDown, Gauge, SlidersHorizontal, TrendingUp, Wallet, X } from 'lucide-react';
import { MinistryLogo } from '../components/ministry';
import { Money, PageHead, SimTag } from '../components/ui';
import { ministryById } from '../data/ministries';
import { SECTION_PHOTO } from '../data/photos';
import { BUDGET, SPEND } from '../data/spend';
import { BASE, BASE_OUT, BASE_RESULT, isMinistry, scopeOf, simulate, sumOf, type Scenario } from '../data/spending';
import { fmtInt, fmtPct, iqd, usd } from '../lib/format';
import { AR, tr } from '../lib/i18n';
import { useNav, type Query, type SpendingView } from '../lib/route';
import { BudgetView } from './spending/Budget';
import { ForecastView } from './spending/Forecast';
import { WhatIfView } from './spending/WhatIf';
import { pts, signed, signedIqd } from './spending/fmt';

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

/** combinations a presenter can show in one click */
const PRESETS: { id: string; label: string; s: Scenario }[] = [
  { id: 'owed', label: tr('Pay what is owed'), s: { certs: 100, hold: false, stalled: 0, move: 10 } },
  { id: 'verify', label: tr('Verify before paying'), s: { certs: 0, hold: true, stalled: 400, move: 0 } },
  { id: 'all', label: tr('All four'), s: { certs: 100, hold: true, stalled: 400, move: 20 } },
];
const same = (a: Scenario, b: Scenario) => a.certs === b.certs && a.hold === b.hold && a.stalled === b.stalled && a.move === b.move;

const VIEWS: { v: SpendingView; label: string; icon: typeof Gauge }[] = [
  { v: 'budget', label: tr('Budget execution'), icon: Gauge },
  { v: 'forecast', label: tr('Forecast'), icon: TrendingUp },
  { v: 'whatif', label: tr('What-if'), icon: SlidersHorizontal },
];

/** Budget execution, the year-end forecast and what-if simulation, for every ministry or one. */
export function Spending({ view, q }: { view: SpendingView; q: Query }) {
  const { go, stay } = useNav();
  const m = isMinistry(q.m) ? q.m : null;
  const s = scopeOf(m);
  const name = m ? ministryById(m).short : null;
  // the scenario is kept while the other views are open, so a setting is not lost on the way back
  const [scn, setScn] = useState<Scenario>(BASE);
  const out = simulate(scn);

  const setMinistry = (id: string | null) => {
    const next = { ...q };
    if (id) next.m = id;
    else delete next.m;
    stay('spending', view === 'budget' ? null : view, null, next);
  };
  const open = (v: SpendingView) => go('spending', v === 'budget' ? null : v, null, q);

  const cashLikely = sumOf(s.cash.likely);
  const figs: ReactNode =
    view === 'budget' ? (
      <>
        <Fig label={m ? tr('2026 investment allocation') : tr('2026 investment budget')} value={<Money bn={s.allocated} />} note={usd(s.allocated)} />
        <Fig label={tr('Committed')} value={fmtPct(s.committedShare, 1)} note={tr('{v} under contract', { v: iqd(s.committed) })} />
        <Fig keyed label={tr('Paid')} value={fmtPct(s.paidShare, 1)} note={tr('{v} to 9 Dec', { v: iqd(s.paid) })} />
        <Fig label={tr('Days left in 2026')} value={SPEND.daysLeft} note={tr('to 31 December')} />
      </>
    ) : view === 'forecast' ? (
      <>
        <Fig label={tr('Paid to date')} value={fmtPct(s.paidShare, 1)} note={iqd(s.paid)} />
        <Fig keyed label={tr('Forecast at 31 December')} value={fmtPct(s.yearEnd[1])} note={tr('range {a}–{b}', { a: fmtPct(s.yearEnd[0]), b: fmtPct(s.yearEnd[2]) })} />
        <Fig label={tr('Unspent at year end')} value={<Money bn={(1 - s.yearEnd[1]) * s.allocated} />} note={tr('likely, of {v}', { v: iqd(s.allocated) })} />
        <Fig label={tr('Cash needed Jan–Jun 2027')} value={<Money bn={cashLikely} />} note={tr('{v} scheduled', { v: iqd(sumOf(s.cash.scheduled)) })} />
      </>
    ) : (
      <>
        <Fig keyed label={tr('Year-end execution')} value={fmtPct(out.exec, 1)} note={<Delta base={fmtPct(BASE_RESULT.exec, 1)} d={out.exec - BASE_RESULT.exec} up text={pts(out.exec - BASE_RESULT.exec)} />} />
        <Fig
          label={tr('Cash needed Jan–Jun 2027')}
          value={<Money bn={sumOf(out.cash)} />}
          note={<Delta base={iqd(sumOf(BASE_OUT.cash))} d={sumOf(out.cash) - sumOf(BASE_OUT.cash)} text={signedIqd(sumOf(out.cash) - sumOf(BASE_OUT.cash))} />}
        />
        <Fig label={tr('Due in 2027, finished on time')} value={fmtInt(out.onTime)} note={<Delta base={fmtInt(BASE_OUT.onTime)} d={out.onTime - BASE_OUT.onTime} up text={signed(out.onTime - BASE_OUT.onTime)} />} />
        <Fig label={tr('Money protected')} value={<Money bn={out.protect} />} note={<Delta base={iqd(0)} d={out.protect} up text={signedIqd(out.protect)} />} />
      </>
    );

  const head = {
    budget: {
      crumb: tr('Budget execution'),
      title: tr('2026 investment budget'),
      lede: m
        ? tr('Allocated, committed and paid for the {m}, from the budget, contract and payment systems at 06:00 today.', { m: ministryById(m).brief })
        : tr('Allocated, committed and paid for 12 ministries, from the budget, contract and payment systems at 06:00 today.'),
    },
    forecast: { crumb: tr('Forecast'), title: tr('Year-end forecast'), lede: tr('Where spending will land by 31 December, and the cash signed contracts will need from January to June 2027.') },
    whatif: { crumb: tr('What-if'), title: tr('What-if simulation'), lede: tr('Policy choices tried against the forecast before they are made, with the arithmetic shown.') },
  }[view];

  return (
    <div className={`view spending sp-${view}`}>
      <PageHead photo={SECTION_PHOTO.spending} icon={Wallet} crumb={[tr('Spending'), head.crumb]} title={head.title} quiet={view !== 'whatif' && name ? `· ${name}` : undefined} lede={head.lede}>
        <div className="sp-figs">{figs}</div>
      </PageHead>

      <div className="sp-bar">
        <nav className="sp-tabs" aria-label={tr('Spending views')}>
          {VIEWS.map(({ v, label, icon: I }) => (
            <button key={v} aria-current={view === v ? 'page' : undefined} onClick={() => open(v)}>
              <I size={15} strokeWidth={1.9} />
              {label}
            </button>
          ))}
        </nav>
        <span className="sp-bar-sp" />
        {view !== 'whatif' ? (
          <div className="sp-filter">
            {m && <MinistryLogo id={m} size={22} />}
            <label className="sp-pick">
              {!m && <Building2 size={14} aria-hidden="true" />}
              <select aria-label={tr('Ministry')} value={m ?? ''} onChange={(e) => setMinistry(e.target.value || null)}>
                <option value="">{tr('All 12 ministries')}</option>
                {[...BUDGET]
                  .map((b) => ({ id: b.id, label: ministryById(b.id).short }))
                  .sort((a, b) => a.label.localeCompare(b.label, AR ? 'ar' : 'en'))
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
              </select>
              <ChevronDown size={14} className="sp-pick-chev" aria-hidden="true" />
            </label>
            {m && (
              <button className="sp-clear" onClick={() => setMinistry(null)} aria-label={tr('Show all ministries')} title={tr('Show all ministries')}>
                <X size={14} strokeWidth={2.2} />
              </button>
            )}
          </div>
        ) : (
          <span className="sp-bar-note">
            <span className="sp-presets" role="group" aria-label={tr('Try a combination')}>
              <span>{tr('Try')}</span>
              {PRESETS.map((p) => (
                <button key={p.id} aria-pressed={same(p.s, scn)} onClick={() => setScn(p.s)}>
                  {p.label}
                </button>
              ))}
            </span>
            <SimTag label={tr('Simulation on synthetic data')} />
            <span>{tr('All 12 ministries')}</span>
          </span>
        )}
      </div>

      {view === 'budget' && <BudgetView s={s} onMinistry={setMinistry} />}
      {view === 'forecast' && <ForecastView s={s} onMinistry={setMinistry} />}
      {view === 'whatif' && <WhatIfView scn={scn} setScn={setScn} out={out} />}
    </div>
  );
}

/** the base, and the change against it; a change for the better reads as such, one for the worse likewise */
function Delta({ base, d, text, up }: { base: string; d: number; text: string; up?: boolean }) {
  const zero = Math.abs(d) < 1e-6;
  // less cash needed in 2027 is neither better nor worse on its own: it is shown without a tone
  const tone = zero || up === undefined ? '' : d > 0 ? 'good' : 'bad';
  return (
    <>
      {tr('Base {v}', { v: base })}
      {!zero && (
        <>
          {' · '}
          <span className={`sp-delta ${tone}`}>{text}</span>
        </>
      )}
    </>
  );
}
