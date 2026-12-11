import { useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Info, RotateCcw, Send, SlidersHorizontal, Undo2 } from 'lucide-react';
import { Drawer } from '../components/Drawer';
import { LineChart } from '../components/charts/LineChart';
import { AiTag, type AiKind } from '../components/ui';
import { COMMITTEE } from '../data/fabric';
import { backtest, INDICATORS, METHOD_LABEL, PHASE_LABEL, settingOf, type Method, type Setting } from '../data/indicators';
import { arCount, fmtInt, fmtPct, stamp } from '../lib/format';
import { AR, L, tr } from '../lib/i18n';
import { baghdad, demoNow } from '../lib/now';
import { OFFICER } from '../lib/session';

const KIND: Record<Method, AiKind> = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' };

/** A threshold change that has been proposed and is waiting for the methodology committee. */
export type Proposal = { id: string; from: number; value: number; reason: string; by: string; role: string; at: number; /** proposed by the officer signed in */ own: boolean };

/** People in the change record. Fictional initials. */
const NS = { name: L('N. S.', 'ن. س.'), role: L('Duty officer', 'الموظف المناوب') };
const HM = { name: L('H. M.', 'ح. م.'), role: L('Head of oversight', 'رئيس جهة الرقابة') };
const CHAIR = L('M. J.', 'م. ج.');
/** "R. A., duty officer" · "ر. ع.، الموظف المناوب" */
export const signed = (p: { name: string; role: string }) => `${p.name}${AR ? '،' : ','} ${AR ? p.role : p.role.toLowerCase()}`;

/** What the committee already has before it when the demonstration opens: one proposal from another officer. */
export const OPEN_PROPOSALS: Proposal[] = [
  {
    id: 'newco',
    from: 12,
    value: 9,
    reason: L(
      '41% of the alerts reviewed this year were upheld, the lowest share at the award stage. Alerts on companies registered 9 to 12 months before the notice were rarely upheld.',
      'أُيّد 41% من التنبيهات التي رُوجعت هذا العام، وهي أدنى نسبة في مرحلة الإحالة. والتنبيهات على شركات سُجّلت قبل الإعلان بمدة بين 9 أشهر و12 شهراً قلّما أُيّدت.',
    ),
    by: NS.name,
    role: NS.role,
    at: baghdad(12, 7, 14, 20),
    own: false,
  },
];
/** when the committee next sits */
export const NEXT_SITTING = L('15 Dec 2026', '15 كانون الأول 2026');

const AR_UNITS: Record<string, [string, string, string, string]> = {
  دقيقة: ['دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة'],
  شهراً: ['شهر واحد', 'شهران', 'أشهر', 'شهراً'],
  يوماً: ['يوم واحد', 'يومان', 'أيام', 'يوماً'],
  نقطة: ['نقطة واحدة', 'نقطتان', 'نقاط', 'نقطة'],
};
/** A threshold with its unit: 25% · IQD 5 bn · 12 months · 10 دقائق */
export function showSetting(s: Setting, v: number): string {
  if (s.unit === '%') return `${v}%`;
  if (!s.unit) return String(v);
  if (s.unit === 'IQD bn') return `IQD ${v} bn`;
  const forms = AR ? AR_UNITS[s.unit] : undefined;
  if (forms) return v === 0 ? `0 ${forms[3]}` : arCount(v, ...forms);
  return `${v} ${s.unit}`;
}
/** the unit on its own, for an axis caption */
const unitName = (s: Setting) => (AR && AR_UNITS[s.unit] ? AR_UNITS[s.unit][2] : s.unit);
/** "points" after a signed figure, agreeing with the number in Arabic */
const pointsWord = (n: number) => (AR ? (n >= 3 && n <= 10 ? 'نقاط' : 'نقطة') : n === 1 ? 'point' : 'points');

type Entry = { date: string; text: string; reason?: string; by?: string; ok: string };
/**
 * Earlier versions of a threshold, newest first. Synthetic: how many times an indicator has changed
 * varies from one to the next, and every change carries who proposed it, why, and who approved it.
 */
