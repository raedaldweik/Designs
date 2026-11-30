'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileText,
  ListChecks,
  Hash,
  LoaderCircle,
  LockKeyhole,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Chip, Drawer, Notice } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { bytes, cx, dateTime, num } from '@/lib/format';
import { METHODS, METHOD_META, infoTypeName } from '@/lib/meta';
import type { DocumentSummary, Method } from '@/lib/types';

const METHOD_ICON: Record<Method, LucideIcon> = { HASH: Hash, MASK: EyeOff, ENCRYPT: LockKeyhole };

export default function DocumentsPage() {
  const { backend, health, fail, toast } = useApp();
  const { data: docs, reload } = useAsync(() => api.documents(), [], backend === 'up');
  const [docId, setDocId] = useState<string | null>(null);
  const [doc, setDoc] = useState<DocumentSummary | null>(null);
  const [page, setPage] = useState(1);
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [ok, setOk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [checksOpen, setChecksOpen] = useState(false);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const lock = useRef<'l' | 'r' | null>(null);
  // both pages scroll together so the same line stays opposite itself
  const sync = (side: 'l' | 'r') => () => {
    if (lock.current && lock.current !== side) return;
    const from = side === 'l' ? left.current : right.current;
    const to = side === 'l' ? right.current : left.current;
    if (!from || !to) return;
    lock.current = side;
    const max = from.scrollHeight - from.clientHeight;
    to.scrollTop = max > 0 ? (from.scrollTop / max) * (to.scrollHeight - to.clientHeight) : 0;
    window.requestAnimationFrame(() => (lock.current = null));
  };

  useEffect(() => {
    if (!docId && docs?.length) setDocId(docs[0].id);
  }, [docs, docId]);
  useEffect(() => {
    setDoc(docs?.find((d) => d.id === docId) ?? null);
    setPage(1);
  }, [docId, docs]);

  const { data: pageInfo } = useAsync(() => api.documentPage(doc!.id, page), [doc?.id, page, doc?.policy_version], !!doc && doc.has_text_layer);

  const act = async (name: string, fn: () => Promise<DocumentSummary>) => {
    setBusy(name);
    try {
      setDoc(await fn());
      void reload();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const upload = async () => {
    if (!file || !ok) return;
    setBusy('upload');
    setError(null);
    try {
      const d = await api.uploadDocument(file);
      setFile(null);
      setOk(false);
      await reload();
      setDocId(d.id);
      toast('ok', 'Document scanned', `${num(d.findings_total)} sensitive values on ${d.pages} page${d.pages === 1 ? '' : 's'}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Upload failed.');
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  };
  const useExample = async () => {
    setBusy('upload');
    setError(null);
    try {
      const res = await fetch(api.sampleDocumentUrl());
      if (!res.ok) throw new Error('The example document is not available.');
      const d = await api.uploadDocument(new File([await res.blob()], 'customer_complaint.pdf', { type: 'application/pdf' }));
      await reload();
      setDocId(d.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setBusy(null);
    }
  };
  const remove = async () => {
    if (!doc) return;
    try {
      await api.deleteDocument(doc.id);
      setDocId(null);
      await reload();
    } catch (e) {
      fail(e);
    }
  };

  const written = doc?.state === 'WRITTEN';
  const editable = !!doc && doc.state === 'SCANNED';
  const preset: Method | 'RECOMMENDED' | 'CUSTOM' = useMemo(() => {
    if (!doc?.rules.length) return 'RECOMMENDED';
    if (doc.rules.every((r) => r.method === r.recommended)) return 'RECOMMENDED';
    for (const m of METHODS) if (doc.rules.every((r) => r.method === m)) return m;
    return 'CUSTOM';
  }, [doc]);
  const v = doc ? `${doc.policy_version}-${doc.state}` : '0';
  const onPage = pageInfo?.findings.length ?? 0;

  return (
    <>
      <div className="ph">
        <div>
          <h1>Documents</h1>
          <p>Sensitive text is removed from the page itself, not covered over.</p>
        </div>
        <div className="actions">
          <a className="btn btn-ghost" href={api.sampleDocumentUrl()} download>
            <Download size={15} /> Download example
          </a>
        </div>
      </div>

      <div className="flow doc-flow">
        {/* original */}
        <section className="card solid pane" aria-label="Original document">
          <header className="pane-head">
            <span className="pane-ico">
              <FileText size={18} strokeWidth={1.7} />
            </span>
            <div className="grow">
              <div className="pane-k">Original · read only</div>
              {docs && docs.length > 0 ? (
                <select className="pane-select" value={doc?.id ?? ''} onChange={(e) => setDocId(e.target.value)} aria-label="Document">
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="pane-title">No document</div>
              )}
            </div>
            {doc && (
              <>
                <button className={cx('icon-btn', reveal && 'on')} onClick={() => setReveal((x) => !x)} title={reveal ? 'Hide sensitive regions' : 'Show sensitive regions (logged)'} aria-pressed={reveal}>
                  {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
                <button className="icon-btn" onClick={remove} title="Remove document" aria-label="Remove document">
                  <Trash2 size={15} />
                </button>
              </>
            )}
          </header>
          <div className="doc-stage" ref={left} onScroll={sync('l')}>
            {doc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={`${doc.id}-${page}-${reveal}`} src={api.documentImageUrl(doc.id, page, 'original', doc.id, reveal)} alt={`Original page ${page}`} />
            ) : (
              <div
                className="doc-drop"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) (setFile(f), setError(null));
                }}
              >
                <Upload size={26} strokeWidth={1.5} style={{ color: 'var(--brand-soft)' }} />
                <b>Add a PDF</b>
                <span>Drop a file here or choose one. Up to 10 MB and 40 pages. Scanned pages are not read yet.</span>
                <span className="row" style={{ gap: 8, marginTop: 6 }}>
                  <button className="btn btn-primary btn-sm" onClick={() => input.current?.click()} disabled={busy === 'upload'}>
                    Choose file
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={useExample} disabled={busy === 'upload'}>
                    {busy === 'upload' && !file ? <LoaderCircle size={13} className="spin" /> : null} Use the example
                  </button>
                </span>
              </div>
            )}
          </div>
          <footer className="pane-foot">
            <span className="upl">
              <input ref={input} type="file" accept=".pdf,application/pdf" className="sr-only" aria-label="Choose a PDF" onChange={(e) => (setFile(e.target.files?.[0] ?? null), setError(null))} />
              {file ? (
                <>
                  <span className="ellipsis" style={{ maxWidth: 150 }}>
                    {file.name}
                  </span>
                  <label className="sf">
                    <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> I am authorised to process this file
                  </label>
                  <button className="btn btn-primary btn-sm" disabled={!ok || busy === 'upload'} onClick={upload}>
                    {busy === 'upload' && <LoaderCircle size={13} className="spin" />} Upload
                  </button>
                </>
              ) : doc ? (
                <button className="btn btn-ghost btn-sm" onClick={() => input.current?.click()}>
                  <Upload size={13} /> Add PDF
                </button>
              ) : (
                <span className="faint">PDF · text layer required</span>
              )}
            </span>
            {doc && (
              <span className="pager">
                <button className="icon-btn" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
                  <ChevronLeft size={15} />
                </button>
                <span className="tnum">
                  {page} / {doc.pages}
                </span>
                <button className="icon-btn" disabled={page >= doc.pages} onClick={() => setPage(page + 1)} aria-label="Next page">
                  <ChevronRight size={15} />
                </button>
              </span>
            )}
          </footer>
        </section>

        {/* agent */}
        <section className="card agent" aria-label="Agent">
          <span className="port read" aria-hidden>
            <i />
            <b>READ</b>
          </span>
          <span className="port write" aria-hidden>
            <i />
            <b>WRITE</b>
          </span>
          <div className={cx('orb', busy === 'approve' && 'busy', written && 'done')}>
            <div className="orb-art" aria-hidden />
            {busy === 'approve' && <i className="orb-ring" aria-hidden />}
          </div>
          <h2>Agent</h2>
          <span className="slm" title={health?.ai.detail}>
            <Cpu size={13} /> {health?.integrations.slm.status === 'active' ? health.ai.model ?? 'Local model' : 'Rules engine'}
          </span>
          <p className="say">
            {!doc
              ? 'Add a PDF to scan it.'
              : !doc.has_text_layer
                ? 'This PDF has no text layer.'
                : doc.state === 'FAILED'
                  ? `Not written. ${doc.error?.message ?? ''}`
                : written
                  ? `${num(doc.findings_total)} values removed · ${doc.output?.checks.filter((c) => c.status === 'pass').length}/${doc.output?.checks.length} checks passed.`
                  : `${num(doc.findings_total)} sensitive values on ${doc.pages} page${doc.pages === 1 ? '' : 's'} · ${onPage} on this page.`}
          </p>

          {doc && doc.rules.length > 0 && (
            <ul className="found" aria-label="Found in this document">
              {doc.rules.map((r) => (
                <li key={r.info_type}>
                  <span className="ellipsis" title={r.needs_review ? `${infoTypeName(r.info_type)}: matched by dictionary or context, check the result` : infoTypeName(r.info_type)}>
                    {infoTypeName(r.info_type)}
                    {r.needs_review && <CircleAlert size={11} className="fl" aria-label="check the result" />}
                  </span>
                  <i className="tnum">{num(r.findings)}</i>
                  <span className="mini" role="radiogroup" aria-label={`Method for ${infoTypeName(r.info_type)}`}>
                    {METHODS.map((m) => (
                      <button key={m} role="radio" aria-checked={r.method === m} className={cx(m, r.method === m && 'on')} disabled={!editable || !!busy} onClick={() => act(r.info_type, () => api.patchDocumentPolicy(doc.id, { changes: [{ info_type: r.info_type, method: m }] }))} title={METHOD_META[m].label}>
                        {METHOD_META[m].label[0]}
                      </button>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {doc && doc.rules.length > 0 && !written && (
            <div className="methods compact" role="radiogroup" aria-label="Protection method for every sensitive value">
              <div className="methods-k">Replace all with</div>
              <div className="method-list">
              <button role="radio" aria-checked={preset === 'RECOMMENDED'} className={cx('method REC', preset === 'RECOMMENDED' && 'on')} disabled={!editable || !!busy} onClick={() => act('all', () => api.patchDocumentPolicy(doc.id, { apply_all: 'RECOMMENDED' }))}>
                <Sparkles size={16} />
                <span>
                  <b>Recommended</b>
                  <small>Policy default per type</small>
                </span>
              </button>
              {METHODS.map((m) => {
                const Icon = METHOD_ICON[m];
                return (
                  <button key={m} role="radio" aria-checked={preset === m} className={cx('method', m, preset === m && 'on')} disabled={!editable || !!busy} onClick={() => act('all', () => api.patchDocumentPolicy(doc.id, { apply_all: m }))} title={METHOD_META[m].blurb}>
                    <Icon size={16} />
                    <span>
                      <b>{METHOD_META[m].label}</b>
                      <small>{m === 'MASK' ? 'Blacked out' : m === 'HASH' ? 'Pseudonym token' : 'Recoverable with the key'}</small>
                    </span>
                  </button>
                );
              })}
              </div>
            </div>
          )}

          <div className="agent-cta">
            {written && doc ? (
              <>
                <div className="wsx-dl">
                  <button className="btn btn-ghost btn-sm" onClick={() => setChecksOpen(true)}>
                    <ListChecks size={13} /> Checks
                  </button>
                  <a className="btn btn-ghost btn-sm" href={api.documentManifestUrl(doc.id)} download title="What was replaced, without the original values">
                    <FileJson size={13} /> Manifest
                  </a>
                </div>
                <a className="btn btn-primary btn-lg btn-block" href={api.documentDownloadUrl(doc.id)} download>
                  <Download size={16} /> Download PDF
                </a>
              </>
            ) : (
              <button className="btn btn-primary btn-lg btn-block" disabled={!editable || !doc?.findings_total || !!busy} onClick={() => doc && act('approve', () => api.approveDocument(doc.id))}>
                {busy === 'approve' && <LoaderCircle size={16} className="spin" />}
                Approve &amp; write <ArrowRight size={17} />
              </button>
            )}
          </div>
        </section>

        {/* protected */}
        <section className={cx('card solid pane dest', written && 'written')} aria-label="Protected document">
          <header className="pane-head">
            <span className="pane-ico">
              <FileText size={18} strokeWidth={1.7} />
            </span>
            <div className="grow">
              <div className="pane-k">Protected · {written ? 'written' : doc ? 'preview' : 'empty'}</div>
              <div className="pane-title ellipsis">{doc ? doc.name.replace(/\.pdf$/i, '') + '.protected.pdf' : 'No output yet'}</div>
            </div>
            {doc && <span className="faint tnum" style={{ fontSize: 12 }}>{bytes(written && doc.output ? doc.output.size_bytes : doc.size_bytes)}</span>}
          </header>
          <div className="doc-stage" ref={right} onScroll={sync('r')}>
            {doc && doc.has_text_layer ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={`${doc.id}-${page}-${v}`} src={api.documentImageUrl(doc.id, page, 'protected', v)} alt={`Protected page ${page}`} />
            ) : (
              <div className="doc-drop">
                <b>{doc ? 'Nothing to write' : 'Nothing written yet'}</b>
                <span>{doc ? 'Scanned pages cannot be read without OCR, so this document was not processed.' : 'The protected version of the page appears here.'}</span>
              </div>
            )}
          </div>
          <footer className="pane-foot">
            {!doc ? (
              <span className="faint">Output is a PDF with the sensitive regions removed.</span>
            ) : written && doc.output ? (
              <button className="link-btn ok" onClick={() => setChecksOpen(true)}>
                <CheckCircle2 size={14} /> {doc.output.checks.filter((c) => c.status === 'pass').length}/{doc.output.checks.length} checks passed
              </button>
            ) : doc.has_text_layer ? (
              <span>Preview · not written</span>
            ) : (
              <span className="faint">Not processed</span>
            )}
            {doc && doc.has_text_layer && (
              <span className="row dest-legend" style={{ padding: 0, gap: 12 }}>
                {METHODS.filter((m) => doc.rules.some((r) => r.method === m)).map((m) => (
                  <span key={m} className="lg">
                    <i className={m} /> {METHOD_META[m].label}
                  </span>
                ))}
              </span>
            )}
          </footer>
        </section>
      </div>

      {error && <Notice tone="bad">{error}</Notice>}
      {doc && !doc.has_text_layer && (
        <Notice tone="warn">
          <b>No text layer.</b> {doc.error?.message ?? 'This looks like a scanned document. OCR is not available yet, so nothing was detected and nothing can be written.'}
        </Notice>
      )}

      {/* review bar */}
      <section className={cx('card hitl', written && 'done', doc?.state === 'FAILED' && doc.has_text_layer && 'bad')} aria-label="Review">
        <span className="hitl-ico">
          <UserCheck size={20} strokeWidth={1.7} />
        </span>
        <div className="hitl-mid">
          {!doc ? (
            <p>No document selected.</p>
          ) : written && doc.output ? (
            <p>
              <b>
                Approved {dateTime(doc.approval?.approved_at)}.
              </b>{' '}
              {num(doc.findings_total)} values removed from {doc.output.pages} page{doc.output.pages === 1 ? '' : 's'}. The output has no text layer, attachments or document properties.
            </p>
          ) : doc.state === 'FAILED' ? (
            <p>
              <b>Not written.</b> {doc.error?.message}
            </p>
          ) : (
            <p>
              <b>{num(doc.findings_total)} sensitive values</b> across {doc.pages} page{doc.pages === 1 ? '' : 's'} will be removed from the page image and replaced as shown on the right.
            </p>
          )}
        </div>
        <div className="hitl-cta">
          {written && doc ? (
            <>
              <button className="btn btn-ghost" onClick={() => setChecksOpen(true)}>
                <ListChecks size={15} /> Checks
              </button>
              <a className="btn btn-ghost" href={api.documentManifestUrl(doc.id)} download title="What was replaced, without the original values">
                <FileJson size={15} /> Manifest
              </a>
              <a className="btn btn-primary btn-lg" href={api.documentDownloadUrl(doc.id)} download>
                <Download size={16} /> Download PDF
              </a>
            </>
          ) : (
            <button className="btn btn-primary btn-lg" disabled={!editable || !doc?.findings_total || !!busy} onClick={() => doc && act('approve', () => api.approveDocument(doc.id))}>
              {busy === 'approve' && <LoaderCircle size={16} className="spin" />}
              Approve &amp; write <ArrowRight size={17} />
            </button>
          )}
        </div>
      </section>

      {checksOpen && doc?.output && (
        <Drawer title="Output checks" sub={`${doc.name.replace(/\.pdf$/i, '')}.protected.pdf · ${bytes(doc.output.size_bytes)}`} icon={<ListChecks size={20} style={{ color: 'var(--success)', marginTop: 3 }} />} onClose={() => setChecksOpen(false)}>
          <ul className="checklist">
            {doc.output.checks.map((c) => (
              <li key={c.id} className={c.status}>
                {c.status === 'pass' ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                <div>
                  <b>{c.label}</b>
                  <span>{c.detail}</span>
                </div>
              </li>
            ))}
          </ul>
          <Notice tone="info">
            Pages are rebuilt as images, so the removed text is not in the file. The detectors can miss values they do not recognise; read the result before sharing it.
          </Notice>
        </Drawer>
      )}
    </>
  );
}
