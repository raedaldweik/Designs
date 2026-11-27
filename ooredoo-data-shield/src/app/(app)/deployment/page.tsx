'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  LoaderCircle,
  Lock,
  Rocket,
  XCircle,
} from 'lucide-react';
import { ActionChip, Card, CardHead, Chip, Empty, Modal, Notice, Pager, SkeletonRows } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { useRunActions } from '@/lib/actions';
import { clock, cx, dateTime, duration, num } from '@/lib/format';
import { ACTIONS, STATE_LABEL, reached, stateTone } from '@/lib/meta';

const PAGE = 10;

export default function DeploymentPage() {
  const { run, health } = useApp();
  const actions = useRunActions();
  const [table, setTable] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState(false);
  const [ack, setAck] = useState(false);

  const staged = !!run && (reached(run.state, 'VALIDATING') || run.state === 'VALIDATION_FAILED');
  useEffect(() => setPage(1), [table]);

  const { data: dest } = useAsync(
    () => api.destination(run!.id, { table: table ?? undefined, page, page_size: PAGE }),
    [run?.id, run?.state, table, page],
    !!run && staged,
  );
  const { data: audit } = useAsync(() => api.runAudit(run!.id), [run?.id, run?.state, run?.policy_version], !!run);

  useEffect(() => {
    if (dest && !table && dest.tables.length) setTable(dest.tables[0].name);
  }, [dest, table]);

  const transformed = useMemo(() => {
    const c = run?.stats.transform?.action_counts;
    if (!c) return 0;
    return (c.REDACT ?? 0) + (c.HASH ?? 0) + (c.ENCRYPT ?? 0);
  }, [run]);

  const head = (
    <div className="page-head">
      <div>
        <h1 className="page-title">Deployment &amp; Audit</h1>
        <p className="page-desc">Validate the results, publish to the destination and review the audit trail.</p>
      </div>
      <div className="actions">
        {run && (
          <Chip tone={stateTone(run.state)} icon={run.state === 'PUBLISHED' ? Check : undefined}>
            {run.state === 'PUBLISHED' ? 'Deployment complete' : STATE_LABEL[run.state]}
          </Chip>
        )}
      </div>
    </div>
  );

  if (!run) {
    return (
      <>
        {head}
        <Card>
          <Empty icon={Cloud} title="No run selected" action={<Link href="/sources" className="btn btn-primary">Choose a source</Link>}>
            Deployment shows the staging-to-destination publish of a validated run.
          </Empty>
        </Card>
      </>
    );
  }

  const published = run.state === 'PUBLISHED';
  const ready = run.state === 'READY_TO_PUBLISH';
  const publishing = run.state === 'PUBLISHING';
  const v = run.stats.validation;

  return (
    <>
      {head}

      <div className="deploy-top">
        {/* ───── execution summary ───── */}
        <Card>
          <CardHead title="Execution Summary" sub={`Run ${run.short_id}`} />
          <div className="card-body">
            <ul className="exec">
              <li className={run.stats.transform ? 'ok' : undefined}>
                <CheckCircle2 size={17} />
                <span>Records processed</span>
                <b className="tnum">{run.stats.transform ? num(run.stats.transform.rows_processed) : '—'}</b>
              </li>
              <li className={transformed ? 'ok' : undefined}>
                <CheckCircle2 size={17} />
                <span>Sensitive values transformed</span>
                <b className="tnum">{transformed ? num(transformed) : '—'}</b>
              </li>
              <li className={v.status === 'passed' ? 'ok' : v.status === 'failed' ? 'bad' : undefined}>
                {v.status === 'failed' ? <XCircle size={17} /> : <CheckCircle2 size={17} />}
                <span>Validation checks passed</span>
                <b className="tnum">{v.total ? `${v.passed} / ${v.total}` : '—'}</b>
              </li>
              <li className={published ? 'ok' : undefined}>
                <CheckCircle2 size={17} />
                <span>Elapsed incl. human review</span>
                <b className="tnum">{run.duration_ms !== null ? duration(run.duration_ms) : '—'}</b>
              </li>
            </ul>
            <div className="row wrap" style={{ gap: 6, marginTop: 14 }}>
              {ACTIONS.filter((a) => (run.stats.transform?.action_counts[a] ?? 0) > 0).map((a) => (
                <span key={a} className="row" style={{ gap: 5 }}>
                  <ActionChip action={a} past />
                  <span className="tnum faint" style={{ fontSize: 12 }}>
                    {num(run.stats.transform?.action_counts[a])}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </Card>

        {/* ───── destination ───── */}
        <Card>
          <CardHead title="Destination" />
          <div className="dest-row" style={{ paddingTop: 10 }}>
            <span className="ico">{run.destination.type === 'file' ? <FileSpreadsheet size={18} /> : <Database size={18} />}</span>
            <div className="grow">
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>{run.destination.label}</div>
              <div className="muted mono" style={{ fontSize: 12, marginTop: 2 }}>
                {dest?.destination.location ?? run.destination.dataset}
              </div>
            </div>
            <Chip tone="ok">Active</Chip>
          </div>
          <div className="card-body" style={{ paddingTop: 12 }}>
            <div className="table-wrap">
              <table className="tbl dense">
                <thead>
                  <tr>
                    <th>Destination table</th>
                    <th className="num">Source</th>
                    <th className="num">Staged</th>
                    <th className="num">Published</th>
                  </tr>
                </thead>
                <tbody>
                  {(dest?.tables ?? []).map((t) => (
                    <tr key={t.name}>
                      <td className="mono strong" style={{ fontSize: 11.5 }} title={t.dest_table}>
                        <div className="cell-clip" style={{ maxWidth: 230 }}>
                          {t.dest_table}
                        </div>
                      </td>
                      <td className="num">{num(t.source_rows)}</td>
                      <td className="num">{t.staged_rows === null ? '—' : num(t.staged_rows)}</td>
                      <td className="num">{t.published_rows === null ? <span className="faint">—</span> : num(t.published_rows)}</td>
                    </tr>
                  ))}
                  {!dest && (
                    <tr>
                      <td colSpan={4} className="muted">
                        {staged ? 'Loading…' : 'Nothing staged yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="hint" style={{ marginTop: 10 }}>
              BigQuery: <b style={{ color: 'var(--text-2)' }}>{health?.integrations.bigquery.status === 'active' ? 'configured' : 'Not configured'}</b> — the
              demo publishes to a separate local SQLite database.
            </p>
          </div>
        </Card>

        {/* ───── publish / status ───── */}
        <Card className={cx('publish-card', published && 'done')}>
          {published ? (
            <>
              <span className="big-check">
                <Check size={30} strokeWidth={2.6} />
              </span>
              <h3>Protected dataset ready</h3>
              <p>
                {num(run.stats.publish?.rows)} rows in {num(run.stats.publish?.tables)} table(s) were validated and published in one transaction
                {dest?.publish?.verified ? ', then verified against staging' : ''}.
              </p>
              <a href="#dataset" className="btn btn-primary btn-block">
                View Dataset <ArrowRight size={16} />
              </a>
              <Link href="/analytics" className="btn btn-ghost btn-block">
                Open protected analytics
              </Link>
            </>
          ) : ready || publishing ? (
            <>
              <span className="big-check ready">
                <Rocket size={28} strokeWidth={1.8} />
              </span>
              <h3>Ready to publish</h3>
              <p>
                All {v.total} validation checks passed. Publishing writes the staged tables to the destination in a single transaction.
              </p>
              <button
                className="btn btn-primary btn-lg btn-block"
                disabled={publishing || !!actions.busy}
                onClick={() => {
                  setAck(false);
                  setConfirm(true);
                }}
              >
                {(publishing || actions.busy === 'publish') && <LoaderCircle size={16} className="spin" />}
                Publish protected data
              </button>
            </>
          ) : (
            <>
              <span className="big-check locked">
                {run.state === 'VALIDATION_FAILED' ? <CircleAlert size={28} /> : <Lock size={26} />}
              </span>
              <h3>{run.state === 'VALIDATION_FAILED' ? 'Publishing blocked' : 'Not ready to publish'}</h3>
              <p>
                {run.state === 'VALIDATION_FAILED'
                  ? 'The validation gate failed. Nothing has been written to the destination.'
                  : 'Publishing unlocks only after an approved policy has been applied and every validation check passes.'}
              </p>
              <Link href={reached(run.state, 'APPROVED') ? '/transform' : '/pipeline'} className="btn btn-ghost btn-block">
                {reached(run.state, 'APPROVED') ? 'Open Transformation Studio' : 'Open pipeline'}
              </Link>
            </>
          )}
        </Card>
      </div>

      {/* ───── dataset preview + exports ───── */}
      <Card solid id="dataset">
        <CardHead
          icon={Database}
          iconTone="plain"
          title={published ? 'Protected dataset' : 'Staged output (not yet published)'}
          sub={
            published
              ? 'Read from the separate destination database — these are the rows downstream analytics can use.'
              : 'Preview of validated staging rows. The destination is untouched until you publish.'
          }
          right={
            <div className="row" style={{ gap: 8 }}>
              {dest && dest.tables.length > 1 && (
                <select className="select sm" style={{ width: 210 }} value={table ?? ''} onChange={(e) => setTable(e.target.value)} aria-label="Table">
                  {dest.tables.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
              {(dest?.exports ?? []).map((ex) =>
                ex.available ? (
                  <a key={ex.format} className="btn btn-ghost btn-sm" href={api.exportUrl(run.id, ex.format)} download>
                    <Download size={14} /> {ex.label}
                  </a>
                ) : (
                  <button key={ex.format} className="btn btn-ghost btn-sm" disabled title="Exports are available after a verified publish">
                    <Download size={14} /> {ex.label}
                  </button>
                ),
              )}
            </div>
          }
        />
        <div className="card-body">
          {!staged ? (
            <Empty icon={FileText} title="Nothing to preview yet">
              Protected rows appear here once the approved policy has been applied to staging.
            </Empty>
          ) : !dest ? (
            <SkeletonRows rows={8} />
          ) : !dest.preview ? (
            <p className="muted" style={{ fontSize: 13 }}>
              No preview available for this table.
            </p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="tbl dense">
                  <thead>
                    <tr>
                      {dest.preview.columns.map((c) => (
                        <th key={c.name}>
                          <span className="mono">{c.name}</span>
                          {c.action !== 'RETAIN' && <i className={cx('th-dot', c.action)} aria-label={c.action} />}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dest.preview.rows.map((row, i) => (
                      <tr key={i}>
                        {row.map((cell, j) => {
                          const action = dest.preview!.columns[j]?.action;
                          return (
                            <td key={j} className={typeof cell === 'number' ? 'num' : undefined}>
                              <div className="cell-clip" style={{ maxWidth: 240 }}>
                                {cell === null ? (
                                  <span className="null">null</span>
                                ) : action && action !== 'RETAIN' && action !== 'MIXED' && typeof cell === 'string' ? (
                                  <span className={cx('tok', action)}>{cell.length > 34 ? `${cell.slice(0, 30)}…` : cell}</span>
                                ) : (
                                  String(cell)
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager page={page} pageSize={PAGE} total={dest.preview.total_rows} onPage={setPage} />
            </>
          )}
          {published && (
            <Notice icon={Info}>
              Exports neutralise spreadsheet formula injection: text beginning with <span className="kbd">=</span> <span className="kbd">+</span>{' '}
              <span className="kbd">-</span> <span className="kbd">@</span> is written as literal text. Protected data is pseudonymised, not anonymous.
            </Notice>
          )}
        </div>
      </Card>

      {/* ───── audit trail ───── */}
      <Card>
        <CardHead
          icon={FileText}
          iconTone="plain"
          title="Audit Trail"
          sub="Append-only demo audit events for this run — metadata only, no raw values or keys."
          right={
            <Link href={`/audit?run=${run.id}`} className="link">
              View Full Log <ArrowRight size={14} />
            </Link>
          }
        />
        <div className="card-body">
          {!audit ? (
            <SkeletonRows rows={5} />
          ) : audit.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>
              No audit events recorded yet.
            </p>
          ) : (
            <ol className="audit-line">
              {audit.map((e) => (
                <li key={e.id} className={`st-${e.status}`}>
                  <time className="mono">{clock(e.ts)}</time>
                  <i aria-hidden />
                  <div className="grow">
                    <b>{e.label}</b>
                    <span>{e.message}</span>
                  </div>
                  <span className="faint" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
                    {e.actor}
                    {e.policy_version ? ` · v${e.policy_version}` : ''}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </Card>

      {confirm && (
        <Modal
          title="Publish protected data"
          sub="A separate, explicit action — it cannot be triggered by the assistant."
          icon={<Rocket size={22} style={{ color: 'var(--brand-hi)', marginTop: 3 }} />}
          onClose={() => setConfirm(false)}
          foot={
            <>
              <button className="btn btn-ghost" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={!ack || actions.busy === 'publish'}
                onClick={async () => {
                  const r = await actions.publish();
                  if (r) setConfirm(false);
                }}
              >
                {actions.busy === 'publish' && <LoaderCircle size={15} className="spin" />} Publish now
              </button>
            </>
          }
        >
          <dl className="kv inset">
            <dt>Run</dt>
            <dd className="mono">{run.id}</dd>
            <dt>Destination</dt>
            <dd>
              {run.destination.label} · <span className="mono">{run.destination.dataset}</span>
            </dd>
            <dt>Tables / rows</dt>
            <dd className="tnum">
              {num(run.tables.length)} / {num(run.stats.transform?.rows_processed)}
            </dd>
            <dt>Approved policy</dt>
            <dd>
              v{run.approval?.policy_version} · {run.approval?.reviewer} · {dateTime(run.approval?.approved_at)}
            </dd>
            <dt>Validation</dt>
            <dd>
              {v.passed} / {v.total} checks passed
            </dd>
          </dl>
          <label className="check">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            <span>Write the validated staging tables to the destination. Existing tables in this dataset are replaced in the same transaction.</span>
          </label>
        </Modal>
      )}
    </>
  );
}
