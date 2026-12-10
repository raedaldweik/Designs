'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleHelp,
  CreditCard,
  Database,
  DatabaseZap,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileText,
  Fingerprint,
  Globe,
  Hash,
  IdCard,
  KeyRound,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  Plus,
  Receipt,
  RotateCcw,
  ScanSearch,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
  Waypoints,
  Wifi,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Chip, Drawer, MaskedText, Notice, Select, SkeletonRows } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, dateTime, num, shortHash } from '@/lib/format';
import { ACTION_DONE, ACTION_LABEL, METHODS, METHOD_META, infoTypeLabel, infoTypeName, isActive, reached } from '@/lib/meta';
import type { Action, Method, Policy, PolicyRule, PreviewCell, PreviewColumn, ProtectedCell, SourceSummary } from '@/lib/types';

const METHOD_ICON: Record<Method, LucideIcon> = { HASH: Hash, MASK: EyeOff, ENCRYPT: LockKeyhole };
const TYPE_ICON: Record<string, LucideIcon> = {
  PERSON_NAME: User,
  PHONE_NUMBER: Phone,
  EMAIL_ADDRESS: Mail,
  CREDIT_CARD_NUMBER: CreditCard,
  DATE_OF_BIRTH: CalendarDays,
  IP_ADDRESS: Globe,
  CUSTOM_QATAR_ID: IdCard,
  CUSTOM_SUBSCRIBER_ID: Fingerprint,
  CUSTOM_IMEI: Smartphone,
  CUSTOM_IMSI: Wifi,
  CUSTOM_PAYMENT_REFERENCE: Receipt,
  LOCATION: MapPin,
  FREE_TEXT: FileText,
};

/** A stretch of the line between an end and the agent. It fills as the step runs and stays full once it has. */
function Rail({ state, fill, part }: { state: 'idle' | 'on' | 'done'; fill: number; part: 'a' | 'b' }) {
  return (
    <span className={cx('rt-rail', part, state)} style={{ '--p': state === 'idle' ? 0 : Math.max(0, Math.min(1, fill)) } as React.CSSProperties} aria-hidden>
      <i />
      <b />
    </span>
  );
}

/** One table of the dataset as a block of dots, one dot per column. */
interface DotBlock {
  name: string;
  title: string;
  /** wait: not reached yet · run: being worked on · plan: decided, not written · ghost: nothing known */
  state?: 'wait' | 'run' | 'plan' | 'ghost';
  /** '' plain · s sensitive · a method · MIXED several methods in one column */
  dots: string[];
}

