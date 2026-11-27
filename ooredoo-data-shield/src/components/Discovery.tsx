'use client';

import { useEffect, useMemo, useState } from 'react';
import { CircleAlert, FileSearch, Info, LoaderCircle, ScanSearch, ScrollText, Sparkles, TextSearch } from 'lucide-react';
import { ProgressRing } from '@/components/charts';
import {
  Card,
  CardHead,
  Chip,
  CountUp,
  Drawer,
  Empty,
  InfoTag,
  MaskedText,
  Meter,
  Notice,
  Pager,
  SeverityBadge,
  SkeletonRows,
} from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { clock, cx, num, pct } from '@/lib/format';
import { CERTAINTY_LABEL, INFO_TYPES, OTHER_COLOR, SEVERITY_ORDER, infoTypeLabel, infoTypeName, reached } from '@/lib/meta';
import type { AssistantResponse, Finding, Run, Severity } from '@/lib/types';

const PAGE = 12;

export function Discovery({ run, onStartScan, busy }: { run: Run; onStartScan: () => void; busy: boolean }) {
  const { events } = useApp();
  const scanning = run.state === 'SCANNING';
  const started = reached(run.state, 'SCANNING') || run.stats.records_scanned > 0;
  const bucket = scanning ? Math.floor(run.stats.records_scanned / 4000) : -1;

  const [table, setTable] = useState('');
  const [infoType, setInfoType] = useState('');
  const [severity, setSeverity] = useState('');
  const [scope, setScope] = useState<'' | 'COLUMN' | 'SPAN'>('');
  const [needsReview, setNeedsReview] = useState(false);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Finding | null>(null);
  const [explain, setExplain] = useState<AssistantResponse | null>(null);
  const [explaining, setExplaining] = useState(false);

  useEffect(() => setPage(1), [table, infoType, severity, scope, needsReview, run.id]);
  useEffect(() => {
    setExplain(null);
  }, [open?.id]);

  const { data: summary } = useAsync(() => api.findingsSummary(run.id), [run.id, run.state, bucket], started);
  const { data: findings, loading } = useAsync(
    () =>
      api.findings(run.id, {
        table: table || undefined,
        info_type: infoType || undefined,
        severity: severity || undefined,
        scope: scope || undefined,
        needs_review: needsReview ? true : undefined,
        page,
        page_size: PAGE,
      }),
    [run.id, run.state, bucket, table, infoType, severity, scope, needsReview, page],
    started,
  );

  const scanEvents = useMemo(() => events.filter((e) => e.stage === 'scan').slice(-9).reverse(), [events]);
  const coverage = run.stats.records_total > 0 ? run.stats.records_scanned / run.stats.records_total : 0;
  const tablesRunning = run.tables.filter((t) => t.scan_status === 'running').length;
  const tablesDone = run.tables.filter((t) => t.scan_status === 'done').length;

  const types = summary?.by_info_type ?? [];
  const maxType = Math.max(1, ...types.map((t) => t.findings));
  // an infoType can span severities (coarse region vs street address): show the one most matches carry
  const dominant = useMemo(() => {
    const acc = new Map<string, Map<Severity, number>>();
    for (const f of summary?.by_field ?? []) {
      const m = acc.get(f.info_type) ?? new Map<Severity, number>();
      m.set(f.severity, (m.get(f.severity) ?? 0) + f.findings);
      acc.set(f.info_type, m);
    }
    const out = new Map<string, Severity>();
    acc.forEach((m, k) => out.set(k, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]));
    return out;
  }, [summary]);

  if (!started) {
    return (
      <Card>
        <Empty
          icon={ScanSearch}
          title="Nothing scanned yet"
          action={
            run.state === 'SOURCE_READY' ? (
              <button className="btn btn-primary" onClick={onStartScan} disabled={busy}>
                {busy && <LoaderCircle size={15} className="spin" />} Start scan
              </button>
            ) : undefined
          }
        >
          Discovery results come from inspecting the actual records of the selected source. Start the scan to see real findings.
        </Empty>
      </Card>
    );
  }


  return (
    <>
      {run.state === 'CANCELLED' && (
        <Notice tone="warn">
          <b>Scan cancelled.</b> Results below are partial ({pct(coverage)} of records inspected) and cannot be used for a protection plan. Retry the
          run to scan everything.
        </Notice>
      )}
      {run.state === 'FAILED' && run.failed_stage === 'scan' && (
        <Notice tone="bad">
          <b>Scan failed.</b> {run.error?.message ?? 'The engine reported an error.'} Partial results are shown for diagnosis only.
        </Notice>
      )}

      <div className="disc-top">
        {/* ───── progress ───── */}
        <Card>
          <CardHead
            icon={ScanSearch}
            title="Sensitive Data Discovery"
            sub="Deterministic detectors inspecting actual values — including text inside free-form fields."
            right={
              scanning ? (
                <Chip tone="info" pulse>
                  Scanning…
                </Chip>
              ) : coverage >= 1 ? (
                <Chip tone="ok">Scan complete</Chip>
              ) : (
                <Chip tone="warn">Partial</Chip>
              )
            }
          />
          <div className="disc-progress">
            <ProgressRing value={coverage} size={156} thickness={11} live={scanning} label="Records scanned">
              <div className="big tnum">{pct(coverage, 0)}</div>
              <div className="cap">{scanning ? 'Scanning' : coverage >= 1 ? 'Completed' : 'Scanned'}</div>
            </ProgressRing>
            <ul className="disc-facts">
              <li>
                <FileSearch size={16} />
                <span>
                  <b className="tnum">
                    <CountUp value={run.stats.records_scanned} />
                  </b>{' '}
                  of {num(run.stats.records_total)} records scanned
                </span>
              </li>
              <li>
                <ScrollText size={16} />
                <span>
                  <b className="tnum">{scanning ? tablesRunning : tablesDone}</b> {scanning ? 'table(s) in progress' : `of ${run.tables.length} tables completed`}
                </span>
              </li>
              <li>
                <CircleAlert size={16} />
                <span>
                  <b className="tnum">{num(run.stats.fields_with_findings)}</b> of {num(run.stats.fields_total)} fields hold sensitive data
                </span>
              </li>
              <li>
                <Sparkles size={16} />
                <span>
                  <b className="tnum">
                    <CountUp value={run.stats.findings_total} />
                  </b>{' '}
                  matches · {num(run.stats.info_types_detected)} infoTypes
                </span>
              </li>
            </ul>
          </div>
          <div className="tbl-progress">
            {run.tables.map((t) => (
              <div key={t.name} className="tp-row">
                <span className="mono ellipsis">{t.name}</span>
                <Meter
                  value={t.row_count ? t.scanned_rows / t.row_count : 0}
                  tone={t.scan_status === 'done' ? 'ok' : t.scan_status === 'running' ? 'info' : undefined}
                  live={t.scan_status === 'running'}
                  label={`${t.name} scan progress`}
                />
                <span className="tnum muted">
                  {num(t.scanned_rows)} / {num(t.row_count)}
                </span>
                <span className="tnum">{num(t.findings)} found</span>
              </div>
            ))}
          </div>
        </Card>

        {/* ───── info types ───── */}
        <Card>
          <CardHead title="Detected InfoTypes" sub="Matches per infoType — a record can hold several." right={<Chip>{num(types.length)} types</Chip>} />
          <div className="card-body">
            {!summary ? (
              <SkeletonRows rows={7} />
            ) : types.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>
                {scanning ? 'No matches yet…' : 'No sensitive data detected by the configured detectors. That is not proof that none exists.'}
              </p>
            ) : (
              <div className="type-list">
                {types.map((t) => (
                  <button
                    key={t.info_type}
                    className={cx('type-row', infoType === t.info_type && 'selected')}
                    onClick={() => setInfoType(infoType === t.info_type ? '' : t.info_type)}
                    title={`${infoTypeName(t.info_type)} — filter the findings table`}
                  >
                    <span className="tr-tag">
                      <InfoTag type={t.info_type} swatch />
                    </span>
                    <span className="tr-bar">
                      <i style={{ width: `${Math.max(1.5, (t.findings / maxType) * 100)}%`, background: INFO_TYPES[t.info_type]?.chart ?? OTHER_COLOR }} />
                    </span>
                    <span className="tr-val tnum">{num(t.findings)}</span>
                    <span className="tr-sev">
                      <SeverityBadge severity={dominant.get(t.info_type) ?? t.severity} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* ───── totals ───── */}
      <Card className="totals">
        {[
          ['Records scanned', run.stats.records_scanned, `of ${num(run.stats.records_total)}`],
          ['Matches found', run.stats.findings_total, 'a record can have several'],
          ['Records with findings', run.stats.records_with_findings, pct(run.stats.records_with_findings / Math.max(1, run.stats.records_scanned))],
          ['High-risk records', run.stats.records_with_high_risk, 'high or critical identifier'],
          ['Fields with findings', run.stats.fields_with_findings, `of ${num(run.stats.fields_total)} fields`],
          ['Decisions to review', run.stats.needs_review_open, 'ambiguous or contextual groups'],
        ].map(([k, v, d]) => (
          <div key={k as string} className="stat">
            <span className="k">{k}</span>
            <span className="v">
              <CountUp value={v as number} />
            </span>
            <span className="d">{d}</span>
          </div>
        ))}
      </Card>

      <div className="grid-2">
        {/* ───── activity ───── */}
        <Card>
          <CardHead icon={ScrollText} iconTone="plain" title="Scan Activity" sub="Engine events — metadata only, never raw values." />
          <div className="card-body">
            {scanEvents.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>
                No scan events recorded.
              </p>
            ) : (
              <ol className="feed">
                {scanEvents.map((e) => (
                  <li key={e.seq} className={`lv-${e.level}`}>
                    <time className="mono">{clock(e.ts)}</time>
                    <i aria-hidden />
                    <span>{e.message}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Card>

        {/* ───── free-text highlights ───── */}
        <Card className="ft-card">
          <CardHead
            icon={TextSearch}
            title="Hidden in free text"
            sub="Sensitive values found inside innocuously named fields — by content, not by column name."
          />
          <div className="card-body">
            {!summary ? (
              <SkeletonRows rows={5} />
            ) : summary.free_text_highlights.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>
                {scanning ? 'Still scanning text fields…' : 'No sensitive spans were found inside free-text fields.'}
              </p>
            ) : (
              <div className="ft-list">
                {summary.free_text_highlights.slice(0, 4).map((f) => (
                  <button key={f.id} className="ft-item" onClick={() => setOpen(f)}>
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="mono faint" style={{ fontSize: 11 }}>
                        {f.table}.{f.column} · {f.record_locator}
                      </span>
                      <InfoTag type={f.info_type} />
                    </div>
                    <p className="ft-text">
                      <MaskedText value={f.masked_excerpt} spans={f.excerpt_spans} />
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* ───── findings table ───── */}
      <Card solid>
        <CardHead
          title="Findings"
          sub={summary?.coverage.note ?? 'Every match with its evidence, detector and review flag.'}
          right={<Chip>{num(findings?.total ?? 0)} matches</Chip>}
        />
        <div className="card-body">
          <div className="filters">
            <select className="select sm" value={table} onChange={(e) => setTable(e.target.value)} aria-label="Filter by table">
              <option value="">All tables</option>
              {run.tables.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
            <select className="select sm" value={infoType} onChange={(e) => setInfoType(e.target.value)} aria-label="Filter by infoType">
              <option value="">All infoTypes</option>
              {types.map((t) => (
                <option key={t.info_type} value={t.info_type}>
                  {infoTypeLabel(t.info_type)}
                </option>
              ))}
            </select>
            <select className="select sm" value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Filter by severity">
              <option value="">Any severity</option>
              {SEVERITY_ORDER.filter((s) => s !== 'NONE').map((s) => (
                <option key={s} value={s}>
                  {s[0] + s.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
            <div className="seg" role="group" aria-label="Match scope">
              {(
                [
                  ['', 'All'],
                  ['COLUMN', 'Whole value'],
                  ['SPAN', 'Inside text'],
                ] as const
              ).map(([v, l]) => (
                <button key={v} className={cx(scope === v && 'active')} onClick={() => setScope(v)}>
                  {l}
                </button>
              ))}
            </div>
            <label className="check" style={{ alignItems: 'center' }}>
              <input type="checkbox" checked={needsReview} onChange={(e) => setNeedsReview(e.target.checked)} />
              <span>Needs review</span>
            </label>
          </div>

          <div className="table-wrap" style={{ opacity: loading && findings ? 0.6 : 1, transition: 'opacity .15s' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Field · record</th>
                  <th>InfoType</th>
                  <th>Masked evidence</th>
                  <th>Detector</th>
                  <th>Severity</th>
                </tr>
              </thead>
              <tbody>
                {(findings?.findings ?? []).map((f) => (
                  <tr key={f.id} onClick={() => setOpen(f)} style={{ cursor: 'pointer' }} className={open?.id === f.id ? 'selected' : undefined}>
                    <td>
                      <div className="mono strong" style={{ fontSize: 12, color: 'var(--text)' }}>
                        {f.table}.{f.column}
                      </div>
                      <div className="mono faint" style={{ fontSize: 11, marginTop: 2 }}>
                        {f.record_locator}
                      </div>
                    </td>
                    <td>
                      <InfoTag type={f.info_type} />
                    </td>
                    <td>
                      <div className="cell-clip mono" style={{ fontSize: 12, maxWidth: 250 }}>
                        <MaskedText value={f.masked_excerpt} spans={f.excerpt_spans} />
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ fontSize: 12.5 }}>{f.detector.label}</div>
                      <div className="faint" style={{ fontSize: 11 }}>
                        {CERTAINTY_LABEL[f.certainty]}
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <SeverityBadge severity={f.severity} />
                      {f.needs_review && (
                        <div style={{ marginTop: 4 }}>
                          <Chip tone="warn">Review</Chip>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {findings && findings.findings.length === 0 && (
                  <tr>
                    <td colSpan={5}>
                      <div className="muted" style={{ padding: '18px 4px', textAlign: 'center' }}>
                        No findings match these filters.
                      </div>
                    </td>
                  </tr>
                )}
                {!findings && (
                  <tr>
                    <td colSpan={5}>
                      <SkeletonRows rows={6} />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={PAGE} total={findings?.total ?? 0} onPage={setPage} noun="matches" />
        </div>
      </Card>

      {open && (
        <Drawer
          title={
            <>
              {infoTypeName(open.info_type)} <span className="faint mono" style={{ fontSize: 12 }}>· {open.id}</span>
            </>
          }
          sub={`${open.table}.${open.column} · ${open.record_locator}`}
          icon={<ScanSearch size={20} style={{ color: 'var(--brand-hi)', marginTop: 2 }} />}
          onClose={() => setOpen(null)}
        >
          <div className="inset" style={{ padding: 14 }}>
            <div className="label" style={{ marginBottom: 8 }}>
              Masked evidence
            </div>
            <p className="mono" style={{ fontSize: 12.5, lineHeight: 1.7, overflowWrap: 'anywhere' }}>
              <MaskedText value={open.masked_excerpt} spans={open.excerpt_spans} />
            </p>
          </div>
          <dl className="kv inset">
            <dt>InfoType</dt>
            <dd>
              <InfoTag type={open.info_type} /> {INFO_TYPES[open.info_type]?.custom && <Chip tone="muted">Custom demo type</Chip>}
            </dd>
            <dt>Severity</dt>
            <dd>
              <SeverityBadge severity={open.severity} />
            </dd>
            <dt>Match</dt>
            <dd>
              {open.scope === 'SPAN' ? `Substring at characters ${open.span_start}–${open.span_end}` : 'Whole field value'}
            </dd>
            <dt>Detector</dt>
            <dd>
              {open.detector.label}{' '}
              <span className="faint mono" style={{ fontSize: 11 }}>
                {open.detector.id}@{open.detector.version}
              </span>
            </dd>
            <dt>Certainty</dt>
            <dd>{CERTAINTY_LABEL[open.certainty]}</dd>
            <dt>Reviewer flag</dt>
            <dd>{open.needs_review ? 'Needs analyst review' : 'Not required'}</dd>
            {open.note && (
              <>
                <dt>Note</dt>
                <dd>{open.note}</dd>
              </>
            )}
          </dl>
          <button
            className="btn btn-ghost"
            disabled={explaining}
            onClick={async () => {
              setExplaining(true);
              try {
                setExplain(await api.assistant(run.id, { intent: 'explain_detection', finding_id: open.id, info_type: open.info_type }));
              } catch {
                setExplain(null);
              } finally {
                setExplaining(false);
              }
            }}
          >
            {explaining ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} style={{ color: 'var(--ai)' }} />}
            Explain detection
          </button>
          {explain && (
            <Notice tone="ai">
              <p>{explain.answer}</p>
              {explain.bullets.length > 0 && (
                <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                  {explain.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              )}
            </Notice>
          )}
          <Notice icon={Info}>
            Evidence is masked and stored without the raw value. Pattern detectors recognise formats — they do not verify that an identifier is
            real, and an absence of findings is not proof that no sensitive data exists.
          </Notice>
        </Drawer>
      )}
    </>
  );
}
