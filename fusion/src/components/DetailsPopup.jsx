import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { AX } from '../data/assistant';
import { AgentChip } from './ui';

const secs = (ms) => (ms / 1000).toFixed(1);

/** Full traceability popup: the question, every tool call with what went in and
 *  what came out, the sources and the token usage. Nothing is a black box. */
export default function DetailsPopup({ data, query, onClose, onOpenSource }) {
  const { t } = useApp();
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!data) return null;
  const usage = data.usage || {};
  const trace = data.trace || [];
  return createPortal(
    <div className="modal-scrim" onClick={onClose}>
      <div className="glass-card modal-card max-w-[760px] animate-slide-up" role="dialog" aria-modal="true" aria-label={t(AX.fullTrace)}
        onClick={(e) => e.stopPropagation()}>

        <div className="modal-head">
          <div className="flex items-center gap-2">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            <span className="text-sm font-bold" style={{ color: 'var(--text)' }}>{t(AX.fullTrace)}</span>
          </div>
          <button type="button" onClick={onClose} className="modal-x" aria-label={t(AX.close)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <div className="rounded-xl px-4 py-3" style={{ background: 'rgba(var(--brand-rgb), 0.05)', border: '1px solid rgba(var(--brand-rgb), 0.14)' }}>
            <p className="modal-label mb-1">{t(AX.question)}</p>
            <p className="text-[0.78rem] leading-relaxed" dir="auto" style={{ color: 'var(--text)' }}>{query || t(AX.unknown)}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {data.model && <span className="badge badge-blue">{data.model}</span>}
            {usage.total_tokens != null && (
              <>
                <span className="badge badge-blue num">{t(AX.tokens(usage.total_tokens.toLocaleString('en-US')))}</span>
                <span className="badge badge-blue num">{t(AX.promptCompletion(usage.prompt_tokens?.toLocaleString('en-US'), usage.completion_tokens?.toLocaleString('en-US')))}</span>
                <span className="badge badge-blue num">{t(AX.llmCalls(usage.llm_calls))}</span>
                {usage.wall_ms != null && (
                  <span className="badge badge-blue num">
                    {t(AX.wallLong(secs(usage.wall_ms), usage.first_token_ms != null ? t(AX.wall(secs(usage.first_token_ms))) : 'n/a'))}
                  </span>
                )}
                {usage.thinking_level && <span className="badge badge-blue">{t(AX.thinking(usage.thinking_level.toLowerCase()))}</span>}
              </>
            )}
            <span className="badge badge-blue num">{t(AX.toolSteps(trace.length))}</span>
          </div>

          <div>
            <p className="modal-label mb-2">{t(AX.toolCalls)}</p>
            <div className="space-y-2">
              {trace.map((s, i) => (
                <div key={i} className="rounded-lg px-3 py-2.5" style={{ border: '1px solid rgba(var(--brand-rgb), 0.10)' }}>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="w-5 h-5 rounded-full flex items-center justify-center text-[0.64rem] font-bold shrink-0 num"
                      style={{ background: 'rgba(var(--brand-rgb), 0.12)', color: 'var(--brand)' }}>{i + 1}</span>
                    <AgentChip agent={s.agent} />
                    <span className="text-[0.75rem] font-bold font-mono" dir="ltr" style={{ color: 'var(--brand-lo)' }}>{s.tool}</span>
                    {s.duration_ms != null && <span className="text-[0.64rem] num" dir="ltr" style={{ color: 'var(--text-faint)' }}>{s.duration_ms} ms</span>}
                  </div>
                  {s.args_summary && <pre className="trace-io mb-1" dir="auto">{t(AX.traceIn)}: {s.args_summary}</pre>}
                  {s.result_summary && <pre className="trace-io" dir="auto">{t(AX.traceOut)}: {s.result_summary}</pre>}
                </div>
              ))}
              {trace.length === 0 && <p className="text-[0.72rem]" style={{ color: 'var(--text-dim)' }}>{t(AX.noCalls)}</p>}
            </div>
          </div>

          {data.citations?.length > 0 && (
            <div>
              <p className="modal-label mb-2">{t(AX.passages)}</p>
              <div className="space-y-2">
                {data.citations.map((c, i) => (
                  <div key={i} className="rounded-lg px-3 py-2.5" style={{ border: '1px solid rgba(var(--brand-rgb), 0.10)' }}>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-[0.72rem] font-bold truncate" style={{ color: 'var(--brand-lo)' }}>{c.doc}</span>
                      {c.kind && <span className="badge badge-blue shrink-0">{c.kind}</span>}
                      {onOpenSource && (
                        <button type="button" onClick={() => onOpenSource(c)} className="text-[0.68rem] font-semibold hover:underline ms-auto shrink-0"
                          style={{ color: 'var(--brand)' }}>{t(AX.open)}</button>
                      )}
                    </div>
                    <p className="text-[0.68rem] mb-1" style={{ color: 'var(--text-dim)' }}>{c.page}</p>
                    <p className="text-[0.72rem] leading-[1.7] max-h-[110px] overflow-y-auto" style={{ color: 'var(--text-md)' }}>{c.snippet}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
