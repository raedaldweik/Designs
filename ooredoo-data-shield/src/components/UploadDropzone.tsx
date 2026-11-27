'use client';

import { useRef, useState } from 'react';
import { CloudUpload, FileSpreadsheet, LoaderCircle, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { bytes, cx, num } from '@/lib/format';
import type { SourceSummary } from '@/lib/types';
import { Notice } from './ui';

/**
 * Real upload: the file is parsed and validated by the backend (content
 * sniffing, limits, no formula evaluation). Nothing here is filename-triggered.
 */
export function UploadDropzone({
  compact,
  onUploaded,
}: {
  compact?: boolean;
  onUploaded: (source: SourceSummary, warnings: string[]) => void;
}) {
  const { health, toast } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [attested, setAttested] = useState(false);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const limits = health?.limits ?? { max_upload_mb: 10, max_rows: 100000, max_columns: 200, allowed_extensions: ['.xlsx', '.csv'] };

  const choose = (f: File | null | undefined) => {
    setError(null);
    if (!f) return;
    const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase();
    if (!limits.allowed_extensions.includes(ext)) {
      setFile(null);
      setError(`Unsupported file type "${ext || 'unknown'}". Upload ${limits.allowed_extensions.join(' or ')}.`);
      return;
    }
    if (f.size > limits.max_upload_mb * 1024 * 1024) {
      setFile(null);
      setError(`File is ${bytes(f.size)} — the demo limit is ${limits.max_upload_mb} MB.`);
      return;
    }
    setFile(f);
  };

  const upload = async () => {
    if (!file || !attested) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.upload(file);
      toast('ok', 'File inspected', `${res.source.table_count} sheet(s) · ${num(res.source.row_count)} rows ready to scan`);
      setFile(null);
      setAttested(false);
      onUploaded(res.source, res.warnings);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Upload failed.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <div
        className={cx('dropzone', compact && 'compact', over && 'over')}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          choose(e.dataTransfer.files?.[0]);
        }}
      >
        <input
          ref={input}
          type="file"
          accept={limits.allowed_extensions.join(',')}
          className="sr-only"
          aria-label="Choose a spreadsheet to upload"
          onChange={(e) => choose(e.target.files?.[0])}
        />
        {file ? (
          <>
            <span className="file-chip">
              <FileSpreadsheet size={16} style={{ color: 'var(--success)', flex: 'none' }} />
              <span className="ellipsis">{file.name}</span>
              <span className="faint tnum">{bytes(file.size)}</span>
              <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => setFile(null)} aria-label="Remove file">
                <X size={13} />
              </button>
            </span>
            <label className="check" style={{ textAlign: 'left', fontSize: 12.5, marginTop: 4 }}>
              <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} />
              <span>I confirm this file contains synthetic data only — no real customer information.</span>
            </label>
            <button className="btn btn-primary btn-sm" disabled={!attested || busy} onClick={upload} style={{ marginTop: 4 }}>
              {busy ? <LoaderCircle size={14} className="spin" /> : <CloudUpload size={14} />}
              {busy ? 'Inspecting…' : 'Upload & inspect'}
            </button>
          </>
        ) : (
          <>
            {!compact && <CloudUpload size={26} strokeWidth={1.5} style={{ color: 'var(--brand-soft)' }} />}
            <span>Drag and drop your file here</span>
            <span className="or">or</span>
            <button className="btn btn-ghost btn-sm" onClick={() => input.current?.click()}>
              Browse Files
            </button>
          </>
        )}
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      <p className="hint" style={{ textAlign: compact ? 'center' : 'left', fontSize: 11.5 }}>
        Supported: {limits.allowed_extensions.join(', ')} · max {limits.max_upload_mb} MB · {num(limits.max_rows)} rows. Formulas are never
        evaluated.
      </p>
    </div>
  );
}