/** The dataset riding the line: what goes into the agent on one side, what comes out on the other. */
function Matrix({ blocks, side, caption }: { blocks: DotBlock[]; side: 'from' | 'to'; caption?: React.ReactNode }) {
  if (!blocks.some((b) => b.dots.length)) return null;
  // as few rows as keep the whole dataset on the line
  const width = (rows: number, list: DotBlock[]) => list.reduce((n, b) => n + Math.ceil(b.dots.length / rows), 0) + list.length - 1;
  const rows = [3, 4, 5].find((r) => width(r, blocks) <= 24) ?? 5;
  const shown: DotBlock[] = [];
  for (const b of blocks) {
    if (shown.length && width(rows, [...shown, b]) > 24) break;
    shown.push(b);
  }
  const more = blocks.length - shown.length;
  return (
    <span className={cx('rt-mx', side)} style={{ '--rows': rows } as React.CSSProperties}>
      {shown.map((b) => (
        <span key={b.name} className={cx('rt-blk', b.state)} title={b.title}>
          {b.dots.map((d, i) => (
            <i key={i} className={d || undefined} />
          ))}
        </span>
      ))}
      {more > 0 && <small>+{more}</small>}
      {caption && <em className="rt-cap tnum">{caption}</em>}
    </span>
  );
}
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
    // stay inside the app window, not just the screen
    const frame = document.querySelector('.shell')?.getBoundingClientRect();
    const minX = (frame?.left ?? 0) + 14;
    const maxX = (frame?.right ?? window.innerWidth) - 14;
    const minY = (frame?.top ?? 0) + 14;
    const maxY = (frame?.bottom ?? window.innerHeight) - 14;
    const left = Math.max(minX, Math.min(maxX - w, r.left + r.width / 2 - w / 2));
    const below = r.bottom + 10;
    const above = r.top - h - 10;
    const top = below + h <= maxY ? below : above >= minY ? above : Math.max(minY, maxY - h);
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
  const { run, backend, health, adoptRun, refreshRun, fail, toast } = useApp();
  const { data: sources } = useAsync(() => api.sources(), [run?.id], backend === 'up');

  const [draft, setDraft] = useState(false);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [table, setTable] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [reveal, setReveal] = useState(false);
  const [rows, setRows] = useState(10);
  const [compare, setCompare] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [openCol, setOpenCol] = useState<{ name: string; el: HTMLElement } | null>(null);
  const [destView, setDestView] = useState<'rows' | 'passport'>('rows');
  const [checksOpen, setChecksOpen] = useState(false);
  // protected columns come first so they are visible without scrolling
  const sensFirst = true;
  // the original value can be shown above the protected one (needs a policy, see below)
  const [compareOn, setCompareOn] = useState(false);

  // arriving from Connectors with a dataset picked → start a fresh run on it
  const router = useRouter();
  const wanted = useSearchParams().get('source');
  useEffect(() => {
    if (wanted) {
      setSourceId(wanted);
      setDraft(true);
    }
  }, [wanted]);

  // as many rows as fit: the table area is a flexible box, so measure it
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const rowH = compare ? 58 : 42;
    const fit = () => {
      const room = el.clientHeight - 48;
      const n = Math.max(4, Math.min(16, Math.floor(room / rowH)));
      setRows(n);
      // share what is left over between the rows, so the table ends where the panel does
      el.style.setProperty('--row-h', `${Math.max(rowH, Math.min(rowH + 12, Math.floor((room / n) * 10) / 10))}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [compare]);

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
  useEffect(() => setCompare(compareOn && hasPolicy && destView === 'rows'), [compareOn, hasPolicy, destView]);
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
  const setRules = (key: string, ruleIds: string[], action: Action) =>
    guard(`group-${key}`, async () => {
      if (!run) return;
      await afterPolicy(await api.patchPolicy(run.id, { changes: ruleIds.map((rule_id) => ({ rule_id, action, accept_review: true })) }));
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
  const groups = useMemo(() => {
    const by = new Map<string, typeof pending>();
    for (const r of pending) by.set(r.info_type, [...(by.get(r.info_type) ?? []), r]);
    return [...by.entries()]
      .map(([type, rules]) => ({
        type,
        rules,
        values: rules.reduce((n, r) => n + (r.findings ?? 0), 0),
        // only what every column in the group allows can be applied to the group
        actions: (['HASH', 'MASK', 'ENCRYPT', 'RETAIN'] as Action[]).filter((a) => rules.every((r) => r.allowed.some((x) => x.action === a && x.allowed))),
        same: rules.every((r) => r.action === rules[0].action) ? rules[0].action : null,
      }))
      .sort((a, b) => b.rules.length - a.rules.length || b.values - a.values);
  }, [pending]);
  const [toggled, setToggled] = useState<Set<string>>(new Set());
  const warnings = policy?.checks.filter((c) => c.status === 'warn') ?? [];
  const editable = !!policy?.editable && run?.state !== 'PUBLISHED' && !active;
  // a sensitive column that is kept as it is does not count as protected
  const sensitiveCols = preview?.columns.filter((c) => c.scope !== 'NONE' && c.action !== 'RETAIN').length ?? 0;

  const stats = run?.stats;
  const scanPct = stats && stats.records_total ? stats.records_scanned / stats.records_total : 0;
  const writePct = stats?.transform && stats.transform.rows_total ? stats.transform.rows_processed / stats.transform.rows_total : 0;
  const failed = !setup && (run?.state === 'FAILED' || run?.state === 'VALIDATION_FAILED' || run?.state === 'CANCELLED');
  // the Graph tab reads the written copy of the customer database; offer it only when this run is that copy
  const { data: graphInfo } = useAsync(() => api.graph(run!.id), [run?.id, written], written && !!run);
  const graphReady = written && !!graphInfo?.available && graphInfo.run_id === run?.id;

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
  const slmOn = health?.integrations.slm.status === 'active';

  /* ───────────────────────────── shared pieces ───────────────────────────── */
  const passportBody = (
    <>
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
                        {passport.policy?.approved_by ? ' · approved' : ' · not approved yet'}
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
    </>
  );
  const destHead = (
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
  );
  const overlays = (
    <>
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

  /* ───────────────────────────── light layout ─────────────────────────────
     One screen, read left to right and top to bottom:
     one bar (the source, the agent, the protected copy), then the table that will be
     written with a switch to see the original above each value, and a review panel
     that holds the open decisions and the action that depends on them. */
    const reading = !setup && run?.state === 'SCANNING';
    const writing = !setup && (run?.state === 'TRANSFORMING' || run?.state === 'VALIDATING' || run?.state === 'PUBLISHING' || run?.state === 'APPROVED');
    // everything on this screen counts columns. A free-text column protected per kind of value is one column, with mixed methods.
    const columnsOf = (name?: string) => {
      const by = new Map<string, Set<Action>>();
      sensitiveRules
        .filter((r) => !name || r.table === name)
        .forEach((r) => {
          const key = `${r.table}.${r.column}`;
          if (!by.has(key)) by.set(key, new Set());
          if (r.action !== 'RETAIN') by.get(key)!.add(r.action);
        });
      return [...by.entries()].map(([key, acts]) => ({ key, action: acts.size === 0 ? ('RETAIN' as const) : acts.size === 1 ? [...acts][0] : ('MIXED' as const) }));
    };
    const allCols = columnsOf();
    const keptCols = allCols.filter((c) => c.action === 'RETAIN').length;
    const protectedCols = allCols.length - keptCols;

    // the dataset as dots for the bar, one per column in the dataset's own order. Before a plan only the
    // shape is known; with one, the source side marks what is sensitive and the copy side how it is protected.
    const plannedCols = new Map<string, { sens: boolean; acts: Set<Action> }[]>();
    if (hasPolicy && policy) {
      const byCol = new Map<string, { sens: boolean; acts: Set<Action> }>();
      for (const r of policy.rules) {
        const key = `${r.table}.${r.column}`;
        let c = byCol.get(key);
        if (!c) {
          c = { sens: false, acts: new Set() };
          byCol.set(key, c);
          plannedCols.set(r.table, [...(plannedCols.get(r.table) ?? []), c]);
        }
        if (sensitive(r)) {
          c.sens = true;
          if (r.action !== 'RETAIN') c.acts.add(r.action);
        }
      }
    }
    const colTotal = hasPolicy ? [...plannedCols.values()].reduce((n, c) => n + c.length, 0) : (source?.tables ?? []).reduce((n, t) => n + t.column_count, 0);
    const dotBlocks = (side: 'from' | 'to'): DotBlock[] =>
      tables.map((name) => {
        const rt = setup ? undefined : run?.tables.find((t) => t.name === name);
        const cols = plannedCols.get(name);
        const n = cols?.length ?? source?.tables.find((t) => t.name === name)?.column_count ?? 0;
        const count = (k: number, what: string) => `${k} column${k === 1 ? '' : 's'} ${what}`;
        if (!cols) {
          const state = side === 'to' ? 'ghost' : rt && reading ? (rt.scan_status === 'done' ? undefined : rt.scan_status === 'running' ? 'run' : 'wait') : undefined;
          return { name, title: `${name} · ${count(n, '')}`.trim(), state, dots: Array.from({ length: n }, () => '') };
        }
        if (side === 'from') {
          const k = cols.filter((c) => c.sens).length;
          return { name, title: `${name} · ${k} of ${count(n, 'sensitive')}`, dots: cols.map((c) => (c.sens ? 's' : '')) };
        }
        const k = cols.filter((c) => c.acts.size).length;
        const done = written || (writing && rt?.transform_status === 'done');
        return {
          name,
          title: `${name} · ${count(k, written ? 'protected' : 'to protect')}`,
          state: done ? undefined : writing && rt?.transform_status === 'running' ? 'run' : 'plan',
          dots: cols.map((c) => (c.acts.size === 0 ? '' : c.acts.size === 1 ? [...c.acts][0] : 'MIXED')),
        };
      });

    // every table of the dataset, with what matters about it at this step; a row also switches the table shown
    const sideTables = (mode: 'setup' | 'scan' | 'ready' | 'write' | 'done') => {
      const list: { name: string; rows: number; cols?: number; scanned?: number; written?: number; scan?: string; tx?: string }[] = setup
        ? (source?.tables ?? []).map((t) => ({ name: t.name, rows: t.row_count, cols: t.column_count }))
        : (run?.tables ?? []).map((t) => ({ name: t.name, rows: t.row_count, scanned: t.scanned_rows, written: t.transformed_rows, scan: t.scan_status, tx: t.transform_status }));
      if (!list.length) return null;
      return (
        <ul className="wsx-tables" style={{ '--n': list.length } as React.CSSProperties} aria-label="Tables in this dataset">
          {list.map((t) => {
            const fields = columnsOf(t.name).filter((c) => c.action !== 'RETAIN');
            const status = mode === 'scan' ? t.scan : t.tx;
            const dots = fields.length > 0 && (
              <span className="wt-dots" aria-hidden>
                {fields.slice(0, 8).map((c) => (
                  <i key={c.key} className={c.action} />
                ))}
                {fields.length > 8 && <small>+{fields.length - 8}</small>}
              </span>
            );
            return (
              <li key={t.name}>
                <button className={cx('wt', t.name === table && 'on')} onClick={() => setTable(t.name)} title={`Show ${t.name}`}>
                  <span className="wt-n">
                    <b>{t.name}</b>
                    <span className="tnum">
                      {mode === 'scan'
                        ? `${num(t.scanned ?? 0)} of ${num(t.rows)} rows`
                        : mode === 'write'
                          ? `${num(t.written ?? 0)} of ${num(t.rows)} rows`
                          : mode === 'done'
                            ? fields.length
                              ? `${fields.length} column${fields.length === 1 ? '' : 's'} protected`
                              : 'Nothing sensitive'
                            : `${num(t.rows)} rows`}
                    </span>
                  </span>
                  {mode === 'setup' ? (
                    <span className="wt-v">{t.cols} columns</span>
                  ) : mode === 'ready' ? (
                    <span className="wt-v" title={`${fields.length} column${fields.length === 1 ? '' : 's'} will be protected`}>
                      {dots}
                      {fields.length}
                    </span>
                  ) : mode === 'done' || status === 'done' ? (
                    <span className="wt-v">
                      {mode === 'done' && dots}
                      <i className="wt-ok">
                        <Check size={15} strokeWidth={2.4} />
                      </i>
                    </span>
                  ) : status === 'running' ? (
                    <span className="wt-v">
                      <LoaderCircle size={15} className="spin" />
                    </span>
                  ) : (
                    <span className="wt-v dim">Waiting</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      );
    };
    const agentShort = setup
      ? 'Ready to scan'
      : !run
        ? ''
        : reading
          ? `Reading ${num(stats?.records_scanned)} of ${num(stats?.records_total)} rows`
          : !hasPolicy && !failed
            ? 'Classifying columns'
            : failed
              ? agentLine
              : written
                ? `${num(stats?.publish?.rows)} rows protected`
                : writing
                  ? run.state === 'TRANSFORMING'
                    ? `Writing ${num(stats?.transform?.rows_processed)} of ${num(stats?.transform?.rows_total)} rows`
                    : 'Validating output'
                  : `${num(stats?.fields_with_findings)} of ${num(stats?.fields_total)} columns are sensitive`;

    // what each end of the bar says: the source carries what was read and found, the copy what was written
    const classifying = !setup && !!run && !reading && !hasPolicy && !failed;
    const agentName = slmOn ? health?.ai.model ?? 'Local model' : 'Rules engine';
    const tableCount = `${num(tables.length)} table${tables.length === 1 ? '' : 's'}`;
    const fromLine = setup
      ? `${num(source?.row_count)} rows · ${tableCount}`
      : reading
        ? `Reading ${num(stats?.records_scanned)} of ${num(stats?.records_total)} rows`
        : classifying
          ? 'Classifying columns'
          : `${num(stats?.records_total)} rows · ${tableCount}`;
    const toLine = written
      ? `Written · ${stats?.validation.passed}/${stats?.validation.total} checks passed`
      : failed
        ? run?.state === 'VALIDATION_FAILED'
          ? 'Validation failed · nothing written'
          : run?.state === 'CANCELLED'
            ? 'Stopped · nothing written'
            : 'Failed · nothing written'
        : writing
          ? run?.state === 'TRANSFORMING'
            ? `Writing ${num(stats?.transform?.rows_processed)} of ${num(stats?.transform?.rows_total)} rows`
            : run?.state === 'APPROVED'
              ? 'Starting the write'
              : 'Validating output'
          : hasPolicy
            ? 'Waiting for approval'
            : 'Nothing written yet';
    const toTone = written ? 'ok' : failed ? 'bad' : writing ? 'run' : hasPolicy ? 'warn' : 'none';
    // the two stretches of line: into the agent while it reads, out of it while it writes
    const inState = reading || classifying ? 'on' : hasPolicy ? 'done' : 'idle';
    const inFill = reading ? scanPct : 1;
    const outState = writing ? 'on' : written ? 'done' : 'idle';
    const outFill = run?.state === 'TRANSFORMING' ? writePct : run?.state === 'APPROVED' ? 0 : 1;

    return (
      <>
        <h1 className="sr-only">Tables</h1>

        {/* ───── one bar: the source, the agent on the line, the protected copy ───── */}
        <section className={cx('route', reading && 'reading', writing && 'writing', written && 'done', failed && 'failed')} aria-label="Agent">
          <div className="rt-half">
            <div className="rt-end">
              <span className="rt-ico">
                <Database size={20} strokeWidth={1.7} />
              </span>
              <div className="rt-txt">
                <div className="rt-top">
                  {setup ? (
                    <Select className="pane-select" label="Dataset" value={source?.id ?? ''} onChange={setSourceId} options={(sources ?? []).map((sr) => ({ value: sr.id, label: sr.name }))} />
                  ) : (
                    <b className="rt-name ellipsis">{run?.source.name}</b>
                  )}
                  {source?.classification && (
                    <Chip tone="bad" title="Classification tier declared by the data owner">
                      {source.classification}
                    </Chip>
                  )}
                  {setup && (
                    <Link href="/connectors" className="icon-btn rt-add" aria-label="Add a dataset" title="Add a dataset">
                      <Plus size={15} />
                    </Link>
                  )}
                </div>
                <div className="rt-sub tnum">{fromLine}</div>
              </div>
            </div>
            <div className="rt-flow in">
              <Rail part="a" state={inState} fill={inFill * 2} />
              <Matrix
                side="from"
                blocks={dotBlocks('from')}
                caption={
                  hasPolicy ? (
                    <>
                      <b className="s">{num(allCols.length)}</b> of {num(colTotal)} sensitive
                    </>
                  ) : (
                    `${num(colTotal)} columns`
                  )
                }
              />
              <Rail part="b" state={inState} fill={inFill * 2 - 1} />
              <ChevronRight className="rt-arrow" size={14} strokeWidth={2.2} aria-hidden />
            </div>
          </div>

          <div className={cx('orb', (reading || classifying || writing) && 'busy', written && 'done')} title={`Agent · ${agentName}`}>
            <div className="orb-art" aria-hidden />
          </div>

          <div className="rt-half">
            <div className="rt-flow out">
              <Rail part="a" state={outState} fill={outFill * 2} />
              <Matrix
                side="to"
                blocks={dotBlocks('to')}
                caption={
                  hasPolicy && (
                    <>
                      <b className={written ? 'ok' : undefined}>{num(protectedCols)}</b> {written ? 'protected' : 'to protect'}
                    </>
                  )
                }
              />
              <Rail part="b" state={outState} fill={outFill * 2 - 1} />
              <ChevronRight className="rt-arrow" size={14} strokeWidth={2.2} aria-hidden />
            </div>
            <div className="rt-end rt-to">
              <div className="rt-txt">
                <div className="rt-top">
                  <b className="rt-name">Protected copy</b>
                </div>
                {written ? (
                  <button className="rt-sub rt-link tnum" onClick={() => setChecksOpen(true)} title="See the checks">
                    <i className={cx('rt-dot', toTone)} aria-hidden />
                    {toLine}
                    <ChevronRight size={13} aria-hidden />
                  </button>
                ) : (
                  <div className="rt-sub tnum">
                    <i className={cx('rt-dot', toTone)} aria-hidden />
                    {toLine}
                  </div>
                )}
              </div>
              <span className={cx('rt-ico', written && 'ok')}>{written ? <CheckCircle2 size={20} strokeWidth={1.7} /> : <DatabaseZap size={20} strokeWidth={1.7} />}</span>
            </div>
          </div>

          <p className="sr-only" aria-live="polite">
            Agent, {agentName}. {agentShort}
          </p>
        </section>

        <div className="wsx">
          {/* ───── the table ───── */}
          <section className="card wsx-data" aria-label="Destination table">
            <header className="wsx-bar">
              <div className="pane-tabs" role="tablist" aria-label="Tables">
                {tables.map((t) => (
                  <button key={t} role="tab" aria-selected={t === table} className={cx(t === table && 'on')} onClick={() => setTable(t)}>
                    <span className="mono">{t}</span>
                  </button>
                ))}
              </div>
              <div className="wsx-tools">
                {!hasPolicy ? (
                  <button className={cx('btn btn-ghost btn-sm', reveal && 'is-on')} onClick={() => setReveal((v) => !v)} aria-pressed={reveal} title="Viewing values is logged.">
                    {reveal ? <EyeOff size={14} /> : <Eye size={14} />} <span className="lbl">{reveal ? 'Hide values' : 'Show values'}</span>
                  </button>
                ) : (
                  <>
                    {destView === 'rows' && (
                      <button
                        className={cx('btn btn-ghost btn-sm', compareOn && 'is-on')}
                        onClick={() => {
                          const next = !compareOn;
                          setCompareOn(next);
                          setReveal(next);
                        }}
                        aria-pressed={compareOn}
                        title="Show the original value above each protected value. Viewing originals is logged."
                      >
                        {compareOn ? <EyeOff size={14} /> : <Eye size={14} />} <span className="lbl">{compareOn ? 'Hide original' : 'Show original'}</span>
                      </button>
                    )}
                    <div className="seg" role="group" aria-label="Destination view">
                      <button className={cx(destView === 'rows' && 'active')} onClick={() => setDestView('rows')}>
                        Rows
                      </button>
                      <button className={cx(destView === 'passport' && 'active')} onClick={() => setDestView('passport')}>
                        Passport
                      </button>
                    </div>
                  </>
                )}
              </div>
            </header>

            {hasPolicy && destView === 'rows' && !written && (
              <div className="wsx-methods">
                <span className="wsx-k">Protect with</span>
                <div className="seg wsx-seg" role="radiogroup" aria-label="Protection method for every sensitive column">
                  <button role="radio" aria-checked={preset === 'RECOMMENDED'} className={cx('REC', preset === 'RECOMMENDED' && 'active')} disabled={!editable || !!busy} onClick={() => applyAll('RECOMMENDED')} title="The policy default for each column">
                    <Sparkles size={14} /> Recommended
                  </button>
                  {METHODS.map((m) => {
                    const Icon = METHOD_ICON[m];
                    return (
                      <button key={m} role="radio" aria-checked={preset === m} className={cx(m, preset === m && 'active')} disabled={!editable || !!busy} onClick={() => applyAll(m)} title={METHOD_META[m].blurb}>
                        {busy === `all-${m}` ? <LoaderCircle size={14} className="spin" /> : <Icon size={14} />} {METHOD_META[m].label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={cx('grid-wrap wsx-grid', destView === 'passport' && hasPolicy && 'passport', compare && 'cmp')} ref={wrapRef}>
              {destView === 'passport' && hasPolicy ? (
                passportBody
              ) : !hasPolicy ? (
                !srcRows.length ? (
                  <SkeletonRows rows={rows} />
                ) : (
                  <table className="grid">
                    <thead>
                      <tr>
                        {srcCols.map((c) => (
                          <th key={c.name}>
                            <span className="mono">{c.name}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {srcRows.map((r) => (
                        <tr key={r.row_id}>
                          {srcCols.map((c, i) => (
                            <td key={c.name}>
                              <div className="clip">
                                <MaskedText value={r.cells[i]?.value} spans={r.cells[i]?.spans} />
                              </div>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : !preview ? (
                <SkeletonRows rows={rows} />
              ) : (
                <table className={cx('grid', previewLoading && 'settling')}>
                  {destHead}
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.row_id}>
                        {order.map((i) =>
                          r.protected[i] ? (
                            <td key={i}>
                              <div className={cx('clip', wide(i) && 'wide')}>
                                {compare && cols[i]?.scope !== 'NONE' && (
                                  <span className="orig">
                                    <MaskedText value={r.original[i]?.value} spans={r.original[i]?.spans} />
                                  </span>
                                )}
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

            <footer className="pane-foot">
              {hasPolicy ? (
                written ? (
                  <span className="tnum">{num(total)} rows</span>
                ) : (
                  <span>
                    {preview?.mode === 'written' ? 'Staged output' : 'Preview · not written'} · {num(sensitiveCols)} protected column{sensitiveCols === 1 ? '' : 's'} in this table
                  </span>
                )
              ) : (
                <span className="tnum">
                  {num(total)} rows{source ? ` · ${source.engine_label}` : ''}
                </span>
              )}
              {hasPolicy && destView === 'rows' && (
                <span className="row dest-legend">
                  {METHODS.map((m) => (
                    <span key={m} className="lg">
                      <i className={m} /> {METHOD_META[m].done}
                    </span>
                  ))}
                </span>
              )}
              {destView === 'rows' && (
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
              )}
            </footer>
          </section>

          {/* ───── review: the decisions and the action that depends on them ───── */}
          <section className={cx('card wsx-side', written && 'done', failed && 'bad')} aria-label="Review">
            {setup ? (
              <>
                <h2>Scan this dataset</h2>
                <p className="wsx-p">The agent reads every row, tags the sensitive columns and proposes a method for each. Nothing is written until you approve.</p>
                {sideTables('setup')}
                <div className="grow" />
                <button className="btn btn-primary btn-lg btn-block" onClick={scan} disabled={!source || !!busy || backend !== 'up'}>
                  {busy === 'scan' ? <LoaderCircle size={16} className="spin" /> : <ScanSearch size={17} />}
                  Scan with agent
                </button>
              </>
            ) : failed ? (
              <>
                <h2>{run?.state === 'VALIDATION_FAILED' ? 'Validation failed' : run?.state === 'CANCELLED' ? 'Stopped' : 'Run failed'}</h2>
                <p className="wsx-p">Nothing was written. {run?.error?.message ?? ''}</p>
                <div className="grow" />
                {validation && validation.checks.length > 0 && (
                  <button className="btn btn-ghost btn-block" onClick={() => setChecksOpen(true)}>
                    See why
                  </button>
                )}
                <button className="btn btn-primary btn-lg btn-block" onClick={retry} disabled={!!busy}>
                  {busy === 'retry' ? <LoaderCircle size={15} className="spin" /> : <RotateCcw size={15} />} Retry
                </button>
              </>
            ) : written ? (
              <>
                <h2>Written</h2>
                <p className="wsx-p">
                  Approved {dateTime(run?.approval?.approved_at)} under policy v{run?.approval?.policy_version}.
                </p>
                {stats?.transform && (
                  <dl className="tally" aria-label="Values protected">
                    {METHODS.map((m) => (
                      <div key={m} className={m}>
                        <dt>{ACTION_DONE[m]}</dt>
                        <dd className="tnum">{num(stats.transform?.action_counts[m] ?? 0)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {sideTables('done')}
                <div className="grow" />
                <div className="wsx-dl">
                  <a className="btn btn-ghost btn-sm" href={api.exportUrl(run!.id, 'xlsx')} download>
                    <Download size={13} /> Excel
                  </a>
                  <a className="btn btn-ghost btn-sm" href={api.exportUrl(run!.id, 'csv')} download>
                    <Download size={13} /> CSV
                  </a>
                  <a className="btn btn-ghost btn-sm" href={api.passportUrl(run!.id)} download title="Metadata passport (JSON)">
                    <FileJson size={13} /> Passport
                  </a>
                </div>
                {graphReady && (
                  <Link href="/graph" className="btn btn-ghost btn-block wsx-graph">
                    <Waypoints size={15} /> Explore as a graph <ArrowRight size={15} />
                  </Link>
                )}
                <button className="btn btn-ghost btn-lg btn-block" onClick={() => setDraft(true)}>
                  <Plus size={16} /> New run
                </button>
              </>
            ) : !hasPolicy ? (
              <>
                <h2>{reading ? 'Reading' : 'Classifying'}</h2>
                {sideTables('scan')}
                <div className="grow" />
                {active && (
                  <button className="btn btn-ghost btn-block" onClick={cancel} disabled={!!busy}>
                    <Ban size={14} /> Stop
                  </button>
                )}
              </>
            ) : writing ? (
              <>
                <h2>Writing</h2>
                {sideTables('write')}
                <div className="grow" />
              </>
            ) : pending.length > 0 ? (
              <>
                <h2>
                  Needs a decision <span className="wsx-count">{num(pending.length)}</span>
                </h2>
                <p className="wsx-p">One click decides a whole group. Open a group to set single columns.</p>
                <div className="wsx-queue">
                  {groups.map((g) => {
                    // a short queue is shown open; a long one stays folded until asked
                    const single = g.rules.length === 1 ? g.rules[0] : null;
                    const isOpen = !single && (pending.length <= 6) !== toggled.has(g.type);
                    return (
                      <div key={g.type} className={cx('qgroup', isOpen && 'open')}>
                        <button
                          className="qg-head"
                          aria-expanded={single ? undefined : isOpen}
                          disabled={!!single}
                          onClick={() =>
                            setToggled((prev) => {
                              const next = new Set(prev);
                              if (next.has(g.type)) next.delete(g.type);
                              else next.add(g.type);
                              return next;
                            })
                          }
                        >
                          <span className="qg-ico">{(() => { const I = TYPE_ICON[g.type] ?? CircleHelp; return <I size={17} strokeWidth={1.8} />; })()}</span>
                          <span className="qg-t">
                            <b>{infoTypeName(g.type)}</b>
                            <span>
                              {single ? `${single.table}.${single.column}` : `${num(g.rules.length)} columns`} · {num(g.values)} values
                            </span>
                          </span>
                          {!single && <ChevronDown size={16} className="chev" />}
                        </button>
                        <div className="ask-b" role="group" aria-label={`Method for every ${infoTypeName(g.type)} column`}>
                          {g.actions.map((a) => (
                            <button
                              key={a}
                              className={cx('mbtn', a, g.same === a && 'rec')}
                              disabled={!!busy}
                              onClick={() => setRules(g.type, g.rules.map((r) => r.id), a)}
                              title={g.rules.length === 1 ? ACTION_LABEL[a] : `${ACTION_LABEL[a]} for all ${g.rules.length} columns`}
                            >
                              {ACTION_LABEL[a]}
                            </button>
                          ))}
                        </div>
                        {isOpen && (
                          <ul className="qg-list">
                            {g.rules.map((r) => (
                              <li key={r.id}>
                                <span className="qg-col" title={`${r.table}.${r.column}`}>
                                  <b>{r.column}</b>
                                  <span>
                                    {r.table} · {num(r.findings)} values
                                  </span>
                                </span>
                                <span className="mini" role="group" aria-label={`Method for ${r.table}.${r.column}`}>
                                  {r.allowed
                                    .filter((a) => a.allowed && a.action !== 'REDACT')
                                    .map((a) => (
                                      <button key={a.action} className={cx(a.action, r.action === a.action && 'on')} disabled={!!busy} onClick={() => setRule(r.id, a.action)} title={ACTION_LABEL[a.action]}>
                                        {ACTION_LABEL[a.action][0]}
                                      </button>
                                    ))}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
                <button className="btn btn-ghost btn-block" onClick={acceptAll} disabled={!!busy} aria-label={`Accept recommended for all ${pending.length}`}>
                  {busy === 'accept' ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />} Accept all {pending.length}
                </button>
                <button className="btn btn-primary btn-lg btn-block" disabled title="Resolve the open decisions first">
                  Approve &amp; write <ArrowRight size={17} />
                </button>
              </>
            ) : (
              <>
                <h2>Ready to write</h2>
                <p className="wsx-p">
                  {num(protectedCols)} column{protectedCols === 1 ? '' : 's'} across {num(run?.tables.length)} table{run?.tables.length === 1 ? '' : 's'} will be protected{keptCols > 0 ? `, ${num(keptCols)} kept as ${keptCols === 1 ? 'it is' : 'they are'}` : ''}. Nothing is written until you approve.
                </p>
                {warnings.length > 0 && (
                  <p className="wsx-warn">
                    <CircleAlert size={14} /> {warnings[0].detail || warnings[0].label}
                  </p>
                )}
                {sideTables('ready')}
                <div className="grow" />
                <button className="btn btn-primary btn-lg btn-block" onClick={approveAndWrite} disabled={!policy?.can_approve || !!busy || active || run?.state !== 'AWAITING_APPROVAL'} title={policy?.blocking.join(' · ') || undefined}>
                  {busy === 'write' ? <LoaderCircle size={16} className="spin" /> : null}
                  Approve &amp; write <ArrowRight size={17} />
                </button>
              </>
            )}
          </section>
        </div>
        {overlays}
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
