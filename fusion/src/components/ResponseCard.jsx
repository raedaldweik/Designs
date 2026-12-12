import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useApp } from '../context/AppContext';
import { AX } from '../data/assistant';
import DynamicChart from './DynamicChart';
import ToolTrace from './ToolTrace';
import { DirArrow } from './ui';

const md = {
  p: (p) => <p className="my-1 leading-[1.75]" {...p} />,
  strong: (p) => <strong style={{ color: 'var(--brand)', fontWeight: 700 }} {...p} />,
  em: (p) => <em style={{ color: 'var(--brand-lo)' }} {...p} />,
  h1: (p) => <h1 className="text-[0.94rem] font-bold my-2" style={{ color: 'var(--brand)' }} {...p} />,
  h2: (p) => <h2 className="text-[0.875rem] font-bold my-2" style={{ color: 'var(--brand)' }} {...p} />,
  h3: (p) => <h3 className="text-[0.8125rem] font-semibold my-1.5" style={{ color: 'var(--brand-lo)' }} {...p} />,
  table: (p) => <div className="my-2 overflow-x-auto"><table {...p} /></div>,
  pre: (p) => <pre className="p-2 rounded my-1 text-[0.75rem] overflow-x-auto" dir="ltr" style={{ background: 'rgba(0,0,0,0.04)' }} {...p} />,
  a: (p) => <a className="underline" style={{ color: 'var(--brand)' }} target="_blank" rel="noreferrer" {...p} />,
};

const secs = (ms) => (ms / 1000).toFixed(1);

/** One completed answer: markdown, charts, citations, drafts for the analyst,
 *  the collapsible agent trace, and the usage footer with the full-trace view. */
export default function ResponseCard({ data, onOpenSource, onOpenDetails }) {
  const { t, go } = useApp();
  if (!data) return null;
  const usage = data.usage;
  const citations = [];
  const seen = new Set();
  for (const c of data.citations || []) {
    const k = `${c.doc}|${c.page}`;
    if (!seen.has(k)) { seen.add(k); citations.push(c); }
  }
  return (
    <div className="animate-slide-up space-y-2.5 max-w-[680px]">
      <div className="msg-bot-bubble px-4 py-3">
        <div className="chat-text chat-md" dir="auto">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={md}>
            {data.answer || t(AX.emptyAnswer)}
          </ReactMarkdown>
        </div>
      </div>

      {(data.charts || []).map((spec, i) => <DynamicChart key={i} spec={spec} />)}

      {/* Sources: select one to read what it says */}
      {citations.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {citations.map((c, i) => (
            <button type="button" key={i} onClick={() => onOpenSource?.(c)} title={t(AX.openCite)} className="cite-chip">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0" aria-hidden="true">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" />
              </svg>
              <span>{c.kind ? `${c.kind} · ` : ''}{c.doc}</span>
            </button>
          ))}
        </div>
      )}

      {/* Drafts: queued for the analyst, never decided here */}
      {data.actions?.length > 0 && (
        <div className="space-y-1.5">
          {data.actions.map((a, i) => (
            <div key={i} className="draft-note">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <span className="font-bold">{t(AX.draft)} <span dir="ltr">{a.draft_id}</span></span>
              <span>{a.label ? `${a.label}: ` : ''}{t(AX.draftNote)}</span>
              {a.target?.page && AX.openTarget[a.target.page] && (
                <button type="button" className="go" onClick={() => go(a.target)}>
                  {t(AX.openTarget[a.target.page])} <DirArrow size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <ToolTrace trace={data.trace} />

      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 px-1 text-[0.64rem]" style={{ color: 'var(--text-faint)' }}>
        {onOpenDetails && (data.trace?.length > 0 || usage) && (
          <button type="button" onClick={() => onOpenDetails(data)} title={t(AX.fullTraceTip)} aria-label={t(AX.fullTrace)}
            className="p-1 rounded-md transition-all hover:bg-[rgba(31,75,143,0.10)]" style={{ color: 'var(--text-dim)' }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
          </button>
        )}
        {data.model && <span>{data.model}</span>}
        {usage?.total_tokens != null && (
          <span className="num">
            {t(AX.tokens(usage.total_tokens.toLocaleString('en-US')))} · {t(AX.llmCalls(usage.llm_calls))}
            {usage.wall_ms != null && ` · ${t(AX.wall(secs(usage.wall_ms)))}`}
            {usage.first_token_ms != null && ` · ${t(AX.firstToken(secs(usage.first_token_ms)))}`}
            {usage.thinking_level && ` · ${t(AX.thinking(usage.thinking_level.toLowerCase()))}`}
          </span>
        )}
        {data.trace?.length > 0 && <span className="num">{t(AX.toolSteps(data.trace.length))}</span>}
      </div>
    </div>
  );
}
