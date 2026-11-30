'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Cpu, LoaderCircle, RotateCcw, ScanSearch, Trash2, Wrench } from 'lucide-react';
import { Card, CardHead, Chip, Modal, SkeletonRows, Switch } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, num } from '@/lib/format';
import { infoTypeLabel } from '@/lib/meta';
import type { Settings } from '@/lib/types';

export default function SettingsPage() {
  const router = useRouter();
  const { health, backend, refreshHealth, selectRun, toast, fail } = useApp();
  const { data: settings, setData } = useAsync<Settings>(() => api.settings(), [], backend === 'up');
  const [saving, setSaving] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [typed, setTyped] = useState('');

  const save = async (key: string, body: Parameters<typeof api.patchSettings>[0]) => {
    setSaving(key);
    try {
      setData(await api.patchSettings(body));
      await refreshHealth();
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
      toast('ok', 'Demo reset', `${num(r.seeded.rows)} synthetic rows re-seeded`);
      router.push('/workspace');
    } catch (e) {
      fail(e);
    } finally {
      setSaving(null);
    }
  };

  const slmOn = health?.integrations.slm.status === 'active';

  return (
    <>
      <div className="ph">
        <div>
          <h1>Settings</h1>
          <p>The local model, what the agent looks for, and demo controls. Keys and credentials are never shown here.</p>
        </div>
      </div>

      {!settings ? (
        <Card className="card-pad">
          <SkeletonRows rows={8} />
        </Card>
      ) : (
        <div className="two">
          <Card solid>
            <CardHead icon={ScanSearch} title="What the agent looks for" sub="Deterministic detectors. Custom types are demo definitions and recognise formats only." right={<Chip>{settings.detectors.filter((d) => d.enabled).length} on</Chip>} />
            <div className="card-body">
              <div className="det-list">
                {settings.detectors.map((d) => (
                  <div key={d.id} className={cx('det', !d.enabled && 'off')}>
                    <div>
                      <b>{d.label}</b>
                      <small>{d.description}</small>
                    </div>
                    <span className="mono faint" style={{ fontSize: 10.5 }}>
                      {infoTypeLabel(d.info_type)}
                    </span>
                    <Switch checked={d.enabled} disabled={saving === d.id} label={`Enable ${d.label}`} onChange={(v) => save(d.id, { detectors: [{ id: d.id, enabled: v }] })} />
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <div className="col" style={{ gap: 'var(--gap)' }}>
            <Card solid>
              <CardHead icon={Cpu} iconTone="plain" title="Local model (SLM)" right={<Chip tone={slmOn ? 'ok' : 'muted'}>{slmOn ? 'Connected' : 'Off'}</Chip>} />
              <div className="card-body">
                <div className="set-row">
                  <div className="grow">
                    <b>{slmOn ? settings.slm.model ?? 'Local model' : 'Rules only'}</b>
                    <small>{health?.ai.detail}</small>
                  </div>
                </div>
                <div className="set-row">
                  <div className="grow">
                    <b>How to connect one</b>
                    <small>
                      Run any OpenAI-compatible server on this machine (Ollama, vLLM, llama.cpp) and start the engine with{' '}
                      <span className="kbd">DATASHIELD_SLM_URL</span> and <span className="kbd">DATASHIELD_SLM_MODEL</span>. The model only suggests infoTypes for
                      columns the detectors could not classify; it can never approve or write.
                    </small>
                  </div>
                </div>
              </div>
            </Card>

            <Card solid>
              <CardHead icon={Wrench} iconTone="plain" title="Demo controls" />
              <div className="card-body">
                <div className="set-row">
                  <div className="grow">
                    <b>Show a failed check</b>
                    <small>The next write deliberately leaves three raw values in staging, so you can show the agent&apos;s checks stopping it.</small>
                  </div>
                  <Switch checked={settings.fault_injection_enabled} disabled={saving === 'fault'} label="Inject a validation fault on the next write" onChange={(v) => save('fault', { fault_injection_enabled: v })} />
                </div>
                <div className="set-row">
                  <div className="grow">
                    <b>Reset demo</b>
                    <small>Deletes every run, uploaded dataset and written table, then re-seeds the synthetic source.</small>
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
