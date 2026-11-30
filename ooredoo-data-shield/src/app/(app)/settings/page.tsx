'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Cpu, LoaderCircle, RotateCcw, Trash2, Wrench } from 'lucide-react';
import { Card, CardHead, Chip, Modal, SkeletonRows, Switch } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { num } from '@/lib/format';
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
      toast('ok', 'Workspace reset', `${num(r.seeded.rows)} source rows restored`);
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
          <p>Local model and maintenance. Detection rules and defaults live under Policy.</p>
        </div>
      </div>

      {!settings ? (
        <Card className="card-pad">
          <SkeletonRows rows={8} />
        </Card>
      ) : (
        <div className="two">
          <>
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
                    <b>Connection</b>
                    <small>
                      Any OpenAI-compatible endpoint inside the network (vLLM, Ollama, llama.cpp), set with <span className="kbd">DATASHIELD_SLM_URL</span> and{' '}
                      <span className="kbd">DATASHIELD_SLM_MODEL</span>. The model only suggests infoTypes for columns the rules could not classify; it cannot approve or
                      write.
                    </small>
                  </div>
                </div>
              </div>
            </Card>

            <Card solid>
              <CardHead icon={Wrench} iconTone="plain" title="Maintenance" />
              <div className="card-body">
                <div className="set-row">
                  <div className="grow">
                    <b>Validation self-test</b>
                    <small>The next write leaves three raw values in staging on purpose, to confirm validation blocks it.</small>
                  </div>
                  <Switch checked={settings.fault_injection_enabled} disabled={saving === 'fault'} label="Inject a validation fault on the next write" onChange={(v) => save('fault', { fault_injection_enabled: v })} />
                </div>
                <div className="set-row">
                  <div className="grow">
                    <b>Reset workspace</b>
                    <small>Deletes every run, imported dataset, document and written table.</small>
                  </div>
                  <button className="btn btn-danger-ghost" onClick={() => setResetOpen(true)}>
                    <RotateCcw size={15} /> Reset…
                  </button>
                </div>
              </div>
            </Card>
          </>
        </div>
      )}

      {resetOpen && (
        <Modal
          title="Reset the workspace?"
          sub="This cannot be undone."
          icon={<Trash2 size={22} style={{ color: 'var(--brand-hi)', marginTop: 3 }} />}
          onClose={() => setResetOpen(false)}
          foot={
            <>
              <button className="btn btn-ghost" onClick={() => setResetOpen(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" disabled={typed !== 'RESET' || saving === 'reset'} onClick={reset}>
                {saving === 'reset' && <LoaderCircle size={15} className="spin" />} Reset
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
