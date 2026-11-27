'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Bug,
  CheckCircle2,
  Eye,
  EyeOff,
  FlaskConical,
  LoaderCircle,
  Lock,
  RotateCcw,
  ShieldCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import { ActionChip, Card, CardHead, Chip, CountUp, Drawer, Empty, InfoTag, MaskedText, Meter, Modal, Notice, Pager, SkeletonRows } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { useRunActions } from '@/lib/actions';
import { cx, dateTime, num } from '@/lib/format';
import { ACTIONS, ACTION_PAST, reached } from '@/lib/meta';
import type { Action, Comparison, ProtectedCell } from '@/lib/types';

const PAGE = 8;
const TOKEN = /\[REDACTED\]|psn:v1:[a-z_]+:[0-9a-f…\.]+|enc:v1:[\w-]+:[\w\-…\.]+/g;
const tokenAction = (t: string): Action => (t.startsWith('[') ? 'REDACT' : t.startsWith('psn:') ? 'HASH' : 'ENCRYPT');

/** Protected value with recognised tokens coloured. Text nodes only. */
function ProtectedText({ cell, full }: { cell: ProtectedCell; full?: boolean }) {
  const raw = full ? cell.value : cell.display ?? cell.value;
  if (raw === null || raw === undefined) return <span className="null">null</span>;
  const text = String(raw);
  if (cell.action === 'RETAIN') return <>{text}</>;
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    out.push(
      <span key={i} className={cx('tok', tokenAction(m[0]))}>
        {m[0]}
      </span>,
    );
    last = i + m[0].length;
  }
  if (last === 0 && cell.action !== 'MIXED') return <span className={cx('tok', cell.action)}>{text}</span>;
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

