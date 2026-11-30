'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Cpu,
  Database,
  DatabaseZap,
  Download,
  Eye,
  EyeOff,
  FileJson,
  Fingerprint,
  Hash,
  KeyRound,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Plus,
  RotateCcw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Table2,
  UserCheck,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Chip, Drawer, MaskedText, Meter, Notice, SkeletonRows } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, dateTime, num, shortHash } from '@/lib/format';
import { ACTION_DONE, ACTION_LABEL, METHODS, METHOD_META, STATE_LABEL, infoTypeLabel, infoTypeName, isActive, reached } from '@/lib/meta';
import type { Action, Method, Policy, PolicyRule, PreviewCell, PreviewColumn, ProtectedCell, SourceSummary } from '@/lib/types';

const METHOD_ICON: Record<Method, LucideIcon> = { HASH: Hash, MASK: EyeOff, ENCRYPT: LockKeyhole };
const sensitive = (r: PolicyRule) => r.info_type !== 'NON_SENSITIVE' && r.info_type !== 'FREE_TEXT';

/* ───────────────────────────── small pieces ───────────────────────────── */

function MethodPill({ action, small }: { action: Action | 'MIXED'; small?: boolean }) {
  const label = action === 'MIXED' ? 'Per type' : ACTION_LABEL[action];
  return <span className={cx('mpill', action, small && 'sm')}>{label}</span>;
}

/** Protected value: whole-cell colour for column rules, per-span colour inside free text. Text nodes only. */
function ProtectedValue({ cell }: { cell: ProtectedCell }) {
  const text = cell.display ?? (cell.value === null || cell.value === undefined ? null : String(cell.value));
  if (text === null) return <span className="null">null</span>;
  if (cell.action !== 'MIXED' && cell.action !== 'RETAIN') return <span className={cx('pv', cell.action)}>{text}</span>;
  const tokens = [...(cell.tokens ?? [])].filter((t) => t.end > t.start).sort((a, b) => a.start - b.start);
  if (!tokens.length) return <>{text}</>;
  const out: React.ReactNode[] = [];
  let cur = 0;
  tokens.forEach((t, i) => {
    const s = Math.max(cur, Math.min(text.length, t.start));
    const e = Math.max(s, Math.min(text.length, t.end));
    if (s > cur) out.push(text.slice(cur, s));
    if (e > s)
      out.push(
        <span key={i} className={cx('pv', t.action)} title={`${infoTypeLabel(t.info_type)} · ${ACTION_DONE[t.action]}`}>
          {text.slice(s, e)}
        </span>,
      );
    cur = e;
  });
  if (cur < text.length) out.push(text.slice(cur));
  return <>{out}</>;
}

/** Fixed-position popover anchored to an element; closes on outside click / Escape. */
function Popover({ anchor, onClose, children }: { anchor: HTMLElement; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const w = 372;
    const h = ref.current?.offsetHeight ?? 320;
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2));
    const below = r.bottom + 10;
    const top = below + h > window.innerHeight - 12 ? Math.max(12, r.top - h - 10) : below;
    setPos({ left, top });
  }, [anchor, children]);
  useEffect(() => {
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('mousedown', down);
    window.addEventListener('keydown', key);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('mousedown', down);
      window.removeEventListener('keydown', key);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);
  return createPortal(
    <div ref={ref} className="mpop" role="dialog" style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, opacity: pos ? 1 : 0 }}>
      {children}
    </div>,
    document.body,
  );
}

/* ───────────────────────────── page ───────────────────────────── */

