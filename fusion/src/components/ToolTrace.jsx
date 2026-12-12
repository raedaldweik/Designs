import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { AX } from '../data/assistant';
import { AgentChip } from './ui';

/** Collapsible per-answer trace of every agent hop and tool call. */
export default function ToolTrace({ trace }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  if (!trace || trace.length === 0) return null;
  const agents = [...new Set(trace.map((s) => s.agent))];

  return (
    <div className="trace-panel mt-2">
      <button type="button" className="trace-header" onClick={() => setOpen(!open)} aria-expanded={open}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" />
        </svg>
        <span>{t(AX.trace(trace.length, agents.length))}</span>
        <span className="flex-1" />
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {open && (
        <div className="animate-slide-up">
          {trace.map((s, i) => (
            <div key={i} className="trace-step">
              <div className="trace-num num">{i + 1}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                  <AgentChip agent={s.agent} />
                  <span className="trace-step-tool">{s.tool}</span>
                  {s.duration_ms != null && (
                    <span className="text-[0.62rem] num" dir="ltr" style={{ color: 'var(--text-faint)' }}>{s.duration_ms} ms</span>
                  )}
                </div>
                {s.args_summary && (
                  <div className="text-[0.68rem] break-words" dir="auto" style={{ color: 'var(--text-dim)' }}>→ {s.args_summary}</div>
                )}
                {s.result_summary && (
                  <div className="text-[0.68rem] break-words" dir="auto" style={{ color: 'var(--text-md)' }}>✓ {s.result_summary}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
