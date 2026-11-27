'use client';

import Link from 'next/link';
import { ArrowRight, ChartNoAxesCombined, Check, Fingerprint, Info, Link2, Lock, ShieldCheck } from 'lucide-react';
import { Columns, PairBars, RankBars } from '@/components/charts';
import { Card, CardHead, Chip, Empty, Notice, SkeletonRows } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { num, pct } from '@/lib/format';

const QAR = (n: number) => `QAR ${n.toFixed(0)}`;

export default function AnalyticsPage() {
  const { run, backend } = useApp();
  // prefer the current run when it is a published seeded run; otherwise let the engine pick the latest one
  const runId = run && run.state === 'PUBLISHED' && run.source.kind === 'sqlite_seeded' ? run.id : null;
  const { data, loading } = useAsync(() => api.churn(runId), [runId, run?.state], backend === 'up');

  return (
    <>
      <div className="page-head">
        <div>
          <div className="overline">Business payoff</div>
          <h1 className="page-title">Protected Analytics — Customer Churn</h1>
          <p className="page-desc">Turn protected data into insight. Every number below is computed from the approved destination tables only.</p>
        </div>
        <div className="actions">
          {data?.available && (
            <Chip tone="ok" icon={ShieldCheck}>
              Using protected dataset · <span className="mono">{data.dataset}</span>
            </Chip>
          )}
        </div>
      </div>

      {loading && !data ? (
        <Card className="card-pad">
          <SkeletonRows rows={8} />
        </Card>
      ) : !data || !data.available || !data.kpis ? (
        <Card>
          <Empty
            icon={Lock}
            title="No protected dataset to analyse yet"
            action={
              <Link href={run ? '/pipeline' : '/sources'} className="btn btn-primary">
                {run ? 'Continue the pipeline' : 'Start with the seeded database'} <ArrowRight size={15} />
              </Link>
            }
          >
            {data?.reason ??
              'Analytics read only from published, protected tables. Publish a run on the seeded customer database with the subscriber key hashed to unlock this view.'}
          </Empty>
        </Card>
      ) : (
        <>
          <div className="kpi-row">
            <Card className="kpi">
              <span className="k">Customers analysed</span>
              <span className="v">{num(data.kpis.customers)}</span>
              <span className="d">pseudonymous profiles</span>
            </Card>
            <Card className="kpi hero-kpi">
              <span className="k">Churn rate</span>
              <span className="v">{pct(data.kpis.churn_rate)}</span>
              <span className="d">synthetic label</span>
            </Card>
            <Card className="kpi">
              <span className="k">Avg monthly spend · churned</span>
              <span className="v">{QAR(data.kpis.avg_spend_churned)}</span>
              <span className="d">vs {QAR(data.kpis.avg_spend_retained)} retained</span>
            </Card>
            <Card className="kpi">
              <span className="k">Rows joined on pseudonyms</span>
              <span className="v">{num(data.kpis.pseudonymous_join_matches)}</span>
              <span className="d">across {data.kpis.tables_joined} protected tables</span>
            </Card>
          </div>

          <div className="grid-2">
            <Card>
              <CardHead icon={ChartNoAxesCombined} iconTone="plain" title="Churn rate by plan" sub="Share of customers with the synthetic churn label" />
              <div className="card-body">
                <Columns rows={data.by_plan.map((r) => ({ key: r.label, label: r.label, value: r.churn_rate, sub: `${num(r.customers)} customers` }))} />
              </div>
            </Card>
            <Card>
              <CardHead icon={ChartNoAxesCombined} iconTone="plain" title="Churn rate by tenure" sub="Tenure bands from the retained tenure_months field" />
              <div className="card-body">
                <Columns
                  color="#338ced"
                  rows={data.by_tenure.map((r) => ({ key: r.label, label: r.label, value: r.churn_rate, sub: `${num(r.customers)} customers` }))}
                />
              </div>
            </Card>
          </div>

          <div className="analytics-mid">
            <Card>
              <CardHead
                title="What goes with churn"
                sub="Descriptive comparison of two customer groups — not model feature importance"
                right={<Chip tone="muted">Descriptive</Chip>}
              />
              <div className="card-body">
                <PairBars
                  aLabel="Higher-risk group"
                  bLabel="Comparison group"
                  rows={data.drivers.map((d) => ({ key: d.label, label: d.label, a: d.churn_rate_high, b: d.churn_rate_low, note: d.description }))}
                />
                <div className="lift-list">
                  {data.drivers.map((d) => (
                    <div key={d.label} className="lift">
                      <b>{d.label}</b>
                      <span>{d.description}</span>
                      <Chip tone={d.lift >= 1.5 ? 'warn' : 'muted'}>{d.lift.toFixed(2)}× churn rate</Chip>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <div className="col" style={{ gap: 'var(--gap)' }}>
              <Card>
                <CardHead title="Churn rate by region" sub="Coarse region retained with analyst approval" />
                <div className="card-body">
                  <RankBars
                    color="#00a888"
                    format={(n) => pct(n)}
                    rows={[...data.by_region].sort((a, b) => b.churn_rate - a.churn_rate).map((r) => ({ key: r.label, label: r.label, value: r.churn_rate, note: `${num(r.customers)} customers` }))}
                  />
                </div>
              </Card>
              <Card className="pseudo">
                <CardHead icon={Fingerprint} title="One pseudonym, every table" sub="The same keyed hash links a customer across the protected tables" />
                <div className="card-body">
                  {data.pseudonym_example.length === 0 ? (
                    <p className="hint">No example available.</p>
                  ) : (
                    <>
                      <div className="pseudo-key mono">
                        <Link2 size={14} /> {data.pseudonym_example[0].pseudonym_short}
                      </div>
                      <ul className="pseudo-list">
                        {data.pseudonym_example.map((p) => (
                          <li key={p.table}>
                            <span className="mono">{p.table}</span>
                            <span className="tnum">
                              {num(p.rows)} row{p.rows === 1 ? '' : 's'}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p className="hint" style={{ marginTop: 10 }}>
                        No name, phone number or national ID was needed to make this join.
                      </p>
                    </>
                  )}
                </div>
              </Card>
            </div>
          </div>

          <Notice icon={Info}>
            <b>Method.</b> {data.method_note} Source tables: <span className="mono">{data.source_tables.join(', ')}</span>.
          </Notice>
        </>
      )}

      {/* ───── closing banner ───── */}
      <section className="card closing" aria-label="More possibilities. Less exposure.">
        <div className="art" aria-hidden />
        <h2>
          More possibilities.
          <br />
          <em className="grad-brand">Less exposure.</em>
        </h2>
        <p className="strap">AI. Analytics. Growth.</p>
        <p>With Data Shield the value of your data can be unlocked on protected datasets — while identities stay behind the boundary you control.</p>
        <ul>
          <li>
            <Check size={15} /> Protected identifiers
          </li>
          <li>
            <Check size={15} /> Preserved analytical fields
          </li>
          <li>
            <Check size={15} /> Human-approved policy
          </li>
        </ul>
      </section>
    </>
  );
}
