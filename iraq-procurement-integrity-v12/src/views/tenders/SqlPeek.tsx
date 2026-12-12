import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight, Code2, X } from 'lucide-react';
import { Tech } from '../../components/tech';
import { GCP, PRICE_SQL } from '../../data/imaging';
import { tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';

/**
 * The price check as one query: the BigQuery chip, a line on what it does, and the query itself on request.
 * The same SQL is shown on Ask, Data and Agents.
 */
/** V11: the query buttons are off; the queries show in Gemini's agent reasoning */
export function SqlPeek(_p: { text: string; place?: 'up' | 'down' }) {
  return null;
}

export function SqlPeekFull({ text, place = 'up' }: { text: string; place?: 'up' | 'down' }) {
  const { go } = useNav();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="tn9-sql" ref={box}>
      <Tech name="BigQuery" state="prepared" />
      <span className="tn9-sql-text">{text}</span>
      <button className="tn9-sql-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <Code2 size={14} />
        {tr('The query')}
      </button>
      {open && (
        <div className={`panel tn9-sql-pop ${place}`} id={id} role="dialog" aria-label={tr('The price query')}>
          <header>
            <b>{tr('The price query')}</b>
            <span className="mono">
              {GCP.project} · {GCP.region}
            </span>
            <span className="sp" />
            <button className="bar-btn icon" onClick={() => setOpen(false)} aria-label={tr('Close')}>
              <X size={15} />
            </button>
          </header>
          <pre dir="ltr" tabIndex={0}>
            <code>{PRICE_SQL}</code>
          </pre>
          <footer>
            <span>{tr('Prepared in advance from the synthetic data. The same query is shown on Ask, Data and Agents.')}</span>
            <button className="btn sm" onClick={() => go('data')}>
              {tr('Open in Data')}
              <ArrowUpRight size={13} className="flip" />
            </button>
          </footer>
        </div>
      )}
    </div>
  );
}
