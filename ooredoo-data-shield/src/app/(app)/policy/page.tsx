'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, Columns3, KeyRound, Link2, Lock, ScanSearch, Table2, Tags, Type } from 'lucide-react';
import { Card, CardHead, Chip, InfoTag, Notice, SeverityBadge, SkeletonRows, Switch, Tabs } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, dateTime, num } from '@/lib/format';
import { ACTION_LABEL, CLASSIFICATIONS, METHODS, SEVERITY_LABEL, infoTypeLabel } from '@/lib/meta';
import type { Action, CatalogInfoType, Classification, MetadataRule, Method, PolicyCatalog, PolicyCatalogPatch, Severity } from '@/lib/types';

type Tab = 'types' | 'metadata' | 'classification';
const KIND_LABEL: Record<string, string> = {
  pattern: 'Pattern',
  checksum: 'Checksum',
  dictionary: 'Dictionary',
  context: 'Context',
  schema_heuristic: 'Schema',
  model: 'Local model',
};
const TARGET_ICON = { column_name: Type, table_name: Table2, data_type: Columns3, key: Link2 } as const;
const TARGET_LABEL = { column_name: 'Column name', table_name: 'Table name', data_type: 'Data type', key: 'Key' } as const;

function Example({ t, method }: { t: CatalogInfoType; method: Action }) {
  if (!t.example) return <span className="faint">—</span>;
  const out = method === 'RETAIN' ? t.example.input : method === 'REDACT' ? '[REDACTED]' : t.example[method as Method];
  return (
    <span className="ex">
      <code>{t.example.input}</code>
      <span aria-hidden>→</span>
      <code className={cx('pv', method)}>{out.length > 34 ? `${out.slice(0, 32)}…` : out}</code>
    </span>
  );
}

