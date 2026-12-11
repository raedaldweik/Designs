import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Send, Sparkles, X } from 'lucide-react';
import type { Query, Route } from '../App';
import { FALLBACK, PAUSE_CLOSE, SUGGESTIONS, TURNS, type Cite, type Turn } from '../data/assistant';
import { heroStanding, REGISTER } from '../data/cases';
import { CONTRACTS, PAY_ROWS } from '../data/contracts';
import { indicatorById } from '../data/indicators';
import { tenderRecord } from '../data/tenderRecords';
import { ministryById } from '../data/ministries';
import { HERO_ID, TENDERS, tenderById } from '../data/tenders';
import { useDrawer } from './Drawer';
import { Rich, SimTag } from './ui';
import { iqd } from '../lib/format';
import { L, tr } from '../lib/i18n';
import { useSession } from '../lib/session';

/** a turn in the other language carries that language's script, direction and font */
const OTHER = L('ar', 'en');

type Said = Turn & { key: string };

/** The tender in view, where there is one: the assistant opens on it. */
function inView(route: Route) {
  const t = route.tab === 'tender' && route.id ? tenderById(route.id) : undefined;
  return t ?? null;
}

/** "Why is this tender scored n?", answered from the record: the baseline and each indicator's points. */
function whyTurn(id: string): Said | null {
  const t = tenderById(id);
  const rec = tenderRecord(id);
  if (!t || !rec) return null;
  return {
    key: `why-${id}`,
    q: tr('Why is {id} scored {n}?', { id, n: t.score }),
    a: {
      lead: tr('The baseline for this ministry and method is {b}. {n} indicators add the rest:', { b: rec.base, n: rec.drivers.length }),
      points: rec.drivers.map((d) => `**${indicatorById(d.id).name}, +${d.pts}.** ${d.note}`),
      close: `${rec.stake.label}: ${iqd(rec.stake.amount)}. ${tr('These are indicators for review.')}`,
    },
    cites: [{ label: id, to: { kind: 'tender', id } }],
  };
}

/** A reference, a title or a company name typed into the box: the sample records that carry it, each one a link. */
function find(text: string, key: string): Said | null {
  const s = text.trim().toLowerCase();
  if (s.length < 3) return null;
  const hit = (...f: (string | undefined)[]) => f.some((x) => x && x.toLowerCase().includes(s));
  const found: { line: string; cite: Cite }[] = [];
  for (const t of TENDERS)
    if (hit(t.id, t.title, t.place))
      found.push({ line: `**${t.title}.** ${tr('Tender file')} ${t.id} · ${ministryById(t.ministry).short} · ${iqd(t.value)} · ${tr('score {n}', { n: t.score })}`, cite: { label: t.id, to: { kind: 'tender', id: t.id } } });
  for (const c of REGISTER)
    if (hit(c.id)) found.push({ line: `**${c.title}.** ${tr('Case file')} ${c.id} · ${c.stage} · ${c.owner}`, cite: { label: c.id, to: { kind: 'case', id: c.id } } });
  for (const c of CONTRACTS)
    if (hit(c.id, c.title, c.supplier))
      found.push({ line: `**${c.title}.** ${tr('Contract')} ${c.id} · ${c.supplier}`, cite: { label: `${tr('Contract')} ${c.id}`, to: { kind: 'contract', id: c.id } } });
  for (const r of PAY_ROWS)
    if (hit(r.id, r.supplier, r.title))
      found.push({ line: `**${r.title}.** ${tr('Payment request')} ${r.id} · ${r.supplier} · ${iqd(r.amount)}`, cite: { label: r.id, to: { kind: 'request', id: r.id } } });
  if (!found.length) return null;
  const shown = found.slice(0, 6);
  return {
    key,
    q: text,
    a: {
      lead: found.length === 1 ? tr('One sample record matches:') : found.length > shown.length ? tr('{n} sample records match. The first {m}:', { n: found.length, m: shown.length }) : tr('{n} sample records match:', { n: found.length }),
      points: shown.map((f) => f.line),
      close: tr('Select a reference below to open the record.'),
    },
    cites: shown.map((f) => f.cite),
  };
}

/** A typed question is matched to a prepared answer where one fits, then to the records themselves; otherwise the assistant says what it can answer here. */
function answer(text: string, focus: string | null): Said {
  const s = text.toLowerCase();
  const has = (...w: string[]) => w.some((x) => s.includes(x));
  const key = `typed-${Date.now()}`;
  if (has('pause', 'hold', 'this week', 'تريّث', 'تريث', 'الأسبوع')) return { ...TURNS.pause, q: text, key };
  if (has('why', 'score', '94', 'لماذا', 'درجة')) {
    const own = focus && focus !== HERO_ID ? whyTurn(focus) : null;
    return own ? { ...own, q: text, key } : { ...TURNS.why, q: text, key };
  }
  return find(text, key) ?? { key, q: text, a: FALLBACK, cites: [] };
}

