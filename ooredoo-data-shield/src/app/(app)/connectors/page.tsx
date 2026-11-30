'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Cloud, Database, Download, FileSpreadsheet, LoaderCircle, PlugZap, Trash2, type LucideIcon } from 'lucide-react';
import { UploadDropzone } from '@/components/UploadDropzone';
import { Card, Chip, Drawer, Notice, SkeletonRows } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, num } from '@/lib/format';
import { CLASSIFICATIONS } from '@/lib/meta';
import type { Classification, Connector, ConnectorTestResult } from '@/lib/types';

const ICON: Record<Connector['category'], LucideIcon> = { database: Database, warehouse: Cloud, file: FileSpreadsheet };
const STATUS: Record<Connector['status'], { tone: 'ok' | 'info' | 'warn' | 'muted'; label: string }> = {
  connected: { tone: 'ok', label: 'Connected' },
  ready: { tone: 'info', label: 'Ready' },
  needs_setup: { tone: 'warn', label: 'Needs setup' },
  planned: { tone: 'muted', label: 'Planned' },
};
const VERIFIED: Record<Connector['verified'], string> = {
  live: 'Verified against a live system',
  tested: 'Automated test only',
  unverified: 'Not verified in this build',
};

export default function ConnectorsPage() {
  const router = useRouter();
  const { backend, fail, toast } = useApp();
  const { data: connectors } = useAsync(() => api.connectors(), [], backend === 'up');
  const { data: sources, reload: reloadSources } = useAsync(() => api.sources(), [], backend === 'up');

  const [open, setOpen] = useState<Connector | null>(null);
  const [params, setParams] = useState<Record<string, string>>({});
  const [test, setTest] = useState<ConnectorTestResult | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = (c: Connector) => {
    setOpen(c);
    setParams({});
    setTest(null);
    setPicked(new Set());
    setError(null);
  };
  const clean = () => {
    const out: Record<string, string | number> = {};
    for (const f of open?.fields ?? []) {
      const v = (params[f.name] ?? '').trim();
      if (v) out[f.name] = f.type === 'number' ? Number(v) : v;
    }
    return out;
  };
  const runTest = async () => {
    if (!open) return;
    setBusy('test');
    setError(null);
    try {
      const res = await api.testConnector(open.id, clean());
      setTest(res);
      setPicked(new Set(res.tables.map((t) => t.name)));
      if (!res.ok) setError(res.message);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Connection test failed.');
    } finally {
      setBusy(null);
    }
  };
  const runImport = async () => {
    if (!open) return;
    setBusy('import');
    setError(null);
    try {
      const res = await api.importConnector(open.id, { params: clean(), tables: [...picked] });
      toast('ok', 'Dataset added', `${res.source.table_count} table(s) · ${num(res.source.row_count)} rows snapshotted on this machine`);
      setOpen(null);
      await reloadSources();
      router.push(`/workspace?source=${res.source.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Import failed.');
    } finally {
      setBusy(null);
    }
  };
  const classify = async (id: string, value: string) => {
    try {
      await api.patchSource(id, { classification: (value || null) as Classification | null });
      await reloadSources();
    } catch (e) {
      fail(e);
    }
  };
  const remove = async (id: string) => {
    try {
      await api.deleteSource(id);
      await reloadSources();
      toast('ok', 'Dataset removed');
    } catch (e) {
      fail(e);
    }
  };

  const card = (c: Connector) => {
    const Icon = ICON[c.category];
    const st = STATUS[c.status];
    const usable = c.status !== 'planned';
    return (
      <button key={c.id} className={cx('card cx', c.status === 'planned' && 'planned')} onClick={() => usable && start(c)} disabled={!usable} title={c.status_detail}>
        <span className="cx-top">
          <span className="cx-ico">
            <Icon size={20} strokeWidth={1.7} />
          </span>
          <span className="grow">
            <span className="cx-name">{c.name}</span>
            <br />
            <span className="cx-roles">
              {c.roles.join(' + ')} · {c.on_prem ? 'on-prem' : 'cloud'}
            </span>
          </span>
        </span>
        <span className="cx-desc">{c.description}</span>
        <span className="cx-foot">
          <Chip tone={st.tone}>{st.label}</Chip>
          {c.status !== 'planned' && c.status !== 'connected' && <Chip tone="muted">{VERIFIED[c.verified]}</Chip>}
        </span>
      </button>
    );
  };

  const sourcesList = (connectors ?? []).filter((c) => c.roles.includes('source'));
  const destList = (connectors ?? []).filter((c) => c.roles.includes('destination') && !c.roles.includes('source'));

  return (
    <>
      <div className="ph">
        <div>
          <h1>Connectors</h1>
          <p>
            Bring a dataset to the agent. Every connector lands a snapshot on this machine, so one engine protects everything and credentials are
            never kept.
          </p>
        </div>
        <div className="actions">
          <a className="btn btn-ghost" href={api.sampleSpreadsheetUrl()} download>
            <Download size={15} /> Sample spreadsheet
          </a>
        </div>
      </div>

      <div className="sec-k">Your datasets</div>
      <Card solid>
        {!sources ? (
          <div className="card-pad">
            <SkeletonRows rows={2} />
          </div>
        ) : (
          <div className="ds-list">
            {sources.map((s) => (
              <div key={s.id} className="ds">
                <div>
                  <b>{s.name}</b>
                  <small>{s.description}</small>
                </div>
                <small className="tnum">
                  {s.engine_label} · {num(s.table_count)} table{s.table_count === 1 ? '' : 's'} · {num(s.row_count)} rows
                </small>
                <select className="select sm" value={s.classification ?? ''} onChange={(e) => classify(s.id, e.target.value)} aria-label={`Classification of ${s.name}`}>
                  <option value="">Not classified</option>
                  {CLASSIFICATIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <span className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                  {s.kind !== 'sqlite_seeded' && (
                    <button className="icon-btn" onClick={() => remove(s.id)} aria-label={`Remove ${s.name}`} title="Remove dataset">
                      <Trash2 size={15} />
                    </button>
                  )}
                  <button className="btn btn-ghost btn-sm" onClick={() => router.push(`/workspace?source=${s.id}`)}>
                    Open <ArrowRight size={13} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="sec-k">Read from</div>
      {!connectors ? <SkeletonRows rows={3} /> : <div className="cx-grid">{sourcesList.map(card)}</div>}

      <div className="sec-k">Write to</div>
      {connectors && <div className="cx-grid">{destList.map(card)}</div>}

      {open && (
        <Drawer
          title={open.name}
          sub={`${open.roles.join(' + ')} · ${STATUS[open.status].label}`}
          icon={<PlugZap size={20} style={{ color: 'var(--brand-hi)', marginTop: 2 }} />}
          onClose={() => setOpen(null)}
        >
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.55 }}>
            {open.description}
          </p>
          <Notice tone={open.status === 'needs_setup' ? 'warn' : open.status === 'connected' ? 'ok' : 'info'}>
            <b>{STATUS[open.status].label}.</b> {open.status_detail}
          </Notice>

          {open.id === 'file' && (
            <UploadDropzone
              onUploaded={(s) => {
                setOpen(null);
                void reloadSources();
                router.push(`/workspace?source=${s.id}`);
              }}
            />
          )}

          {open.id !== 'file' && open.status === 'ready' && open.fields.length > 0 && (
            <div className="form">
              {open.fields.map((f) => (
                <div className="field" key={f.name}>
                  <label className="label" htmlFor={`f-${f.name}`}>
                    {f.label} {!f.required && <span className="faint">(optional)</span>}
                  </label>
                  <input
                    id={`f-${f.name}`}
                    className="input"
                    type={f.type === 'password' ? 'password' : 'text'}
                    inputMode={f.type === 'number' ? 'numeric' : undefined}
                    autoComplete="off"
                    placeholder={f.placeholder}
                    value={params[f.name] ?? ''}
                    onChange={(e) => {
                      setParams({ ...params, [f.name]: e.target.value });
                      setTest(null);
                    }}
                  />
                </div>
              ))}
              <p className="hint">Connection details are used for this snapshot only. Nothing secret is stored, logged or sent to the browser again.</p>
              <button className="btn btn-ghost" onClick={runTest} disabled={!!busy}>
                {busy === 'test' && <LoaderCircle size={15} className="spin" />} Test connection
              </button>
              {test?.ok && (
                <>
                  <Notice tone="ok">{test.message}</Notice>
                  <div className="tbl-pick">
                    {test.tables.map((t) => (
                      <label key={t.name}>
                        <input
                          type="checkbox"
                          checked={picked.has(t.name)}
                          onChange={(e) => {
                            const next = new Set(picked);
                            if (e.target.checked) next.add(t.name);
                            else next.delete(t.name);
                            setPicked(next);
                          }}
                        />
                        <span className="mono grow">{t.name}</span>
                        <span className="faint tnum">{t.row_count === null ? '' : `${num(t.row_count)} rows`}</span>
                      </label>
                    ))}
                  </div>
                  <button className="btn btn-primary" onClick={runImport} disabled={!!busy || picked.size === 0}>
                    {busy === 'import' && <LoaderCircle size={15} className="spin" />} Snapshot {picked.size} table{picked.size === 1 ? '' : 's'}
                  </button>
                </>
              )}
            </div>
          )}
          {error && <Notice tone="bad">{error}</Notice>}
          <p className="hint">{VERIFIED[open.verified]}.</p>
        </Drawer>
      )}
    </>
  );
}
