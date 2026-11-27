'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Database,
  LoaderCircle,
  Plus,
  RotateCcw,
  ScanSearch,
  ScrollText,
  Sparkles,
  Target,
  UserRound,
  Workflow,
  XCircle,
} from 'lucide-react';
import { Discovery } from '@/components/Discovery';
import { PipelineDiagram } from '@/components/PipelineDiagram';
import { ActionChip, Card, CardHead, Chip, Empty, InfoTag, Meter, Notice, SeverityBadge, SkeletonRows, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { useRunActions } from '@/lib/actions';
import { clock, cx, dateTime, num, shortHash } from '@/lib/format';
import { ACTIONS, ACTION_HINT, ACTION_LABEL, STAGE_ROUTE, STATE_LABEL, isActive, reached, stateTone } from '@/lib/meta';
import type { RunEvent } from '@/lib/types';

type Tab = 'overview' | 'discovery' | 'recommendations';

function EventCounts({ e }: { e: RunEvent }) {
  const entries = Object.entries(e.counts ?? {}).slice(0, 3);
  if (!entries.length) return null;
  return (
    <span className="ev-counts">
      {entries.map(([k, v]) => (
        <span key={k} className="tnum">
          {k.replace(/_/g, ' ')} {num(v)}
        </span>
      ))}
    </span>
  );
}

export default function PipelinePage() {
  const router = useRouter();
  const params = useSearchParams();
  const { run, runLoading, events, stream, backend } = useApp();
  const actions = useRunActions();
  const tab = (['overview', 'discovery', 'recommendations'].includes(params.get('tab') ?? '') ? params.get('tab') : 'overview') as Tab;
  const setTab = (t: Tab) => router.replace(`/pipeline?tab=${t}`, { scroll: false });

  const proposed = reached(run?.state, 'POLICY_PROPOSED');
  const { data: policy } = useAsync(() => api.policy(run!.id), [run?.id, run?.policy_version, run?.state], !!run && proposed);
  const feed = useMemo(() => events.slice(-60).reverse(), [events]);

  if (!run) {
    return (
      <>
        <div className="page-head">
          <div>
            <h1 className="page-title">Data Protection Pipeline</h1>
            <p className="page-desc">From sensitive data discovery to protected analytics.</p>
          </div>
        </div>
        {runLoading && backend !== 'down' ? (
          <Card className="card-pad">
            <SkeletonRows rows={5} />
          </Card>
        ) : (
          <>
            <Card className="cta-banner">
              <div className="art" aria-hidden />
              <h2>Let&apos;s protect your data</h2>
              <p>Choose a source and a business objective, then start the scan to begin discovery and classification.</p>
              <div className="row" style={{ marginTop: 18 }}>
                <Link href="/sources" className="btn btn-primary btn-lg">
                  Choose a source <ArrowRight size={17} />
                </Link>
                <button className="btn btn-ghost btn-lg" onClick={() => actions.startDemo()} disabled={actions.busy === 'demo' || backend !== 'up'}>
                  {actions.busy === 'demo' && <LoaderCircle size={16} className="spin" />}
                  Use the seeded database
                </button>
              </div>
            </Card>
            <Card>
              <div className="inset" style={{ margin: 18 }}>
                <PipelineDiagram size="lg" />
              </div>
            </Card>
          </>
        )}
      </>
    );
  }

  const active = isActive(run.state);
  const cta = run.waiting_on.cta;
  const actor = run.waiting_on.actor;
  const scanCov = run.stats.records_total ? run.stats.records_scanned / run.stats.records_total : 0;
  const tr = run.stats.transform;
  const sensitiveRules = policy?.rules.filter((r) => r.info_type !== 'NON_SENSITIVE' && r.info_type !== 'FREE_TEXT') ?? [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Data Protection Pipeline</h1>
          <p className="page-desc">From sensitive data discovery to protected analytics.</p>
        </div>
        <div className="actions">
          <Chip tone="ok" title="The on-premises boundary is represented logically in this cloud demo">
            <i className="pulse" style={{ animation: 'none' }} /> On-Premises (Simulated)
          </Chip>
          <Chip title={`Run ${run.id}`}>
            <span className="mono">{run.short_id}</span>
          </Chip>
          <Chip tone={stateTone(run.state)} pulse={active}>
            {STATE_LABEL[run.state]}
          </Chip>
          <Link href="/sources" className="btn btn-ghost btn-sm">
            <Plus size={14} /> New run
          </Link>
        </div>
      </div>

      {/* ───── diagram + what is waiting on whom ───── */}
      <Card>
        <PipelineDiagram
          stages={run.stages}
          size="lg"
          onSelect={(s) => {
            if (s.key === 'scan') setTab('discovery');
            else if (s.key === 'recommend') setTab('recommendations');
            else router.push(STAGE_ROUTE[s.key]);
          }}
          selected={tab === 'discovery' ? 'scan' : tab === 'recommendations' ? 'recommend' : null}
        />
        <div className={cx('waiting', `on-${actor}`, (run.state === 'FAILED' || run.state === 'VALIDATION_FAILED') && 'bad')}>
          <span className="who">
            {run.state === 'FAILED' || run.state === 'VALIDATION_FAILED' ? (
              <XCircle size={18} />
            ) : run.state === 'CANCELLED' ? (
              <Ban size={18} />
            ) : actor === 'system' ? (
              <LoaderCircle size={18} className={active ? 'spin' : undefined} />
            ) : actor === 'analyst' ? (
              <UserRound size={18} />
            ) : (
              <CheckCircle2 size={18} />
            )}
          </span>
          <div className="grow">
            <div className="lbl">
              {actor === 'analyst' ? 'Waiting on the privacy analyst' : actor === 'system' ? 'Engine working' : run.state === 'PUBLISHED' ? 'Pipeline complete' : 'Status'}
            </div>
            <div className="msg">{run.waiting_on.message}</div>
          </div>
          {active && run.state !== 'PUBLISHING' && (
            <button className="btn btn-danger-ghost" onClick={() => actions.cancel()} disabled={actions.busy === 'cancel'}>
              <Ban size={15} /> Cancel
            </button>
          )}
          {cta && cta.action !== 'none' && (
            <button className="btn btn-primary" onClick={() => actions.runCta(cta.action)} disabled={!!actions.busy}>
              {actions.busy ? <LoaderCircle size={15} className="spin" /> : cta.action === 'retry' ? <RotateCcw size={15} /> : null}
              {cta.label}
              {cta.action !== 'retry' && <ArrowRight size={15} />}
            </button>
          )}
        </div>
      </Card>

      {/* ───── source & objective ───── */}
      <div className="grid-2">
        <Card>
          <div className="mini">
            <span className="mini-ico">
              <Database size={20} strokeWidth={1.7} />
            </span>
            <div className="grow">
              <div className="mini-k">Data Source</div>
              <div className="mini-v">{run.source.name}</div>
              <div className="mini-d tnum">
                {run.tables.length} {run.source.kind === 'upload' ? 'sheets' : 'tables'} • {num(run.stats.records_total)} records • snapshot{' '}
                <span className="mono">{shortHash(run.snapshot_hash, 10)}</span>
              </div>
            </div>
            <Chip tone="ok">
              <i className="pulse" style={{ animation: 'none' }} /> Connected
            </Chip>
          </div>
        </Card>
        <Card>
          <div className="mini">
            <span className="mini-ico ai">
              <Target size={20} strokeWidth={1.7} />
            </span>
            <div className="grow">
              <div className="mini-k">Business Objective</div>
              <div className="mini-v">{run.objective.label}</div>
              <div className="mini-d">
                {run.objective.custom_text ?? `Destination ${run.destination.label} · `}
                {!run.objective.custom_text && <span className="mono">{run.destination.dataset}</span>}
                {run.options.allow_email_recovery ? ' · e-mail recovery scenario authorised' : ''}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'overview', label: 'Overview', icon: Workflow },
          { id: 'discovery', label: 'Discovery', icon: ScanSearch, count: run.stats.findings_total || null },
          { id: 'recommendations', label: 'Recommendations', icon: Sparkles, count: policy ? sensitiveRules.length : null },
        ]}
      />

      {/* ───── overview ───── */}
      {tab === 'overview' && (
        <>
          {run.state === 'SOURCE_READY' && (
            <Card className="cta-banner">
              <div className="art" aria-hidden />
              <h2>Let&apos;s protect your data</h2>
              <p>Click “Start Scan” to begin the discovery and classification process on the fixed source snapshot.</p>
              <div className="row" style={{ marginTop: 18 }}>
                <button className="btn btn-primary btn-lg" onClick={() => actions.runCta('scan')} disabled={!!actions.busy}>
                  {actions.busy === 'scan' && <LoaderCircle size={16} className="spin" />}
                  Start Scan <ArrowRight size={17} />
                </button>
              </div>
            </Card>
          )}
          {run.error && (run.state === 'FAILED' || run.state === 'VALIDATION_FAILED') && (
            <Notice tone="bad">
              <b>{run.error.code.replace(/_/g, ' ')}.</b> {run.error.message}
            </Notice>
          )}

          <div className="grid-2">
            <Card>
              <CardHead icon={Workflow} iconTone="plain" title="Stage progress" sub="Counts come from persisted engine state and survive a reload." />
              <div className="card-body col" style={{ gap: 16 }}>
                <div>
                  <div className="row between" style={{ marginBottom: 7, fontSize: 12.5 }}>
                    <span>Scan &amp; classify</span>
                    <span className="tnum muted">
                      {num(run.stats.records_scanned)} / {num(run.stats.records_total)} records
                    </span>
                  </div>
                  <Meter value={scanCov} tone={scanCov >= 1 ? 'ok' : 'info'} live={run.state === 'SCANNING'} label="Scan progress" />
                </div>
                <div>
                  <div className="row between" style={{ marginBottom: 7, fontSize: 12.5 }}>
                    <span>Transform to staging</span>
                    <span className="tnum muted">{tr ? `${num(tr.rows_processed)} / ${num(tr.rows_total)} rows` : 'Not started'}</span>
                  </div>
                  <Meter
                    value={tr && tr.rows_total ? tr.rows_processed / tr.rows_total : 0}
                    tone={tr && tr.rows_processed >= tr.rows_total && tr.rows_total > 0 ? 'ok' : 'info'}
                    live={run.state === 'TRANSFORMING'}
                    label="Transform progress"
                  />
                </div>
                <div>
                  <div className="row between" style={{ marginBottom: 7, fontSize: 12.5 }}>
                    <span>Validation gate</span>
                    <span className="tnum muted">
                      {run.stats.validation.total ? `${run.stats.validation.passed} / ${run.stats.validation.total} checks passed` : 'Not run'}
                    </span>
                  </div>
                  <Meter
                    value={run.stats.validation.total ? run.stats.validation.passed / run.stats.validation.total : 0}
                    tone={run.stats.validation.status === 'passed' ? 'ok' : undefined}
                    label="Validation checks passed"
                  />
                </div>
                <hr className="hr" />
                <div className="tbl-progress flat">
                  {run.tables.map((t) => (
                    <div key={t.name} className="tp-row">
                      <span className="mono ellipsis">{t.name}</span>
                      <Meter
                        thin
                        value={t.row_count ? (tr ? t.transformed_rows : t.scanned_rows) / t.row_count : 0}
                        tone={(tr ? t.transform_status : t.scan_status) === 'done' ? 'ok' : 'info'}
                        live={(tr ? t.transform_status : t.scan_status) === 'running'}
                        label={`${t.name} progress`}
                      />
                      <span className="tnum muted">{num(t.row_count)}</span>
                      <span className="tnum">{num(t.findings)} found</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card>
              <CardHead
                icon={ScrollText}
                iconTone="plain"
                title="Live activity"
                sub="Real execution events from the engine."
                right={
                  <Chip tone={stream === 'live' ? 'ok' : stream === 'idle' ? 'muted' : 'warn'} pulse={stream === 'live' && active}>
                    {stream === 'live' ? 'Stream connected' : stream === 'polling' ? 'Polling' : stream === 'reconnecting' ? 'Reconnecting' : 'Idle'}
                  </Chip>
                }
              />
              <div className="card-body">
                {feed.length === 0 ? (
                  <p className="muted" style={{ fontSize: 13 }}>
                    No events yet. Created {dateTime(run.created_at)} by {run.actor}.
                  </p>
                ) : (
                  <ol className="feed tall">
                    {feed.map((e) => (
                      <li key={e.seq} className={`lv-${e.level}`}>
                        <time className="mono">{clock(e.ts)}</time>
                        <i aria-hidden />
                        <span>
                          {e.message}
                          <EventCounts e={e} />
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </Card>
          </div>
        </>
      )}

      {tab === 'discovery' && <Discovery run={run} onStartScan={() => actions.runCta('scan')} busy={!!actions.busy} />}

      {/* ───── recommendations ───── */}
      {tab === 'recommendations' &&
        (!proposed ? (
          <Card>
            <Empty
              icon={Sparkles}
              title="No protection plan yet"
              action={
                <button className="btn btn-primary" disabled={run.state !== 'SCANNED' || !!actions.busy} onClick={() => actions.runCta('recommend')}>
                  {actions.busy === 'recommend' && <LoaderCircle size={15} className="spin" />}
                  Generate recommendations
                </button>
              }
            >
              {run.state === 'SCANNED'
                ? 'The scan is complete. Generate a protection plan for the selected business objective — it will wait for analyst approval.'
                : 'Recommendations are proposed from real findings once the scan has completed.'}
            </Empty>
          </Card>
        ) : !policy ? (
          <Card className="card-pad">
            <SkeletonRows rows={6} />
          </Card>
        ) : (
          <>
            <div className="grid-4">
              {ACTIONS.map((a) => (
                <Card key={a} className="act-tile">
                  <ActionChip action={a} />
                  <div className="n tnum">{num(policy.summary.actions[a] ?? 0)}</div>
                  <div className="s">
                    rule{(policy.summary.actions[a] ?? 0) === 1 ? '' : 's'} · {num(policy.summary.findings_by_action[a] ?? 0)} values
                  </div>
                  <div className="h">{ACTION_HINT[a]}</div>
                </Card>
              ))}
            </div>
            <Notice tone="ai">
              <b>{policy.provider.label}.</b> {policy.rationale}
            </Notice>
            <Card solid>
              <CardHead
                icon={Sparkles}
                iconTone="ai"
                title={`Proposed plan · version ${policy.version}`}
                sub="Recommendations only — the deterministic policy gate and a human approval decide what is applied."
                right={
                  <Link href="/review" className="btn btn-primary btn-sm">
                    Open Policy Review <ArrowRight size={14} />
                  </Link>
                }
              />
              <div className="card-body">
                <div className="table-wrap">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Field</th>
                        <th>InfoType</th>
                        <th>Severity</th>
                        <th>Recommended</th>
                        <th>Why</th>
                        <th className="num">Values</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sensitiveRules.slice(0, 14).map((r) => (
                        <tr key={r.id}>
                          <td className="mono strong" style={{ fontSize: 12 }}>
                            {r.table}.{r.column}
                          </td>
                          <td>
                            <InfoTag type={r.info_type} />
                          </td>
                          <td>
                            <SeverityBadge severity={r.severity} />
                          </td>
                          <td>
                            <ActionChip action={r.recommended_action} title={ACTION_LABEL[r.recommended_action]} />
                          </td>
                          <td>
                            <div className="cell-wrap" style={{ fontSize: 12.5 }}>
                              {r.explanation}
                            </div>
                          </td>
                          <td className="num">{num(r.findings)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {sensitiveRules.length > 14 && (
                  <p className="hint" style={{ marginTop: 10 }}>
                    +{sensitiveRules.length - 14} more rules in Policy Review.
                  </p>
                )}
              </div>
            </Card>
          </>
        ))}
    </>
  );
}