function history(id: string): Entry[] {
  const s = settingOf(id);
  const at = INDICATORS.findIndex((x) => x.id === id);
  const clamp = (v: number) => Math.min(s.max, Math.max(s.min, v));
  const back = (s.more === 'up' ? -1 : 1) * s.step;
  const depth = [2, 1, 3, 0][(at * 3 + 1) % 4]; // how many times the record has changed since the indicator was created
  const prev = depth >= 1 ? clamp(s.value + back * 2) : s.value;
  const first = depth >= 3 ? clamp(prev + back) : prev;
  const approved = tr('Approved by the methodology committee, chair {name}', { name: CHAIR });
  const out: Entry[] = [{ date: L('3 Jun 2025', '3 حزيران 2025'), text: tr('Indicator created at {a}', { a: showSetting(s, first) }), ok: tr('Approved by the methodology committee at first release') }];
  if (depth >= 2)
    out.push({
      date: L('12 Jan 2026', '12 كانون الثاني 2026'),
      text: tr('Records from the Federal Board of Supreme Audit added to the test set'),
      reason: tr('A wider test set for the 2026 back-tests'),
      by: signed(HM),
      ok: approved,
    });
  if (first !== prev)
    out.push({
      date: L('9 Mar 2026', '9 آذار 2026'),
      text: tr('Threshold changed from {a} to {b}', { a: showSetting(s, first), b: showSetting(s, prev) }),
      reason: tr('First-quarter back-test: alerts not upheld sat just past the old threshold'),
      by: signed(NS),
      ok: approved,
    });
  if (prev !== s.value)
    out.push({
      date: L('1 Sep 2026', '1 أيلول 2026'),
      text: tr('Threshold changed from {a} to {b}', { a: showSetting(s, prev), b: showSetting(s, s.value) }),
      reason: tr('Mid-year review of the alerts officers upheld'),
      by: signed(HM),
      ok: approved,
    });
  return out.reverse();
}

/**
 * One indicator's settings, read beside the library: its threshold, what a change would have raised on this year's
 * records, and the approval a change needs. Nothing here takes effect: a proposal waits for the committee.
 */