export default function TransformPage() {
  const { run, backend } = useApp();
  const actions = useRunActions();
  const [table, setTable] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [reveal, setReveal] = useState(false);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [inject, setInject] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [detail, setDetail] = useState<Comparison['rows'][number] | null>(null);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);

  const staged = !!run && (reached(run.state, 'TRANSFORMING') || !!run.stats.transform);
  const transforming = run?.state === 'TRANSFORMING';
  const bucket = transforming ? Math.floor((run?.stats.transform?.rows_processed ?? 0) / 6000) : -1;

  useEffect(() => {
    if (run && (!table || !run.tables.some((t) => t.name === table))) setTable(run.tables[0]?.name ?? null);
  }, [run, table]);
  useEffect(() => setPage(1), [table]);

  const { data: settings } = useAsync(() => api.settings(), [], backend === 'up');
  const { data: cmp, loading: cmpLoading } = useAsync(
    () => api.comparison(run!.id, { table: table ?? undefined, page, page_size: PAGE, reveal }),
    [run?.id, run?.state, bucket, table, page, reveal],
    !!run && staged && !!table,
  );
  const { data: validation } = useAsync(() => api.validation(run!.id), [run?.id, run?.state], !!run && staged);

  const sync = (from: 'l' | 'r') => () => {
    const a = from === 'l' ? left.current : right.current;
    const b = from === 'l' ? right.current : left.current;
    if (a && b && Math.abs(b.scrollLeft - a.scrollLeft) > 1) b.scrollLeft = a.scrollLeft;
  };

  const tr = run?.stats.transform ?? null;
  const progress = tr && tr.rows_total ? tr.rows_processed / tr.rows_total : 0;
  const failedChecks = useMemo(() => validation?.checks.filter((c) => c.status === 'fail') ?? [], [validation]);

  const head = (
    <div className="page-head">
      <div>
        <h1 className="page-title">Transformation Studio</h1>
        <p className="page-desc">Compare original and protected data, and verify the results before anything is published.</p>
      </div>
      <div className="actions">
        {run && staged && (
          <select className="select" style={{ width: 230 }} value={table ?? ''} onChange={(e) => setTable(e.target.value)} aria-label="Table">
            {run.tables.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <Link href="/audit" className="btn btn-ghost">
          View Logs
        </Link>
      </div>
    </div>
  );

  if (!run || !reached(run.state, 'APPROVED')) {
    return (
      <>
        {head}
        <Card>
          <Empty
            icon={Lock}
            title="Transformation is locked until a policy is approved"
            action={
              <Link href={run ? '/review' : '/sources'} className="btn btn-primary">
                {run ? 'Open Policy Review' : 'Choose a source'} <ArrowRight size={15} />
              </Link>
            }
          >
            The engine only transforms data under an approved policy version bound to the exact source snapshot. This is enforced by the backend
            state machine, not just by this button.
          </Empty>
        </Card>
      </>
    );
  }

  return (
    <>
      {head}

      {/* ───── start / status banners ───── */}
      {run.state === 'APPROVED' && (
        <Card className="start-card">
          <div className="start-ico">
            <Zap size={26} strokeWidth={1.6} />
          </div>
          <div className="grow">
            <h3>Apply approved policy v{run.approval?.policy_version}</h3>
            <p>
              Reads the source read-only, writes protected rows to an isolated staging area, then runs the validation gate. Publishing remains a
              separate, explicit step.
            </p>
            {settings?.fault_injection_enabled && (
              <label className="check" style={{ marginTop: 12 }}>
                <input type="checkbox" checked={inject} onChange={(e) => setInject(e.target.checked)} />
                <span>
                  <FlaskConical size={13} style={{ verticalAlign: -2, marginRight: 5, color: 'var(--warning)' }} />
                  Inject a validation fault (demo): copy three raw values back into staging to prove the gate blocks publishing.
                </span>
              </label>
            )}
          </div>
          <button className="btn btn-primary btn-lg" onClick={() => actions.transform(inject)} disabled={!!actions.busy}>
            {actions.busy === 'transform' && <LoaderCircle size={16} className="spin" />}
            Start transformation <ArrowRight size={17} />
          </button>
        </Card>
      )}
      {run.state === 'VALIDATION_FAILED' && (
        <Notice tone="bad">
          <b>Validation failed — publishing is blocked.</b> {failedChecks.length} check{failedChecks.length === 1 ? '' : 's'} did not pass
          {validation?.fault_injected ? ' (a demo fault was deliberately injected into staging)' : ''}. Nothing was written to the destination.
          <span className="row" style={{ gap: 8, marginTop: 10 }}>
            <button className="btn btn-primary btn-sm" onClick={() => actions.retry()} disabled={!!actions.busy}>
              <RotateCcw size={13} /> Retry transformation
            </button>
            <Link href="/review" className="btn btn-ghost btn-sm">
              Revise policy
            </Link>
          </span>
        </Notice>
      )}
      {(run.state === 'FAILED' || run.state === 'CANCELLED') && (
        <Notice tone={run.state === 'FAILED' ? 'bad' : 'warn'} icon={run.state === 'FAILED' ? XCircle : Ban}>
          <b>{run.state === 'FAILED' ? 'Transformation failed.' : 'Run cancelled.'}</b> {run.error?.message ?? run.waiting_on.message}
          <span className="row" style={{ gap: 8, marginTop: 10 }}>
            <button className="btn btn-primary btn-sm" onClick={() => actions.retry()} disabled={!!actions.busy}>
              <RotateCcw size={13} /> Retry
            </button>
          </span>
        </Notice>
      )}

      {/* ───── side-by-side ───── */}
      {staged && (
        <div className="compare">
          <Card solid>
            <div className="cmp-head">
              <div className="grow">
                <h3 className="card-title">Original data</h3>
                <p className="card-sub">Restricted demo source · read-only</p>
              </div>
              <span className="faint tnum" style={{ fontSize: 12 }}>
                {cmp ? `${num(cmp.rows.length)} of ${num(cmp.total_rows)} rows` : ''}
              </span>
              <button className={cx('btn btn-sm', reveal ? 'btn-danger-ghost' : 'btn-ghost')} onClick={() => (reveal ? setReveal(false) : setConfirmReveal(true))}>
                {reveal ? <EyeOff size={14} /> : <Eye size={14} />}
                {reveal ? 'Mask' : 'Reveal'}
              </button>
            </div>
            <div className="table-wrap cmp-table" ref={left} onScroll={sync('l')}>
              {!cmp ? (
                <SkeletonRows rows={8} />
              ) : (
                <table className="tbl dense fixed">
                  <thead>
                    <tr>
                      {cmp.columns.map((c) => (
                        <th key={c.name}>
                          <span className="mono">{c.name}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody style={{ opacity: cmpLoading ? 0.6 : 1 }}>
                    {cmp.rows.map((r) => (
                      <tr key={r.row_id} className={hover === r.row_id ? 'selected' : undefined} onMouseEnter={() => setHover(r.row_id)} onMouseLeave={() => setHover(null)} onClick={() => setDetail(r)}>
                        {r.original.map((c, i) => (
                          <td key={i}>
                            <div className="cell-clip">
                              <MaskedText value={c.value} spans={c.spans} />
                            </div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>

          <Card solid className="protected">
            <div className="cmp-head">
              <div className="grow">
                <h3 className="card-title">Protected data</h3>
                <p className="card-sub">Staging · isolated from source and destination</p>
              </div>
              <span className="row" style={{ gap: 6 }}>
                {ACTIONS.filter((a) => (tr?.action_counts[a] ?? 0) > 0).map((a) => (
                  <ActionChip key={a} action={a} past />
                ))}
              </span>
            </div>
            <div className="table-wrap cmp-table" ref={right} onScroll={sync('r')}>
              {!cmp ? (
                <SkeletonRows rows={8} />
              ) : !cmp.available ? (
                <div className="muted" style={{ padding: 28, textAlign: 'center', fontSize: 13 }}>
                  Staging rows for this table are not written yet.
                </div>
              ) : (
                <table className="tbl dense fixed">
                  <thead>
                    <tr>
                      {cmp.columns.map((c) => (
                        <th key={c.name} title={`${c.output_type}${c.info_types.length ? ` · ${c.info_types.join(', ')}` : ''}`}>
                          <span className="mono">{c.name}</span>
                          {c.action !== 'RETAIN' && <i className={cx('th-dot', c.action)} aria-label={c.action} />}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody style={{ opacity: cmpLoading ? 0.6 : 1 }}>
                    {cmp.rows.map((r) => (
                      <tr key={r.row_id} className={hover === r.row_id ? 'selected' : undefined} onMouseEnter={() => setHover(r.row_id)} onMouseLeave={() => setHover(null)} onClick={() => setDetail(r)}>
                        {r.protected.map((c, i) => (
                          <td key={i}>
                            <div className="cell-clip">
                              <ProtectedText cell={c} />
                            </div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>
        </div>
      )}
      {staged && cmp && <Pager page={page} pageSize={PAGE} total={cmp.total_rows} onPage={setPage} noun="records · same logical rows on both sides" />}

      {/* ───── progress · validation · next ───── */}
      {staged && (
        <div className="tx-bottom">
          <Card>
            <CardHead
              title="Transformation Progress"
              right={
                transforming ? (
                  <Chip tone="info" pulse>
                    Writing to staging
                  </Chip>
                ) : run.state === 'VALIDATING' ? (
                  <Chip tone="info" pulse>
                    Validating
                  </Chip>
                ) : tr && progress >= 1 ? (
                  <Chip tone="ok">Complete</Chip>
                ) : (
                  <Chip tone="muted">Idle</Chip>
                )
              }
            />
            <div className="card-body col" style={{ gap: 14 }}>
              <div className="row" style={{ gap: 14 }}>
                <div className="grow">
                  <Meter value={progress} tone="ok" live={transforming} label="Rows written to staging" />
                </div>
                <b className="tnum" style={{ fontSize: 13, minWidth: 44, textAlign: 'right' }}>
                  {Math.round(progress * 100)}%
                </b>
              </div>
              <div className="tx-stats">
                <div className="stat">
                  <span className="k">Rows processed</span>
                  <span className="v" style={{ fontSize: 20 }}>
                    <CountUp value={tr?.rows_processed ?? 0} />
                  </span>
                  <span className="d">of {num(tr?.rows_total ?? run.stats.records_total)}</span>
                </div>
                {ACTIONS.map((a) => (
                  <div key={a} className="stat">
                    <span className="k">
                      <ActionChip action={a} past />
                    </span>
                    <span className="v" style={{ fontSize: 20 }}>
                      <CountUp value={tr?.action_counts[a] ?? 0} />
                    </span>
                    <span className="d">values</span>
                  </div>
                ))}
                <div className="stat">
                  <span className="k">Quarantined</span>
                  <span className="v" style={{ fontSize: 20, color: tr?.quarantined ? '#ff8aa6' : undefined }}>
                    {num(tr?.quarantined ?? 0)}
                  </span>
                  <span className="d">rows</span>
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <CardHead
              title="Validation"
              right={
                validation?.status === 'passed' ? (
                  <Chip tone="ok">Passed</Chip>
                ) : validation?.status === 'failed' ? (
                  <Chip tone="bad">Failed</Chip>
                ) : validation?.status === 'running' ? (
                  <Chip tone="info" pulse>
                    Running
                  </Chip>
                ) : (
                  <Chip tone="muted">Not run</Chip>
                )
              }
            />
            <div className="card-body">
              {!validation || validation.checks.length === 0 ? (
                <p className="muted" style={{ fontSize: 13 }}>
                  The validation gate runs automatically after the transformation.
                </p>
              ) : (
                <ul className="vchecks">
                  {validation.checks.map((c) => (
                    <li key={c.id} className={c.status} title={`${c.detail}\nexpected: ${c.expected}\nactual: ${c.actual}`}>
                      {c.status === 'pass' ? <CheckCircle2 size={15} /> : c.status === 'warn' ? <AlertTriangle size={15} /> : <XCircle size={15} />}
                      <span>{c.label}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card className="next-card">
            <div className="card-pad col" style={{ gap: 12, height: '100%', justifyContent: 'center' }}>
              <div className="row" style={{ gap: 10 }}>
                <ShieldCheck size={20} style={{ color: run.stats.validation.status === 'passed' ? 'var(--success)' : 'var(--muted)' }} />
                <b style={{ fontSize: 13.5 }}>
                  {run.stats.validation.status === 'passed'
                    ? `${run.stats.validation.passed}/${run.stats.validation.total} checks passed`
                    : run.stats.validation.status === 'failed'
                      ? `${run.stats.validation.failed} check(s) failed`
                      : 'Awaiting validation'}
                </b>
              </div>
              <p className="hint">{validation?.residual.statement ?? 'Publishing is only enabled when every blocking check passes.'}</p>
              {reached(run.state, 'READY_TO_PUBLISH') ? (
                <Link href="/deployment" className="btn btn-primary btn-lg btn-block">
                  {run.state === 'PUBLISHED' ? 'View deployment' : 'Review & publish'} <ArrowRight size={17} />
                </Link>
              ) : (
                <button className="btn btn-primary btn-lg btn-block" disabled title="Enabled only after validation passes">
                  Review &amp; publish <ArrowRight size={17} />
                </button>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ───── validation evidence ───── */}
      {staged && validation && validation.checks.length > 0 && (
        <Card solid>
          <CardHead
            icon={ShieldCheck}
            iconTone="plain"
            title="Validation evidence"
            sub={`Attempt ${validation.attempt}${validation.ran_at ? ` · ${dateTime(validation.ran_at)}` : ''} — computed from the staged rows, the source snapshot and a full rescan.`}
            right={validation.fault_injected ? <Chip tone="warn" icon={Bug}>Demo fault injected</Chip> : undefined}
          />
          <div className="card-body col" style={{ gap: 14 }}>
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Check</th>
                    <th>Category</th>
                    <th>Expected</th>
                    <th>Actual</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {validation.checks.map((c) => (
                    <tr key={c.id}>
                      <td className="strong">
                        {c.label}
                        <div className="faint" style={{ fontSize: 11.5, fontWeight: 400, marginTop: 2, maxWidth: 420, whiteSpace: 'normal' }}>
                          {c.detail}
                        </div>
                      </td>
                      <td className="muted" style={{ textTransform: 'capitalize' }}>
                        {c.category}
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        <div className="cell-wrap">{c.expected}</div>
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        <div className="cell-wrap">{c.actual}</div>
                      </td>
                      <td>
                        <Chip tone={c.status === 'pass' ? 'ok' : c.status === 'warn' ? 'warn' : 'bad'}>{c.status === 'pass' ? 'Pass' : c.status === 'warn' ? 'Warning' : 'Fail'}</Chip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid-2">
              <div className="inset" style={{ padding: 14 }}>
                <div className="label" style={{ marginBottom: 8 }}>
                  Residual risk after rescan
                </div>
                <p style={{ fontSize: 13 }}>
                  <b className="tnum">{num(validation.residual.unprotected_findings)}</b> unprotected finding(s) ·{' '}
                  <b className="tnum">{num(validation.residual.accepted_findings)}</b> accepted by policy
                </p>
                {validation.residual.items.length > 0 && (
                  <ul className="resid">
                    {validation.residual.items.map((it, i) => (
                      <li key={i}>
                        <InfoTag type={it.info_type} />
                        <span className="mono">
                          {it.table}.{it.column}
                        </span>
                        <span className="tnum">{num(it.count)}</span>
                        <Chip tone={it.accepted ? 'ok' : 'bad'}>{it.accepted ? 'Accepted' : 'Unprotected'}</Chip>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="hint" style={{ marginTop: 8 }}>
                  {validation.residual.statement}
                </p>
              </div>
              <div className="inset" style={{ padding: 14 }}>
                <div className="label" style={{ marginBottom: 8 }}>
                  Quarantine · {num(validation.quarantine.count)} row(s)
                </div>
                {validation.quarantine.count === 0 ? (
                  <p className="hint">No rows were quarantined. Rows that cannot be transformed are held back here and block publishing.</p>
                ) : (
                  <ul className="resid">
                    {validation.quarantine.items.slice(0, 8).map((q, i) => (
                      <li key={i}>
                        <span className="mono">
                          {q.table} · row {q.row_id}
                        </span>
                        <Chip tone="bad">{q.reason_code}</Chip>
                        <span className="muted">{q.detail}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="label" style={{ margin: '14px 0 6px' }}>
                  Known limitations
                </div>
                <ul className="plain-list small">
                  {validation.limitations.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* ───── record detail ───── */}
      {detail && cmp && (
        <Drawer title={`Record ${detail.row_id}`} sub={`${cmp.table} · before and after`} onClose={() => setDetail(null)} icon={<Zap size={20} style={{ color: 'var(--brand-hi)', marginTop: 2 }} />}>
          {cmp.columns.map((c, i) => (
            <div key={c.name} className="inset rec-field">
              <div className="row between">
                <span className="mono" style={{ fontWeight: 600, fontSize: 12.5 }}>
                  {c.name}
                </span>
                <ActionChip action={c.action} past />
              </div>
              <div className="rf-pair">
                <div>
                  <span className="label">Original{reveal ? '' : ' (masked)'}</span>
                  <p className="mono">
                    <MaskedText value={detail.original[i]?.value} spans={detail.original[i]?.spans} />
                  </p>
                </div>
                <div>
                  <span className="label">Protected · stored value</span>
                  <p className="mono">{detail.protected[i] ? <ProtectedText cell={detail.protected[i]} full /> : '—'}</p>
                </div>
              </div>
              <span className="faint" style={{ fontSize: 11 }}>
                {c.output_type}
                {c.action !== 'RETAIN' && c.action !== 'MIXED' ? ` · ${ACTION_PAST[c.action]}` : ''}
              </span>
            </div>
          ))}
          <Notice>
            There is no decrypt control in this demo. Encrypted values are verified by an authenticated round-trip inside the engine during
            validation; keys never reach the browser.
          </Notice>
        </Drawer>
      )}

      {confirmReveal && (
        <Modal
          title="Reveal original synthetic values?"
          sub="Demo-only control — recorded in the audit log without values"
          onClose={() => setConfirmReveal(false)}
          foot={
            <>
              <button className="btn btn-ghost" onClick={() => setConfirmReveal(false)}>
                Keep masked
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setReveal(true);
                  setConfirmReveal(false);
                }}
              >
                Reveal
              </button>
            </>
          }
        >
          <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.6 }}>
            The source holds synthetic records only. Revealing them makes the before/after comparison easier to follow during a demonstration.
          </p>
        </Modal>
      )}
    </>
  );
}
