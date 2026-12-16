'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Cpu, KeyRound, LoaderCircle, RefreshCw, RotateCcw, Trash2, UsersRound, Wrench } from 'lucide-react';
import { Card, CardHead, Chip, Modal, SkeletonRows, Switch } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, dateTime, num } from '@/lib/format';
import type { DecryptResult, IdentityInfo, KeyRing, Settings } from '@/lib/types';

/* ───────────────────────────── keys ───────────────────────────── */

function Keys() {
  const { backend, user, toast, fail } = useApp();
  const { data: ring, setData } = useAsync<KeyRing>(() => api.keys(), [user], backend === 'up');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<'rotate' | 'open' | null>(null);
  const [token, setToken] = useState('');
  const [opened, setOpened] = useState<DecryptResult | null>(null);
  const privacy = user === 'privacy';

  const rotate = async () => {
    setBusy('rotate');
    try {
      const next = await api.rotateKeys();
      setData(next);
      setConfirm(false);
      toast('ok', 'Keys rotated', `New copies are written with ${next.active.encryption_key_id}. Earlier copies keep their key.`);
    } catch (e) {
      fail(e, 'The keys could not be rotated');
    } finally {
      setBusy(null);
    }
  };
  const open = async () => {
    if (!token.trim() || busy) return;
    setBusy('open');
    setOpened(null);
    try {
      setOpened(await api.decrypt(token.trim()));
    } catch (e) {
      fail(e, 'That value could not be opened');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card solid>
      <CardHead
        icon={KeyRound}
        iconTone="plain"
        title="Keys"
        right={ring ? <Chip tone="ok">{ring.active.encryption_key_id} in use</Chip> : undefined}
      />
      <div className="card-body">
        {!ring ? (
          <SkeletonRows rows={4} />
        ) : (
          <>
            <div className="set-row">
              <div className="grow">
                <b>Held on-prem</b>
                <small>
                  {ring.source === 'env' ? 'Supplied by the environment.' : 'A key file generated on this machine.'} Keys never leave it and are never written into a copy,
                  a log or a prompt. A copy records only the key&apos;s name.
                </small>
              </div>
            </div>
            <div className="set-row keys">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Version</th>
                    <th>Encryption</th>
                    <th>Hashing</th>
                    <th>Since</th>
                    <th className="num">Copies</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {ring.versions.map((v) => (
                    <tr key={v.version}>
                      <td>
                        <b>v{v.version}</b>
                      </td>
                      <td className="mono">{v.encryption_key_id}</td>
                      <td className="mono">{v.hmac_key_id}</td>
                      <td>{v.created_at ? dateTime(v.created_at) : '—'}</td>
                      <td className="num">{num(v.runs)}</td>
                      <td>
                        <Chip tone={v.status === 'active' ? 'ok' : 'muted'}>{v.status === 'active' ? 'In use' : 'Kept to read'}</Chip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="set-row">
              <div className="grow">
                <b>Rotate</b>
                <small>
                  {ring.can_rotate
                    ? 'New copies use a new key. Copies already written keep the key they were written with, and that key is kept to read them.'
                    : 'These keys come from the environment, so they are rotated there.'}
                </small>
              </div>
              <button className="btn btn-ghost" disabled={!ring.can_rotate || !privacy} onClick={() => setConfirm(true)} title={privacy ? undefined : 'Only the Privacy Office rotates keys'}>
                <RefreshCw size={15} /> Rotate…
              </button>
            </div>
            <div className="set-row">
              <div className="grow">
                <b>Cloud KMS</b>
                <small>{ring.kms.detail}</small>
              </div>
              <Chip tone="muted">{ring.kms.status === 'active' ? 'Connected' : 'Not configured'}</Chip>
            </div>
            <div className="set-row col">
              <div className="grow">
                <b>Open an encrypted value</b>
                <small>Encryption is the one method that can be undone, and only here. Paste a value from a protected copy. Each use is written to the log.</small>
              </div>
              <form
                className="set-open"
                onSubmit={(e) => {
                  e.preventDefault();
                  void open();
                }}
              >
                <input className="input mono" value={token} onChange={(e) => setToken(e.target.value)} placeholder="enc:v1:k1:…" aria-label="Encrypted value" disabled={!privacy} />
                <button className="btn btn-ghost" type="submit" disabled={!privacy || !token.trim() || busy === 'open'}>
                  Open
                </button>
              </form>
              {!privacy && <small>Only the Privacy Office opens encrypted values.</small>}
              {opened && (
                <p className="set-opened">
                  <b>{opened.plaintext}</b>
                  <span>
                    opened with <span className="mono">{opened.key_id}</span>
                  </span>
                </p>
              )}
            </div>
          </>
        )}
      </div>

      {confirm && ring && (
        <Modal
          title="Rotate the keys?"
          sub="A new encryption key and a new hashing key are made now."
          icon={
            <span className="pane-ico">
              <KeyRound size={18} />
            </span>
          }
          onClose={() => setConfirm(false)}
          foot={
            <>
              <button className="btn btn-ghost" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" disabled={busy === 'rotate'} onClick={() => void rotate()}>
                {busy === 'rotate' && <LoaderCircle size={15} className="spin" />} Rotate
              </button>
            </>
          }
        >
          <ul className="set-list">
            <li>Copies written from now on use the new keys.</li>
            <li>Copies already written are not changed. Their keys are kept, so encrypted values in them can still be opened and re-identification still works.</li>
            <li>The same subscriber gets a different token under the new hashing key, so a copy written before the rotation does not join to one written after it.</li>
          </ul>
        </Modal>
      )}
    </Card>
  );
}

/* ───────────────────────────── who is working ───────────────────────────── */

function People({ settings, saving, save }: { settings: Settings; saving: string | null; save: (key: string, body: Parameters<typeof api.patchSettings>[0]) => void }) {
  const { backend, onPrem, setOnPrem, user } = useApp();
  const { data: who } = useAsync<IdentityInfo>(() => api.identity(), [user], backend === 'up');
  const roles = who?.identities.filter((i) => i.side === 'on_prem') ?? [];
  const analyst = who?.identities.find((i) => i.id === 'analyst');
  return (
    <Card solid>
      <CardHead icon={UsersRound} iconTone="plain" title="Who is working" />
      <div className="card-body">
        <div className="set-row">
          <div className="grow">
            <b>On-prem, working as</b>
            <small>{roles.find((r) => r.id === onPrem)?.can ?? 'Choose who is using the Protect side.'}</small>
          </div>
          <div className="ins-tabs" role="tablist" aria-label="Working as">
            {(roles.length ? roles : [{ id: 'privacy' as const, name: 'Privacy Office' }, { id: 'engineer' as const, name: 'Data Engineering' }]).map((r) => (
              <button key={r.id} type="button" role="tab" aria-selected={onPrem === r.id} className={cx(onPrem === r.id && 'on')} onClick={() => setOnPrem(r.id as 'privacy' | 'engineer')}>
                {r.name}
              </button>
            ))}
          </div>
        </div>
        <div className="set-row">
          <div className="grow">
            <b>Analyst</b>
            <small>{analyst?.can ?? 'Works on the protected copy only.'}</small>
          </div>
        </div>
        <div className="set-row">
          <div className="grow">
            <b>Two people for every write</b>
            <small>When on, the person who prepared a plan cannot approve it: Data Engineering prepares, the Privacy Office approves.</small>
          </div>
          <Switch checked={settings.four_eyes} disabled={saving === 'four'} label="Require a second person to approve" onChange={(v) => save('four', { four_eyes: v })} />
        </div>
        <div className="set-row">
          <div className="grow">
            <small>{who?.note ?? 'These are roles, not sign-in.'}</small>
          </div>
        </div>
      </div>
    </Card>
  );
}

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
          <p>Roles, keys, the local model and maintenance. Detection rules and defaults live under Policy.</p>
        </div>
      </div>

      {!settings ? (
        <Card className="card-pad">
          <SkeletonRows rows={8} />
        </Card>
      ) : (
        <div className="set-cols">
          <div>
            <People settings={settings} saving={saving} save={(k, body) => void save(k, body)} />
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
          </div>
          <div>
            <Keys />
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
          </div>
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
