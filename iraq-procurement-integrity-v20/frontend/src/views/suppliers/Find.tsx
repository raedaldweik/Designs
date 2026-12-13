import { ArrowLeft, ArrowUpRight, Network, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MINISTRIES } from '../../data/ministries';
import { BOOT, get, online } from '../../lib/api';
import { arCount, fmtInt, iqd } from '../../lib/format';
import { L } from '../../lib/i18n';

type Hit = { id: string; name: string; city: string; sector: string; registered: string; bids: number; wins: number; group: string | null };
type Share = { what: string; detail: string; withId: string; with: string };
type Bid = { tender: string; title: string; stage: string; score: number; amount: number; rank: number; status: string };
type Company = Omit<Hit, 'bids' | 'wins'> & { shares: Share[]; bids: Bid[]; won: number };

const sector = (id: string) => MINISTRIES.find((m) => m.id === id)?.short ?? '';
const year = (d: string) => d.slice(0, 4);
const RESULT: Record<string, string> = { won: L('Won', 'فازت'), recommended: L('Recommended', 'موصى بها') };

/**
 * Any company in the register, by name: what it shares with other companies and every tender it bid on. The four
 * groups on the page are the ones worth a picture; this is the whole register behind them.
 */
export function FindCompany({ rings, onRing, onOpenTender }: { rings: readonly string[]; onRing: (id: string) => void; onOpenTender: (tid: string) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [one, setOne] = useState<Company | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) {
      setHits(null);
      return;
    }
    const stop = new AbortController();
    const timer = window.setTimeout(() => {
      get<{ rows: Hit[] }>('/suppliers/search', { q: text, limit: 8 }, stop.signal).then(
        (r) => setHits(r.rows),
        () => {},
      );
    }, 160);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  if (!online()) return null;
  const total = fmtInt(BOOT?.suppliers.companies ?? 63000);
  const show = (id: string) => get<Company>(`/suppliers/${id}`).then(setOne, () => {});
  const close = () => {
    setOpen(false);
    setOne(null);
  };

  return (
    <div
      className="fc20"
      ref={box}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation();
        if (one) setOne(null);
        else close();
        field.current?.focus();
      }}
    >
      <label className="fb14-search">
        <Search size={14} aria-hidden="true" />
        <input
          ref={field}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOne(null);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={L(`Search ${total} companies`, `ابحث في ${total} شركة`)}
          aria-label={L('Search the company register', 'البحث في سجل الشركات')}
        />
        {q && (
          <button
            className="fc20-x"
            aria-label={L('Clear', 'مسح')}
            onClick={() => {
              setQ('');
              close();
              field.current?.focus();
            }}
          >
            <X size={13} />
          </button>
        )}
      </label>

      {open && !one && hits !== null && (
        <div className="fc20-pop" role="group" aria-label={L('Companies found', 'الشركات المطابقة')}>
          {hits.length === 0 && <p className="fc20-none">{L('No company in the register matches.', 'لا توجد شركة مطابقة في السجل.')}</p>}
          {hits.map((h) => (
            <button key={h.id} className="fc20-hit" onClick={() => show(h.id)}>
              <span className="t">
                <b>{h.name}</b>
                <small>
                  {h.city} · {sector(h.sector)} · {L(`registered ${year(h.registered)}`, `مسجّلة ${year(h.registered)}`)}
                </small>
              </span>
              <span className="n num">
                {L(`${h.bids} ${h.bids === 1 ? 'bid' : 'bids'} · ${h.wins} won`, `${arCount(h.bids, 'عطاء واحد', 'عطاءان', 'عطاءات', 'عطاءً')} · ${h.wins ? `فازت بـ${h.wins}` : 'لم تفز'}`)}
                {h.group && <i>{L('in a linked group', 'ضمن مجموعة مترابطة')}</i>}
              </span>
            </button>
          ))}
        </div>
      )}

      {open && one && (
        <div className="fc20-pop is-one" role="dialog" aria-label={one.name}>
          <header>
            <button className="fc20-back" onClick={() => setOne(null)} aria-label={L('Back to the results', 'العودة إلى النتائج')}>
              <ArrowLeft size={14} className="flip13" />
            </button>
            <span className="t">
              <b>{one.name}</b>
              <small>
                <bdi>{one.id}</bdi> · {one.city} · {sector(one.sector)} · {L(`registered ${year(one.registered)}`, `مسجّلة ${year(one.registered)}`)}
              </small>
            </span>
          </header>
          <div className="fc20-body" tabIndex={0}>
            <p className="fc20-h">{L('Shares with other companies', 'ما تشترك فيه مع شركات أخرى')}</p>
            {one.shares.length === 0 ? (
              <p className="fc20-none">{L('Nothing shared with another company in the records.', 'لا شيء مشترك مع شركة أخرى في السجلات.')}</p>
            ) : (
              <ul className="fc20-sh">
                {one.shares.map((s, i) => (
                  <li key={i}>
                    <span>
                      {s.what} · <bdi>{s.detail}</bdi>
                    </span>
                    <button onClick={() => show(s.withId)}>{s.with}</button>
                  </li>
                ))}
              </ul>
            )}
            <p className="fc20-h">
              {L('Tenders it bid on', 'المناقصات التي تقدّمت لها')}
              <span className="num">{one.won > 0 ? L(`won ${iqd(one.won)}`, `فازت بـ${iqd(one.won)}`) : L('none won', 'لم تفز بأي منها')}</span>
            </p>
            {one.bids.length === 0 ? (
              <p className="fc20-none">{L('No bids on record.', 'لا عطاءات في السجل.')}</p>
            ) : (
              <ul className="fc20-bids">
                {one.bids.map((b) => (
                  <li key={b.tender}>
                    <button
                      onClick={() => {
                        close();
                        onOpenTender(b.tender);
                      }}
                    >
                      <span className="t">
                        <b>{b.title}</b>
                        <small>
                          <bdi>{b.tender}</bdi>
                          {b.score >= 50 && <> · {L(`risk ${b.score}`, `خطورة ${b.score}`)}</>}
                        </small>
                      </span>
                      <span className="n num">
                        {iqd(b.amount)}
                        <i className={b.status === 'won' || b.status === 'recommended' ? 'is-on' : ''}>{RESULT[b.status] ?? L('Bid', 'تقدّمت')}</i>
                      </span>
                      <ArrowUpRight size={13} aria-hidden="true" className="flip13" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {one.group && rings.includes(one.group) && (
            <footer>
              <button
                className="fc20-ring"
                onClick={() => {
                  const g = one.group!;
                  close();
                  onRing(g);
                }}
              >
                <Network size={14} aria-hidden="true" />
                {L('Show its linked group', 'اعرض مجموعتها المترابطة')}
              </button>
              <span>{L('A connection is a reason to look, not proof of wrongdoing.', 'الصلة سبب للنظر وليست إثباتاً لمخالفة.')}</span>
            </footer>
          )}
        </div>
      )}
    </div>
  );
}
