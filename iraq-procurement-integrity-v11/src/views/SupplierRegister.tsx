import { useEffect, useMemo, useRef } from 'react';
import { CircleCheck, Clock3, Search, TriangleAlert } from 'lucide-react';
import { Empty, Money, Score, Seg } from '../components/ui';
import { RINGS } from '../data/network';
import { decidedBids, matches, SCREENING_LABEL, SUPPLIERS, type Screening, type SupplierRow } from '../data/suppliers';
import { fmtPct, iqdBare } from '../lib/format';
import { tr } from '../lib/i18n';

export type RegisterFilter = 'all' | 'group' | 'screening';
const SCREEN_ICON: Record<Screening, typeof CircleCheck> = { clear: CircleCheck, debar: TriangleAlert, review: Clock3 };
const SCREEN_CLASS: Record<Screening, string> = { clear: 'ok', debar: 'bad', review: 'warn' };
/** Bids that have a result. A supplier whose only bid is still open has no win rate yet. */
const winRate = (s: SupplierRow) => (decidedBids(s) ? fmtPct(s.wins / decidedBids(s)) : '—');

export const filterRows = (filter: RegisterFilter, q: string) =>
  SUPPLIERS.filter((s) => (filter === 'group' ? !!s.ring : filter === 'screening' ? s.screening !== 'clear' : true)).filter((s) => matches(s, q));

/** The search and the filter, for the workspace toolbar. */
export function RegisterTools({ q, onQ, filter, onFilter }: { q: string; onQ: (v: string) => void; filter: RegisterFilter; onFilter: (f: RegisterFilter) => void }) {
  return (
    <div className="sp9-reg-tools">
      <label className="sp9-search">
        <Search size={15} aria-hidden />
        <input value={q} onChange={(e) => onQ(e.target.value)} placeholder={tr('Supplier, person, city, group or tender')} aria-label={tr('Search by supplier, person, city, group or tender')} />
      </label>
      <Seg
        label={tr('Filter suppliers')}
        value={filter}
        onChange={onFilter}
        options={[
          { v: 'all', label: tr('All') },
          { v: 'group', label: tr('In a connected group') },
          { v: 'screening', label: tr('Screening match') },
        ]}
      />
    </div>
  );
}

/**
 * The register: every supplier in the sample with its score, bids, awards, group and screening result, highest score
 * first. A secondary view of the workspace: a row is read in the same inspector as a mark in the graph.
 */
export function SupplierRegister({
  q, filter, selected, onSelect, onClear,
}: {
  q: string;
  filter: RegisterFilter;
  selected: string | null;
  onSelect: (id: string) => void;
  onClear: () => void;
}) {
  const rows = useMemo(() => filterRows(filter, q), [filter, q]);
  // a supplier opened from its address (#networks/register?s=<id>) is brought into view
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected) scroller.current?.querySelector('tr.is-sel')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  return (
    <div className="sp9-reg">
      <div className="sp9-reg-scroll fit-scroll scroll-cue" ref={scroller} tabIndex={0} role="region" aria-label={tr('Sample suppliers')}>
        <table className="sp9-reg-table">
          <caption className="vh">{tr('{n} suppliers, highest risk score first · bids and awards in 2025 and 2026', { n: SUPPLIERS.length })}</caption>
          <thead>
            <tr>
              <th className="c">{tr('Score')}</th>
              <th>{tr('Supplier')}</th>
              <th>{tr('Connected group')}</th>
              <th className="r">{tr('Bids')}</th>
              <th className="r">{tr('Awards')}</th>
              <th className="r sp9-col-rate">{tr('Win rate')}</th>
              <th className="r">{tr('Awarded value')}</th>
              <th>{tr('Screening')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const ring = RINGS.find((r) => r.id === s.ring);
              const I = SCREEN_ICON[s.screening];
              const sel = selected === s.id;
              return (
                <tr key={s.id} className={sel ? 'is-sel' : ''} onClick={() => (sel ? onClear() : onSelect(s.id))}>
                  <td className="c">
                    <Score value={s.score} size={19} />
                  </td>
                  <td className="sp9-reg-name">
                    <button
                      aria-pressed={sel}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (sel) onClear();
                        else onSelect(s.id);
                      }}
                    >
                      <b>{s.name}</b>
                      <span>{tr('Registered {y} · {c}', { y: s.reg, c: s.city })}</span>
                    </button>
                  </td>
                  <td>{ring ? <span className={`sp9-grp ${ring.id}`}>{ring.name}</span> : <span className="sp9-none">{tr('None found')}</span>}</td>
                  <td className="r num">{s.bids}</td>
                  <td className="r num">
                    {s.wins}
                    {s.pending && <small className="sp9-pend">{s.pending.kind === 'recommended' ? tr('1 recommended') : tr('1 in evaluation')}</small>}
                  </td>
                  <td className="r num sp9-col-rate">{winRate(s)}</td>
                  <td className="r num">
                    {s.value ? <Money bn={s.value} prefix={false} /> : '—'}
                    {s.pending && (
                      <small className="sp9-pend">{s.pending.kind === 'recommended' ? tr('{v} recommended', { v: iqdBare(s.pending.value) }) : tr('{v} lowest bid', { v: iqdBare(s.pending.value) })}</small>
                    )}
                  </td>
                  <td>
                    <span className={`sp9-screen ${SCREEN_CLASS[s.screening]}`}>
                      <I size={14} strokeWidth={2.2} aria-hidden />
                      {SCREENING_LABEL[s.screening]}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <Empty icon={Search} title={tr('No supplier matches')} text={tr('Nothing in the sample fits this search and filter.')} />}
      </div>
    </div>
  );
}
