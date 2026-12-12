import type { ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { AiTag } from '../../components/ui';
import { indicatorById } from '../../data/indicators';
import type { RecordNorm, RecordStep } from '../../data/tenderRecords';
import { daysLong, daysShort, fmtPct } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';

/** Days carry their own plural in Arabic, so the unit is chosen for each number. */
export const unitFor = (unit: string, v: number) => (unit === 'd' ? (AR ? ` ${v === 1 ? 'يوم' : v === 2 ? 'يومان' : v >= 3 && v <= 10 ? 'أيام' : 'يوماً'}` : ' d') : unit);

/**
 * The procurement timeline of a file: each step with its date and the days since the one before, the flagged steps
 * marked, and how the tender compares with others like it. `title` replaces the plain section title where the file
 * numbers its sections; `evNorm` marks the norm a risk driver points at.
 */
export function Lifecycle({ steps, norms, note, title, evNorm, id = 'ev-process', extra }: { steps: RecordStep[]; norms: RecordNorm[]; note: string; title?: ReactNode; evNorm?: string; id?: string; extra?: ReactNode }) {
  const tip = useChartTip();
  return (
    <section className="panel tf-life" id={id}>
      <header className="tf-sec">
        <h2>{title ?? tr('Procurement timeline')}</h2>
        <span className="muted">{note}</span>
        <span className="sp" />
        <AiTag kind="sql" label={tr('Timeline')} />
      </header>
      <ol className="life" style={{ ['--life-n' as string]: steps.length }}>
        {steps.map((s, i) => {
          const before = i > 0 ? steps[i - 1].day : undefined;
          const gap = s.day != null && before != null ? s.day - before : null;
          return (
            <li
              key={s.label}
              data-ev={s.flag}
              className={`${s.flag ? (s.atNode ? 'flagged-node' : 'flagged') : ''} ${s.now ? 'now' : ''} ${s.future ? 'future' : ''}`}
              {...markProps<HTMLLIElement>(tip, () => (
                <>
                  <b>
                    {s.at} · {s.label}
                  </b>
                  {gap != null && <TipRow label={tr('After the previous step')} value={daysLong(gap)} />}
                  {s.flag && <TipRow color="var(--sev-critical)" label={indicatorById(s.flag).name} value={s.flagText} />}
                  {s.future && <TipRow label={tr('Status')} value={tr('Planned')} />}
                </>
              ), { label: `${s.at} ${s.label}` })}
            >
              {gap != null && <span className="life-gap num">{daysShort(gap)}</span>}
              {s.flag && (
                <span className={`life-flag ${s.atNode ? 'at-node' : ''}`}>
                  <TriangleAlert size={11} strokeWidth={2.4} />
                  {s.flagText}
                </span>
              )}
              <i className="life-dot" />
              <time>{s.at}</time>
              <b>{s.label}</b>
            </li>
          );
        })}
      </ol>
      <div className="norms" style={{ ['--norm-n' as string]: norms.length }}>
        {norms.map((n, i) => {
          const max = Math.max(n.here, n.norm) * 1.12;
          const worse = n.highIsWorse ? n.here > n.norm : n.here < n.norm;
          return (
            <div key={n.label} className="norm" data-ev={evNorm && i === 0 ? evNorm : undefined}>
              <div className="stat-label">{n.label}</div>
              <div className="norm-row">
                <b className={`num ${worse ? 'bad' : ''}`}>
                  {n.here}
                  <small>{unitFor(n.unit, n.here)}</small>
                </b>
                <span>
                  {n.against ?? tr('comparable tenders')}{' '}
                  <b className="num">
                    {n.norm}
                    {unitFor(n.unit, n.norm)}
                  </b>
                </span>
              </div>
              <div
                className="norm-bar"
                {...markProps<HTMLDivElement>(tip, () => (
                  <>
                    <b>{n.label}</b>
                    <TipRow color={worse ? 'var(--sev-critical)' : 'var(--gold-hi)'} label={tr('This tender')} value={<bdi className="num">{n.here}{unitFor(n.unit, n.here)}</bdi>} />
                    <TipRow color="var(--text-2)" label={n.against ?? tr('comparable tenders')} value={<bdi className="num">{n.norm}{unitFor(n.unit, n.norm)}</bdi>} />
                    <TipRow label={tr('Difference')} value={<bdi className="num">{n.here >= n.norm ? '+' : '−'}{fmtPct(Math.abs(n.here / n.norm - 1))}</bdi>} />
                  </>
                ), { role: 'img', label: n.label })}
              >
                <i style={{ width: `${(n.here / max) * 100}%` }} />
                <u style={{ insetInlineStart: `${(n.norm / max) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      {extra}
      {tip.el}
    </section>
  );
}

