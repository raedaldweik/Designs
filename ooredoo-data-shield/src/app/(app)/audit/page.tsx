'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ArrowRight, Download, FileText, History } from 'lucide-react';
import { Card, CardHead, Chip, Empty, SkeletonRows } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, dateTime, duration, num } from '@/lib/format';
import { STATE_LABEL, stateTone } from '@/lib/meta';

const STATUS_TONE = { ok: 'ok', blocked: 'warn', failed: 'bad', info: 'muted' } as const;

export default function AuditPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { run, selectRun, backend } = useApp();
  const [runFilter, setRunFilter] = useState<string>(params.get('run') ?? '');
  const [status, setStatus] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const { data: runs } = useAsync(() => api.runs(50), [run?.id, run?.state], backend === 'up');
  const { data: events } = useAsync(
    () => api.audit({ run_id: runFilter || undefined, limit: 400 }),
    [runFilter, run?.state, run?.policy_version],
    backend === 'up',
  );

  const types = useMemo(() => [...new Set((events ?? []).map((e) => e.type.split('.')[0]))].sort(), [events]);
  const shown = useMemo(
    () => (events ?? []).filter((e) => (!status || e.status === status) && (!typeFilter || e.type.startsWith(`${typeFilter}.`))),
    [events, status, typeFilter],
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Audit Logs</h1>
          <p className="page-desc">Run history and append-only demo audit events. Metadata only — no raw values, no key material.</p>
        </div>
        <div className="actions">
          <a className="btn btn-ghost" href={api.auditExportUrl(runFilter || null)} download>
            <Download size={15} /> Export sanitized CSV
          </a>
        </div>
      </div>

      <Card solid>
        <CardHead icon={History} iconTone="plain" title="Run history" sub="Open any run to return to its persisted results." right={<Chip>{num(runs?.length ?? 0)} runs</Chip>} />
        <div className="card-body">
          {!runs ? (
            <SkeletonRows rows={4} />
          ) : runs.length === 0 ? (
            <Empty icon={History} title="No runs yet">
              Runs appear here as soon as a source is selected and a run is created.
            </Empty>
          ) : (
            <div className="table-wrap" style={{ maxHeight: 330 }}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Run</th>
                    <th>Source</th>
                    <th>Objective</th>
                    <th>Status</th>
                    <th className="num">Records</th>
                    <th className="num">Matches</th>
                    <th>Policy</th>
                    <th className="num">Duration</th>
                    <th>Created</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id} className={cx(run?.id === r.id && 'selected')}>
                      <td className="mono strong" style={{ fontSize: 12 }}>
                        {r.short_id}
                      </td>
                      <td>
                        <div className="cell-clip" style={{ maxWidth: 220 }}>
                          {r.source.name}
                        </div>
                      </td>
                      <td className="muted">{r.objective.label}</td>
                      <td>
                        <Chip tone={stateTone(r.state)}>{STATE_LABEL[r.state]}</Chip>
                      </td>
                      <td className="num">{num(r.stats.records_scanned)}</td>
                      <td className="num">{num(r.stats.findings_total)}</td>
                      <td className="muted">{r.policy_version ? `v${r.policy_version}${r.approval ? ' · approved' : ''}` : '—'}</td>
                      <td className="num">{duration(r.duration_ms)}</td>
                      <td className="muted">{dateTime(r.created_at)}</td>
                      <td>
                        <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                          <button className="btn btn-quiet btn-sm" onClick={() => setRunFilter(runFilter === r.id ? '' : r.id)}>
                            {runFilter === r.id ? 'All events' : 'Events'}
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              selectRun(r.id);
                              router.push('/pipeline');
                            }}
                          >
                            Open <ArrowRight size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      <Card solid>
        <CardHead
          icon={FileText}
          iconTone="plain"
          title="Audit events"
          sub={runFilter ? `Filtered to run ${runFilter}` : 'All runs and system actions'}
          right={
            <div className="row" style={{ gap: 8 }}>
              <select className="select sm" style={{ width: 150 }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Event category">
                <option value="">All categories</option>
                {types.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select className="select sm" style={{ width: 130 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
                <option value="">Any status</option>
                <option value="ok">OK</option>
                <option value="blocked">Blocked</option>
                <option value="failed">Failed</option>
                <option value="info">Info</option>
              </select>
              {runFilter && (
                <button className="btn btn-quiet btn-sm" onClick={() => setRunFilter('')}>
                  Clear run filter
                </button>
              )}
            </div>
          }
        />
        <div className="card-body">
          {!events ? (
            <SkeletonRows rows={8} />
          ) : shown.length === 0 ? (
            <Empty icon={FileText} title="No audit events">
              Nothing matches these filters.
            </Empty>
          ) : (
            <div className="table-wrap" style={{ maxHeight: 560 }}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Event</th>
                    <th>Detail</th>
                    <th>Actor</th>
                    <th>Run</th>
                    <th>Policy</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((e) => (
                    <tr key={e.id}>
                      <td className="mono muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                        {dateTime(e.ts)}
                      </td>
                      <td>
                        <div className="strong" style={{ color: 'var(--text)', fontWeight: 500 }}>
                          {e.label}
                        </div>
                        <div className="mono faint" style={{ fontSize: 11 }}>
                          {e.type}
                        </div>
                      </td>
                      <td>
                        <div className="cell-wrap" style={{ fontSize: 12.5 }}>
                          {e.message}
                          {Object.keys(e.counts ?? {}).length > 0 && (
                            <span className="ev-counts">
                              {Object.entries(e.counts)
                                .slice(0, 4)
                                .map(([k, v]) => (
                                  <span key={k} className="tnum">
                                    {k.replace(/_/g, ' ')} {num(v)}
                                  </span>
                                ))}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="muted" style={{ whiteSpace: 'nowrap' }}>
                        {e.actor}
                        <div className="faint" style={{ fontSize: 11 }}>
                          {e.role}
                        </div>
                      </td>
                      <td className="mono muted" style={{ fontSize: 11.5 }}>
                        {e.run_id ? e.run_id.replace(/^run_/, '') : '—'}
                      </td>
                      <td className="muted">{e.policy_version ? `v${e.policy_version}` : '—'}</td>
                      <td>
                        <Chip tone={STATUS_TONE[e.status]}>{e.status === 'ok' ? 'OK' : e.status[0].toUpperCase() + e.status.slice(1)}</Chip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="hint" style={{ marginTop: 10 }}>
            Stored in a local SQLite table for this demonstration. It is append-only by convention, not tamper-evident enterprise audit storage.
          </p>
        </div>
      </Card>
    </>
  );
}
