'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Database, Eye, EyeOff, KeyRound, Link2, Search, Table2 } from 'lucide-react';
import { Card, Chip, Empty, InfoTag, MaskedText, Modal, Notice, Pager, SkeletonRows, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, num } from '@/lib/format';
import { reached } from '@/lib/meta';

const PAGE = 15;

export default function ExplorerPage() {
  const params = useSearchParams();
  const { run, backend } = useApp();
  const { data: sources } = useAsync(() => api.sources(), [], backend === 'up');

  const [sourceId, setSourceId] = useState<string | null>(params.get('source'));
  const [table, setTable] = useState<string | null>(params.get('table'));
  const [filter, setFilter] = useState('');
  const [tab, setTab] = useState<'schema' | 'data'>('schema');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<string | null>(null);
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [reveal, setReveal] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const source = useMemo(() => {
    if (!sources?.length) return null;
    return sources.find((s) => s.id === sourceId) ?? (run && sources.find((s) => s.id === run.source.id)) ?? sources[0];
  }, [sources, sourceId, run]);

  useEffect(() => {
    if (!source) return;
    if (!table || !source.tables.some((t) => t.name === table)) setTable(source.tables[0]?.name ?? null);
  }, [source, table]);
  useEffect(() => {
    setPage(1);
    setSort(null);
    setSearch('');
    setQuery('');
  }, [table, source?.id]);
  useEffect(() => {
    const t = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [search]);

  // classification is only meaningful for the source the current run scanned
  const runId = run && source && run.source.id === source.id && reached(run.state, 'SCANNED') ? run.id : null;
  const { data: schema } = useAsync(() => api.schema(source!.id, table!, runId), [source?.id, table, runId, run?.state], !!source && !!table);
  const { data: preview, loading: previewLoading } = useAsync(
    () => api.preview(source!.id, table!, { page, page_size: PAGE, reveal, search: query || undefined, sort: sort ?? undefined, order }),
    [source?.id, table, page, reveal, query, sort, order],
    !!source && !!table && tab === 'data',
  );

  const tables = (source?.tables ?? []).filter((t) => t.name.toLowerCase().includes(filter.toLowerCase()));
  const current = source?.tables.find((t) => t.name === table) ?? null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Data Explorer</h1>
          <p className="page-desc">Browse your data, explore schemas and preview records. Values are masked by default.</p>
        </div>
        <div className="actions">
          <div className="row" style={{ gap: 8 }}>
            <Database size={16} className="muted" />
            <select
              className="select"
              style={{ width: 280 }}
              value={source?.id ?? ''}
              onChange={(e) => {
                setSourceId(e.target.value);
                setTable(null);
              }}
              aria-label="Source"
            >
              {(sources ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!source ? (
        <Card className="card-pad">
          <SkeletonRows rows={8} />
        </Card>
      ) : (
        <div className="explorer">
          {/* ───── catalog ───── */}
          <Card solid className="catalog">
            <div className="cat-head">
              <h3 className="card-title">{source.kind === 'upload' ? 'Sheets' : 'Tables'}</h3>
              <span className="faint tnum" style={{ fontSize: 12 }}>
                {num(source.row_count)} rows
              </span>
            </div>
            <div className="search" style={{ margin: '0 14px 10px' }}>
              <Search size={15} />
              <input className="input" placeholder="Search tables…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Search tables" />
            </div>
            <ul className="cat-list">
              {tables.map((t) => (
                <li key={t.name}>
                  <button className={cx('cat-item', t.name === table && 'active')} onClick={() => setTable(t.name)}>
                    <Table2 size={16} />
                    <span className="mono ellipsis grow">{t.name}</span>
                    <span className="tnum">{num(t.row_count)}</span>
                  </button>
                </li>
              ))}
              {tables.length === 0 && <li className="muted" style={{ padding: '10px 16px', fontSize: 12.5 }}>No table matches “{filter}”.</li>}
            </ul>
            {source.relationships.length > 0 && (
              <div className="cat-rels">
                <div className="label row" style={{ gap: 7 }}>
                  <Link2 size={14} /> Relationships
                </div>
                {source.relationships.map((r, i) => (
                  <button key={i} className="rel" onClick={() => setTable(r.from_table)} title="Open the referencing table">
                    <span className="mono">{r.from_table}</span>
                    <span className="faint mono">.{r.from_column} →</span>
                    <span className="mono">{r.to_table}</span>
                  </button>
                ))}
                <p className="hint" style={{ fontSize: 11.5 }}>
                  Linked on the subscriber key. Hashing it with one keyed domain keeps every join intact after protection.
                </p>
              </div>
            )}
          </Card>

          {/* ───── detail ───── */}
          <Card solid className="detail">
            <div className="detail-head">
              <div className="grow">
                <h3 className="card-title mono" style={{ fontSize: 16 }}>
                  {table}
                </h3>
                <p className="card-sub tnum">
                  {num(current?.row_count)} records · {num(current?.column_count)} columns
                  {current && current.display_name !== current.name ? ` · sheet “${current.display_name}”` : ''}
                </p>
              </div>
              {schema?.classified ? <Chip tone="ok">Classified by run {run?.short_id}</Chip> : <Chip tone="muted">Not scanned yet — schema hints only</Chip>}
              {tab === 'data' && (
                <button
                  className={cx('btn btn-sm', reveal ? 'btn-danger-ghost' : 'btn-ghost')}
                  onClick={() => (reveal ? setReveal(false) : setConfirm(true))}
                  aria-pressed={reveal}
                >
                  {reveal ? <EyeOff size={14} /> : <Eye size={14} />}
                  {reveal ? 'Mask values' : 'Reveal (demo only)'}
                </button>
              )}
            </div>
            <div style={{ padding: '0 18px' }}>
              <Tabs
                value={tab}
                onChange={setTab}
                items={[
                  { id: 'schema', label: 'Schema' },
                  { id: 'data', label: 'Sample Data' },
                ]}
              />
            </div>

            {tab === 'schema' && (
              <div className="detail-body">
                {!schema ? (
                  <SkeletonRows rows={9} />
                ) : (
                  <div className="table-wrap">
                    <table className="tbl">
                      <thead>
                        <tr>
                          <th>Column name</th>
                          <th>Type</th>
                          <th>Nullable</th>
                          <th>Key</th>
                          <th>{schema.classified ? 'Sensitive type (from scan)' : 'Schema hint'}</th>
                          <th className="num">Findings</th>
                        </tr>
                      </thead>
                      <tbody>
                        {schema.columns.map((c) => {
                          const cls = c.classification;
                          return (
                            <tr key={c.name}>
                              <td className="strong mono" style={{ fontSize: 12.5 }}>
                                {c.name}
                                {c.display_name !== c.name && <span className="faint" style={{ fontFamily: 'var(--font-sans)' }}> · “{c.display_name}”</span>}
                              </td>
                              <td className="mono muted" style={{ fontSize: 12 }}>
                                {c.data_type || '—'}
                              </td>
                              <td className="muted">{c.nullable ? 'Yes' : 'No'}</td>
                              <td>
                                {c.primary_key && (
                                  <Chip tone="info" icon={KeyRound}>
                                    PK
                                  </Chip>
                                )}
                                {c.foreign_key && (
                                  <Chip icon={Link2} title={`References ${c.foreign_key.table}.${c.foreign_key.column}`}>
                                    FK → {c.foreign_key.table}
                                  </Chip>
                                )}
                                {!c.primary_key && !c.foreign_key && <span className="faint">—</span>}
                              </td>
                              <td>
                                {cls && cls.info_types.length > 0 ? (
                                  <span className="row wrap" style={{ gap: 6 }}>
                                    {cls.info_types.map((t) => (
                                      <InfoTag key={t.info_type} type={t.info_type} />
                                    ))}
                                    {cls.scope === 'SPAN' && <Chip tone="ai">inside text</Chip>}
                                  </span>
                                ) : schema.classified ? (
                                  <InfoTag type="NON_SENSITIVE" />
                                ) : c.schema_hint ? (
                                  <span className="row" style={{ gap: 6 }}>
                                    <InfoTag type={c.schema_hint} />
                                    <span className="faint" style={{ fontSize: 11 }}>
                                      name hint
                                    </span>
                                  </span>
                                ) : (
                                  <span className="faint">—</span>
                                )}
                              </td>
                              <td className="num">{cls ? num(cls.findings) : <span className="faint">—</span>}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {!schema?.classified && (
                  <Notice>
                    Schema hints come from column names and types only. They are hypotheses — the scan inspects actual values and can find sensitive
                    data in fields with innocuous names.
                  </Notice>
                )}
              </div>
            )}

            {tab === 'data' && (
              <div className="detail-body">
                <div className="row between wrap">
                  <div className="search" style={{ width: 300 }}>
                    <Search size={15} />
                    <input className="input" placeholder="Search this table…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search rows" />
                  </div>
                  <span className="hint">
                    {reveal ? (
                      <b style={{ color: '#ff9db4' }}>Synthetic values revealed — logged in audit</b>
                    ) : (
                      'Detected spans are masked on the fly; highlights show what the detectors recognise.'
                    )}
                  </span>
                </div>
                {!preview ? (
                  <SkeletonRows rows={10} />
                ) : preview.rows.length === 0 ? (
                  <Empty icon={Table2} title="No rows">
                    {query ? `No rows match “${query}”.` : 'This table is empty.'}
                  </Empty>
                ) : (
                  <div className="table-wrap" style={{ opacity: previewLoading ? 0.6 : 1, transition: 'opacity .15s' }}>
                    <table className="tbl dense">
                      <thead>
                        <tr>
                          <th className="num" style={{ width: 56 }}>
                            #
                          </th>
                          {preview.columns.map((c) => (
                            <th key={c.name}>
                              <button
                                className="th-sort"
                                onClick={() => {
                                  if (sort === c.name) setOrder(order === 'asc' ? 'desc' : 'asc');
                                  else {
                                    setSort(c.name);
                                    setOrder('asc');
                                  }
                                  setPage(1);
                                }}
                                title={`Sort by ${c.name}`}
                              >
                                <span className="mono">{c.name}</span>
                                {sort === c.name && (order === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                              </button>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {preview.rows.map((r) => (
                          <tr key={r.row_id}>
                            <td className="num faint">{r.row_id}</td>
                            {r.cells.map((cell, i) => (
                              <td key={i} className={typeof cell.value === 'number' ? 'num' : undefined}>
                                <div className={typeof cell.value === 'string' && cell.value.length > 60 ? 'cell-wrap' : 'cell-clip'} style={{ fontSize: 12.5 }}>
                                  <MaskedText value={cell.value} spans={cell.spans} />
                                </div>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {preview && <Pager page={page} pageSize={PAGE} total={preview.filtered_rows} onPage={setPage} />}
              </div>
            )}
          </Card>
        </div>
      )}

      {confirm && (
        <Modal
          title="Reveal synthetic values?"
          sub="Demo-only control"
          onClose={() => setConfirm(false)}
          icon={<Eye size={22} style={{ color: 'var(--warning)', marginTop: 3 }} />}
          foot={
            <>
              <button className="btn btn-ghost" onClick={() => setConfirm(false)}>
                Keep masked
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setReveal(true);
                  setConfirm(false);
                }}
              >
                Reveal for this session
              </button>
            </>
          }
        >
          <p style={{ fontSize: 13.5, lineHeight: 1.6 }} className="muted">
            This source contains synthetic data only, so revealing values is permitted for demonstration. The reveal is recorded in the audit log
            (without any values). In a production design this control would require authorisation and would normally be unavailable.
          </p>
        </Modal>
      )}
    </>
  );
}
