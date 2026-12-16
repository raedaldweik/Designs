'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowRight, Braces, ChartNoAxesCombined, Check, Lock, MessageCircle } from 'lucide-react';
import { Empty, Modal } from '@/components/ui';
import { Chart, chartOf, fmtValue } from '@/components/charts';
import { ReidAction } from '@/components/answer-blocks';
import { Code, CopyButton } from '@/components/graph-canvas';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, num, pct } from '@/lib/format';
import type { ChurnDriver, ChurnGroup, ChurnSummary, Insights, Segment } from '@/lib/types';

/* Insights: what the protected copy is for. A churn model and a segmentation, trained on the protected
   tables and on nothing else. Every figure on this screen comes from that training run. */

const qar = (v: number | null | undefined) => fmtValue(v ?? null, 'qar');

type Row = Record<string, string | number | null>;
const rows = <T extends object>(list: T[]): Row[] => list as unknown as Row[];

/* ───────────────────────────── one driver, looked at closely ───────────────────────────── */

function DriverDetail({ d, base }: { d: ChurnDriver; base: number }) {
  const known = d.bins.filter((b) => b.churn_rate !== null);
  const hi = known.reduce((a, b) => ((b.churn_rate ?? 0) > (a.churn_rate ?? 0) ? b : a), known[0]);
  const lo = known.reduce((a, b) => ((b.churn_rate ?? 0) < (a.churn_rate ?? 0) ? b : a), known[0]);
  const spec = chartOf(d.kind === 'cat' ? 'hbar' : 'bar', `Churn rate by ${d.label.toLowerCase()}`, rows(d.bins), { key: 'churn_rate', label: 'Churn rate', format: 'pct' }, {
    subtitle: `${d.source} · ${d.how}`,
    reference: { value: base, label: `Everyone ${pct(base)}` },
  });
  return (
    <>
      <Chart spec={spec} flat height={206} />
      {hi && lo && hi !== lo && (
        <p className="ins-read">
          <b>{hi.label}</b> churns at <b className="tnum">{pct(hi.churn_rate)}</b>, <b>{lo.label}</b> at <b className="tnum">{pct(lo.churn_rate)}</b>
          {d.spread ? (
            <>
              : <span className="tnum">{d.spread.toFixed(1)}×</span> apart
            </>
          ) : null}
          . A pattern in this data, not proof of cause.
        </p>
      )}
    </>
  );
}

/* ───────────────────────────── a segment ───────────────────────────── */

function SegmentTile({ s, base, top }: { s: Segment; base: number; top: number }) {
  return (
    <article className="ins-seg">
      <header>
        <h4>{s.name}</h4>
        <span className="tnum">
          {num(s.customers)} · {pct(s.share, 0)}
        </span>
      </header>
      <div className="ins-seg-m">
        <div>
          <span>Churn rate</span>
          <b className="tnum">{pct(s.churn_rate)}</b>
          <i className="bar" title={`Everyone ${pct(base)}`}>
            <i style={{ width: `${Math.min(((s.churn_rate ?? 0) / top) * 100, 100)}%` }} />
            <em style={{ left: `${Math.min((base / top) * 100, 100)}%` }} />
          </i>
        </div>
        <div>
          <span>Average spend</span>
          <b className="tnum">{qar(s.avg_spend)}</b>
        </div>
        <div>
          <span>Expected loss</span>
          <b className="tnum">{qar(s.expected_loss)}</b>
        </div>
      </div>
      <ul>
        {s.traits.map((t) => (
          <li key={t.feature}>
            {t.label} <b className="tnum">{t.value}</b> <span>typical {t.typical}</span>
          </li>
        ))}
      </ul>
      {s.play && <p>{s.play}</p>}
    </article>
  );
}

/* ───────────────────────────── the page ───────────────────────────── */

const BY: { id: 'by_plan' | 'by_region' | 'by_tenure'; label: string; word: string }[] = [
  { id: 'by_plan', label: 'Plan', word: 'plan' },
  { id: 'by_region', label: 'Region', word: 'region' },
  { id: 'by_tenure', label: 'Tenure', word: 'tenure' },
];

