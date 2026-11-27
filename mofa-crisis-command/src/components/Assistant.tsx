import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Code2, Send, Sparkles } from 'lucide-react';
import { findAnswer, OPENING, QAS, type Answer } from '../data/assistant';
import { sourceById } from '../data/sources';
import { AiTag, SimTag } from './ui';
import { fmtInt } from '../lib/format';

interface Msg { role: 'user' | 'ai'; text?: string; answer?: Answer; shown?: number }

function AnswerBody({ a, shown, onGo }: { a: Answer; shown: number; onGo: (go: NonNullable<Answer['cta']>) => void }) {
  const [sqlOpen, setSqlOpen] = useState(false);
  const words = a.text.split(' ');
  const done = shown >= words.length;
  return (
    <>
      <p>
        {words.slice(0, shown).join(' ')}
        {!done && <span className="caret" />}
      </p>
      {done && (
        <div className="ans-extra">
          {a.bullets && (
            <ul className="ans-bullets">
              {a.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          {a.table && (
            <table className="ans-table">
              <thead>
                <tr>{a.table.head.map((h, i) => <th key={h} className={i === a.table!.head.length - 1 ? 'r' : ''}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {a.table.rows.map((r) => (
                  <tr key={String(r[0])}>
                    {r.map((c, i) => <td key={i} className={i === r.length - 1 ? 'r num' : ''}>{typeof c === 'number' ? fmtInt(c) : c}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {a.ar && <p className="ar ans-ar" lang="ar">{a.ar}</p>}
          {a.sql && (
            <>
              <button className="sql-toggle" onClick={() => setSqlOpen((o) => !o)}>
                <Code2 size={12} /> {sqlOpen ? 'Hide' : 'Show'} generated SQL
              </button>
              {sqlOpen && <pre className="codeblock">{a.sql}</pre>}
            </>
          )}
          <div className="ans-foot">
            <AiTag kind={a.kind} label={a.kind === 'sql' ? 'Data agent' : a.kind === 'agent' ? 'Agent action' : 'Gemini'} />
            {a.cites?.map((c) => (
              <span className="cite" key={c}>{sourceById(c)?.name ?? c}</span>
            ))}
          </div>
          {a.cta && (
            <button className="btn sm primary" onClick={() => onGo(a.cta!)}>
              {a.cta.label} <ArrowRight size={13} />
            </button>
          )}
        </div>
      )}
    </>
  );
}

export function Assistant({ onGo }: { onGo: (go: NonNullable<Answer['cta']>) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: 'user', text: OPENING.q },
    { role: 'ai', answer: OPENING.a, shown: 9999 },
  ]);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [used, setUsed] = useState<string[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearInterval(timer.current), []);
  useEffect(() => {
    const el = scroller.current;
    if (el && msgs.length > 2) el.scrollTop = el.scrollHeight;
  }, [msgs, busy]);

  const ask = (q: string, id?: string) => {
    if (busy || !q.trim()) return;
    const answer = id ? QAS.find((x) => x.id === id)!.a : findAnswer(q);
    if (id) setUsed((u) => [...u, id]);
    setInput('');
    setBusy(true);
    setMsgs((m) => [...m, { role: 'user', text: q }]);
    window.setTimeout(() => {
      setMsgs((m) => [...m, { role: 'ai', answer, shown: 0 }]);
      const total = answer.text.split(' ').length;
      timer.current = window.setInterval(() => {
        setMsgs((m) => {
          const last = m[m.length - 1];
          const next = Math.min(total, (last.shown ?? 0) + 2);
          if (next >= total) {
            window.clearInterval(timer.current);
            setBusy(false);
          }
          return [...m.slice(0, -1), { ...last, shown: next }];
        });
      }, 34);
    }, 650);
  };

  const suggestions = QAS.filter((x) => !used.includes(x.id));

  return (
    <section className="panel violet assistant">
      <header className="ph">
        <h3 className="plain">
          <span className="gem"><Sparkles size={15} strokeWidth={2.2} /></span>
          Gemini Crisis Assistant
        </h3>
        <span className="sp" />
        <SimTag label="Scripted" />
      </header>
      <div className="chat" ref={scroller}>
        {msgs.map((m, i) =>
          m.role === 'user' ? (
            <div className="bubble user" key={i}>{m.text}</div>
          ) : (
            <div className="bubble ai" key={i}>
              <span className="gem sm"><Sparkles size={12} strokeWidth={2.2} /></span>
              <div className="ai-body">
                <AnswerBody a={m.answer!} shown={m.shown ?? 9999} onGo={onGo} />
              </div>
            </div>
          ),
        )}
        {busy && msgs[msgs.length - 1].role === 'user' && (
          <div className="bubble ai">
            <span className="gem sm"><Sparkles size={12} strokeWidth={2.2} /></span>
            <div className="thinking"><i /><i /><i /><span>Querying incident record…</span></div>
          </div>
        )}
      </div>
      <div className="suggest">
        {suggestions.map((s) => (
          <button key={s.id} onClick={() => ask(s.q, s.id)} disabled={busy} title={s.q}>{s.short}</button>
        ))}
      </div>
      <form className="ask" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a follow-up…" aria-label="Ask the assistant" />
        <button type="submit" aria-label="Send" disabled={busy}><Send size={15} /></button>
      </form>
    </section>
  );
}
