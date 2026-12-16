'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUp, Lock, MessageCircle, SquarePen } from 'lucide-react';
import { Empty } from '@/components/ui';
import { Blocks, Prose, Trace } from '@/components/answer-blocks';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { cx, num } from '@/lib/format';
import type { AskAnswer, AskStatus } from '@/lib/types';

/* Ask: one field, and the protected copy behind it. The analyst types a question; the engine picks its
   tools, runs them on the protected tables and answers with numbers, charts and the steps it took. */

interface Turn {
  id: number;
  q: string;
  a: AskAnswer | null;
}

/* the conversation survives a trip to the other side of the product and back */
const kept: { run: string | null; thread: Turn[]; seq: number } = { run: null, thread: [], seq: 0 };

function Field({
  big,
  busy,
  onAsk,
  focusKey,
}: {
  big?: boolean;
  busy: boolean;
  onAsk: (q: string) => void;
  focusKey: number;
}) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, [focusKey]);
  return (
    <form
      className={cx('ask-field', big && 'big')}
      onSubmit={(e) => {
        e.preventDefault();
        const q = text.trim();
        if (!q || busy) return;
        setText('');
        onAsk(q);
      }}
    >
      <input
        ref={input}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={big ? 'Ask about your customers' : 'Ask a follow-up'}
        aria-label="Ask a question"
        maxLength={400}
        autoComplete="off"
      />
      <button type="submit" disabled={!text.trim() || busy} aria-label="Ask">
        <ArrowUp size={big ? 20 : 18} strokeWidth={2.4} />
      </button>
    </form>
  );
}

function Source({ status }: { status: AskStatus }) {
  const c = status.copy;
  return (
    <p className="ask-src">
      <Lock size={12} strokeWidth={2.2} />
      <span>
        Reads the protected copy only
        {c && (
          <>
            {' '}
            · {num(c.tables)} tables · {num(c.rows)} rows · {num(c.protected)} of {num(c.columns)} columns protected
          </>
        )}
      </span>
      <i aria-hidden />
      <span title={status.provider.note}>
        {status.provider.label}
        {status.provider.model ? ` · ${status.provider.model}` : ''}
      </span>
    </p>
  );
}

export default function AskPage() {
  const { backend, run, fail } = useApp();
  const { data: status } = useAsync(() => api.askStatus(), [run?.id, run?.state], backend === 'up');

  const [thread, setThread] = useState<Turn[]>(kept.thread);
  const [busy, setBusy] = useState(false);
  const [focusKey, setFocusKey] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const lastTurn = useRef<HTMLDivElement>(null);

  // a new protected copy is a new conversation
  const stamp = status?.available ? status.run_id : null;
  useEffect(() => {
    if (!status) return;
    if (kept.run !== stamp) {
      kept.run = stamp;
      kept.thread = [];
      setThread([]);
    }
  }, [status, stamp]);
  useEffect(() => {
    kept.thread = thread.filter((t) => t.a);
  }, [thread]);

  const ask = useCallback(
    async (q: string) => {
      if (busy || !status?.available) return;
      const id = ++kept.seq;
      const done = thread.filter((t) => t.a);
      const last = done[done.length - 1]?.a ?? null;
      setThread((t) => [...t, { id, q, a: null }]);
      setBusy(true);
      try {
        const [a] = await Promise.all([
          api.ask({
            question: q,
            context: last?.context ?? null,
            history: done.slice(-6).map((t) => ({ question: t.q, answer: t.a!.answer })),
          }),
          new Promise((r) => setTimeout(r, 480)),
        ]);
        setThread((t) => t.map((m) => (m.id === id ? { ...m, a } : m)));
      } catch (e) {
        setThread((t) => t.filter((m) => m.id !== id));
        fail(e, 'That could not be answered');
      } finally {
        setBusy(false);
        setFocusKey((k) => k + 1);
      }
    },
    [busy, status, thread, fail],
  );

  // the newest question goes to the top of the view, so its answer reads downwards
  useEffect(() => {
    const box = scroller.current;
    const el = lastTurn.current;
    if (box && el) box.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' });
  }, [thread]);

  if (!status) return <div className="ask" aria-busy />;

  if (!status.available) {
    return (
      <section className="card gx-none">
        <Empty
          icon={MessageCircle}
          title="Nothing to ask yet"
          action={
            <Link className="btn btn-primary" href="/workspace">
              Protect the customer database <ArrowRight size={15} />
            </Link>
          }
        >
          {status.reason ?? 'There is no protected copy yet.'} Questions are answered from a protected copy, never from the source.
        </Empty>
      </section>
    );
  }

  if (thread.length === 0) {
    return (
      <div className="ask fresh">
        <div className="ask-hero">
          <div className="orb">
            <div className="orb-art" aria-hidden />
          </div>
          <h1>What would you like to know?</h1>
          <p>Ask in plain words. Every answer is worked out on the protected copy, so nobody&apos;s name, number or ID is ever in it.</p>
          <Field big busy={busy} onAsk={(q) => void ask(q)} focusKey={focusKey} />
          <div className="ask-starters">
            {status.starters.slice(0, 6).map((s) => (
              <button key={s} type="button" onClick={() => void ask(s)}>
                {s}
              </button>
            ))}
          </div>
          <Source status={status} />
        </div>
      </div>
    );
  }

  const last = thread[thread.length - 1];
  return (
    <div className="ask">
      <button
        type="button"
        className="btn btn-ghost btn-sm ask-new"
        onClick={() => {
          setThread([]);
          setFocusKey((k) => k + 1);
        }}
      >
        <SquarePen size={14} /> New chat
      </button>
      <div className="ask-scroll" ref={scroller}>
        <div className="ask-col">
          {thread.map((t, i) => (
            <div key={t.id} className="ask-turn" ref={i === thread.length - 1 ? lastTurn : undefined}>
              <div className="ask-q">{t.q}</div>
              <div className="ask-a">
                <div className={cx('orb', !t.a && 'busy')}>
                  <div className="orb-art" aria-hidden />
                </div>
                {t.a ? (
                  <div className={cx('ask-body', t.a.refused && 'refused')}>
                    <Prose text={t.a.answer} />
                    <Blocks id={t.a.id} blocks={t.a.blocks} onAsk={(q) => void ask(q)} />
                    <Trace a={t.a} />
                    {t === last && t.a.suggestions.length > 0 && (
                      <div className="ask-next">
                        {t.a.suggestions.map((s) => (
                          <button key={s} type="button" onClick={() => void ask(s)}>
                            {s}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="gx-wait" aria-label="Working">
                    <i />
                    <i />
                    <i />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="ask-dock">
        <Field busy={busy} onAsk={(q) => void ask(q)} focusKey={focusKey} />
        <Source status={status} />
      </div>
    </div>
  );
}
