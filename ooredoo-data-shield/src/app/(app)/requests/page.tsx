'use client';

import { useEffect, useState } from 'react';
import { Check, Download, Inbox, KeyRound, Lock, X } from 'lucide-react';
import { Chip, Empty } from '@/components/ui';
import { api, download } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, dateTime, num, timeAgo } from '@/lib/format';
import type { ReidRequest, ReidResult } from '@/lib/types';

/* Requests: the way back. An analyst works on tokens; when someone has to be reached, the list of
   tokens comes here with a reason. The Privacy Office approves or refuses. On approval the tokens are
   matched against the source, on-prem, and the names are shown on this screen only. */

const STATUS: Record<ReidRequest['status'], { label: string; tone: 'warn' | 'ok' | 'bad' }> = {
  pending: { label: 'Waiting', tone: 'warn' },
  approved: { label: 'Approved', tone: 'ok' },
  rejected: { label: 'Refused', tone: 'bad' },
};

const HEAD: Record<string, string> = {
  subscriber_id: 'Subscriber ID',
  full_name: 'Name',
  mobile_number: 'Mobile',
  email: 'Email',
  region: 'Region',
  subscription_plan: 'Plan',
};

function Detail({ r, onChange }: { r: ReidRequest; onChange: () => void }) {
  const { user, fail, toast } = useApp();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | 'show' | 'csv' | null>(null);
  const [result, setResult] = useState<ReidResult | null>(null);
  const canDecide = user === 'privacy';

  useEffect(() => {
    setNote('');
    setResult(null);
  }, [r.id]);

  const decide = async (what: 'approve' | 'reject') => {
    if (busy) return;
    if (what === 'reject' && note.trim().length < 3) {
      toast('warn', 'Say why it is refused', 'The reason goes back to the analyst and into the log.');
      return;
    }
    setBusy(what);
    try {
      if (what === 'approve') await api.approveReid(r.id, note.trim() || undefined);
      else await api.rejectReid(r.id, note.trim());
      window.dispatchEvent(new Event('ds:reid'));
      onChange();
    } catch (e) {
      fail(e, what === 'approve' ? 'The request could not be approved' : 'The request could not be refused');
    } finally {
      setBusy(null);
    }
  };

  const show = async () => {
    setBusy('show');
    try {
      setResult(await api.reidResult(r.id));
      onChange();
    } catch (e) {
      fail(e, 'The list could not be opened');
    } finally {
      setBusy(null);
    }
  };

  const csv = async () => {
    setBusy('csv');
    try {
      await download(`/reid/requests/${r.id}/result?format=csv`, `reidentified-${r.id}.csv`);
    } catch (e) {
      fail(e, 'The list could not be downloaded');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card rq-detail">
      <header>
        <div>
          <h2>
            {num(r.count)} subscribers <Chip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Chip>
          </h2>
          <p>{r.label || 'A list of subscriber tokens'}</p>
        </div>
      </header>

      <dl className="rq-facts">
        <div>
          <dt>Purpose</dt>
          <dd>{r.purpose}</dd>
        </div>
        <div>
          <dt>Asked by</dt>
          <dd>
            {r.requested_by} · {dateTime(r.created_at)}
          </dd>
        </div>
        <div>
          <dt>From the copy</dt>
          <dd>
            <span>
              {r.dataset} · <span className="mono">{r.run_short_id}</span>
            </span>
          </dd>
        </div>
        <div>
          <dt>Matched with</dt>
          <dd>
            <KeyRound size={13} />
            <span>
              hashing key <span className="mono">{r.hmac_key_id}</span>, held on-prem
            </span>
          </dd>
        </div>
      </dl>

      {r.status === 'pending' &&
        (canDecide ? (
          <div className="rq-decide">
            <p>
              Approving matches each token against the source, here on-prem, by hashing the source keys again. The names appear on this screen only: nothing is sent
              to the analyst&apos;s copy. The decision is written to the log either way.
            </p>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the log. Required to refuse." rows={2} maxLength={300} aria-label="Note" />
            <div className="rq-actions">
              <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => void decide('reject')}>
                <X size={15} /> Refuse
              </button>
              <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void decide('approve')}>
                <Check size={15} /> {busy === 'approve' ? 'Resolving' : `Approve and resolve ${num(r.count)}`}
              </button>
            </div>
          </div>
        ) : (
          <p className="rq-locked">
            <Lock size={14} /> Only the Privacy Office decides on re-identification. Data Engineering can see the queue.
          </p>
        ))}

      {r.status === 'rejected' && (
        <p className="rq-outcome bad">
          Refused by <b>{r.decided_by}</b> · {dateTime(r.decided_at)}
          {r.decision_note ? <> · “{r.decision_note}”</> : null}. Nothing was re-identified.
        </p>
      )}

      {r.status === 'approved' && (
        <>
          <p className="rq-outcome ok">
            Approved by <b>{r.decided_by}</b> · {dateTime(r.decided_at)}
            {r.decision_note ? <> · “{r.decision_note}”</> : null}.
            {r.resolved_count !== null ? ` ${num(r.resolved_count)} of ${num(r.count)} tokens matched a subscriber in the source.` : ' The list is resolved when it is opened.'}
          </p>
          {!canDecide ? (
            <p className="rq-locked">
              <Lock size={14} /> The resolved list is shown to the Privacy Office only.
            </p>
          ) : !result ? (
            <div className="rq-actions start">
              <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => void show()}>
                {busy === 'show' ? 'Opening' : 'Show the list'}
              </button>
              <span>Each view and download is written to the log.</span>
            </div>
          ) : (
            <>
              <div className="table-wrap rq-result">
                <table className="tbl">
                  <thead>
                    <tr>
                      {result.columns.map((c) => (
                        <th key={c}>{HEAD[c] ?? c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.slice(0, 12).map((row, i) => (
                      <tr key={i}>
                        {result.columns.map((c, j) => (
                          <td key={c} className={cx(j === 0 && 'mono')}>
                            {row[c] ?? '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="rq-actions start">
                <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => void csv()}>
                  <Download size={15} /> {busy === 'csv' ? 'Preparing' : `Download all ${num(result.resolved)} as CSV`}
                </button>
                <span>
                  Showing {num(Math.min(12, result.rows.length))} of {num(result.resolved)}
                  {result.unresolved ? ` · ${num(result.unresolved)} tokens matched nobody` : ''}. Read from the source, on-prem.
                </span>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

export default function RequestsPage() {
  const { backend } = useApp();
  const { data: list, reload } = useAsync(() => api.reidRequests(), [], backend === 'up');
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => void reload(), 6000);
    return () => window.clearInterval(t);
  }, [reload]);

  const current = list?.find((r) => r.id === picked) ?? list?.find((r) => r.status === 'pending') ?? list?.[0] ?? null;
  const waiting = list?.filter((r) => r.status === 'pending').length ?? 0;

  return (
    <>
      <div className="ph">
        <div>
          <h1>Requests</h1>
          <p>An analyst works on tokens. To reach a person, the list comes here with a reason, and nothing is resolved until it is approved.</p>
        </div>
      </div>

      {!list ? (
        <div className="rq">
          <section className="card rq-list" aria-busy />
          <section className="card rq-detail" aria-busy />
        </div>
      ) : list.length === 0 ? (
        <section className="card gx-none">
          <Empty icon={Inbox} title="No requests">
            When an analyst asks who is behind a list of tokens, the request appears here. Try it: switch to Analyst, open Ask and ask for the names of the subscribers
            most likely to leave.
          </Empty>
        </section>
      ) : (
        <div className="rq">
          <section className="card rq-list" aria-label="Requests">
            <h3>
              {waiting > 0 ? `${num(waiting)} waiting` : 'Nothing waiting'}
              <span>{num(list.length)} in all</span>
            </h3>
            <ul>
              {list.map((r) => (
                <li key={r.id}>
                  <button type="button" className={cx(current?.id === r.id && 'on')} onClick={() => setPicked(r.id)} aria-pressed={current?.id === r.id}>
                    <span className="grow">
                      <b>
                        {num(r.count)} subscribers · {r.purpose}
                      </b>
                      <em>
                        {r.requested_by} · {timeAgo(r.created_at)} · {r.label || r.dataset}
                      </em>
                    </span>
                    <Chip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Chip>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {current && (
            <Detail
              key={current.id}
              r={current}
              onChange={() => {
                setPicked(current.id);
                void reload();
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
