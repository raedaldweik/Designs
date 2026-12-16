'use client';

import Link from 'next/link';
import { Fragment, useEffect, useState } from 'react';
import { ArrowRight, Braces, Check, ChevronDown, Clock3, Info, Lock, ShieldCheck, TriangleAlert, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { cx, num } from '@/lib/format';
import { Chart, fmtValue } from '@/components/charts';
import { Code, CopyButton, GraphCanvas, Method } from '@/components/graph-canvas';
import type { AskAnswer, AskBlock, AskColumn, AskStep, CohortSpec, GraphProp, ReidRequest } from '@/lib/types';

/* The pieces an answer is made of. Every one is drawn from what the engine returned:
   nothing here computes a number of its own. */

/* ───────────────────────────── prose ───────────────────────────── */

function inline(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(/\*\*([^*]+)\*\*|`([^`]+)`/g)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    out.push(m[1] !== undefined ? <strong key={i++}>{m[1]}</strong> : <code key={i++}>{m[2]}</code>);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Prose({ text }: { text: string }) {
  return (
    <div className="ask-prose">
      {text
        .split(/\n{2,}/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i}>{inline(p.trim())}</p>
        ))}
    </div>
  );
}

/* ───────────────────────────── a table ───────────────────────────── */

const NUMERIC = new Set(['int', 'pct', 'qar', 'num1', 'num2', 'num3', 'months']);

function Cell({ row, col }: { row: Record<string, unknown>; col: AskColumn }) {
  const v = row[col.key];
  switch (col.format) {
    case 'token':
      return <code className="tok">{String(v ?? '—')}</code>;
    case 'risk': {
      const r = typeof v === 'number' ? v : 0;
      return (
        <span className="ask-risk">
          <i>
            <b style={{ width: `${Math.round(r * 100)}%` }} />
          </i>
          <span className="tnum">{fmtValue(v, 'risk')}</span>
        </span>
      );
    }
    case 'method':
      return <Method m={v as GraphProp['m']} />;
    case 'code':
      return <code>{String(v ?? '—')}</code>;
    case 'chosen':
      return v ? (
        <span className="ask-chosen">
          <Check size={12} strokeWidth={2.6} /> Chosen
        </span>
      ) : null;
    case 'list': {
      const items = Array.isArray(v) ? (v as unknown[]).map(String) : v ? [String(v)] : [];
      return (
        <span className="ask-list" title={items.join('\n')}>
          {items.slice(0, 2).map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </span>
      );
    }
    default:
      return <>{fmtValue(v, col.format)}</>;
  }
}

function TableBlock({ block }: { block: Extract<AskBlock, { type: 'table' }> }) {
  const [all, setAll] = useState(false);
  const limit = 8;
  const rows = all ? block.rows : block.rows.slice(0, limit);
  return (
    <div className="ask-tbl">
      {block.title && <h4>{block.title}</h4>}
      <div className="ask-tbl-x">
        <table>
          <thead>
            <tr>
              {block.columns.map((c) => (
                <th key={c.key} className={cx(NUMERIC.has(c.format) && 'num')}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {block.columns.map((c, j) => (
                  <td key={c.key} className={cx(NUMERIC.has(c.format) && 'num tnum', j === 0 && 'k', (c.format === 'wrap' || c.format === 'list') && 'wrap')}>
                    <Cell row={r} col={c} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(block.note || block.rows.length > limit) && (
        <div className="ask-tbl-f">
          {block.note && <p>{block.note}</p>}
          {block.rows.length > limit && (
            <button type="button" onClick={() => setAll((a) => !a)}>
              {all ? 'Show fewer' : `Show all ${block.rows.length}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────── code, written for BigQuery ───────────────────────────── */

export function CodeFold({ title, text, open: initial = false }: { title: string; text: string; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <div className={cx('gx-code', open && 'open')}>
      <div className="gx-code-h">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <Braces size={13} />
          {title}
          <ChevronDown size={13} className="chev" />
        </button>
        {open && <CopyButton text={text} />}
      </div>
      {open && <Code text={text} />}
    </div>
  );
}

/* ───────────────────────────── the way back: ask on-prem ───────────────────────────── */

const PURPOSES = ['Retention call campaign', 'Service recovery outreach', 'Billing support follow-up'];

/* a request outlives the screen it was sent from: the analyst comes back to see what was decided */
const SENT = new Map<string, string>();

function cohortLabel(c: CohortSpec): string {
  const parts = [c.top ? `Top ${c.top} by churn risk` : `Churn risk ${Math.round((c.min_risk ?? 0.5) * 100)}% or more`];
  if (c.plan) parts.push(c.plan);
  if (c.region) parts.push(c.region);
  if (c.segment) parts.push(c.segment);
  return parts.join(' · ');
}

export function ReidAction({ id, count, cohort, title, text }: { id: string; count: number; cohort: CohortSpec; title: string; text: string }) {
  const { fail } = useApp();
  const [purpose, setPurpose] = useState('');
  const [busy, setBusy] = useState(false);
  const [req, setReq] = useState<ReidRequest | null>(null);
  const sentId = SENT.get(id);

  // follow the decision while it is open
  useEffect(() => {
    const want = req?.id ?? sentId;
    if (!want || (req && req.status !== 'pending')) return;
    let stop = false;
    const read = () =>
      api
        .reidRequests()
        .then((all) => {
          const mine = all.find((r) => r.id === want);
          if (!stop && mine) setReq(mine);
        })
        .catch(() => undefined);
    void read();
    const t = window.setInterval(read, 4000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [req, sentId]);

  const send = async () => {
    if (busy || purpose.trim().length < 3) return;
    setBusy(true);
    try {
      const c = await api.cohort(cohort);
      if (!c.available || !c.tokens.length) throw new Error(c.reason ?? 'There is nobody in this list.');
      const made = await api.createReid({ tokens: c.tokens, purpose: purpose.trim(), label: cohortLabel(cohort), run_id: c.run_id ?? null });
      SENT.set(id, made.id);
      setReq(made);
      window.dispatchEvent(new Event('ds:reid'));
    } catch (e) {
      fail(e, 'The request could not be sent');
    } finally {
      setBusy(false);
    }
  };

  if (req) {
    const s = req.status;
    return (
      <div className={cx('ask-act', s)}>
        <span className="pane-ico">{s === 'approved' ? <Check size={18} /> : s === 'rejected' ? <X size={18} /> : <Clock3 size={18} />}</span>
        <div className="grow">
          <h4>
            {s === 'approved'
              ? `Approved by ${req.decided_by ?? 'the Privacy Office'}`
              : s === 'rejected'
                ? `Refused by ${req.decided_by ?? 'the Privacy Office'}`
                : 'Waiting for the Privacy Office'}
          </h4>
          <p>
            {s === 'approved'
              ? `The ${num(req.count)} tokens may be turned back into people on-prem, for “${req.purpose}”. Their names stay there: nothing is sent back to this copy.`
              : s === 'rejected'
                ? `${req.decision_note ? `“${req.decision_note}” ` : ''}Nothing was re-identified.`
                : `${num(req.count)} tokens were sent for “${req.purpose}”. Nothing is re-identified until someone on-prem approves it.`}
          </p>
        </div>
        {s === 'pending' && (
          <Link className="btn btn-ghost btn-sm" href="/requests">
            Decide as Privacy Office <ArrowRight size={14} />
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="ask-act">
      <span className="pane-ico">
        <ShieldCheck size={18} />
      </span>
      <div className="grow">
        <h4>{title || `Send ${num(count)} tokens on-prem`}</h4>
        <p>{text}</p>
        <form
          className="ask-act-f"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="What is it for?" aria-label="Purpose of the request" maxLength={160} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || purpose.trim().length < 3}>
            {busy ? 'Sending' : 'Send request'}
          </button>
        </form>
        <div className="ask-act-p">
          {PURPOSES.map((p) => (
            <button key={p} type="button" className={cx(purpose === p && 'on')} onClick={() => setPurpose(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── all the blocks of one answer ───────────────────────────── */

export function Blocks({ id, blocks, onAsk }: { id: string; blocks: AskBlock[]; onAsk?: (q: string) => void }) {
  const onlyCode = blocks.every((b) => b.type === 'code' || b.type === 'note');
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'stats':
            return (
              <div key={i} className="ask-stats" style={{ ['--n' as string]: Math.min(b.items.length, 5) }}>
                {b.items.map((s) => (
                  <div key={s.label}>
                    <span>{s.label}</span>
                    <b className="tnum">{s.value}</b>
                    {s.sub && <em>{s.sub}</em>}
                  </div>
                ))}
              </div>
            );
          case 'chart':
            return <Chart key={i} spec={b} />;
          case 'table':
            return <TableBlock key={i} block={b} />;
          case 'graph':
            return (
              <div key={i} className="ask-graph">
                <header>
                  <h4>{b.caption ?? 'The customer graph'}</h4>
                  <p>
                    <Lock size={12} strokeWidth={2.2} /> Linked by the hashed subscriber key. No name, number or ID is in this graph.
                  </p>
                </header>
                <GraphCanvas graph={b.graph} focus={b.focus} onPick={(n) => onAsk?.(`What is connected to subscriber ${n.label}?`)} />
              </div>
            );
          case 'code':
            return <CodeFold key={i} title={b.title} text={b.text} open={onlyCode} />;
          case 'action':
            return <ReidAction key={i} id={`${id}:${i}`} count={b.count} cohort={b.cohort} title={b.title} text={b.text} />;
          case 'note':
            return (
              <p key={i} className={cx('ask-note', b.tone)}>
                {b.tone === 'warn' ? <TriangleAlert size={14} /> : <Info size={14} />}
                <span>{b.text}</span>
              </p>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

/* ───────────────────────────── how the answer was worked out ───────────────────────────── */

function args(step: AskStep): string {
  const parts = Object.entries(step.args)
    .filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as object).length))
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
  return `${step.tool}(${parts.join(', ')})`;
}

export function Trace({ a }: { a: AskAnswer }) {
  const [open, setOpen] = useState(false);
  if (!a.trace.length) return null;
  const steps = a.trace.length;
  return (
    <div className={cx('ask-trace', open && 'open')}>
      <button type="button" className="ask-trace-h" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <ChevronDown size={14} className="chev" />
        <span>How I got this</span>
        <em>
          {steps} {steps === 1 ? 'step' : 'steps'} on the protected copy · {a.provider.label}
        </em>
      </button>
      {open && (
        <>
          <ol>
            {a.trace.map((s, i) => (
              <li key={i} className={cx(!s.ok && 'bad')}>
                <i>{i + 1}</i>
                <div>
                  <b>{s.title}</b>
                  <code>{args(s)}</code>
                  <p>{s.summary}</p>
                  {s.code && <CodeFold title={s.code.label} text={s.code.text} />}
                </div>
              </li>
            ))}
          </ol>
          <p className="ask-trace-f">
            {a.provider.gate ? <Fragment>{a.provider.gate} </Fragment> : null}
            {a.provider.note}
            {a.provider.fallback ? ` ${a.provider.fallback}` : ''}
          </p>
        </>
      )}
    </div>
  );
}
