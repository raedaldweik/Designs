import { forwardRef, type CSSProperties, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { ArrowUpRight, RotateCcw } from 'lucide-react';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { Money, SimTag } from '../../components/ui';
import { FORECAST_2027 } from '../../data/spend';
import { COEF, leverBase, MOVE_MAX, reach, sameScenario, sumOf, type Lever, type Outcome, type Scenario, type Scope } from '../../data/spending';
import { WASIT } from '../../data/story';
import { fmtInt, fmtPct, iqd, iqdBare } from '../../lib/format';
import { tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { iqdSmall, pts, signedIqd } from './fmt';
import { useGlide } from './motion';

const pct1 = (v: number) => fmtPct(v, 1);

/** combinations a presenter can show in one click */
const PRESETS: { id: string; label: string; s: Scenario }[] = [
  { id: 'owed', label: tr('Pay what is owed'), s: { certs: 100, hold: false, stalled: 0, move: 10 } },
  { id: 'verify', label: tr('Verify first'), s: { certs: 0, hold: true, stalled: 100, move: 0 } },
  { id: 'all', label: tr('All four'), s: { certs: 100, hold: true, stalled: 100, move: 20 } },
];
const ROWS: { k: Lever; label: string }[] = [
  { k: 'certs', label: tr('Release certificates') },
  { k: 'hold', label: tr('Hold until confirmed') },
  { k: 'stalled', label: tr('Re-tender stalled projects') },
  { k: 'move', label: tr('Move allocation') },
];

/** A slider with its label, its value and a line on what it does. */
const Range = forwardRef<HTMLInputElement, {
  label: string; value: number; shown: string; valueText: string; min: number; max: number; step: number; onChange: (v: number) => void; disabled?: boolean; children?: ReactNode;
}>(function Range({ label, value, shown, valueText, min, max, step, onChange, disabled, children }, ref) {
  return (
    <div className={`sp-lever ${disabled ? 'is-off' : ''} ${value > min ? 'is-on' : ''}`}>
      <label className="sp-range">
        <span className="sp-range-label">{label}</span>
        <span className="sp-range-row">
          <input
            ref={ref}
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            disabled={disabled}
            aria-valuetext={valueText}
            onChange={(e) => onChange(Number(e.target.value))}
            style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
          />
          <b className="num">{shown}</b>
        </span>
      </label>
      {children}
    </div>
  );
});

/** a scale from a to b, rounded out to 5 points */
const scale = (a: number, b: number): [number, number] => [Math.floor(a * 20 - 0.2) / 20, Math.ceil(b * 20 + 0.2) / 20];

/** The year end on a magnified scale: the base range in grey, the scenario's in gold. */
function Landing({ s, base, out, changed }: { s: Scope; base: Outcome; out: Outcome; changed: boolean }) {
  const tip = useChartTip();
  const [a, b] = scale(...reach(s));
  const g = useGlide([...out.yearEnd]);
  const at = (v: number) => `${((Math.min(Math.max(v, a), b) - a) / (b - a)) * 100}%`;
  const node = () => (
    <>
      <b>{tr('Share paid by 31 December')}</b>
      {changed && <TipRow color="var(--gold-hi)" label={tr('Scenario, likely')} value={pct1(out.yearEnd[1])} />}
      {changed && <TipRow label={tr('Scenario range')} value={`${fmtPct(out.yearEnd[0])}–${fmtPct(out.yearEnd[2])}`} />}
      <TipRow color="var(--n-1)" label={tr('Base forecast')} value={pct1(base.yearEnd[1])} />
      <TipRow label={tr('Base range')} value={`${fmtPct(base.yearEnd[0])}–${fmtPct(base.yearEnd[2])}`} />
      <div className="tip-note">{tr('Scale enlarged: {a} to {b}', { a: fmtPct(a), b: fmtPct(b) })}</div>
    </>
  );
  return (
    <div className="sp-land" {...markProps<HTMLDivElement>(tip, node, { role: 'img', label: tr('Share paid by 31 December, on a scale from {a} to {b}: likely {v}, range {l} to {h}', { a: fmtPct(a), b: fmtPct(b), v: pct1(out.yearEnd[1]), l: fmtPct(out.yearEnd[0]), h: fmtPct(out.yearEnd[2]) }) })}>
      <span className="sp-land-track">
        <i className="base" style={{ insetInlineStart: at(base.yearEnd[0]), width: `calc(${at(base.yearEnd[2])} - ${at(base.yearEnd[0])})`, opacity: changed ? 1 : 0 }} />
        <i className="range" style={{ insetInlineStart: at(g[0]), width: `calc(${at(g[2])} - ${at(g[0])})` }} />
        <i className="mid" style={{ insetInlineStart: at(g[1]) }} />
      </span>
      <span className="sp-land-ends num" aria-hidden="true">
        <span>{fmtPct(a)}</span>
        <span>{fmtPct(b)}</span>
      </span>
      {tip.el}
    </div>
  );
}

/** Cash needed each month of January to June 2027: the base as a grey outline, the scenario in gold. */
function CashBars({ s, base, out, changed }: { s: Scope; base: Outcome; out: Outcome; changed: boolean }) {
  const tip = useChartTip();
  const g = useGlide(out.cash);
  const top = Math.max(...base.cash, ...s.cash.scheduled) * 1.04;
  return (
    <div className="sp-cash" role="group" aria-label={tr('Cash needed each month, January to June 2027')}>
      <span className="sp-cash-bars">
        {FORECAST_2027.months.map((m, i) => (
          <span
            key={i}
            className="sp-cash-col"
            {...markProps<HTMLSpanElement>(
              tip,
              () => (
                <>
                  <b>{tr('{m} 2027', { m })}</b>
                  <TipRow color="var(--n-2)" label={tr('Scheduled in contracts')} value={iqd(s.cash.scheduled[i])} />
                  <TipRow color="var(--n-1)" label={tr('Base forecast')} value={iqd(base.cash[i])} />
                  {changed && <TipRow color="var(--gold-hi)" label={tr('Scenario')} value={`${iqd(out.cash[i])} (${signedIqd(out.cash[i] - base.cash[i])})`} />}
                  <TipRow label={tr('Range')} value={`${iqd(out.cashLow[i])}–${iqd(out.cashHigh[i])}`} />
                </>
              ),
              { role: 'img', label: tr('{m} 2027: {v}', { m, v: iqd(out.cash[i]) }) },
            )}
          >
            <i className="sched" style={{ height: `${(s.cash.scheduled[i] / top) * 100}%` }} />
            <i className="base" style={{ height: `${(base.cash[i] / top) * 100}%`, opacity: changed ? 1 : 0 }} />
            <i className="now" style={{ height: `${(g[i] / top) * 100}%` }} />
          </span>
        ))}
      </span>
      <span className="sp-cash-ends" aria-hidden="true">
        <span>{FORECAST_2027.months[0]}</span>
        <span>{FORECAST_2027.months[5]}</span>
      </span>
      {tip.el}
    </div>
  );
}

/**
 * The what-if rail: the scenario's year end and 2027 cash against the base, and the levers that move them. Each
 * lever's effect comes from one coefficient in data/spending.ts, apportioned to a ministry when one is chosen.
 */
export const Levers = forwardRef<HTMLInputElement, { s: Scope; scn: Scenario; setScn: Dispatch<SetStateAction<Scenario>>; base: Outcome; out: Outcome; changed: boolean }>(function Levers(
  { s, scn, setScn, base, out, changed },
  first,
) {
  const { go } = useNav();
  const set = <K extends Lever>(k: K, v: Scenario[K]) => setScn((x) => ({ ...x, [k]: v }));
  const lb = leverBase(s);
  const national = s.id === null;
  const g = useGlide([out.yearEnd[1], out.cashTotal]);
  const dPaid = out.paid - base.paid;
  const dCash = out.cashTotal - base.cashTotal;
  const cashOn = changed && Math.abs(dCash) > 0.5;
  const released = (lb.certs * scn.certs) / 100;
  const stalled = Math.round((lb.stalled * scn.stalled) / 100);
  const moved = (lb.move * scn.move) / 100;
  // the Wasit request is among the payments held when the scope includes the Ministry of Agriculture
  const wasit = national || s.id === WASIT.ministry;

  return (
    <div className="sp-rail" role="group" aria-labelledby="sp-rail-h">
      <div className="sp-rail-head">
        <h3 id="sp-rail-h">{tr('What-if')}</h3>
        <SimTag label={tr('Simulation')} />
        <span className="sp" />
        <button className="btn sm ghost sp-reset" onClick={() => setScn((x) => ({ ...x, certs: 0, hold: false, stalled: 0, move: 0 }))} disabled={!changed}>
          <RotateCcw size={13} /> {tr('Reset')}
        </button>
      </div>

      <div className="sp-read">
        <div className={`sp-read-fig ${changed ? 'is-on' : ''}`}>
          <span className="sp-read-label">{tr('31 Dec, likely')}</span>
          <span className="sp-read-v">
            <b className="num">{pct1(g[0])}</b>
            {changed && <span className="num">{pts(out.yearEnd[1] - base.yearEnd[1])}</span>}
          </span>
          <span className="sp-read-d num" aria-live="polite">
            {changed ? signedIqd(dPaid) : tr('{v} paid', { v: iqd(base.paid) })}
          </span>
          <Landing s={s} base={base} out={out} changed={changed} />
        </div>
        <div className={`sp-read-fig ${cashOn ? 'is-on' : ''}`}>
          <span className="sp-read-label" title={tr('2027 cash, Jan–Jun')}>
            {tr('2027 cash, Jan–Jun')}
          </span>
          <span className="sp-read-v">
            <b className="num">
              <Money bn={Math.round(g[1])} />
            </b>
          </span>
          <span className="sp-read-d num" aria-live="polite">
            {cashOn ? signedIqd(dCash) : tr('{v} scheduled', { v: iqdBare(sumOf(s.cash.scheduled)) })}
          </span>
          <CashBars s={s} base={base} out={out} changed={changed} />
        </div>
      </div>

      <div className="sp-levers">
        <Range
          ref={first}
          label={tr('Release certificates waiting over 30 days')}
          value={scn.certs}
          shown={fmtPct(scn.certs / 100)}
          valueText={tr('{p}: {v} of {w} paid now', { p: fmtPct(scn.certs / 100), v: iqd(released), w: iqd(lb.certs) })}
          min={0}
          max={100}
          step={10}
          onChange={(v) => set('certs', v)}
        >
          <p className="sp-how">{tr('{v} of {w} paid now', { v: iqd(released), w: iqd(lb.certs) })}</p>
        </Range>

        <div className={`sp-lever ${scn.hold ? 'is-on' : ''}`}>
          <label className="sp-toggle">
            <span className="sp-range-label">{tr('Hold payments until imagery confirms works')}</span>
            <input type="checkbox" checked={scn.hold} onChange={(e) => set('hold', e.target.checked)} />
            <span className="sp-switch" aria-hidden="true" />
          </label>
          <p className="sp-how">
            {tr('{a} held in Dec', { a: iqd(lb.holdDec) })}
            {wasit && (
              <>
                {' · '}
                <button className="sp-link" onClick={() => go('projects', WASIT.project)} title={tr('Open the Wasit irrigation project')}>
                  {tr('{r}, Wasit', { r: WASIT.request.id })}
                  <ArrowUpRight size={12} className="flip" />
                </button>
              </>
            )}
          </p>
        </div>

        <Range
          label={tr('Re-tender or close stalled projects')}
          value={scn.stalled}
          shown={tr('{a} of {b}', { a: fmtInt(stalled), b: fmtInt(lb.stalled) })}
          valueText={tr('{a} of {b} projects', { a: fmtInt(stalled), b: fmtInt(lb.stalled) })}
          min={0}
          max={100}
          step={5}
          onChange={(v) => set('stalled', v)}
        >
          <p className="sp-how">{tr('Each: {a} less cash in 2027', { a: iqdSmall(COEF.stalledCash) })}</p>
        </Range>

        <Range
          label={tr('Move allocation to the fastest ministries')}
          value={national ? scn.move : 0}
          shown={fmtPct((national ? scn.move : 0) / 100)}
          valueText={national ? tr('{p}: {v} moved from the 4 slowest ministries, {q} of it paid by 31 December', { p: fmtPct(scn.move / 100), v: iqd(moved), q: fmtPct(COEF.moveAbsorb) }) : tr('Works across ministries: select All ministries')}
          min={0}
          max={MOVE_MAX}
          step={1}
          disabled={!national}
          onChange={(v) => set('move', v)}
        >
          <p className="sp-how">{national ? tr('{v} from the 4 slowest ministries', { v: iqd(moved) }) : tr('Works across ministries: select All ministries')}</p>
        </Range>
      </div>

      <div className="sp-calc-wrap" tabIndex={0} role="region" aria-label={tr('How it adds up')}>
      <table className="sp-calc">
        <caption>{tr('How it adds up')}</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="vh">{tr('Choice')}</span>
            </th>
            <th scope="col" className="r">
              {tr('31 Dec')}
            </th>
            <th scope="col" className="r">
              {tr('2027 cash')}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="is-base">
            <th scope="row">{tr('Base forecast')}</th>
            <td className="r num">{pct1(base.yearEnd[1])}</td>
            <td className="r num">{iqd(base.cashTotal)}</td>
          </tr>
          {ROWS.map(({ k, label }) => {
            const x = out.effects[k];
            return (
              <tr key={k} className={Math.abs(x.exec) + Math.abs(x.cash) < 0.05 ? 'is-off' : ''}>
                <th scope="row">{label}</th>
                <td className="r num">{Math.abs(x.exec) < 0.05 ? '–' : pts(x.exec / s.allocated)}</td>
                <td className="r num">{Math.abs(x.cash) < 0.05 ? '–' : signedIqd(x.cash)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{tr('Scenario')}</th>
            <td className="r num">{pct1(out.yearEnd[1])}</td>
            <td className="r num">{iqd(out.cashTotal)}</td>
          </tr>
        </tfoot>
      </table>
      </div>

      <div className="sp-presets" role="group" aria-label={tr('Try a combination')}>
        <span>{tr('Try')}</span>
        {PRESETS.map((p) => (
          <button key={p.id} aria-pressed={sameScenario(p.s, scn)} onClick={() => setScn(p.s)}>
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
});