export default function WorkspacePage() {
  const { run, runLoading, backend, health, adoptRun, refreshRun, fail, toast } = useApp();
  const { data: sources } = useAsync(() => api.sources(), [run?.id], backend === 'up');

  const [draft, setDraft] = useState(false);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [table, setTable] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [reveal, setReveal] = useState(false);
  const [rows, setRows] = useState(10);
  const [busy, setBusy] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [openCol, setOpenCol] = useState<{ name: string; el: HTMLElement } | null>(null);
  const [destView, setDestView] = useState<'rows' | 'passport'>('rows');
  const [checksOpen, setChecksOpen] = useState(false);
  const [sensFirst, setSensFirst] = useState(true);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);

  // arriving from Connectors with a dataset picked → start a fresh run on it
  const router = useRouter();
  const wanted = useSearchParams().get('source');
  useEffect(() => {
    if (wanted) {
      setSourceId(wanted);
      setDraft(true);
    }
  }, [wanted]);

  // as many rows as the viewport comfortably holds, so the whole flow sits on one screen
  useEffect(() => {
    const fit = () => setRows(Math.max(6, Math.min(14, Math.floor((window.innerHeight - (window.innerHeight <= 960 ? 524 : 566)) / 38))));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const setup = !run || draft;
  const source: SourceSummary | null = useMemo(() => {
    if (!sources?.length) return null;
    if (!setup && run) return sources.find((s) => s.id === run.source.id) ?? null;
    return sources.find((s) => s.id === sourceId) ?? sources.find((s) => s.kind === 'sqlite_seeded') ?? sources[0];
  }, [sources, setup, run, sourceId]);

  const tables = useMemo(() => (setup ? source?.tables.map((t) => t.name) ?? [] : run?.tables.map((t) => t.name) ?? []), [setup, source, run]);
  useEffect(() => {
    if (tables.length && (!table || !tables.includes(table))) setTable(tables[0]);
  }, [tables, table]);
  useEffect(() => {
    setPage(1);
    setOpenCol(null);
  }, [table, run?.id, setup]);

  const hasPolicy = !setup && reached(run?.state, 'AWAITING_APPROVAL');
  const written = !setup && run?.state === 'PUBLISHED';
  const active = !setup && isActive(run?.state);

  // before a plan exists we only have the source table; afterwards the engine returns both sides aligned
  const { data: srcPage } = useAsync(
    () => api.sourcePreview(source!.id, table!, { page, page_size: rows, reveal }),
    [source?.id, table, page, rows, reveal],
    !!source && !!table && !hasPolicy,
  );
  const { data: preview, loading: previewLoading } = useAsync(
    () => api.preview(run!.id, { table: table ?? undefined, page, page_size: rows, reveal }),
    [run?.id, run?.state, run?.policy_version, table, page, rows, reveal],
    hasPolicy && !!table,
  );
  const { data: policy, setData: setPolicy } = useAsync<Policy>(() => api.policy(run!.id), [run?.id, run?.policy_version, run?.state], hasPolicy);
  const { data: validation } = useAsync(() => api.validation(run!.id), [run?.id, run?.state], !setup && reached(run?.state, 'VALIDATING'));
  const { data: passport } = useAsync(() => api.passport(run!.id), [run?.id, run?.policy_version, run?.state], hasPolicy && destView === 'passport');

  const sync = (from: 'l' | 'r') => () => {
    const a = from === 'l' ? left.current : right.current;
    const b = from === 'l' ? right.current : left.current;
    if (a && b && Math.abs(b.scrollLeft - a.scrollLeft) > 1) b.scrollLeft = a.scrollLeft;
  };

  /* ───── actions ───── */
  const guard = useCallback(
    async <T,>(name: string, fn: () => Promise<T>): Promise<T | null> => {
      setBusy(name);
      try {
        return await fn();
      } catch (e) {
        if (e instanceof ApiError && e.code === 'POLICY_VIOLATION') toast('bad', 'Not allowed by policy', e.message);
        else fail(e);
        return null;
      } finally {
        setBusy(null);
      }
    },
    [fail, toast],
  );

  const scan = () =>
    guard('scan', async () => {
      if (!source) return;
      const created = await api.createRun({
        source_id: source.id,
        objective: 'churn_analytics',
        destination: { type: 'sqlite' },
        options: { auto_recommend: true },
      });
      adoptRun(created);
      setDraft(false);
      // the run now owns the dataset choice — drop it from the URL so a reload shows this run
      if (wanted) router.replace('/workspace', { scroll: false });
      adoptRun(await api.scan(created.id));
    });

  const afterPolicy = async (next: Policy) => {
    setPolicy(next);
    await refreshRun();
  };
  const applyAll = (m: Method | 'RECOMMENDED') => guard(`all-${m}`, async () => run && afterPolicy(await api.applyAll(run.id, m)));
  const setRule = (ruleId: string, action: Action) =>
    guard(ruleId, async () => {
      if (!run) return;
      // choosing a method for a flagged item is the human decision; unflagged rules must not carry a review
      const flagged = policy?.rules.find((r) => r.id === ruleId)?.review_status === 'pending';
      await afterPolicy(await api.patchPolicy(run.id, { changes: [{ rule_id: ruleId, action, ...(flagged ? { accept_review: true } : {}) }] }));
    });
  const acceptAll = () =>
    guard('accept', async () => {
      if (!run || !policy) return;
      const changes = policy.rules.filter((r) => r.review_status === 'pending').map((r) => ({ rule_id: r.id, accept_review: true }));
      await afterPolicy(await api.patchPolicy(run.id, { changes }));
    });
  const approveAndWrite = () =>
    guard('write', async () => {
      if (!run || !policy) return;
      adoptRun(await api.approve(run.id, policy.version));
      adoptRun(await api.transform(run.id, { auto_publish: true }));
    });
  const retry = () => guard('retry', async () => run && adoptRun(await api.retry(run.id)));
  const cancel = () => guard('cancel', async () => run && adoptRun(await api.cancel(run.id)));

  /* ───── derived ───── */
  const sensitiveRules = useMemo(() => policy?.rules.filter(sensitive) ?? [], [policy]);
  const pending = useMemo(() => policy?.rules.filter((r) => r.review_status === 'pending') ?? [], [policy]);
  const preset: Method | 'RECOMMENDED' | 'CUSTOM' = useMemo(() => {
    if (!sensitiveRules.length) return 'RECOMMENDED';
    if (sensitiveRules.every((r) => r.action === r.recommended_action)) return 'RECOMMENDED';
    const decided = sensitiveRules.filter((r) => r.action !== 'RETAIN');
    for (const m of METHODS) if (decided.length && decided.every((r) => r.action === m)) return m;
    return 'CUSTOM';
  }, [sensitiveRules]);
  const warnings = policy?.checks.filter((c) => c.status === 'warn') ?? [];
  const editable = !!policy?.editable && run?.state !== 'PUBLISHED' && !active;
  const sensitiveCols = preview?.columns.filter((c) => c.scope !== 'NONE').length ?? 0;

  const stats = run?.stats;
  const scanPct = stats && stats.records_total ? stats.records_scanned / stats.records_total : 0;
  const writePct = stats?.transform && stats.transform.rows_total ? stats.transform.rows_processed / stats.transform.rows_total : 0;
  const failed = !setup && (run?.state === 'FAILED' || run?.state === 'VALIDATION_FAILED' || run?.state === 'CANCELLED');

  const step = setup ? 0 : !run ? 0 : run.state === 'PUBLISHED' ? 4 : reached(run.state, 'APPROVED') ? 3 : hasPolicy ? 2 : 1;
  const agentLine = (() => {
    if (setup) return 'Reads every row, tags sensitive columns and proposes a method for each. Nothing is written until it is approved.';
    if (!run) return '';
    switch (run.state) {
      case 'SOURCE_READY':
        return 'Starting…';
      case 'SCANNING':
        return `Reading ${num(stats?.records_scanned)} of ${num(stats?.records_total)} rows.`;
      case 'SCANNED':
      case 'POLICY_PROPOSED':
        return 'Classifying columns…';
      case 'AWAITING_APPROVAL':
        return `${num(stats?.fields_with_findings)} of ${num(stats?.fields_total)} columns contain sensitive data. The table on the right is what will be written.`;
      case 'APPROVED':
        return 'Starting the write…';
      case 'TRANSFORMING':
        return `Writing ${num(stats?.transform?.rows_processed)} of ${num(stats?.transform?.rows_total)} rows.`;
      case 'VALIDATING':
      case 'READY_TO_PUBLISH':
      case 'PUBLISHING':
        return 'Validating output.';
      case 'PUBLISHED':
        return `${num(stats?.publish?.rows)} rows written · ${stats?.validation.passed}/${stats?.validation.total} checks passed.`;
      case 'VALIDATION_FAILED':
        return 'Validation failed. Nothing was written to the destination.';
      case 'CANCELLED':
        return 'Stopped. Nothing was written.';
      default:
        return run.waiting_on.message;
    }
  })();

  const cols = hasPolicy ? preview?.columns ?? [] : [];
  const srcCols = hasPolicy ? preview?.columns.map((c) => ({ name: c.name })) ?? [] : srcPage?.columns ?? [];
  const srcRows: { row_id: number; cells: PreviewCell[] }[] = hasPolicy
    ? preview?.rows.map((r) => ({ row_id: r.row_id, cells: r.original })) ?? []
    : srcPage?.rows ?? [];
  const total = hasPolicy ? preview?.total_rows ?? 0 : srcPage?.total_rows ?? 0;
  const pages = Math.max(1, Math.ceil(total / rows));
  const openColumn = openCol ? cols.find((c) => c.name === openCol.name) ?? null : null;
  // view option: bring protected columns to the front so they are visible without scrolling
  const order = useMemo(() => {
    const idx = srcCols.map((_, i) => i);
    if (!hasPolicy || !sensFirst || !cols.length) return idx;
    return [...idx.filter((i) => cols[i]?.scope !== 'NONE'), ...idx.filter((i) => cols[i]?.scope === 'NONE')];
  }, [srcCols, cols, hasPolicy, sensFirst]);
  const wide = (i: number) => cols[i]?.scope === 'SPAN';
  // both tables keep the same fixed height (header + rows) so the three panes and the HITL bar stay on one screen
  const gridH = 54 + rows * 38;
  const slmOn = health?.integrations.slm.status === 'active';

  return (
    <>
      {/* ───── hero strip ───── */}
      <section className="card ws-hero" aria-label="Job">
        <div className="art" aria-hidden />
        <div className="overline">
          {setup ? 'New job' : `Job ${run?.short_id ?? ''}`}
          {source?.classification ? ` · ${source.classification}` : ''}
        </div>
        <h1>
          <span className="ellipsis">{source?.name ?? 'Select a dataset'}</span>
          <span className="to" aria-hidden>
            →
          </span>
          <em className="mono">{!setup && run ? run.destination.dataset : 'protected copy'}</em>
        </h1>
        <p className="tnum">
          {setup
            ? source
              ? `${num(source.table_count)} table${source.table_count === 1 ? '' : 's'} · ${num(source.row_count)} rows · ${source.engine_label}`
              : ''
            : run
              ? `${num(run.tables.length)} table${run.tables.length === 1 ? '' : 's'} · ${num(run.stats.records_total)} rows · ${STATE_LABEL[run.state]}${run.policy_version ? ` · policy v${run.policy_version}` : ''}`
              : ''}
        </p>
      </section>

      {/* ───── read → agent → write ───── */}
      <div className={cx('flow', !setup && run?.state === 'SCANNING' && 'reading', !setup && (run?.state === 'TRANSFORMING' || run?.state === 'PUBLISHING') && 'writing')}>
        {/* source */}
        <section className="card solid pane" aria-label="Source table">
          <header className="pane-head">
            <span className="pane-ico">
              <Database size={18} strokeWidth={1.7} />
            </span>
            <div className="grow">
              <div className="pane-k">Source · read only</div>
              {setup ? (
                <select className="pane-select" value={source?.id ?? ''} onChange={(e) => setSourceId(e.target.value)} aria-label="Dataset">
                  {(sources ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="pane-title ellipsis">{run?.source.name}</div>
              )}
            </div>
            {source?.classification && (
              <Chip tone="bad" title="Classification tier declared by the data owner">
                {source.classification}
              </Chip>
            )}
            <button className={cx('icon-btn', reveal && 'on')} onClick={() => setReveal((v) => !v)} title={reveal ? 'Mask source values' : 'Show source values (logged)'} aria-pressed={reveal}>
              {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </header>
          <div className="pane-tabs" role="tablist" aria-label="Tables">
            {tables.map((t) => (
              <button key={t} role="tab" aria-selected={t === table} className={cx(t === table && 'on')} onClick={() => setTable(t)}>
                <Table2 size={13} />
                <span className="mono">{t}</span>
              </button>
            ))}
            {setup && (
              <Link href="/connectors" className="add">
                <Plus size={13} /> Add dataset
              </Link>
            )}
          </div>
          <div className="grid-wrap" style={{ height: gridH }} ref={left} onScroll={sync('l')}>
            {!srcRows.length ? (
              <SkeletonRows rows={rows} />
            ) : (
              <table className="grid">
                <thead>
                  <tr>
                    {order.map((i) => {
                      const c = srcCols[i];
                      const meta = cols[i];
                      return (
                        <th key={c.name}>
                          <span className="mono">{c.name}</span>
                          {meta && meta.scope !== 'NONE' && (
                            <span className="it" title={meta.info_types.map(infoTypeName).join(', ')}>
                              {meta.info_types.length > 1 ? `${meta.info_types.length} types in text` : infoTypeLabel(meta.info_types[0])}
                            </span>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {srcRows.map((r) => (
                    <tr key={r.row_id} className={hover === r.row_id ? 'hot' : undefined} onMouseEnter={() => setHover(r.row_id)} onMouseLeave={() => setHover(null)}>
                      {order.map((i) => (
                        <td key={i}>
                          <div className={cx('clip', wide(i) && 'wide')}>
                            <MaskedText value={r.cells[i]?.value} spans={r.cells[i]?.spans} />
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <footer className="pane-foot">
            <span className="tnum">
              {num(total)} rows{source ? ` · ${source.engine_label}` : ''}
            </span>
            {hasPolicy && (
              <label className="sf">
                <input type="checkbox" checked={sensFirst} onChange={(e) => setSensFirst(e.target.checked)} />
                Sensitive columns first
              </label>
            )}
            <span className="pager">
              <button className="icon-btn" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous rows">
                <ChevronLeft size={15} />
              </button>
              <span className="tnum">
                {num(page)} / {num(pages)}
              </span>
              <button className="icon-btn" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next rows">
                <ChevronRight size={15} />
              </button>
            </span>
          </footer>
        </section>

        {/* agent */}
        <section className="card agent" aria-label="Agent">
          <span className="port read" aria-hidden>
            <i />
            <b>READ</b>
          </span>
          <span className="port write" aria-hidden>
            <i />
            <b>WRITE</b>
          </span>
          <div className={cx('orb', active && 'busy', written && 'done')}>
            <div className="orb-art" aria-hidden />
            {active && <i className="orb-ring" aria-hidden />}
          </div>
          <h2>Agent</h2>
          <span className="slm" title={health?.ai.detail}>
            <Cpu size={13} /> {slmOn ? health?.ai.model ?? 'Local model' : 'Rules engine'}
          </span>
          <ol className="steps" aria-label="Progress">
            {['Read', 'Classify', 'Review', 'Write'].map((s, i) => (
              <li key={s} className={cx(step > i && 'done', step === i && !setup && 'now', failed && step === i && 'bad')}>
                <i>{step > i ? <Check size={11} strokeWidth={3} /> : i + 1}</i>
                {s}
              </li>
            ))}
          </ol>
          <p className="say" aria-live="polite">
            {agentLine}
          </p>
          {!setup && run?.state === 'SCANNING' && <Meter value={scanPct} tone="info" live label="Rows read" />}
          {!setup && run?.state === 'TRANSFORMING' && <Meter value={writePct} tone="ok" live label="Rows written" />}
          {written && stats?.transform && (
            <dl className="tally" aria-label="Values protected">
              {METHODS.map((m) => (
                <div key={m} className={m}>
                  <dt>{ACTION_DONE[m]}</dt>
                  <dd className="tnum">{num(stats.transform?.action_counts[m] ?? 0)}</dd>
                </div>
              ))}
            </dl>
          )}

          {hasPolicy && !written && !reached(run?.state, 'APPROVED') && (
            <div className="methods" role="radiogroup" aria-label="Protection method for every sensitive column">
              <div className="methods-k">Protect sensitive columns with</div>
              <button role="radio" aria-checked={preset === 'RECOMMENDED'} className={cx('method REC', preset === 'RECOMMENDED' && 'on')} disabled={!editable || !!busy} onClick={() => applyAll('RECOMMENDED')}>
                <Sparkles size={16} />
                <span>
                  <b>Recommended</b>
                  <small>Policy default per column</small>
                </span>
              </button>
              {METHODS.map((m) => {
                const Icon = METHOD_ICON[m];
                return (
                  <button key={m} role="radio" aria-checked={preset === m} className={cx('method', m, preset === m && 'on')} disabled={!editable || !!busy} onClick={() => applyAll(m)} title={METHOD_META[m].blurb}>
                    {busy === `all-${m}` ? <LoaderCircle size={16} className="spin" /> : <Icon size={16} />}
                    <span>
                      <b>{METHOD_META[m].label}</b>
                      <small>{METHOD_META[m].traits}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {setup && (
            <button className="btn btn-primary btn-lg btn-block" onClick={scan} disabled={!source || !!busy || backend !== 'up'}>
              {busy === 'scan' ? <LoaderCircle size={16} className="spin" /> : <ScanSearch size={17} />}
              Scan with agent
            </button>
          )}
          {active && run?.state !== 'PUBLISHING' && (
            <button className="btn btn-ghost btn-sm" onClick={cancel} disabled={!!busy}>
              <Ban size={13} /> Stop
            </button>
          )}
        </section>

        {/* destination */}
        <section className={cx('card solid pane dest', written && 'written')} aria-label="Destination table">
          <header className="pane-head">
            <span className="pane-ico">
              <DatabaseZap size={18} strokeWidth={1.7} />
            </span>
            <div className="grow">
              <div className="pane-k">Destination · {written ? 'written' : hasPolicy ? 'preview' : 'empty'}</div>
              <div className="pane-title ellipsis mono">{run && !setup ? `${run.destination.dataset}.${table ?? ''}` : 'protected table'}</div>
            </div>
            {hasPolicy && (
              <div className="seg" role="group" aria-label="Destination view">
                <button className={cx(destView === 'rows' && 'active')} onClick={() => setDestView('rows')}>
                  Rows
                </button>
                <button className={cx(destView === 'passport' && 'active')} onClick={() => setDestView('passport')}>
                  <Fingerprint size={13} /> Passport
                </button>
              </div>
            )}
          </header>
          <div className="pane-tabs dest-legend" aria-hidden={!hasPolicy}>
            {hasPolicy ? (
              <>
                {METHODS.map((m) => (
                  <span key={m} className="lg">
                    <i className={m} /> {METHOD_META[m].done}
                  </span>
                ))}
                <span className="lg">
                  <i className="RETAIN" /> Kept
                </span>
                <span className="hint-click">Click a column to change its method</span>
              </>
            ) : (
              <span className="faint">The protected copy of the selected table appears here.</span>
            )}
          </div>

          {destView === 'passport' && hasPolicy ? (
            <div className="grid-wrap passport" style={{ height: gridH }}>
              {!passport ? (
                <SkeletonRows rows={rows} />
              ) : (
                <>
                  <dl className="pp-facts">
                    <div>
                      <dt>Source</dt>
                      <dd>
                        {passport.source.name} · {passport.source.classification ?? 'unclassified'}
                      </dd>
                    </div>
                    <div>
                      <dt>Snapshot</dt>
                      <dd className="mono">{shortHash(passport.source.snapshot_hash, 12)}</dd>
                    </div>
                    <div>
                      <dt>Policy</dt>
                      <dd>
                        v{passport.policy?.version ?? '—'}
                        {passport.policy?.approved_by ? ` · approved by ${passport.policy.approved_by}` : ' · not approved yet'}
                      </dd>
                    </div>
                    <div>
                      <dt>Keys</dt>
                      <dd className="mono">
                        {passport.engine.key_ids.encryption} · {passport.engine.key_ids.pseudonym}
                      </dd>
                    </div>
                  </dl>
                  <table className="grid">
                    <thead>
                      <tr>
                        <th>Column</th>
                        <th>InfoType</th>
                        <th>Method</th>
                        <th>Joinable</th>
                        <th>Reversible</th>
                        <th>Stored as</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(passport.tables.find((t) => t.name === table) ?? passport.tables[0])?.columns.map((c) => (
                        <tr key={c.name}>
                          <td className="mono">{c.name}</td>
                          <td>{c.info_types.length ? c.info_types.map(infoTypeLabel).join(', ') : <span className="faint">—</span>}</td>
                          <td>
                            <MethodPill action={c.method} small />
                          </td>
                          <td>{c.joinable ? <Check size={14} className="yes" /> : <span className="faint">—</span>}</td>
                          <td>{c.reversible ? <KeyRound size={14} className="key" /> : <span className="faint">—</span>}</td>
                          <td className="mono faint">{c.output_format}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          ) : (
            <div className="grid-wrap" style={{ height: gridH }} ref={right} onScroll={sync('r')}>
              {!hasPolicy ? (
                <div className="dest-empty">
                  <div className="ghost" aria-hidden />
                  <b>{setup ? 'Nothing written yet' : active ? 'Reading source…' : failed ? 'Nothing was written' : 'Waiting for scan'}</b>
                  <span>Run a scan to generate the protected version of this table.</span>
                </div>
              ) : !preview ? (
                <SkeletonRows rows={rows} />
              ) : (
                <table className="grid" style={{ opacity: previewLoading ? 0.55 : 1 }}>
                  <thead>
                    <tr>
                      {order.map((i) => cols[i]).filter(Boolean).map((c) => (
                        <th key={c.name}>
                          {c.scope === 'NONE' ? (
                            <>
                              <span className="mono">{c.name}</span>
                              <span className="it keep">kept</span>
                            </>
                          ) : (
                            <button
                              className={cx('colbtn', c.action, c.needs_review && 'flag', openCol?.name === c.name && 'open')}
                              onClick={(e) => setOpenCol(openCol?.name === c.name ? null : { name: c.name, el: e.currentTarget })}
                              aria-haspopup="dialog"
                              aria-label={`${c.name}: ${c.action === 'MIXED' ? 'per type' : ACTION_LABEL[c.action]}. Change method`}
                            >
                              <span className="mono">{c.name}</span>
                              <span className="row" style={{ gap: 5 }}>
                                <MethodPill action={c.action} small />
                                {c.join_key && <Link2 size={12} className="jk" aria-label="join key" />}
                                {c.needs_review && <CircleAlert size={12} className="fl" aria-label="needs your decision" />}
                                <ChevronDown size={12} className="chev" />
                              </span>
                            </button>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.row_id} className={hover === r.row_id ? 'hot' : undefined} onMouseEnter={() => setHover(r.row_id)} onMouseLeave={() => setHover(null)}>
                        {order.map((i) =>
                          r.protected[i] ? (
                            <td key={i}>
                              <div className={cx('clip', wide(i) && 'wide')}>
                                <ProtectedValue cell={r.protected[i]} />
                              </div>
                            </td>
                          ) : null,
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
          <footer className="pane-foot">
            {written ? (
              <>
                <button className="link-btn ok" onClick={() => setChecksOpen(true)}>
                  <CheckCircle2 size={14} /> {stats?.validation.passed}/{stats?.validation.total} checks passed
                </button>
                <span className="row" style={{ gap: 6 }}>
                  <a className="btn btn-ghost btn-sm" href={api.exportUrl(run!.id, 'xlsx')} download>
                    <Download size={13} /> Excel
                  </a>
                  <a className="btn btn-ghost btn-sm" href={api.exportUrl(run!.id, 'csv')} download>
                    <Download size={13} /> CSV
                  </a>
                  <a className="btn btn-ghost btn-sm" href={api.passportUrl(run!.id)} download title="Metadata passport (JSON)">
                    <FileJson size={13} /> Passport
                  </a>
                </span>
              </>
            ) : hasPolicy ? (
              <>
                <span>
                  {preview?.mode === 'written' ? 'Staged output' : 'Preview · not written'} · {num(sensitiveCols)} protected column
                  {sensitiveCols === 1 ? '' : 's'} in this table
                </span>
                {validation && validation.status === 'failed' && (
                  <button className="link-btn bad" onClick={() => setChecksOpen(true)}>
                    <XCircle size={14} /> See failed checks
                  </button>
                )}
              </>
            ) : (
              <span className="faint">{run && !setup ? run.destination.label : 'Protected SQLite'}</span>
            )}
          </footer>
        </section>
      </div>

      {/* ───── review bar ───── */}
      <section className={cx('card hitl', hasPolicy && !written && pending.length > 0 && 'ask', written && 'done', failed && 'bad')} aria-label="Review">
        <span className="hitl-ico">
          <UserCheck size={20} strokeWidth={1.7} />
        </span>
        <div className="hitl-k">
          <b>{health?.reviewer.name ?? 'Data Steward'}</b>
          <span>{health?.reviewer.role ?? 'Privacy Office'}</span>
        </div>

        <div className="hitl-mid">
          {setup || (!hasPolicy && !failed) ? (
            <p>No pending decisions. Writes require approval.</p>
          ) : failed ? (
            <p>
              <b>{run?.state === 'VALIDATION_FAILED' ? 'Validation failed. Nothing was written.' : run?.state === 'CANCELLED' ? 'Run stopped.' : 'Run failed.'}</b>{' '}
              {run?.error?.message ?? ''}
            </p>
          ) : written ? (
            <p>
              <b>
                Approved by {run?.approval?.reviewer} · {dateTime(run?.approval?.approved_at)}.
              </b>{' '}
              {num(stats?.publish?.rows)} rows in {num(stats?.publish?.tables)} table{stats?.publish?.tables === 1 ? '' : 's'} written to <span className="mono">{run?.destination.dataset}</span> under policy v{run?.approval?.policy_version}.
            </p>
          ) : pending.length > 0 ? (
            <div className="asks">
              {pending.slice(0, 4).map((r) => (
                <div key={r.id} className="ask-card">
                  <div className="ask-t">
                    <span className="mono">
                      {r.table}.{r.column}
                    </span>
                    <span>{infoTypeName(r.info_type)} · {num(r.findings)} values · needs decision</span>
                  </div>
                  <div className="ask-b">
                    {r.allowed
                      .filter((a) => a.allowed && a.action !== 'REDACT')
                      .map((a) => (
                        <button key={a.action} className={cx('mbtn', a.action, r.action === a.action && 'rec')} disabled={!!busy} onClick={() => setRule(r.id, a.action)} title={a.reason}>
                          {ACTION_LABEL[a.action]}
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p>
              <b>No open decisions.</b> {num(sensitiveRules.length)} sensitive fields across {num(run?.tables.length)} table{run?.tables.length === 1 ? '' : 's'} will be protected
              {warnings.length > 0 && (
                <span className="warn">
                  {' '}
                  · <CircleAlert size={13} /> {warnings[0].detail || warnings[0].label}
                </span>
              )}
            </p>
          )}
        </div>

        <div className="hitl-cta">
          {setup || (!hasPolicy && !failed) ? (
            <span className="faint" style={{ fontSize: 12.5 }}>
              {runLoading ? '' : ''}
            </span>
          ) : failed ? (
            <>
              {validation && validation.checks.length > 0 && (
                <button className="btn btn-ghost" onClick={() => setChecksOpen(true)}>
                  See why
                </button>
              )}
              <button className="btn btn-primary" onClick={retry} disabled={!!busy}>
                {busy === 'retry' ? <LoaderCircle size={15} className="spin" /> : <RotateCcw size={15} />} Retry
              </button>
            </>
          ) : written ? (
            <button className="btn btn-ghost btn-lg" onClick={() => setDraft(true)}>
              <Plus size={16} /> New run
            </button>
          ) : (
            <>
              {pending.length > 0 && (
                <button className="btn btn-ghost" onClick={acceptAll} disabled={!!busy} aria-label={`Accept recommended for all ${pending.length}`} title="Keep the recommended method for every open decision">
                  {busy === 'accept' ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />} Accept all {pending.length}
                </button>
              )}
            <button className="btn btn-primary btn-lg" onClick={approveAndWrite} disabled={!policy?.can_approve || !!busy || active || run?.state !== 'AWAITING_APPROVAL'} title={policy?.blocking.join(' · ') || undefined}>
              {busy === 'write' || active ? <LoaderCircle size={16} className="spin" /> : null}
              {active ? 'Writing…' : 'Approve & write'}
              {!active && <ArrowRight size={17} />}
            </button>
            </>
          )}
        </div>
      </section>

      {/* ───── column method popover ───── */}
      {openCol && openColumn && (
        <Popover anchor={openCol.el} onClose={() => setOpenCol(null)}>
          <ColumnMethods column={openColumn} editable={editable} busy={busy} onPick={(ruleId, action) => setRule(ruleId, action)} />
        </Popover>
      )}

      {/* ───── checks drawer ───── */}
      {checksOpen && validation && (
        <Drawer
          title="Validation"
          sub={`${validation.checks.filter((c) => c.status === 'pass').length} of ${validation.checks.length} passed. Run before anything is written to the destination`}
          icon={<ShieldCheck size={20} style={{ color: validation.status === 'passed' ? 'var(--success)' : 'var(--brand-hi)', marginTop: 2 }} />}
          onClose={() => setChecksOpen(false)}
        >
          <ul className="checklist">
            {validation.checks.map((c) => (
              <li key={c.id} className={c.status}>
                {c.status === 'pass' ? <CheckCircle2 size={16} /> : c.status === 'warn' ? <CircleAlert size={16} /> : <XCircle size={16} />}
                <div>
                  <b>{c.label}</b>
                  <span>{c.status === 'pass' ? c.actual : `${c.detail} Expected ${c.expected}; got ${c.actual}.`}</span>
                </div>
              </li>
            ))}
          </ul>
          <Notice tone={validation.residual.unprotected_findings ? 'bad' : 'ok'}>{validation.residual.statement}</Notice>
          <div className="inset" style={{ padding: 14 }}>
            <div className="label" style={{ marginBottom: 8 }}>
              Limitations
            </div>
            <ul className="limits">
              {validation.limitations
                .filter((l) => !/demo|synthetic|simulated/i.test(l))
                .map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
            </ul>
          </div>
        </Drawer>
      )}
    </>
  );
}

/* ───────────────────────────── column popover body ───────────────────────────── */

function ColumnMethods({
  column,
  editable,
  busy,
  onPick,
}: {
  column: PreviewColumn;
  editable: boolean;
  busy: string | null;
  onPick: (ruleId: string, action: Action) => void;
}) {
  const single = column.rules.length === 1 ? column.rules[0] : null;

  if (single) {
    const options: Action[] = [...METHODS.filter((m) => single.allowed.includes(m)), ...(single.allowed.includes('RETAIN') ? (['RETAIN'] as Action[]) : [])];
    return (
      <>
        <header>
          <span className="mono">{column.name}</span>
          <span className="it">{infoTypeLabel(single.info_type)}</span>
          {column.join_key && (
            <span className="jk">
              <Link2 size={12} /> join key
            </span>
          )}
        </header>
        {column.examples && (
          <div className="from">
            <span>Source value</span>
            <code>{column.examples.original_masked}</code>
          </div>
        )}
        <div className="opts" role="radiogroup" aria-label={`Method for ${column.name}`}>
          {options.map((a) => {
            const m = a as Method;
            const Icon = a === 'RETAIN' ? Check : METHOD_ICON[m];
            const example = a === 'RETAIN' ? column.examples?.original_masked : column.examples?.[m];
            return (
              <button key={a} role="radio" aria-checked={single.action === a} className={cx('opt', a, single.action === a && 'on')} disabled={!editable || busy === single.id} onClick={() => onPick(single.id, a)}>
                <span className="opt-h">
                  <Icon size={15} />
                  <b>{a === 'RETAIN' ? 'Keep as is' : METHOD_META[m].label}</b>
                  {single.recommended_action === a && <i>recommended</i>}
                  {single.action === a && <Check size={14} className="tick" />}
                </span>
                {example && <code>{example}</code>}
                <small>
                  {a === 'RETAIN'
                    ? 'Stays readable in the destination. Only for low-risk fields you have reviewed.'
                    : column.join_key && a === 'MASK'
                      ? 'Readable shape, but joins on this key will no longer work.'
                      : column.join_key && a === 'ENCRYPT'
                        ? 'Deterministic encryption so joins still work. Reversible with the key.'
                        : METHOD_META[m].blurb}
                </small>
              </button>
            );
          })}
        </div>
        <footer>{single.explanation}</footer>
      </>
    );
  }

  return (
    <>
      <header>
        <span className="mono">{column.name}</span>
        <span className="it">{column.rules.length} types found inside text</span>
      </header>
      <p className="mix-hint">Only the sensitive pieces inside each note are replaced. The rest of the text stays readable.</p>
      <div className="mix">
        {column.rules.map((r) => (
          <div key={r.id} className="mix-row">
            <div>
              <b>{infoTypeName(r.info_type)}</b>
              <span>
                {num(r.findings)} found{r.needs_review && r.review_status === 'pending' ? ' · needs decision' : ''}
              </span>
            </div>
            <div className="mini" role="radiogroup" aria-label={`Method for ${infoTypeName(r.info_type)}`}>
              {[...METHODS.filter((m) => r.allowed.includes(m)), ...(r.allowed.includes('RETAIN') ? (['RETAIN'] as Action[]) : [])].map((a) => (
                <button key={a} role="radio" aria-checked={r.action === a} className={cx(a, r.action === a && 'on')} disabled={!editable || busy === r.id} onClick={() => onPick(r.id, a)} title={ACTION_LABEL[a]}>
                  {ACTION_LABEL[a]}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
