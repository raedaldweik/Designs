import { useMemo, useState, type CSSProperties } from 'react';
import { Check, ChevronDown, ChevronUp, Info, RotateCcw, Send, SlidersHorizontal } from 'lucide-react';
import { Drawer } from '../components/Drawer';
import { LineChart } from '../components/charts/LineChart';
import { AiTag, type AiKind } from '../components/ui';
import { backtest, INDICATORS, METHOD_LABEL, PHASE_LABEL, settingOf, type Indicator, type Method } from '../data/indicators';
import { fmtInt, fmtPct } from '../lib/format';
import { L, tr } from '../lib/i18n';

const KIND: Record<Method, AiKind> = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' };

/** who signs a change off, in order; the third step is where a proposal waits */
const STEPS = [tr('Proposed by an analyst'), tr('Back-test attached'), tr('Approved by the methodology committee'), tr('Live from the next scoring run')];

/** earlier versions of a threshold; synthetic and the same shape for every indicator */
function history(i: Indicator, live: number, unit: string) {
  const s = settingOf(i.id);
  const prev = Math.min(s.max, Math.max(s.min, live + (s.more === 'up' ? -1 : 1) * s.step * 2));
  const show = (v: number) => (unit === 'IQD bn' ? `IQD ${v} bn` : `${v}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`);
  return [
    { v: 3, date: L('1 Sep 2026', '1 أيلول 2026'), text: tr('Threshold changed from {a} to {b} after the mid-year review', { a: show(prev), b: show(live) }) },
    { v: 2, date: L('12 Jan 2026', '12 كانون الثاني 2026'), text: tr('Records from the Federal Board of Supreme Audit added to the test set') },
    { v: 1, date: L('3 Jun 2025', '3 حزيران 2025'), text: tr('Indicator created at {a}', { a: show(prev) }) },
  ];
}

/**
 * One indicator's settings, read beside the library: its threshold, what a change would have raised on this year's
 * records, and the approval a change needs. Nothing here takes effect: a proposal waits for the committee.
 */
