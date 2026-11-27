'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  CircleAlert,
  LoaderCircle,
  Search,
  ShieldCheck,
  ShieldX,
  Sparkles,
  Undo2,
  XCircle,
} from 'lucide-react';
import { ActionChip, Card, CardHead, Chip, Drawer, Empty, InfoTag, Modal, Notice, SeverityBadge, SkeletonRows } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { useRunActions } from '@/lib/actions';
import { cx, dateTime, num, shortHash } from '@/lib/format';
import { ACTIONS, ACTION_HINT, ACTION_LABEL, CERTAINTY_LABEL, INFO_TYPES, infoTypeName, reached } from '@/lib/meta';
import type { Action, AssistantResponse, Policy, PolicyRule } from '@/lib/types';

type View = 'sensitive' | 'review' | 'overridden' | 'all';
const isSensitive = (r: PolicyRule) => r.info_type !== 'NON_SENSITIVE' && r.info_type !== 'FREE_TEXT';

export default function ReviewPage() {
  const params = useSearchParams();
  const { run, health, adoptRun, refreshRun, fail, toast } = useApp();
  const actions = useRunActions();
  const proposed = reached(run?.state, 'POLICY_PROPOSED');
  const { data: policy, setData: setPolicy, reload } = useAsync<Policy>(
    () => api.policy(run!.id),
    [run?.id, run?.policy_version, run?.state],
    !!run && proposed,
  );

  const [view, setView] = useState<View>('sensitive');
  const [actionFilter, setActionFilter] = useState('');
  const [tableFilter, setTableFilter] = useState('');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(params.get('rule'));
  const [pending, setPending] = useState<{ rule: PolicyRule; action: Action } | null>(null);
  const [rationale, setRationale] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [explainOpen, setExplainOpen] = useState(false);
  const [why, setWhy] = useState<AssistantResponse | null>(null);
  const [whyBusy, setWhyBusy] = useState(false);

  const rules = policy?.rules ?? [];
  const open = rules.find((r) => r.id === openId) ?? null;
  useEffect(() => setWhy(null), [openId]);

  const counts = useMemo(
    () => ({
      sensitive: rules.filter(isSensitive).length,
      review: rules.filter((r) => r.review_status === 'pending').length,
      overridden: rules.filter((r) => r.overridden).length,
      all: rules.length,
    }),
    [rules],
  );
  const tables = useMemo(() => [...new Set(rules.map((r) => r.table))], [rules]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules.filter((r) => {
      if (view === 'sensitive' && !isSensitive(r)) return false;
      if (view === 'review' && r.review_status !== 'pending') return false;
      if (view === 'overridden' && !r.overridden) return false;
      if (actionFilter && r.action !== actionFilter) return false;
      if (tableFilter && r.table !== tableFilter) return false;
      if (q && !`${r.table}.${r.column} ${r.info_type}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rules, view, actionFilter, tableFilter, search]);
  const grouped = useMemo(() => {
    const m = new Map<string, PolicyRule[]>();
    shown.forEach((r) => m.set(r.table, [...(m.get(r.table) ?? []), r]));
    return [...m.entries()];
  }, [shown]);

  const patch = async (changes: { rule_id: string; action?: Action; rationale?: string; accept_review?: boolean }[], label: string) => {
    if (!run) return false;
    setSaving(changes[0]?.rule_id ?? 'bulk');
    try {
      const next = await api.patchPolicy(run.id, { changes });
      setPolicy(next);
      await refreshRun();
      toast('ok', label, `Policy is now version ${next.version}${run.approval ? ' — previous approval invalidated' : ''}`);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'POLICY_VIOLATION') toast('bad', 'Blocked by policy gate', e.message);
      else fail(e);
      void reload();
      return false;
    } finally {
      setSaving(null);
    }
  };

  const choose = (rule: PolicyRule, action: Action) => {
    if (action === rule.action) return;
    const allowed = rule.allowed.find((a) => a.action === action);
    if (!allowed?.allowed) return;
    const needsRationale = allowed.requires_rationale || (isSensitive(rule) && action !== rule.recommended_action);
    if (needsRationale) {
      setRationale('');
      setPending({ rule, action });
    } else {
      void patch([{ rule_id: rule.id, action }], `${rule.table}.${rule.column} → ${ACTION_LABEL[action]}`);
    }
  };

  const approve = async () => {
    if (!run || !policy) return;
    setSaving('approve');
    try {
      const r = await api.approve(run.id, policy.version, note.trim() || undefined);
      adoptRun(r);
      setApproveOpen(false);
      setConfirmed(false);
      setNote('');
      toast('ok', 'Policy approved', `Version ${policy.version} bound to snapshot ${shortHash(r.snapshot_hash, 10)}`);
      void reload();
    } catch (e) {
      fail(e);
      void reload();
    } finally {
      setSaving(null);
    }
  };

  const reject = async () => {
    if (!run) return;
    setSaving('reject');
    try {
      adoptRun(await api.reject(run.id, reason.trim()));
      setRejectOpen(false);
      setReason('');
      toast('warn', 'Policy rejected', 'The plan was sent back for revision.');
      void reload();
    } catch (e) {
      fail(e);
    } finally {
      setSaving(null);
    }
  };

  /* ───── empty states ───── */
  if (!run || !proposed) {
    return (
      <>
        <div className="page-head">
          <div>
            <h1 className="page-title">Policy Review &amp; Human Loop</h1>
            <p className="page-desc">Review the recommendations and adjust the protection plan. Nothing is transformed without your approval.</p>
          </div>
        </div>
        <Card>
          <Empty
            icon={ShieldCheck}
            title={!run ? 'No run selected' : run.state === 'SCANNED' ? 'Scan complete — no plan proposed yet' : 'Waiting for scan results'}
            action={
              !run ? (
                <Link href="/sources" className="btn btn-primary">
                  Choose a source
                </Link>
              ) : run.state === 'SCANNED' ? (
                <button className="btn btn-primary" onClick={() => actions.recommend()} disabled={!!actions.busy}>
                  {actions.busy === 'recommend' && <LoaderCircle size={15} className="spin" />} Generate recommendations
                </button>
              ) : (
                <Link href="/pipeline" className="btn btn-ghost">
                  Open pipeline
                </Link>
              )
            }
          >
            A protection plan is proposed from real findings after the scan. It then waits here for an analyst decision.
          </Empty>
        </Card>
      </>
    );
  }

  const editable = !!policy?.editable;
  const approved = !!policy?.approval;
  const reviewer = health?.reviewer ?? { name: 'Demo Analyst', role: 'Privacy Analyst' };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Policy Review &amp; Human Loop</h1>
          <p className="page-desc">Review the recommendations and adjust the protection plan. Nothing is transformed without your approval.</p>
        </div>
        <div className="actions">
          {policy && (
            <Chip title="Every edit creates a new version">
              <span className="mono">policy v{policy.version}</span>
            </Chip>
          )}
          <button className="btn btn-ghost" onClick={() => setExplainOpen(true)} disabled={!policy}>
            <Sparkles size={15} style={{ color: 'var(--ai)' }} /> View AI Explanation
          </button>
        </div>
      </div>

      {approved && policy?.approval && (
        <Notice tone="ok" icon={BadgeCheck}>
          <b>
            Version {policy.approval.policy_version} approved by {policy.approval.reviewer} ({policy.approval.role}) · {dateTime(policy.approval.approved_at)}.
          </b>{' '}
          Bound to source snapshot <span className="mono">{shortHash(policy.approval.snapshot_hash, 12)}</span> and destination{' '}
          <span className="mono">{policy.approval.destination}</span>.{' '}
          {editable ? 'Editing any rule creates a new version and invalidates this approval.' : 'The policy is now read-only.'}{' '}
          {run.state === 'APPROVED' && (
            <Link href="/transform" className="link" style={{ display: 'inline-flex', marginLeft: 6 }}>
              Go to Transformation Studio <ArrowRight size={13} />
            </Link>
          )}
        </Notice>
      )}
      {policy?.rejected && run.state === 'REJECTED' && (
        <Notice tone="warn" icon={Undo2}>
          <b>
            Rejected by {policy.rejected.reviewer} · {dateTime(policy.rejected.at)}.
          </b>{' '}
          Reason: {policy.rejected.reason}{' '}
          <button className="link" style={{ display: 'inline-flex', marginLeft: 6 }} onClick={() => actions.revise()}>
            Re-open for revision <ArrowRight size={13} />
          </button>
        </Notice>
      )}

      {!policy ? (
        <Card className="card-pad">
          <SkeletonRows rows={10} />
        </Card>
      ) : (
        <div className="review-wrap">
        <div className="review">
          {/* ───── rules table ───── */}
          <Card solid>
            <div className="review-filters">
              <div className="seg" role="group" aria-label="Rule filter">
                {(
                  [
                    ['sensitive', 'Sensitive'],
                    ['review', 'Needs review'],
                    ['overridden', 'Overridden'],
                    ['all', 'All fields'],
                  ] as [View, string][]
                ).map(([v, l]) => (
                  <button key={v} className={cx(view === v && 'active')} onClick={() => setView(v)}>
                    {l}
                    <span className="tnum faint">{counts[v]}</span>
                  </button>
                ))}
              </div>
              <select className="select sm" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} aria-label="Filter by decision" style={{ width: 150 }}>
                <option value="">Any decision</option>
                {ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {ACTION_LABEL[a]}
                  </option>
                ))}
              </select>
              <select className="select sm" value={tableFilter} onChange={(e) => setTableFilter(e.target.value)} aria-label="Filter by table" style={{ width: 190 }}>
                <option value="">All tables</option>
                {tables.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <div className="search grow" style={{ minWidth: 160 }}>
                <Search size={14} />
                <input className="input" style={{ height: 30, fontSize: 12.5 }} placeholder="Search field or infoType…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search rules" />
              </div>
            </div>

            <div className="table-wrap review-table">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Field / InfoType</th>
                    <th>Severity · evidence</th>
                    <th>Recommended</th>
                    <th>Your decision</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {grouped.map(([table, list]) => (
                    <Fragment key={table}>
                      <tr className="group">
                        <td colSpan={5}>
                          <span className="mono">{table}</span>
                          <span className="faint"> · {list.length} rule{list.length === 1 ? '' : 's'}</span>
                        </td>
                      </tr>
                      {list.map((r) => (
                        <tr key={r.id} className={cx(openId === r.id && 'selected', r.review_status === 'pending' && 'pending')}>
                          <td>
                            <button className="field-btn" onClick={() => setOpenId(r.id)} title="Open explanation and evidence">
                              <span className="mono">{r.column}</span>
                              {r.scope === 'SPAN' && <Chip tone="ai">in text</Chip>}
                              {r.scope === 'FIELD' && <Chip tone="muted">residual text</Chip>}
                            </button>
                            <div style={{ marginTop: 6 }}>
                              <InfoTag type={r.info_type} />
                            </div>
                          </td>
                          <td>
                            <SeverityBadge severity={r.severity} />
                            <div className="cell-wrap evidence">{r.evidence}</div>
                          </td>
                          <td>
                            <ActionChip action={r.recommended_action} />
                          </td>
                          <td>
                            <div className="row" style={{ gap: 8 }}>
                              <select
                                className={cx('select sm decision', r.action)}
                                value={r.action}
                                disabled={!editable || saving === r.id}
                                onChange={(e) => choose(r, e.target.value as Action)}
                                aria-label={`Decision for ${r.table}.${r.column}`}
                              >
                                {r.allowed.map((a) => (
                                  <option key={a.action} value={a.action} disabled={!a.allowed} title={a.reason}>
                                    {ACTION_LABEL[a.action]}
                                    {!a.allowed ? ' — not allowed' : ''}
                                  </option>
                                ))}
                              </select>
                              {saving === r.id && <LoaderCircle size={14} className="spin" />}
                            </div>
                          </td>
                          <td>
                            {r.review_status === 'pending' ? (
                              <div className="row wrap" style={{ gap: 6 }}>
                                <Chip tone="warn" icon={CircleAlert}>
                                  Needs review
                                </Chip>
                                {editable && (
                                  <button
                                    className="btn btn-ghost btn-sm"
                                    disabled={!!saving}
                                    onClick={() => patch([{ rule_id: r.id, accept_review: true }], `Review recorded for ${r.table}.${r.column}`)}
                                  >
                                    <Check size={13} /> Accept
                                  </button>
                                )}
                              </div>
                            ) : r.overridden ? (
                              <Chip tone="ai" title={r.rationale ?? undefined}>
                                Overridden
                              </Chip>
                            ) : r.review_status === 'accepted' ? (
                              <Chip tone="ok" icon={Check}>
                                Reviewed
                              </Chip>
                            ) : (
                              <span className="faint" style={{ fontSize: 12 }}>
                                {CERTAINTY_LABEL[r.certainty]}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                  {shown.length === 0 && (
                    <tr>
                      <td colSpan={5}>
                        <div className="muted" style={{ padding: 22, textAlign: 'center' }}>
                          {view === 'review' ? 'No decisions are waiting for review.' : 'No rules match these filters.'}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="review-foot">
              <span className="hint">
                {num(shown.length)} of {num(rules.length)} rules · provider: {policy.provider.label}
              </span>
              {editable && counts.review > 0 && (
                <button
                  className="btn btn-ghost btn-sm"
                  disabled={!!saving}
                  onClick={() =>
                    patch(
                      rules.filter((r) => r.review_status === 'pending').map((r) => ({ rule_id: r.id, accept_review: true })),
                      `Accepted ${counts.review} flagged decision${counts.review === 1 ? '' : 's'} as a group`,
                    )
                  }
                >
                  <Check size={13} /> Accept all {counts.review} flagged as a group
                </button>
              )}
            </div>
          </Card>

          {/* ───── summary ───── */}
          <div className="review-side">
            <Card className="rs-summary">
              <CardHead title="Policy Summary" sub={`${policy.objective.label} → ${policy.destination}`} />
              <div className="sum-grid">
                {ACTIONS.map((a) => (
                  <button key={a} className={cx('sum', a, actionFilter === a && 'on')} onClick={() => setActionFilter(actionFilter === a ? '' : a)} title={ACTION_HINT[a]}>
                    <span className="n tnum">{num(policy.summary.actions[a] ?? 0)}</span>
                    <span className="l">{ACTION_LABEL[a]}</span>
                    <span className="f tnum">{num(policy.summary.findings_by_action[a] ?? 0)} values</span>
                  </button>
                ))}
              </div>
              <div className="card-body" style={{ paddingTop: 4 }}>
                <ul className="checks">
                  <li className={policy.summary.unresolved ? 'warn' : 'pass'}>
                    {policy.summary.unresolved ? <CircleAlert size={15} /> : <CheckCircle2 size={15} />}
                    <span>
                      <b>{policy.summary.unresolved}</b> unresolved review decision{policy.summary.unresolved === 1 ? '' : 's'}
                    </span>
                  </li>
                  {policy.checks.map((c) => (
                    <li key={c.id} className={c.status} title={c.detail}>
                      {c.status === 'pass' ? <CheckCircle2 size={15} /> : c.status === 'warn' ? <AlertTriangle size={15} /> : <XCircle size={15} />}
                      <span>{c.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>

            <Card className="purpose rs-purpose">
              <div className="card-pad">
                <div className="row" style={{ gap: 9, marginBottom: 8 }}>
                  <AlertTriangle size={16} style={{ color: 'var(--warning)' }} />
                  <b style={{ fontSize: 13 }}>Business-purpose rationale</b>
                </div>
                <p className="hint">{policy.rationale}</p>
              </div>
            </Card>

            <Card className="rs-approve">
              <div className="card-pad col" style={{ gap: 12 }}>
                {policy.blocking.length > 0 && !approved && (
                  <ul className="blocking">
                    {policy.blocking.map((b, i) => (
                      <li key={i}>
                        <CircleAlert size={14} /> {b}
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  className="btn btn-primary btn-lg btn-block"
                  disabled={!policy.can_approve || approved || !!saving}
                  onClick={() => {
                    setConfirmed(false);
                    setApproveOpen(true);
                  }}
                >
                  {approved ? (
                    <>
                      <BadgeCheck size={17} /> Approved · v{policy.approval?.policy_version}
                    </>
                  ) : (
                    <>
                      Approve Policy <ArrowRight size={17} />
                    </>
                  )}
                </button>
                <button
                  className="btn btn-danger-ghost btn-block"
                  disabled={run.state !== 'AWAITING_APPROVAL' || !!saving}
                  onClick={() => setRejectOpen(true)}
                >
                  <ShieldX size={15} /> Reject / send back
                </button>
                <p className="hint" style={{ textAlign: 'center' }}>
                  Signed in as <b style={{ color: 'var(--text)' }}>{reviewer.name}</b> · {reviewer.role}. Local demo identity — no SSO or separation of
                  duties.
                </p>
              </div>
            </Card>
          </div>
        </div>
        </div>
      )}

      {/* ───── rule drawer ───── */}
      {open && policy && (
        <Drawer
          title={
            <span className="mono">
              {open.table}.{open.column}
            </span>
          }
          sub={`${infoTypeName(open.info_type)} · ${num(open.findings)} values in ${num(open.records)} records`}
          icon={<ShieldCheck size={20} style={{ color: 'var(--brand-hi)', marginTop: 2 }} />}
          onClose={() => setOpenId(null)}
        >
          <div className="row wrap" style={{ gap: 8 }}>
            <InfoTag type={open.info_type} />
            {INFO_TYPES[open.info_type]?.custom && <Chip tone="muted">Custom demo type</Chip>}
            <SeverityBadge severity={open.severity} />
            <Chip tone="ai">{open.provenance === 'gemini' ? 'Gemini suggestion' : 'Rules engine'}</Chip>
            <Chip>{CERTAINTY_LABEL[open.certainty]}</Chip>
          </div>

          <div className="inset" style={{ padding: 14 }}>
            <div className="label" style={{ marginBottom: 6 }}>
              Why this recommendation
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.6 }} className="muted">
              {open.explanation}
            </p>
            <div className="row" style={{ gap: 8, marginTop: 10 }}>
              <span className="faint" style={{ fontSize: 12 }}>
                Recommended
              </span>
              <ActionChip action={open.recommended_action} />
              <span className="faint" style={{ fontSize: 12 }}>
                current
              </span>
              <ActionChip action={open.action} />
            </div>
            <p className="hint mono" style={{ marginTop: 8, fontSize: 11.5 }}>
              output: {open.output_type}
            </p>
          </div>

          <div className="inset" style={{ padding: 14 }}>
            <div className="label" style={{ marginBottom: 6 }}>
              Evidence
            </div>
            <p style={{ fontSize: 13 }}>{open.evidence}</p>
            {open.sample_masked.length > 0 && (
              <ul className="samples">
                {open.sample_masked.map((s, i) => (
                  <li key={i} className="mono">
                    {s}
                  </li>
                ))}
              </ul>
            )}
            <p className="hint" style={{ marginTop: 8 }}>
              Samples are masked; raw values are never stored in policy metadata or sent to a model.
            </p>
          </div>

          <div>
            <div className="label" style={{ marginBottom: 8 }}>
              Allowed actions under hard policy
            </div>
            <div className="col" style={{ gap: 8 }}>
              {open.allowed.map((a) => (
                <div key={a.action} className={cx('allow', a.allowed ? 'yes' : 'no', open.action === a.action && 'current')}>
                  <div className="row" style={{ gap: 9 }}>
                    <ActionChip action={a.action} />
                    {a.allowed ? (
                      <Chip tone="ok">Allowed{a.requires_rationale ? ' · rationale required' : ''}</Chip>
                    ) : (
                      <Chip tone="bad">Blocked by policy</Chip>
                    )}
                    <span className="grow" />
                    {a.allowed && editable && open.action !== a.action && (
                      <button className="btn btn-ghost btn-sm" onClick={() => choose(open, a.action)} disabled={!!saving}>
                        Choose
                      </button>
                    )}
                    {!a.allowed && editable && (
                      <button
                        className="btn btn-quiet btn-sm"
                        disabled={!!saving}
                        title="Send this choice to the engine to see the policy gate reject it"
                        onClick={() => patch([{ rule_id: open.id, action: a.action, rationale: 'Demonstration of the policy gate' }], 'Applied')}
                      >
                        Attempt anyway
                      </button>
                    )}
                  </div>
                  <p className="hint" style={{ marginTop: 6 }}>
                    {a.reason}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {open.rationale && (
            <Notice tone="ai">
              <b>Analyst rationale.</b> {open.rationale}
            </Notice>
          )}

          <button
            className="btn btn-ghost"
            disabled={whyBusy}
            onClick={async () => {
              setWhyBusy(true);
              try {
                setWhy(await api.assistant(run.id, { intent: 'why_recommendation', rule_id: open.id }));
              } catch {
                setWhy(null);
              } finally {
                setWhyBusy(false);
              }
            }}
          >
            {whyBusy ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} style={{ color: 'var(--ai)' }} />}
            Ask the assistant: why this recommendation?
          </button>
          {why && (
            <Notice tone="ai">
              <p>{why.answer}</p>
              {why.bullets.length > 0 && (
                <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                  {why.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              )}
            </Notice>
          )}
        </Drawer>
      )}

      {/* ───── AI explanation drawer ───── */}
      {explainOpen && policy && (
        <Drawer
          title="How this plan was produced"
          sub={policy.provider.label}
          icon={<Sparkles size={20} style={{ color: 'var(--ai)', marginTop: 2 }} />}
          onClose={() => setExplainOpen(false)}
        >
          <Notice tone="ai">{policy.rationale}</Notice>
          <div className="inset" style={{ padding: 14 }}>
            <div className="label" style={{ marginBottom: 8 }}>
              Who decides what
            </div>
            <ul className="plain-list">
              <li>
                <b>Detectors</b> find and classify values with deterministic patterns and checksums.
              </li>
              <li>
                <b>{policy.provider.mode === 'gemini' ? 'Gemini' : 'The rules provider'}</b> proposes an action per field from the business objective —
                using masked evidence only.
              </li>
              <li>
                <b>The hard policy gate</b> validates every proposal and every analyst edit. Disallowed choices are rejected server-side.
              </li>
              <li>
                <b>You</b> approve an exact version. The assistant can never approve, transform or publish.
              </li>
            </ul>
          </div>
          <div className="inset" style={{ padding: 14 }}>
            <div className="label" style={{ marginBottom: 8 }}>
              Protection methods
            </div>
            <div className="col" style={{ gap: 10 }}>
              {ACTIONS.map((a) => (
                <div key={a} className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                  <ActionChip action={a} />
                  <span className="hint">{ACTION_HINT[a]}</span>
                </div>
              ))}
            </div>
          </div>
          <Notice tone="warn">
            Protected does not mean anonymous. Pseudonymised or encrypted data can still be personal data, and combinations of retained fields may
            re-identify individuals.
          </Notice>
        </Drawer>
      )}

      {/* ───── rationale modal ───── */}
      {pending && (
        <Modal
          title={`Override to ${ACTION_LABEL[pending.action]}`}
          sub={
            <>
              <span className="mono">
                {pending.rule.table}.{pending.rule.column}
              </span>{' '}
              · recommended {ACTION_LABEL[pending.rule.recommended_action]}
            </>
          }
          onClose={() => setPending(null)}
          foot={
            <>
              <button className="btn btn-ghost" onClick={() => setPending(null)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={rationale.trim().length < 10 || !!saving}
                onClick={async () => {
                  const ok = await patch(
                    [{ rule_id: pending.rule.id, action: pending.action, rationale: rationale.trim() }],
                    `${pending.rule.table}.${pending.rule.column} → ${ACTION_LABEL[pending.action]}`,
                  );
                  if (ok) setPending(null);
                }}
              >
                {saving && <LoaderCircle size={15} className="spin" />} Record override
              </button>
            </>
          }
        >
          <Notice tone="warn">{pending.rule.allowed.find((a) => a.action === pending.action)?.reason}</Notice>
          <div className="field">
            <label className="label" htmlFor="rationale">
              Rationale <span className="faint">(required, at least 10 characters — stored in the audit trail)</span>
            </label>
            <textarea
              id="rationale"
              className="textarea"
              autoFocus
              value={rationale}
              maxLength={400}
              onChange={(e) => setRationale(e.target.value)}
              placeholder="Why is this action justified for the stated business purpose?"
            />
          </div>
          {approved && <p className="hint">Saving creates a new policy version and invalidates the current approval.</p>}
        </Modal>
      )}

      {/* ───── approve modal ───── */}
      {approveOpen && policy && (
        <Modal
          title="Approve protection policy"
          sub="Approval applies to exactly this version, source snapshot, objective and destination."
          icon={<ShieldCheck size={24} style={{ color: 'var(--success)', marginTop: 2 }} />}
          onClose={() => setApproveOpen(false)}
          foot={
            <>
              <button className="btn btn-ghost" onClick={() => setApproveOpen(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" disabled={!confirmed || saving === 'approve'} onClick={approve}>
                {saving === 'approve' && <LoaderCircle size={15} className="spin" />} Approve version {policy.version}
              </button>
            </>
          }
        >
          <dl className="kv inset">
            <dt>Run</dt>
            <dd className="mono">{run.id}</dd>
            <dt>Policy version</dt>
            <dd className="mono">v{policy.version}</dd>
            <dt>Source snapshot</dt>
            <dd className="mono">{shortHash(run.snapshot_hash, 24)}</dd>
            <dt>Objective</dt>
            <dd>{policy.objective.label}</dd>
            <dt>Destination</dt>
            <dd className="mono">{policy.destination}</dd>
            <dt>Decisions</dt>
            <dd>
              <span className="row wrap" style={{ gap: 6 }}>
                {ACTIONS.map((a) => (
                  <span key={a} className="row" style={{ gap: 5 }}>
                    <ActionChip action={a} />
                    <span className="tnum">{policy.summary.actions[a] ?? 0}</span>
                  </span>
                ))}
              </span>
            </dd>
            <dt>Overrides</dt>
            <dd>{policy.summary.overrides}</dd>
            <dt>Reviewer</dt>
            <dd>
              {reviewer.name} · {reviewer.role}
            </dd>
          </dl>
          <div className="field">
            <label className="label" htmlFor="note">
              Note <span className="faint">(optional)</span>
            </label>
            <input id="note" className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Approved for the Q4 churn study" />
          </div>
          <label className="check">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>I reviewed this exact version. Any later change to the policy, source, objective or destination will require a new approval.</span>
          </label>
          <p className="hint">The approval is written as an append-only demo audit event. Local storage is not tamper-evident.</p>
        </Modal>
      )}

      {/* ───── reject modal ───── */}
      {rejectOpen && (
        <Modal
          title="Reject and send back"
          sub="The run stays blocked until the plan is revised and approved."
          onClose={() => setRejectOpen(false)}
          foot={
            <>
              <button className="btn btn-ghost" onClick={() => setRejectOpen(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" disabled={reason.trim().length < 5 || saving === 'reject'} onClick={reject}>
                {saving === 'reject' && <LoaderCircle size={15} className="spin" />} Reject policy
              </button>
            </>
          }
        >
          <div className="field">
            <label className="label" htmlFor="reason">
              Reason
            </label>
            <textarea id="reason" className="textarea" autoFocus maxLength={400} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What needs to change before this can be approved?" />
          </div>
        </Modal>
      )}
    </>
  );
}
