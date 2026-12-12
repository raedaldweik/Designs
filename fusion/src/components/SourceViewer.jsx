import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { AX } from '../data/assistant';
import { DirArrow } from './ui';

/** Modal showing a cited source, with a way to open it where it lives in FUSION. */
export default function SourceViewer({ source, onClose }) {
  const { t, go } = useApp();
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!source) return null;
  const link = source.link;
  return createPortal(
    <div className="modal-scrim" onClick={onClose}>
      <div className="glass-card modal-card max-w-[560px] animate-slide-up" style={{ maxHeight: '75vh' }}
        role="dialog" aria-modal="true" aria-label={source.doc} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="min-w-0">
            <p className="text-sm font-bold truncate" style={{ color: 'var(--text)' }}>{source.doc}</p>
            <p className="text-[0.68rem]" style={{ color: 'var(--text-dim)' }}>
              {t(AX.passage)}{source.kind ? ` · ${source.kind}` : ''} · {source.page}
            </p>
          </div>
          <button type="button" onClick={onClose} className="modal-x" aria-label={t(AX.close)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <p className="text-[0.78rem] leading-[1.8] whitespace-pre-wrap" style={{ color: 'var(--text-md)' }}>
            {source.snippet || t(AX.noText)}
          </p>
        </div>
        {link?.page && AX.openTarget[link.page] && (
          <div className="px-5 py-3 border-t" style={{ borderColor: 'rgba(var(--brand-rgb), 0.10)' }}>
            <button type="button" onClick={() => { onClose(); go(link); }}
              className="inline-flex items-center gap-1.5 text-[0.72rem] font-bold hover:underline" style={{ color: 'var(--brand)' }}>
              {t(AX.openTarget[link.page])} <DirArrow size={13} />
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