export default function PolicyPage() {
  const { backend, toast, fail } = useApp();
  const { data: catalog, setData } = useAsync<PolicyCatalog>(() => api.catalog(), [], backend === 'up');
  const { data: sources } = useAsync(() => api.sources(), [], backend === 'up');
  const [tab, setTab] = useState<Tab>('types');
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState<string | null>(null);

  useEffect(() => {
    if (!sourceId && sources?.length) setSourceId(sources[0].id);
  }, [sources, sourceId]);
  const { data: cls } = useAsync(() => api.classification(sourceId!), [sourceId, catalog?.version], !!sourceId && tab === 'classification');

  const save = async (key: string, patch: PolicyCatalogPatch, done: string) => {
    setSaving(key);
    try {
      setData(await api.patchCatalog(patch));
      toast('ok', done);
    } catch (e) {
      if (e instanceof ApiError) toast('bad', 'Not allowed', e.message);
      else fail(e);
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <div className="ph">
        <div>
          <h1>Policy</h1>
          <p>How sensitive data is recognised, how it is classified, and what the agent does with it by default.</p>
        </div>
        <div className="actions">
          {catalog && (
            <>
              <Chip>
                <span className="mono">v{catalog.version}</span>
              </Chip>
              <span className="faint" style={{ fontSize: 12, alignSelf: 'center' }}>
                Updated {dateTime(catalog.updated_at)} · {catalog.updated_by}
              </span>
            </>
          )}
        </div>
      </div>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'types', label: 'InfoTypes', icon: Tags, count: catalog?.info_types.length ?? null },
          { id: 'metadata', label: 'Metadata rules', icon: Columns3, count: catalog?.metadata_rules.length ?? null },
          { id: 'classification', label: 'Classification', icon: ScanSearch },
        ]}
      />

      {!catalog ? (
        <Card className="card-pad">
          <SkeletonRows rows={9} />
        </Card>
      ) : tab === 'types' ? (
        /* ───── infoTypes ───── */
        <Card solid>
          <div className="pol-head">
            <span>InfoType</span>
            <span>Sensitivity · tier</span>
            <span>Detected by</span>
            <span>Default method</span>
            <span>Example</span>
          </div>
          {catalog.info_types.map((t) => {
            const isOpen = open === t.info_type;
            const options: Action[] = [...METHODS.filter((m) => t.allowed.includes(m)), ...(t.allowed.includes('RETAIN') ? (['RETAIN'] as Action[]) : [])];
            return (
              <div key={t.info_type} className={cx('pol-row', isOpen && 'open')}>
                <button className="pol-main" onClick={() => setOpen(isOpen ? null : t.info_type)} aria-expanded={isOpen}>
                  <span className="pol-name">
                    <b>{t.name}</b>
                    <span className="row" style={{ gap: 6 }}>
                      <InfoTag type={t.info_type} />
                      {t.custom && <Chip tone="muted">custom</Chip>}
                      {t.needs_review && <Chip tone="warn">review</Chip>}
                    </span>
                  </span>
                  <span className="pol-sens">
                    <SeverityBadge severity={t.sensitivity} />
                    <span className="tier">{t.tier}</span>
                  </span>
                  <span className="pol-det">
                    {t.detection.map((d) => (
                      <span key={d.id} className={cx('det-chip', d.kind, !d.enabled && 'off')} title={d.description}>
                        {KIND_LABEL[d.kind] ?? d.kind}
                      </span>
                    ))}
                  </span>
                  <span className="mini" role="radiogroup" aria-label={`Default method for ${t.name}`} onClick={(e) => e.stopPropagation()}>
                    {options.map((a) => (
                      <span
                        key={a}
                        role="radio"
                        tabIndex={0}
                        aria-checked={t.default_method === a}
                        className={cx('mbtn-i', a, t.default_method === a && 'on', saving === t.info_type && 'busy')}
                        onClick={() => t.default_method !== a && save(t.info_type, { defaults: [{ info_type: t.info_type, method: a }] }, `${t.name} → ${ACTION_LABEL[a]} by default`)}
                        onKeyDown={(e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && t.default_method !== a) {
                            e.preventDefault();
                            void save(t.info_type, { defaults: [{ info_type: t.info_type, method: a }] }, `${t.name} → ${ACTION_LABEL[a]} by default`);
                          }
                        }}
                      >
                        {ACTION_LABEL[a]}
                      </span>
                    ))}
                  </span>
                  <span className="pol-ex">
                    <Example t={t} method={t.default_method} />
                  </span>
                  <ChevronDown size={15} className="chev" />
                </button>
                {isOpen && (
                  <div className="pol-more">
                    <p>{t.description}</p>
                    <div className="pol-cols">
                      <div>
                        <div className="label">Detection</div>
                        {t.detection.map((d) => (
                          <div key={d.id} className="set-row">
                            <div className="grow">
                              <b>
                                {d.label} <span className="faint">· {KIND_LABEL[d.kind] ?? d.kind}</span>
                              </b>
                              <small>{d.description}</small>
                            </div>
                            {d.kind !== 'model' && (
                              <Switch checked={d.enabled} disabled={saving === d.id} label={`Enable ${d.label}`} onChange={(v) => save(d.id, { detectors: [{ id: d.id, enabled: v }] }, `${d.label} ${v ? 'enabled' : 'disabled'}`)} />
                            )}
                          </div>
                        ))}
                      </div>
                      <div>
                        <div className="label">Each method on the same value</div>
                        {METHODS.map((m) => (
                          <div key={m} className="ex-row">
                            <span className={cx('mpill sm', m)}>{ACTION_LABEL[m]}</span>
                            <code className={cx('pv', m)}>{t.example ? t.example[m] : '—'}</code>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      ) : tab === 'metadata' ? (
        /* ───── metadata rules · tiers · guarantees ───── */
        <div className="two">
          <Card solid>
            <CardHead icon={Columns3} iconTone="plain" title="Metadata rules" sub="Applied to names, types and keys before any value is read. A name is only a hint; values are still inspected." />
            <div className="card-body">
              {catalog.metadata_rules.map((r: MetadataRule) => {
                const Icon = TARGET_ICON[r.target];
                return (
                  <div key={r.id} className={cx('set-row', !r.enabled && 'dim')}>
                    <span className="mr-ico">
                      <Icon size={15} />
                    </span>
                    <div className="grow">
                      <b>
                        {r.label} {r.suggests && <InfoTag type={r.suggests} />}
                      </b>
                      <small>
                        {TARGET_LABEL[r.target]} matches <span className="mono">{r.pattern}</span> · {r.effect}
                      </small>
                    </div>
                    {r.target === 'column_name' ? (
                      <Switch checked={r.enabled} disabled={saving === r.id} label={`Enable ${r.label}`} onChange={(v) => save(r.id, { metadata_rules: [{ id: r.id, enabled: v }] }, `${r.label} ${v ? 'enabled' : 'disabled'}`)} />
                    ) : (
                      <Chip tone="muted" icon={Lock}>
                        Always on
                      </Chip>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="col" style={{ gap: 'var(--gap)' }}>
            <Card solid>
              <CardHead icon={Tags} iconTone="plain" title="Classification tiers" sub="Which tier a column lands in for each sensitivity level. A table takes the highest tier of its columns." />
              <div className="card-body">
                {catalog.tiers.map((row) => (
                  <div key={row.sensitivity} className="set-row" style={{ alignItems: 'center' }}>
                    <div className="grow">{row.sensitivity === 'NONE' ? <span className="muted" style={{ fontSize: 12.5 }}>Not sensitive</span> : <SeverityBadge severity={row.sensitivity} />}</div>
                    <select
                      className="select sm"
                      style={{ width: 150 }}
                      value={row.tier}
                      disabled={saving === 'tiers' || row.sensitivity === 'NONE'}
                      aria-label={`Tier for ${SEVERITY_LABEL[row.sensitivity]} sensitivity`}
                      onChange={(e) =>
                        save(
                          'tiers',
                          { tiers: catalog.tiers.map((x) => (x.sensitivity === row.sensitivity ? { sensitivity: x.sensitivity as Severity, tier: e.target.value as Classification } : x)) },
                          `${SEVERITY_LABEL[row.sensitivity]} → ${e.target.value}`,
                        )
                      }
                    >
                      {CLASSIFICATIONS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </Card>
            <Card solid>
              <CardHead icon={Lock} iconTone="plain" title="Always enforced" sub="Not configurable." />
              <div className="card-body">
                {catalog.hard_rules.map((h) => (
                  <div key={h.id} className="set-row">
                    <KeyRound size={15} style={{ color: 'var(--brand-soft)', flex: 'none', marginTop: 2 }} />
                    <div className="grow">
                      <b>{h.label}</b>
                      <small>{h.detail}</small>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      ) : (
        /* ───── classification of a dataset ───── */
        <>
          <Card solid>
            <div className="cls-top">
              <select className="select" style={{ width: 300 }} value={sourceId ?? ''} onChange={(e) => setSourceId(e.target.value)} aria-label="Dataset">
                {(sources ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {cls && (
                <>
                  <div className="cls-fact">
                    <span>Declared</span>
                    <b>{cls.declared ?? '—'}</b>
                  </div>
                  <div className="cls-fact">
                    <span>Computed</span>
                    <b className={cls.under_classified ? 'hot' : undefined}>{cls.computed ?? '—'}</b>
                  </div>
                  <div className="cls-fact wide">
                    <span>Basis</span>
                    <b>{cls.basis === 'content' ? 'Values inspected in the last scan' : 'Names, types and keys only. Not scanned yet.'}</b>
                  </div>
                </>
              )}
            </div>
            {cls?.under_classified && (
              <div style={{ padding: '0 18px 16px' }}>
                <Notice tone="warn" icon={AlertTriangle}>
                  <b>
                    Declared {cls.declared}, content indicates {cls.computed}.
                  </b>{' '}
                  At least one column holds data of a higher tier than the dataset is labelled with.
                </Notice>
              </div>
            )}
          </Card>
          {!cls ? (
            <Card className="card-pad">
              <SkeletonRows rows={8} />
            </Card>
          ) : (
            cls.tables.map((t) => (
              <Card solid key={t.name}>
                <CardHead icon={Table2} iconTone="plain" title={<span className="mono">{t.name}</span>} right={<Chip tone={t.computed && t.computed >= 'C3' ? 'bad' : t.computed && t.computed >= 'C2' ? 'warn' : 'muted'}>{t.computed ?? 'Not scanned'}</Chip>} />
                <div className="card-body">
                  <div className="table-wrap">
                    <table className="tbl dense">
                      <thead>
                        <tr>
                          <th>Column</th>
                          <th>Type</th>
                          <th>Key</th>
                          <th>From the name</th>
                          <th>Found in values</th>
                          <th>Sensitivity</th>
                          <th>Tier</th>
                          <th>Signal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {t.columns.map((c) => (
                          <tr key={c.name}>
                            <td className="mono strong" style={{ fontSize: 12 }}>
                              {c.name}
                            </td>
                            <td className="mono muted" style={{ fontSize: 11.5 }}>
                              {c.data_type || '—'}
                            </td>
                            <td className="muted">{c.key ? (c.key === 'primary' ? 'PK' : 'FK') : '—'}</td>
                            <td>{c.name_hint ? <span className="mono faint" style={{ fontSize: 11 }}>{infoTypeLabel(c.name_hint)}</span> : <span className="faint">—</span>}</td>
                            <td>
                              {c.found.length ? (
                                <span className="row wrap" style={{ gap: 5 }}>
                                  {c.found.map((f) => (
                                    <InfoTag key={f} type={f} />
                                  ))}
                                </span>
                              ) : (
                                <span className="faint">—</span>
                              )}
                            </td>
                            <td>
                              <SeverityBadge severity={c.sensitivity} />
                            </td>
                            <td className="mono">{c.tier ?? <span className="faint">—</span>}</td>
                            <td>
                              <Chip tone={c.signal === 'content' ? 'ok' : c.signal === 'name' ? 'warn' : 'muted'}>
                                {c.signal === 'content' ? 'Values' : c.signal === 'name' ? 'Name only' : 'None'}
                              </Chip>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </Card>
            ))
          )}
          {cls && (
            <p className="hint" style={{ padding: '0 4px' }}>
              {num(cls.tables.reduce((a, t) => a + t.columns.length, 0))} columns in {num(cls.tables.length)} tables. “Name only” means the column name matched a metadata rule but no scan
              has confirmed it yet.
            </p>
          )}
        </>
      )}
    </>
  );
}