export function IndicatorSettings({ id, sent, onSend, onStep, onClose }: { id: string; sent: number | undefined; onSend: (v: number) => void; onStep: (id: string) => void; onClose: () => void }) {
  const i = INDICATORS.find((x) => x.id === id)!;
  const s = settingOf(id);
  const [value, setValue] = useState(sent ?? s.value);
  const at = INDICATORS.findIndex((x) => x.id === id);
  const live = backtest(id, s.value);
  const next = backtest(id, value);
  const changed = value !== s.value;
  const waiting = sent !== undefined && sent === value;
  const unit = s.unit === '%' ? '%' : s.unit ? ` ${s.unit}` : '';
  // money reads currency first in English: IQD 5 bn
  const show = (v: number) => (s.unit === 'IQD bn' ? `IQD ${v} bn` : `${v}${unit}`);

  const xs = useMemo(() => {
    const out: number[] = [];
    for (let v = s.min; v <= s.max + 1e-9; v += s.step) out.push(v);
    return out;
  }, [s]);
  const curve = xs.map((v) => backtest(id, v).alerts);
  const yMax = Math.ceil(Math.max(...curve) / 100) * 100;
  const lost = Math.max(0, Math.round(live.alerts * live.upheld - next.alerts * next.upheld));
  const delta = next.alerts - live.alerts;

  const rows = [
    { k: tr('Alerts raised'), a: fmtInt(live.alerts), b: fmtInt(next.alerts), d: delta, fmt: (d: number) => fmtInt(Math.abs(d)) },
    { k: tr('Upheld on review'), a: fmtPct(live.upheld), b: fmtPct(next.upheld), d: Math.round((next.upheld - live.upheld) * 100), fmt: (d: number) => tr('{n} points', { n: Math.abs(d) }) },
    { k: tr('Review hours a week'), a: fmtInt(live.hours), b: fmtInt(next.hours), d: next.hours - live.hours, fmt: (d: number) => fmtInt(Math.abs(d)) },
  ];
  const step = waiting ? 2 : changed ? 1 : -1;

  return (
    <Drawer
      label={tr('Indicator settings')}
      icon={
        <span className="spark-badge">
          <SlidersHorizontal size={15} />
        </span>
      }
      title={tr('Indicator settings')}
      onClose={onClose}
      head={
        <span className="pv-step">
          <span className="num">{tr('{a} of {b}', { a: at + 1, b: INDICATORS.length })}</span>
          <button className="bar-btn icon" disabled={at === 0} onClick={() => onStep(INDICATORS[at - 1].id)} aria-label={tr('Previous record')}>
            <ChevronUp size={15} />
          </button>
          <button className="bar-btn icon" disabled={at === INDICATORS.length - 1} onClick={() => onStep(INDICATORS[at + 1].id)} aria-label={tr('Next record')}>
            <ChevronDown size={15} />
          </button>
        </span>
      }
      foot={
        <>
          <button className="btn primary" disabled={!changed || waiting} onClick={() => onSend(value)}>
            {waiting ? <Check size={14} /> : <Send size={14} />}
            {waiting ? tr('Sent for approval') : tr('Send for approval')}
          </button>
          <button className="btn" disabled={!changed} onClick={() => setValue(s.value)}>
            <RotateCcw size={13} /> {tr('Reset')}
          </button>
        </>
      }
    >
      <div className="pv is">
        <div className="is-top">
          <span className="chip">{PHASE_LABEL[i.phase]}</span>
          <AiTag kind={KIND[i.method]} label={METHOD_LABEL[i.method]} />
          <span className="sp" />
          <span className="is-live">
            <i /> {tr('Live · version 3')}
          </span>
        </div>
        <h3>{i.name}</h3>
        <p className="is-what">{i.what}</p>

        <section className="is-block">
          <label className="sm-range is-range">
            <span className="sm-range-top">
              <span>{s.label}</span>
              <b className="num">{show(value)}</b>
            </span>
            <input type="range" dir="ltr" min={s.min} max={s.max} step={s.step} value={value} onChange={(e) => setValue(Number(e.target.value))} style={{ '--p': `${((value - s.min) / (s.max - s.min)) * 100}%` } as CSSProperties} />
            <span className="sm-range-ends num" dir="ltr">
              <span>{s.min}</span>
              <em style={{ left: `${((s.value - s.min) / (s.max - s.min)) * 100}%` }}>{tr('Live {v}', { v: s.value })}</em>
              <span>{s.max}</span>
            </span>
          </label>
        </section>

        <section className="is-block">
          <h4>
            {tr('Back-test on 2026 records')}
            <AiTag kind="sql" label={tr('BigQuery')} />
          </h4>
          <table className="is-test">
            <thead>
              <tr>
                <th>
                  <span className="vh">{tr('Measure')}</span>
                </th>
                <th className="r">{tr('Live')}</th>
                <th className="r">{tr('Proposed')}</th>
                <th className="r">{tr('Change')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.k}>
                  <td>{r.k}</td>
                  <td className="r num">{r.a}</td>
                  <td className="r num">
                    <b>{r.b}</b>
                  </td>
                  <td className="r num t2">{r.d === 0 ? '–' : `${r.d > 0 ? '+' : '−'}${r.fmt(r.d)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {changed && (
            <p className="is-effect">
              <Info size={13} />
              {delta < 0
                ? tr('{n} alerts that officers upheld this year would not have been raised.', { n: fmtInt(lost) })
                : tr('{n} more alerts would have been raised this year, with a lower share upheld.', { n: fmtInt(delta) })}
            </p>
          )}
          <div className="is-chart">
            <span className="label">
              {tr('Alerts raised at each threshold')}
              {s.unit && s.unit !== '%' && <em> · {s.unit}</em>}
            </span>
            <LineChart
              label={tr('Alerts the indicator would have raised in 2026 at each threshold')}
              xs={xs}
              lines={[{ key: 'alerts', label: tr('Alerts raised'), color: 'var(--s1)', values: curve }]}
              yMax={yMax}
              yFmt={(v) => fmtInt(v)}
              xFmt={(v) => show(v)}
              xTicks={[s.min, s.max]}
              xTickFmt={(v) => (s.unit === '%' ? `${v}%` : String(v))}
              height={168}
              mark={value}
              base={s.value}
              baseLabel={tr('Live')}
            />
          </div>
        </section>

        <section className="is-block">
          <h4>{tr('Change control')}</h4>
          <ol className="is-steps">
            {STEPS.map((t, n) => (
              <li key={t} className={n < step ? 'done' : n === step ? 'now' : ''}>
                <span className="num">{n < step ? <Check size={12} strokeWidth={2.6} /> : n + 1}</span>
                {t}
                {n === step && step === 2 && <em>{tr('Waiting')}</em>}
              </li>
            ))}
          </ol>
          <p className="is-note">{tr('A change applies to records scored after it goes live. Earlier scores keep the version they were scored with.')}</p>
        </section>

        <section className="is-block">
          <h4>{tr('History')}</h4>
          <ul className="is-hist">
            {history(i, s.value, s.unit).map((h) => (
              <li key={h.v}>
                <b className="num">{tr('Version {n}', { n: h.v })}</b>
                <span>{h.text}</span>
                <time>{h.date}</time>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Drawer>
  );
}
