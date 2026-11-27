'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Bug, Cpu, KeyRound, LoaderCircle, Plug, RotateCcw, ScanSearch, Sparkles, Trash2 } from 'lucide-react';
import { Card, CardHead, Chip, InfoTag, Modal, Notice, SkeletonRows, Switch } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, num } from '@/lib/format';
import type { IntegrationStatus, Settings } from '@/lib/types';

function Integration({ name, s }: { name: string; s: IntegrationStatus }) {
  const tone = s.status === 'active' ? 'ok' : s.status === 'simulated' ? 'warn' : s.status === 'error' ? 'bad' : 'muted';
  const label = s.status === 'active' ? 'Active' : s.status === 'simulated' ? 'Simulated' : s.status === 'error' ? 'Error' : 'Not configured';
  return (
    <div className="set-row">
      <div className="grow">
        <b>{name}</b>
        <small>{s.detail}</small>
      </div>
      <Chip tone={tone}>{label}</Chip>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { health, backend, refreshHealth, selectRun, toast, fail } = useApp();
  const { data: settings, setData } = useAsync<Settings>(() => api.settings(), [], backend === 'up');
  const [saving, setSaving] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [sample, setSample] = useState<string | null>(null);

  const save = async (key: string, body: Parameters<typeof api.patchSettings>[0]) => {
    setSaving(key);
    try {
      setData(await api.patchSettings(body));
      await refreshHealth();
      toast('ok', 'Settings updated');
    } catch (e) {
      fail(e);
    } finally {
      setSaving(null);
    }
  };

  const reset = async () => {
    setSaving('reset');
    try {
      const r = await api.reset();
      selectRun(null);
      setResetOpen(false);
      setTyped('');
      toast('ok', 'Demo reset', `${num(r.seeded.rows)} synthetic records re-seeded in ${r.seeded.tables} tables`);
      router.push('/home');
    } catch (e) {
      fail(e);
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-desc">Detector configuration, AI mode, integrations and demo controls. Secrets are never shown or stored in the browser.</p>
        </div>
      </div>

      {!settings ? (
        <Card className="card-pad">
          <SkeletonRows rows={10} />
        </Card>
      ) : (
        <div className="settings">
          <div className="col" style={{ gap: 'var(--gap)' }}>
            {/* ───── AI mode ───── */}
            <Card solid>
              <CardHead icon={Sparkles} iconTone="ai" title="AI mode" sub={health?.ai.detail} right={<Chip tone="ai">{health?.ai.label ?? 'Privacy Assistant'}</Chip>} />
              <div className="card-body">
                <div className="obj-grid two" role="radiogroup" aria-label="AI mode">
                  <button role="radio" aria-checked={settings.ai_mode === 'rules'} className={cx('obj', settings.ai_mode === 'rules' && 'selected')} onClick={() => settings.ai_mode !== 'rules' && save('ai', { ai_mode: 'rules' })}>
                    <Cpu size={18} strokeWidth={1.7} />
                    <span>
                      <b>Local rules mode</b>
                      <small>Deterministic recommendations and explanations. Works offline — the default for reliable demos.</small>
                    </span>
                  </button>
                  <button
                    role="radio"
                    aria-checked={settings.ai_mode === 'gemini'}
                    disabled={!settings.gemini_configured}
                    className={cx('obj', settings.ai_mode === 'gemini' && 'selected')}
                    onClick={() => settings.ai_mode !== 'gemini' && save('ai', { ai_mode: 'gemini' })}
                    title={settings.gemini_configured ? undefined : 'Set GEMINI_API_KEY on the backend to enable'}
                  >
                    <Sparkles size={18} strokeWidth={1.7} />
                    <span>
                      <b>
                        Gemini (opt-in) {!settings.gemini_configured && <Chip tone="muted">Not configured</Chip>}
                      </b>
                      <small>Receives masked evidence only; output is validated against hard policy and falls back to rules on any error.</small>
                    </span>
                  </button>
                </div>
                <p className="hint" style={{ marginTop: 12 }}>
                  A model can recommend and explain. It can never approve, transform or publish, and its output cannot widen the allowed actions.
                </p>
              </div>
            </Card>

            {/* ───── detectors ───── */}
            <Card solid>
              <CardHead
                icon={ScanSearch}
                title="Detectors"
                sub="Deterministic patterns with validation. Custom types are demo definitions, not built-in Google infoTypes."
                right={<Chip>{settings.detectors.filter((d) => d.enabled).length} enabled</Chip>}
              />
              <div className="card-body">
                <div className="det-list">
                  {settings.detectors.map((d) => (
                    <div key={d.id} className={cx('det', !d.enabled && 'off')}>
                      <div>
                        <div className="det-name">{d.label}</div>
                        <div className="mono faint" style={{ fontSize: 11 }}>
                          {d.id}@{d.version}
                        </div>
                      </div>
                      <div>
                        <span className="row wrap" style={{ gap: 6 }}>
                          <InfoTag type={d.info_type} />
                          {d.custom && <Chip tone="muted">custom</Chip>}
                        </span>
                        <div className="det-kind">{d.kind.replace('_', ' ')}</div>
                      </div>
                      <div className="det-desc">{d.description}</div>
                      <Switch checked={d.enabled} disabled={saving === d.id} label={`Enable ${d.label}`} onChange={(v) => save(d.id, { detectors: [{ id: d.id, enabled: v }] })} />
                    </div>
                  ))}
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  Changes apply to new scans. Disabling a detector reduces coverage and is recorded in the audit log.
                </p>
              </div>
            </Card>
          </div>

          <div className="col" style={{ gap: 'var(--gap)' }}>
            {/* ───── scan ───── */}
            <Card solid>
              <CardHead icon={ScanSearch} iconTone="plain" title="Scan coverage" />
              <div className="card-body col" style={{ gap: 12 }}>
                <div className="seg" role="group" aria-label="Scan mode" style={{ alignSelf: 'flex-start' }}>
                  <button className={cx(settings.scan_mode === 'full' && 'active')} onClick={() => settings.scan_mode !== 'full' && save('scan', { scan_mode: 'full' })}>
                    Full scan
                  </button>
                  <button className={cx(settings.scan_mode === 'sample' && 'active')} onClick={() => settings.scan_mode !== 'sample' && save('scan', { scan_mode: 'sample' })}>
                    Sample
                  </button>
                </div>
                {settings.scan_mode === 'sample' ? (
                  <div className="field">
                    <label className="label" htmlFor="sample">
                      Rows per table
                    </label>
                    <div className="row">
                      <input id="sample" className="input tnum" style={{ width: 140 }} inputMode="numeric" value={sample ?? String(settings.sample_size)} onChange={(e) => setSample(e.target.value.replace(/\D/g, ''))} />
                      <button className="btn btn-ghost" disabled={!sample || saving === 'sample'} onClick={() => save('sample', { sample_size: Number(sample) }).then(() => setSample(null))}>
                        Save
                      </button>
                    </div>
                    <Notice tone="warn">Sampling reports its coverage honestly and never claims a complete inspection. Uploaded files are always scanned in full.</Notice>
                  </div>
                ) : (
                  <p className="hint">Every selected record is inspected in chunks of {num(settings.chunk_size)} rows, with real progress events.</p>
                )}
              </div>
            </Card>

            {/* ───── integrations ───── */}
            <Card solid>
              <CardHead icon={Plug} iconTone="plain" title="Integrations" sub="What is actually connected in this build" />
              <div className="card-body">
                {health ? (
                  <>
                    <Integration name="SQLite source & destination" s={health.integrations.sqlite} />
                    <Integration name="On-premises boundary" s={health.integrations.on_prem} />
                    <Integration name="Gemini (Vertex AI)" s={health.integrations.gemini} />
                    <Integration name="Gemma · local model" s={health.integrations.gemma} />
                    <Integration name="BigQuery destination" s={health.integrations.bigquery} />
                  </>
                ) : (
                  <SkeletonRows rows={4} />
                )}
              </div>
            </Card>

            {/* ───── keys ───── */}
            <Card solid>
              <CardHead icon={KeyRound} iconTone="plain" title="Key material" sub="Identifiers only — key bytes never leave the engine" />
              <div className="card-body">
                <dl className="kv inset" style={{ gridTemplateColumns: '130px 1fr' }}>
                  <dt>Encryption key</dt>
                  <dd className="mono">{settings.keys.encryption_key_id} · AES-256-GCM</dd>
                  <dt>Pseudonym key</dt>
                  <dd className="mono">{settings.keys.hmac_key_id} · HMAC-SHA256</dd>
                  <dt>Source</dt>
                  <dd>{settings.keys.source === 'env' ? 'Environment variables' : 'Generated demo key file (local, git-ignored)'}</dd>
                </dl>
                <p className="hint" style={{ marginTop: 10 }}>
                  Separate keys for encryption and hashing. Production key management, rotation and escrow need a dedicated design.
                </p>
              </div>
            </Card>

            {/* ───── demo controls ───── */}
            <Card solid>
              <CardHead icon={Bug} iconTone="plain" title="Demo controls" />
              <div className="card-body col" style={{ gap: 14 }}>
                <div className="set-row" style={{ border: 0, padding: 0 }}>
                  <div className="grow">
                    <b>Validation fault injection</b>
                    <small>Offers a checkbox in Transformation Studio that deliberately leaves raw values in staging, so the gate can be shown blocking a publish.</small>
                  </div>
                  <Switch
                    checked={settings.fault_injection_enabled}
                    disabled={saving === 'fault'}
                    label="Enable validation fault injection"
                    onChange={(v) => save('fault', { fault_injection_enabled: v })}
                  />
                </div>
                <hr className="hr" />
                <div className="set-row" style={{ border: 0, padding: 0 }}>
                  <div className="grow">
                    <b>Reset demo</b>
                    <small>Deletes all runs, uploads, staging, exports and the protected database, then re-seeds the synthetic source deterministically.</small>
                  </div>
                  <button className="btn btn-danger-ghost" onClick={() => setResetOpen(true)}>
                    <RotateCcw size={15} /> Reset…
                  </button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {resetOpen && (
        <Modal
          title="Reset the demo?"
          sub="This cannot be undone."
          icon={<Trash2 size={22} style={{ color: 'var(--brand-hi)', marginTop: 3 }} />}
          onClose={() => setResetOpen(false)}
          foot={
            <>
              <button className="btn btn-ghost" onClick={() => setResetOpen(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" disabled={typed !== 'RESET' || saving === 'reset'} onClick={reset}>
                {saving === 'reset' && <LoaderCircle size={15} className="spin" />} Reset demo
              </button>
            </>
          }
        >
          <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.6 }}>
            All runs, findings, policies, approvals, audit events, uploaded files, staging data, exports and published tables are removed. The seeded
            database is regenerated with the same fixed seed, so the demo is reproducible.
          </p>
          <div className="field">
            <label className="label" htmlFor="reset-confirm">
              Type <span className="kbd">RESET</span> to confirm
            </label>
            <input id="reset-confirm" className="input mono" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
          </div>
        </Modal>
      )}
    </>
  );
}
