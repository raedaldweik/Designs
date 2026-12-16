'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Download, Link2, LoaderCircle, Unlink } from 'lucide-react';
import { Card, CardHead, Chip, Empty, SkeletonRows } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, dateTime, num, shortHash } from '@/lib/format';
import { STATE_LABEL, stateTone } from '@/lib/meta';
import { History as HistoryIcon } from 'lucide-react';

export default function HistoryPage() {
  const router = useRouter();
  const { run, selectRun, backend } = useApp();
  const [focus, setFocus] = useState<string | null>(null);
  const { data: runs } = useAsync(() => api.runs(50), [run?.id, run?.state], backend === 'up');
  const shown = focus ?? run?.id ?? null;
  const { data: events } = useAsync(() => api.audit({ run_id: shown ?? undefined, limit: 300 }), [shown, run?.state, run?.policy_version], backend === 'up');
  // every entry carries the hash of the one before it; the check walks the whole log, not only this run
  const { data: chain, loading: checking, reload: recheck } = useAsync(() => api.auditVerify(), [run?.id, run?.state, run?.policy_version], backend === 'up');

  return (
    <>
      <div className="ph">
        <div>
          <h1>History</h1>
          <p>Every run and who approved it. The log holds metadata only. No values, no keys.</p>
        </div>
        <div className="actions">
          <a className="btn btn-ghost" href={api.auditExportUrl(shown)} download>
            <Download size={15} /> Export log
          </a>
        </div>
      </div>

      <div className="two">
        <Card solid>
          <CardHead title="Runs" right={<Chip>{num(runs?.length ?? 0)}</Chip>} />
          <div className="card-body">
            {!runs ? (
              <SkeletonRows rows={4} />
            ) : runs.length === 0 ? (
              <Empty icon={HistoryIcon} title="No runs yet">
                Scan a dataset in the workspace and it shows up here.
              </Empty>
            ) : (
              <div className="table-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Run</th>
                      <th>Dataset</th>
                      <th>Status</th>
                      <th className="num">Rows</th>
                      <th>Approved by</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {runs.map((r) => (
                      <tr key={r.id} className={cx(shown === r.id && 'selected')} onClick={() => setFocus(r.id)} style={{ cursor: 'pointer' }}>
                        <td className="two-line">
                          <b className="mono">{r.short_id}</b>
                          <span>{dateTime(r.created_at)}</span>
                        </td>
                        <td className="fill">
                          <div className="cell-clip" title={r.source.name}>
                            {r.source.name}
                          </div>
                        </td>
                        <td>
                          <Chip tone={stateTone(r.state)}>{STATE_LABEL[r.state]}</Chip>
                        </td>
                        <td className="num">{num(r.stats.records_total)}</td>
                        <td className="two-line" title={r.approval ? `Approved ${dateTime(r.approval.approved_at)}` : undefined}>
                          {r.approval ? (
                            <>
                              <b>{r.approval.reviewer}</b>
                              <span>Policy v{r.approval.policy_version}</span>
                            </>
                          ) : (
                            <span>—</span>
                          )}
                        </td>
                        <td>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              selectRun(r.id);
                              router.push('/workspace');
                            }}
                          >
                            Open <ArrowRight size={13} />
                          </button>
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
            title="Log"
            sub={shown ? `Run ${shown.replace(/^run_/, '')}` : 'All activity'}
            right={
              <button
                className={cx('chain', chain && !chain.ok && 'bad')}
                onClick={() => void recheck()}
                disabled={checking}
                title={
                  chain
                    ? `Each entry carries the hash of the one before it, so a changed or removed entry shows. Head ${shortHash(chain.head ?? '', 12)}, checked ${dateTime(chain.checked_at)}. Click to check again.`
                    : undefined
                }
              >
                {checking ? <LoaderCircle size={13} className="spin" /> : chain && !chain.ok ? <Unlink size={13} /> : <Link2 size={13} />}
                {!chain ? 'Checking the chain' : chain.ok ? `Chain intact · ${num(chain.entries)} entries` : `Chain broken at entry ${chain.first_broken_id}`}
              </button>
            }
          />
          <div className="card-body">
            {!events ? (
              <SkeletonRows rows={6} />
            ) : events.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>
                Nothing logged yet.
              </p>
            ) : (
              <ol className="audit">
                {events.map((e) => (
                  <li key={e.id} className={`st-${e.status}`}>
                    <time className="mono">{dateTime(e.ts)}</time>
                    <i aria-hidden />
                    <div>
                      <b>{e.label}</b>
                      {e.actor && e.actor !== 'system' && <em>{e.actor}</em>}
                      <span>{e.message}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
