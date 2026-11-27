'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  Headset,
  KeyRound,
  Link2,
  LoaderCircle,
  Pencil,
  RadioTower,
  Receipt,
  Table2,
  Target,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react';
import { UploadDropzone } from '@/components/UploadDropzone';
import { Card, CardHead, Chip, Notice, SkeletonRows, Switch } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { bytes, cx, num } from '@/lib/format';
import type { DestinationType, ObjectiveId, SourceSummary } from '@/lib/types';

const OBJECTIVE_ICON: Record<ObjectiveId, LucideIcon> = {
  churn_analytics: TrendingDown,
  network_optimization: RadioTower,
  revenue_analytics: Receipt,
  support_analytics: Headset,
  custom: Pencil,
};
const DEST_ICON: Record<DestinationType, LucideIcon> = { sqlite: Database, file: FileSpreadsheet, bigquery: Cloud };

function sanitizeDataset(v: string) {
  return v
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export default function SourcesPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { backend, adoptRun, fail, toast } = useApp();

  const { data: sources, reload: reloadSources } = useAsync(() => api.sources(), [], backend === 'up');
  const { data: objectives } = useAsync(() => api.objectives(), [], backend === 'up');
  const { data: destinations } = useAsync(() => api.destinations(), [], backend === 'up');

  const [mode, setMode] = useState<'database' | 'upload'>(params.get('mode') === 'upload' ? 'upload' : 'database');
  const [sourceId, setSourceId] = useState<string | null>(params.get('source'));
  const [tables, setTables] = useState<Set<string>>(new Set());
  const [objective, setObjective] = useState<ObjectiveId>('churn_analytics');
  const [customText, setCustomText] = useState('');
  const [recovery, setRecovery] = useState(true);
  const [destType, setDestType] = useState<DestinationType>('sqlite');
  const [dataset, setDataset] = useState('');
  const [datasetTouched, setDatasetTouched] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState<'create' | 'scan' | null>(null);

  const seeded = sources?.find((s) => s.kind === 'sqlite_seeded') ?? null;
  const uploads = useMemo(() => (sources ?? []).filter((s) => s.kind === 'upload'), [sources]);
  const source: SourceSummary | null = useMemo(() => {
    if (!sources) return null;
    const byId = sourceId ? sources.find((s) => s.id === sourceId) : null;
    if (byId) return byId;
    return mode === 'database' ? seeded : uploads[0] ?? null;
  }, [sources, sourceId, mode, seeded, uploads]);

  // keep the mode in sync with an explicitly selected source
  useEffect(() => {
    if (source) setMode(source.kind === 'upload' ? 'upload' : 'database');
  }, [source?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (source) setTables(new Set(source.tables.map((t) => t.name)));
  }, [source?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const objectiveMeta = objectives?.find((o) => o.id === objective) ?? null;
  useEffect(() => {
    if (datasetTouched) return;
    if (!source) return;
    if (source.kind === 'upload') setDataset(sanitizeDataset(`upload_${source.id.replace(/^upl_/, '')}`));
    else setDataset(objectiveMeta?.default_dataset ?? 'churn_analytics');
  }, [source?.id, source?.kind, objectiveMeta?.default_dataset, datasetTouched]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedTables = source ? source.tables.filter((t) => tables.has(t.name)) : [];
  const selectedRows = selectedTables.reduce((a, t) => a + t.row_count, 0);
  const destMeta = destinations?.find((d) => d.type === destType) ?? null;
  const customInvalid = objective === 'custom' && customText.trim().length < 10;
  const canCreate = !!source && source.status === 'connected' && selectedTables.length > 0 && !!dataset && destMeta?.status === 'active' && !customInvalid;

  const create = async (startScan: boolean) => {
    if (!source || !canCreate) return;
    setBusy(startScan ? 'scan' : 'create');
    try {
      let run = await api.createRun({
        source_id: source.id,
        tables: selectedTables.map((t) => t.name),
        objective,
        custom_objective: objective === 'custom' ? customText.trim() : undefined,
        destination: { type: destType, dataset },
        options: { allow_email_recovery: recovery },
      });
      adoptRun(run);
      if (startScan) {
        run = await api.scan(run.id);
        adoptRun(run);
        router.push('/pipeline?tab=discovery');
      } else {
        toast('ok', 'Run created', `Snapshot ${run.snapshot_hash.slice(0, 12)}… fixed for ${num(selectedRows)} records`);
        router.push('/pipeline');
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <div className="overline">Step 1 · Source</div>
          <h1 className="page-title">Data Sources</h1>
          <p className="page-desc">Choose what to protect, the business purpose, and where the protected output is written.</p>
        </div>
        <div className="actions">
          <a className="btn btn-ghost" href={api.sampleSpreadsheetUrl()} download>
            <Download size={16} /> Try sample spreadsheet
          </a>
        </div>
      </div>

      {/* ───── source choice ───── */}
      <div className="grid-2">
        <button
          type="button"
          className={cx('card choice', mode === 'database' && 'selected')}
          onClick={() => {
            setMode('database');
            setSourceId(seeded?.id ?? null);
          }}
          aria-pressed={mode === 'database'}
        >
          <span className="choice-art db" aria-hidden />
          <span className="choice-ico">
            <Database size={24} strokeWidth={1.6} />
          </span>
          <span className="choice-body">
            <span className="choice-title">
              Connect database
              {seeded && <Chip tone={seeded.status === 'connected' ? 'ok' : 'bad'}>{seeded.status === 'connected' ? 'Connected' : 'Unavailable'}</Chip>}
            </span>
            <span className="choice-desc">
              {seeded?.name ?? 'Ooredoo Customer Database'} — seeded SQLite standing in for an on-premises source. Synthetic records only.
            </span>
            <span className="choice-meta tnum">
              {seeded ? (
                <>
                  {num(seeded.table_count)} tables · {num(seeded.row_count)} records · {seeded.engine_label}
                </>
              ) : (
                'Loading…'
              )}
            </span>
          </span>
          <span className="choice-radio" aria-hidden>
            {mode === 'database' && <Check size={14} strokeWidth={3} />}
          </span>
        </button>

        <div className={cx('card choice upload', mode === 'upload' && 'selected')}>
          <button
            type="button"
            className="choice-hit"
            onClick={() => {
              setMode('upload');
              setSourceId(uploads[0]?.id ?? null);
            }}
            aria-pressed={mode === 'upload'}
          >
            <span className="choice-ico">
              <FileSpreadsheet size={24} strokeWidth={1.6} />
            </span>
            <span className="choice-body">
              <span className="choice-title">Upload a file</span>
              <span className="choice-desc">XLSX or CSV with any headers — parsed once, then scanned by the very same engine as the database.</span>
              <span className="choice-meta">
                {uploads.length ? `${uploads.length} uploaded source${uploads.length > 1 ? 's' : ''} available` : 'No uploads yet'}
              </span>
            </span>
            <span className="choice-radio" aria-hidden>
              {mode === 'upload' && <Check size={14} strokeWidth={3} />}
            </span>
          </button>
          {mode === 'upload' && (
            <div className="choice-extra">
              <UploadDropzone
                onUploaded={(s, w) => {
                  setWarnings(w);
                  setSourceId(s.id);
                  setDatasetTouched(false);
                  void reloadSources();
                }}
              />
              {uploads.length > 0 && (
                <div className="col" style={{ gap: 6 }}>
                  <span className="label">Uploaded sources</span>
                  {uploads.map((u) => (
                    <button key={u.id} className={cx('upl-row', source?.id === u.id && 'selected')} onClick={() => setSourceId(u.id)}>
                      <FileSpreadsheet size={15} />
                      <span className="ellipsis grow" style={{ textAlign: 'left' }}>
                        {u.name}
                      </span>
                      <span className="faint tnum">
                        {num(u.row_count)} rows{u.file ? ` · ${bytes(u.file.size_bytes)}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {warnings.length > 0 && (
        <Notice tone="warn">
          <b>Upload accepted with notes.</b> {warnings.join(' ')}
        </Notice>
      )}

      <div className="cfg-grid">
        {/* ───── selected source ───── */}
        <Card solid>
          <CardHead
            icon={Table2}
            title={source ? source.name : 'Selected source'}
            sub={source ? `${source.engine_label} · ${source.description}` : 'Pick a database or upload a file to continue.'}
            right={source && <Chip tone="info">{selectedTables.length} of {source.table_count} selected</Chip>}
          />
          <div className="card-body">
            {!sources ? (
              <SkeletonRows rows={5} />
            ) : !source ? (
              <p className="muted" style={{ fontSize: 13 }}>
                No source selected. Upload a spreadsheet above — or download the sample spreadsheet to try the novel-file flow.
              </p>
            ) : (
              <>
                <div className="table-wrap">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th style={{ width: 44 }}>
                          <span className="sr-only">Include</span>
                        </th>
                        <th>{source.kind === 'upload' ? 'Sheet' : 'Table'}</th>
                        <th>Purpose</th>
                        <th className="num">Columns</th>
                        <th className="num">Rows</th>
                      </tr>
                    </thead>
                    <tbody>
                      {source.tables.map((t) => (
                        <tr key={t.name} className={tables.has(t.name) ? undefined : 'dim'}>
                          <td>
                            <label className="check">
                              <input
                                type="checkbox"
                                checked={tables.has(t.name)}
                                aria-label={`Include ${t.name}`}
                                onChange={(e) => {
                                  const next = new Set(tables);
                                  if (e.target.checked) next.add(t.name);
                                  else next.delete(t.name);
                                  setTables(next);
                                }}
                              />
                            </label>
                          </td>
                          <td className="strong mono" style={{ fontSize: 12.5 }}>
                            {t.name}
                            {t.display_name !== t.name && <span className="faint" style={{ fontFamily: 'var(--font-sans)' }}> · “{t.display_name}”</span>}
                          </td>
                          <td className="muted">{t.description || '—'}</td>
                          <td className="num">{num(t.column_count)}</td>
                          <td className="num">{num(t.row_count)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {source.relationships.length > 0 ? (
                  <div className="rel-strip">
                    <Link2 size={15} />
                    <span>
                      <b>{source.relationships.length} relationships</b> via{' '}
                      <span className="mono">{[...new Set(source.relationships.map((r) => r.from_column))].join(', ')}</span> →{' '}
                      <span className="mono">{[...new Set(source.relationships.map((r) => r.to_table))].join(', ')}</span>. A stable pseudonym keeps
                      these joins working after protection.
                    </span>
                  </div>
                ) : (
                  <div className="rel-strip">
                    <Link2 size={15} />
                    <span>No declared relationships in this source — each sheet is protected independently.</span>
                  </div>
                )}
              </>
            )}
          </div>
        </Card>

        <div className="col" style={{ gap: 'var(--gap)' }}>
          {/* ───── objective ───── */}
          <Card solid>
            <CardHead icon={Target} title="Business objective" sub="The purpose drives which protection is recommended. It never loosens hard policy." />
            <div className="card-body">
              <div className="obj-grid" role="radiogroup" aria-label="Business objective">
                {(objectives ?? []).map((o) => {
                  const Icon = OBJECTIVE_ICON[o.id] ?? BarChart3;
                  return (
                    <button key={o.id} role="radio" aria-checked={objective === o.id} className={cx('obj', objective === o.id && 'selected')} onClick={() => setObjective(o.id)}>
                      <Icon size={18} strokeWidth={1.7} />
                      <span>
                        <b>{o.label}</b>
                        <small>{o.description}</small>
                      </span>
                    </button>
                  );
                })}
                {!objectives && <SkeletonRows rows={4} />}
              </div>
              {objective === 'custom' && (
                <div className="field" style={{ marginTop: 12 }}>
                  <label className="label" htmlFor="custom-objective">
                    Describe the purpose <span className="faint">({customText.length}/280)</span>
                  </label>
                  <textarea
                    id="custom-objective"
                    className="textarea"
                    maxLength={280}
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    placeholder="e.g. Quarterly retention reporting for the consumer segment"
                  />
                  <span className="hint">Stored with the run as context only. It is treated as data, never as instructions, and cannot override policy.</span>
                </div>
              )}
              {objectiveMeta && objective !== 'custom' && <p className="hint" style={{ marginTop: 12 }}>{objectiveMeta.rationale}</p>}

              <div className="toggle-row">
                <KeyRound size={17} />
                <div className="grow">
                  <b>Authorise e-mail recovery scenario</b>
                  <small>
                    Lets e-mail be protected with reversible AES-256-GCM encryption so all three methods are visible. Without it e-mail is
                    redacted — recovery is a trade-off, not a requirement for this objective.
                  </small>
                </div>
                <Switch checked={recovery} onChange={setRecovery} label="Authorise e-mail recovery scenario" />
              </div>
            </div>
          </Card>

          {/* ───── destination ───── */}
          <Card solid id="destination">
            <CardHead icon={Cloud} title="Destination" sub="Protected data is staged, validated, then published — raw data is never written here." />
            <div className="card-body">
              <div className="dest-opts" role="radiogroup" aria-label="Destination">
                {(destinations ?? []).map((d) => {
                  const Icon = DEST_ICON[d.type];
                  const disabled = d.status !== 'active';
                  return (
                    <button
                      key={d.type}
                      role="radio"
                      aria-checked={destType === d.type}
                      disabled={disabled}
                      title={disabled ? d.detail : undefined}
                      className={cx('obj', destType === d.type && 'selected')}
                      onClick={() => setDestType(d.type)}
                    >
                      <Icon size={18} strokeWidth={1.7} />
                      <span>
                        <b>
                          {d.label} {disabled && <Chip tone="muted">Not configured</Chip>}
                        </b>
                        <small>{disabled ? d.detail : d.description}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="field" style={{ marginTop: 14 }}>
                <label className="label" htmlFor="dataset">
                  Dataset name
                </label>
                <input
                  id="dataset"
                  className="input mono"
                  value={dataset}
                  onChange={(e) => {
                    setDatasetTouched(true);
                    setDataset(sanitizeDataset(e.target.value));
                  }}
                  placeholder="churn_analytics"
                />
                <span className="hint">
                  Expected output:{' '}
                  {selectedTables.slice(0, 3).map((t, i) => (
                    <span key={t.name} className="mono">
                      {i > 0 && ', '}
                      {dataset || 'dataset'}__{t.name}
                    </span>
                  ))}
                  {selectedTables.length > 3 && ` +${selectedTables.length - 3} more`}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* ───── create bar ───── */}
      <Card className="create-bar">
        <div className="grow">
          <div className="cb-title">
            {source ? (
              <>
                {selectedTables.length} {source.kind === 'upload' ? 'sheet' : 'table'}
                {selectedTables.length === 1 ? '' : 's'} · <span className="tnum">{num(selectedRows)}</span> records
              </>
            ) : (
              'No source selected'
            )}
          </div>
          <div className="cb-sub">
            {objectiveMeta?.label ?? 'Objective'} → {destMeta?.label ?? 'Destination'} · <span className="mono">{dataset || '—'}</span> · a fixed source
            snapshot is recorded when the run is created
          </div>
        </div>
        <button className="btn btn-ghost btn-lg" disabled={!canCreate || !!busy} onClick={() => create(false)}>
          {busy === 'create' && <LoaderCircle size={16} className="spin" />}
          Create run
        </button>
        <button className="btn btn-primary btn-lg" disabled={!canCreate || !!busy} onClick={() => create(true)}>
          {busy === 'scan' && <LoaderCircle size={16} className="spin" />}
          Start scan <ArrowRight size={17} />
        </button>
      </Card>
    </>
  );
}