/** The assistant drawer. Answers are scripted in this build; the layout is what a grounded answer would use. */
export function Assistant({
  route, onClose, onOpenFile, onOpenNetwork, onOpenTenders, onOpenCase, onOpenContract, onOpenRequest,
}: {
  route: Route;
  onClose: () => void;
  onOpenFile: (id: string, tab?: string) => void;
  onOpenNetwork: () => void;
  onOpenTenders: (scope: Query) => void;
  onOpenCase: (id: string) => void;
  onOpenContract: (id: string) => void;
  onOpenRequest: (id: string) => void;
}) {
  const focus = inView(route);
  const first: Said = (focus && focus.id !== HERO_ID && whyTurn(focus.id)) || (focus ? { ...TURNS.why, key: 'why' } : { ...TURNS.pause, key: 'pause' });
  const [turns, setTurns] = useState<Said[]>([first]);
  const [text, setText] = useState('');
  const { rulings } = useSession();
  const standing = heroStanding(rulings);
  const end = useRef<HTMLDivElement>(null);
  const box = useDrawer(onClose);
  useEffect(() => {
    if (turns.length > 1) end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns]);

  const follow = (c: Cite) => {
    onClose();
    if (c.to.kind === 'tender') onOpenFile(c.to.id, c.to.tab);
    else if (c.to.kind === 'network') onOpenNetwork();
    else if (c.to.kind === 'case') onOpenCase(c.to.id);
    else if (c.to.kind === 'contract') onOpenContract(c.to.id);
    else if (c.to.kind === 'request') onOpenRequest(c.to.id);
    else onOpenTenders(c.to.scope);
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    setTurns((x) => [...x, answer(q, focus?.id ?? null)]);
    setText('');
  };
  const closeOf = (t: Said) =>
    t.q === TURNS.pause.q || t.a === TURNS.pause.a ? (standing.held ? PAUSE_CLOSE.held : standing.stage ? PAUSE_CLOSE.decided : PAUSE_CLOSE.open) : t.a.close;
  const asked = (id: string) => turns.some((t) => t.a === TURNS[id].a);

  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer" role="dialog" aria-modal="true" aria-label={tr('Assistant')} tabIndex={-1} ref={box}>
        <div className="drawer-head">
          <span className="spark-badge">
            <Sparkles size={15} />
          </span>
          <h2>{tr('Assistant')}</h2>
          <SimTag label={tr('Scripted')} />
          <span className="sp" />
          <button className="bar-btn icon" onClick={onClose} aria-label={tr('Close')}>
            <X size={15} />
          </button>
        </div>
        {focus && (
          <p className="ask-ctx">
            <span>{tr('In view')}</span>
            <b className="mono">{focus.id}</b>
            <em>{focus.title}</em>
          </p>
        )}
        <div className="drawer-body" tabIndex={0} role="log" aria-label={tr('Conversation')}>
          {turns.map((t) => {
            const close = closeOf(t);
            return (
              <div key={t.key} style={{ display: 'contents' }}>
                <div className={`msg-q ${t.other ? OTHER : ''}`} lang={t.other ? OTHER : undefined} dir="auto">
                  {t.q}
                </div>
                <div className="msg-a">
                  <span className="spark-badge sm" style={{ marginTop: 2 }}>
                    <Sparkles size={11} />
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className={t.other ? OTHER : ''} lang={t.other ? OTHER : undefined}>
                      <p>{t.a.lead}</p>
                      {t.a.points && (
                        <ul>
                          {t.a.points.map((p, j) => (
                            <li key={j}>
                              <Rich text={p} />
                            </li>
                          ))}
                        </ul>
                      )}
                      {close && <p className="muted">{close}</p>}
                    </div>
                    {t.cites.length > 0 && (
                      <div className="cites">
                        {t.cites.map((c) => (
                          <button key={c.label} className="cite" onClick={() => follow(c)}>
                            {c.label}
                            <ArrowUpRight size={11} className="flip" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={end} />
        </div>
        <div className="drawer-foot">
          <div className="suggest">
            {SUGGESTIONS.filter((s) => !asked(s.id)).map((s) => (
              <button
                key={s.id}
                className={s.other ? OTHER : ''}
                lang={s.other ? OTHER : undefined}
                onClick={() => setTurns((x) => [...x, { ...TURNS[s.id], key: `${s.id}-${x.length}` }])}
              >
                {s.label}
              </button>
            ))}
          </div>
          <p className="ask-scope">{tr('Answers draw on the tender files, supplier records and cases in this demonstration, and cite them. The assistant cannot issue a hold, a letter or a referral.')}</p>
          <form className="ask-input" onSubmit={send}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('Ask a question, or type a reference or a company')} aria-label={tr('Question')} dir="auto" />
            <button className="send" type="submit" aria-label={tr('Send')} disabled={!text.trim()}>
              <Send size={14} className="flip" />
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