function Dashboard({ data }: { data: Insights }) {
  const c: ChurnSummary = data.churn;
  const k = c.kpis;
  const [picked, setPicked] = useState<string>(c.drivers[0]?.label ?? '');
  const [by, setBy] = useState<(typeof BY)[number]['id']>('by_plan');
  const [sql, setSql] = useState(false);

  const drivers = useMemo(() => c.drivers.filter((d) => (d.importance ?? 0) > 0).slice(0, 8), [c.drivers]);
  const driver = drivers.find((d) => d.label === picked) ?? drivers[0];
  const high = c.bands.find((b) => b.id === 'high');
  const segments = data.segments.available ? [...data.segments.segments].sort((a, b) => (b.expected_loss ?? 0) - (a.expected_loss ?? 0)) : [];
  const topRate = Math.max(...segments.map((s) => s.churn_rate ?? 0), c.model.base_rate) * 1.08;
  const group = BY.find((b) => b.id === by)!;
  const protectedCols = Object.entries(data.copy.methods).reduce((n, [m, v]) => (m === 'retain' ? n : n + v), 0);

  const driversSpec = chartOf('hbar', 'What the model leans on', rows(drivers), { key: 'importance', label: "Share of the model's signal", format: 'pct' }, {
    subtitle: 'Choose one to see how churn moves with it',
  });
  const riskSpec = chartOf('bar', 'Active subscribers by predicted risk', rows(c.risk_histogram), { key: 'customers', label: 'Subscribers', format: 'int' }, {
    subtitle: `${num(k.active)} still active, each scored by the model`,
  });
  const gainsSpec = chartOf(
    'bar',
    'Churn rate by tenth of predicted risk',
    rows(c.gains.map((g) => ({ ...g, label: String(g.decile) }))),
    { key: 'churn_rate', label: 'Churn rate', format: 'pct' },
    { subtitle: '1 is the tenth the model scored highest', reference: { value: c.model.base_rate, label: `Everyone ${pct(c.model.base_rate)}` } },
  );
  const bySpec = chartOf('hbar', `Churn rate by ${group.word}`, rows(c[by] as ChurnGroup[]), { key: 'churn_rate', label: 'Churn rate', format: 'pct' }, {
    subtitle: `${num(c.customers)} subscribers`,
    reference: { value: c.model.base_rate, label: `Everyone ${pct(c.model.base_rate)}` },
  });

  const lossSpec = chartOf(
    'hbar',
    `Expected monthly loss by ${group.word}`,
    rows([...(c[by] as ChurnGroup[])].sort((a, b) => (b.expected_loss ?? 0) - (a.expected_loss ?? 0))),
    { key: 'expected_loss', label: 'Expected monthly loss', format: 'qar' },
    { subtitle: 'Spend of the active subscribers, weighted by their risk' },
  );

  return (
    <div className="ins">
      <header className="ins-head">
        <div>
          <h1>Customer churn</h1>
          <p>
            <Lock size={13} strokeWidth={2.2} />
            Trained on the protected copy: {num(data.copy.tables.length)} tables joined on the hashed subscriber key, {num(protectedCols)} of {num(data.copy.columns)} columns
            protected, no identifier readable.
          </p>
        </div>
        <div className="ins-tools">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSql(true)}>
            <Braces size={14} /> BigQuery ML
          </button>
          <Link className="btn btn-ghost btn-sm" href="/ask">
            <MessageCircle size={14} /> Ask about this
          </Link>
        </div>
      </header>

      <section className="ins-kpis" aria-label="Headline figures">
        <div>
          <span>Subscribers</span>
          <b className="tnum">{num(k.customers)}</b>
          <em>{num(k.active)} still active</em>
        </div>
        <div>
          <span>Churn rate</span>
          <b className="tnum">{pct(k.churn_rate)}</b>
          <em>{num(k.churned)} have left</em>
        </div>
        <div>
          <span>At high risk now</span>
          <b className="tnum">{num(k.high_risk)}</b>
          <em>
            {pct(c.thresholds.high, 0)} or more · {num(k.medium_risk)} at medium
          </em>
        </div>
        <div>
          <span>Monthly spend</span>
          <b className="tnum">{qar(k.monthly_revenue)}</b>
          <em>active subscribers</em>
        </div>
        <div>
          <span>Expected monthly loss</span>
          <b className="tnum">{qar(k.monthly_revenue_at_risk)}</b>
          <em>{k.monthly_revenue && k.monthly_revenue_at_risk ? `${pct(k.monthly_revenue_at_risk / k.monthly_revenue)} of spend · ` : ''}spend × risk</em>
        </div>
      </section>

      <div className="ins-two">
        <section className="card ins-card">
          <Chart spec={driversSpec} flat onPick={(d) => setPicked(String(d.label))} picked={driver?.label ?? null} />
          <p className="ins-foot">Permutation importance on a held-out 30% of subscribers. It says what helps the model rank people, not what causes them to leave.</p>
        </section>
        <section className="card ins-card">{driver && <DriverDetail key={driver.feature} d={driver} base={c.model.base_rate} />}</section>
      </div>

      <div className="ins-two">
        <section className="card ins-card">
          <Chart spec={riskSpec} flat height={262} />
          <ul className="ins-bands">
            {c.bands.map((b) => (
              <li key={b.id} className={b.id}>
                <span>{b.label}</span>
                <b className="tnum">{num(b.customers)}</b>
                <em className="tnum">{qar(b.expected_loss)} expected loss</em>
              </li>
            ))}
          </ul>
        </section>
        <section className="card ins-card">
          <header className="ins-model">
            <div>
              <h3>{c.model.name}</h3>
              <p>{c.model.validation}.</p>
            </div>
            <dl>
              <div>
                <dt>AUC</dt>
                <dd className="tnum">{c.model.auc.toFixed(3)}</dd>
              </div>
              <div>
                <dt>Lift, top tenth</dt>
                <dd className="tnum">{c.model.lift_top_decile.toFixed(1)}×</dd>
              </div>
              <div>
                <dt>Found in top fifth</dt>
                <dd className="tnum">{pct(c.model.captured_top_2_deciles, 0)}</dd>
              </div>
            </dl>
          </header>
          <Chart spec={gainsSpec} flat height={150} />
          <table className="ins-cand">
            <thead>
              <tr>
                <th>Candidate</th>
                <th className="num">AUC</th>
                <th className="num">Avg. precision</th>
                <th className="num">Brier</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {c.model.candidates.map((m) => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td className="num tnum">{m.auc.toFixed(3)}</td>
                  <td className="num tnum">{m.average_precision.toFixed(3)}</td>
                  <td className="num tnum">{m.brier.toFixed(3)}</td>
                  <td>
                    {m.chosen && (
                      <span className="ask-chosen">
                        <Check size={12} strokeWidth={2.6} /> Chosen
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {segments.length > 0 && (
        <section className="card ins-card">
          <header className="ins-h">
            <div>
              <h3>Segments</h3>
              <p>
                {num(data.segments.k)} groups found by k-means on behaviour, largest expected loss first. {data.segments.play_note}
              </p>
            </div>
          </header>
          <div className="ins-segs">
            {segments.map((s) => (
              <SegmentTile key={s.id} s={s} base={c.model.base_rate} top={topRate} />
            ))}
          </div>
        </section>
      )}

      <div className="ins-two wide-left">
        <section className="card ins-card">
          <header className="ins-h">
            <div>
              <h3>Most likely to leave next</h3>
              <p>Each row is a token, not a person. What stands out compares the subscriber with the typical one.</p>
            </div>
          </header>
          <div className="ask-tbl flat">
            <div className="ask-tbl-x">
              <table>
                <thead>
                  <tr>
                    <th>Subscriber token</th>
                    <th>Risk</th>
                    <th>Plan</th>
                    <th>Region</th>
                    <th className="num">Spend</th>
                    <th>What stands out</th>
                  </tr>
                </thead>
                <tbody>
                  {data.top_at_risk.slice(0, 8).map((r) => (
                    <tr key={r.token}>
                      <td className="k">
                        <code className="tok">{r.short}</code>
                      </td>
                      <td>
                        <span className="ask-risk">
                          <i>
                            <b style={{ width: `${Math.round(r.risk * 100)}%` }} />
                          </i>
                          <span className="tnum">{Math.round(r.risk * 100)}%</span>
                        </span>
                      </td>
                      <td>{r.plan ?? '—'}</td>
                      <td>{r.region ?? '—'}</td>
                      <td className="num tnum">{qar(r.spend)}</td>
                      <td className="wrap">
                        <span className="ask-list" title={r.reasons.join('\n')}>
                          {r.reasons.slice(0, 2).map((t) => (
                            <span key={t}>{t}</span>
                          ))}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {high && high.customers > 0 && (
            <ReidAction
              id={`insights:${data.fingerprint}`}
              count={high.customers}
              cohort={{ min_risk: c.thresholds.high }}
              title={`Send the ${num(high.customers)} high-risk tokens on-prem`}
              text="To call these subscribers someone has to know who they are. The list leaves here as tokens; the Privacy Office approves or refuses it, and names are resolved on-prem, from the source."
            />
          )}
        </section>
        <section className="card ins-card">
          <div className="ins-tabs" role="tablist" aria-label="Break churn down by">
            {BY.map((b) => (
              <button key={b.id} type="button" role="tab" aria-selected={by === b.id} className={cx(by === b.id && 'on')} onClick={() => setBy(b.id)}>
                {b.label}
              </button>
            ))}
          </div>
          <Chart key={by} spec={bySpec} flat />
          <Chart key={`${by}-loss`} spec={lossSpec} flat />
        </section>
      </div>

      <section className="card ins-card">
        <header className="ins-h">
          <div>
            <h3>What the model was given</h3>
            <p>
              {num(c.model.features.length)} features and none of them is an identifier. The hashed key is what lets {num(data.copy.tables.length)} tables become one row per
              subscriber.
            </p>
          </div>
        </header>
        <ul className="ins-feats">
          {c.model.features.map((f) => (
            <li key={f.feature}>
              <b>{f.label}</b>
              <code>{f.source}</code>
              <span>{f.how}</span>
            </li>
          ))}
        </ul>
        {c.features_missing.length > 0 && (
          <div className="ins-missing">
            <h4>Left out by the protection plan</h4>
            <ul>
              {c.features_missing.map((f) => (
                <li key={f.feature}>
                  <b>{f.label}</b> <code>{f.column}</code> <span>{f.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {sql && (
        <Modal
          wide
          title="The same models on BigQuery ML"
          sub={c.bqml.note}
          icon={
            <span className="pane-ico">
              <Braces size={18} />
            </span>
          }
          onClose={() => setSql(false)}
        >
          <div className="gx-ddl">
            <div className="gx-code open">
              <div className="gx-code-h">
                <span>
                  <Braces size={13} /> Features and churn model
                </span>
                <CopyButton text={c.bqml.sql} />
              </div>
              <Code text={c.bqml.sql} />
            </div>
            {data.segments.available && (
              <div className="gx-code open">
                <div className="gx-code-h">
                  <span>
                    <Braces size={13} /> Segments
                  </span>
                  <CopyButton text={data.segments.bqml.sql} />
                </div>
                <Code text={data.segments.bqml.sql} />
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function InsightsPage() {
  const { backend, run } = useApp();
  const { data } = useAsync(() => api.insights(), [run?.id, run?.state], backend === 'up');

  if (!data) {
    return (
      <section className="card gx-none">
        <div className="ins-wait">
          <div className="orb busy">
            <div className="orb-art" aria-hidden />
          </div>
          <h4>Training on the protected copy</h4>
          <p>Two candidate models, five-fold cross-validation, then the segments. A few seconds the first time.</p>
        </div>
      </section>
    );
  }

  if (!data.available || !data.churn?.available) {
    return (
      <section className="card gx-none">
        <Empty
          icon={ChartNoAxesCombined}
          title="No insights yet"
          action={
            <Link className="btn btn-primary" href="/workspace">
              Protect the customer database <ArrowRight size={15} />
            </Link>
          }
        >
          {data.reason ?? 'There is no protected copy yet.'} The models are trained on a protected copy, never on the source.
        </Empty>
      </section>
    );
  }

  return <Dashboard key={data.fingerprint} data={data} />;
}