export function IndicatorSettings({
  id, pending, onSend, onWithdraw, onStep, onClose,
}: {
  id: string;
  /** the proposal already open on this indicator, if any */
  pending: Proposal | undefined;
  onSend: (p: Proposal) => void;
  onWithdraw: () => void;
  onStep: (id: string) => void;
  onClose: () => void;
}) {
  const i = INDICATORS.find((x) => x.id === id)!;
  const s = settingOf(id);
  const [value, setValue] = useState(pending?.value ?? s.value);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const at = INDICATORS.findIndex((x) => x.id === id);
  const live = backtest(id, s.value);
  const next = backtest(id, value);
  const changed = value !== s.value;
  const waiting = pending !== undefined && pending.value === value;
  // one proposal is open on an indicator at a time; another officer's has to be decided first
  const blocked = pending !== undefined && !pending.own;
  const show = (v: number) => showSetting(s, v);
  const log = useMemo(() => history(id), [id]);

  const xs = useMemo(() => {
    const out: number[] = [];
    for (let v = s.min; v <= s.max + 1e-9; v += s.step) out.push(v);
    return out;
  }, [s]);
  const curve = xs.map((v) => backtest(id, v).alerts);
  // the alerts officers upheld at each threshold, on the same count axis: the upheld share of those reviewed,
  // the base the library card uses, so the live point of this line is the card's upheld count
  const kept = xs.map((v) => backtest(id, v).kept);
  const yMax = Math.ceil(Math.max(...curve) / 100) * 100;
  const lost = Math.max(0, live.kept - next.kept);
  const delta = next.alerts - live.alerts;
  const points = Math.round((next.upheld - live.upheld) * 100);
  const count = (a: number, b: number) => ({ a: fmtInt(a), b: fmtInt(b), d: b - a, n: fmtInt(Math.abs(b - a)), unit: '' });

  const rows = [
    { k: tr('Alerts raised'), ...count(live.alerts, next.alerts) },
    { k: tr('Reviewed by an officer'), ...count(live.reviewed, next.reviewed) },
    { k: tr('Upheld on review'), ...count(live.kept, next.kept) },
    { k: tr('Share of reviewed upheld'), a: fmtPct(live.upheld), b: fmtPct(next.upheld), d: points, n: String(Math.abs(points)), unit: pointsWord(Math.abs(points)) },
    { k: tr('Review hours a week'), ...count(live.hours, next.hours) },
  ];
  // who signs a change off, in order; the third step is where a proposal waits
  const steps = [
    { t: tr('Proposed with a reason'), note: waiting ? `${signed({ name: pending.by, role: pending.role })} · ${stamp(pending.at)}` : '' },
    { t: tr('Back-test attached'), note: '' },
    { t: tr('Approved by the methodology committee'), note: waiting ? tr('Next sitting {date}', { date: NEXT_SITTING }) : '' },
    { t: tr('Live from the next scoring run'), note: '' },
  ];
  const step = waiting ? 2 : changed ? 0 : -1;
  const ready = reason.trim().length >= 10;

  const send = () => {
    onSend({ id, from: s.value, value, reason: reason.trim(), by: OFFICER.name, role: OFFICER.role, at: demoNow(), own: true });
    setAsking(false);
    setReason('');
  };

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
        asking ? (
          <div className="pv-hold is-ask">
            <div className="pv-hold-h">
              <button className="btn ghost sm" onClick={() => setAsking(false)}>
                <ArrowLeft size={13} className="flip" /> {tr('Back')}
              </button>
              <b>{tr('Send this change for approval')}</b>
            </div>
            <dl>
              <div>
                <dt>{tr('Proposed change')}</dt>
                <dd>
                  <b>{tr('From {a} to {b}', { a: show(s.value), b: show(value) })}</b>
                  <span>{tr('{a} alerts a year in place of {b}', { a: fmtInt(next.alerts), b: fmtInt(live.alerts) })}</span>
                </dd>
              </div>
              <div>
                <dt>{tr('Proposer')}</dt>
                <dd>{signed(OFFICER)}</dd>
              </div>
              <div>
                <dt>{tr('Decided by')}</dt>
                <dd>{tr('The methodology committee, with the back-test attached. The threshold stays as it is until the committee approves.')}</dd>
              </div>
            </dl>
            <label className="dec-note">
              <span>
                {tr('Reason for the change')}
                <em>{tr('Required')}</em>
              </span>
              <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tr('The evidence, and what the change is meant to fix')} autoFocus />
            </label>
            <button className="btn primary" disabled={!ready} onClick={send}>
              <Send size={14} /> {tr('Send to the committee')}
            </button>
          </div>
        ) : (
          <>
            <button className="btn primary" disabled={!changed || waiting || blocked} onClick={() => setAsking(true)}>
              {waiting ? <Check size={14} /> : <Send size={14} />}
              {waiting ? tr('Sent for approval') : tr('Send for approval')}
            </button>
            {waiting && pending.own ? (
              <button
                className="btn"
                onClick={() => {
                  onWithdraw();
                  setValue(s.value);
                }}
              >
                <Undo2 size={13} /> {tr('Withdraw')}
              </button>
            ) : (
              <button className="btn" disabled={!changed} onClick={() => setValue(s.value)}>
                <RotateCcw size={13} /> {tr('Reset')}
              </button>
            )}
          </>
        )
      }
    >
      <div className="pv is">
        <div className="is-top">
          <span className="chip">{PHASE_LABEL[i.phase]}</span>
          <AiTag kind={KIND[i.method]} label={METHOD_LABEL[i.method]} />
          <span className="sp" />
          <span className="is-live">
            <i /> {tr('Live · version {n}', { n: log.length })}
          </span>
        </div>
        <h3>{i.name}</h3>
        <p className="is-what">{i.what}</p>
        {i.note && <p className="is-def">{i.note}</p>}

        {pending && (
          <div className="is-pending">
            <b>{tr('Change awaiting approval')}</b>
            <span>
              {tr('From {a} to {b}', { a: show(pending.from), b: show(pending.value) })} · {signed({ name: pending.by, role: pending.role })} · {stamp(pending.at)}
            </span>
            <p>{pending.reason}</p>
            {blocked && <em>{tr('One proposal is open on an indicator at a time. This one is decided before another can be sent.')}</em>}
          </div>
        )}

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
            <span className="is-h-note">{tr('Illustrative')}</span>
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
                  <td className="r num t2">
                    {r.d === 0 ? (
                      '–'
                    ) : (
                      <>
                        <span className="en">
                          {r.d > 0 ? '+' : '−'}
                          {r.n}
                        </span>
                        {r.unit && ` ${r.unit}`}
                      </>
                    )}
                  </td>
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
              {s.unit && s.unit !== '%' && <em> · {unitName(s)}</em>}
            </span>
            <LineChart
              label={tr('Alerts the indicator would have raised in 2026 at each threshold')}
              xs={xs}
              lines={[
                { key: 'alerts', label: tr('Alerts raised'), color: 'var(--gold)', values: curve },
                { key: 'upheld', label: tr('Upheld on review'), color: 'var(--text-2)', values: kept, dashed: true },
              ]}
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
            {steps.map((st, n) => (
              <li key={st.t} className={n < step ? 'done' : n === step ? 'now' : ''}>
                <span className="num">{n < step ? <Check size={12} strokeWidth={2.6} /> : n + 1}</span>
                <span className="is-step-t">
                  {st.t}
                  {st.note && <small>{st.note}</small>}
                </span>
                {n === step && step === 2 && <em>{tr('Waiting')}</em>}
              </li>
            ))}
          </ol>
          <dl className="is-who">
            <div>
              <dt>{tr('Who may propose')}</dt>
              <dd>{tr('A duty officer or the head of oversight, with a reason and the back-test.')}</dd>
            </div>
            <div>
              <dt>{tr('Who may approve')}</dt>
              <dd>{tr('The methodology committee only. Nobody approves their own proposal.')}</dd>
            </div>
            <div>
              <dt>{tr('The committee')}</dt>
              <dd>{COMMITTEE}</dd>
            </div>
          </dl>
          <p className="is-note">{tr('A change applies to records scored after it goes live. Earlier scores keep the version they were scored with.')}</p>
        </section>

        <section className="is-block">
          <h4>{tr('History')}</h4>
          <ul className="is-hist">
            {log.map((h, n) => (
              <li key={h.date}>
                <b className="num">{tr('Version {n}', { n: log.length - n })}</b>
                <span>
                  {h.text}
                  {h.reason && <small>{tr('Reason: {text}', { text: h.reason })}</small>}
                  <small>
                    {h.by && `${tr('Proposed by {name}', { name: h.by })} · `}
                    {h.ok}
                  </small>
                </span>
                <time>{h.date}</time>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Drawer>
  );
}
