import { useMemo, useState } from 'react';
import { ChevronRight, CircleCheck, Clock3, Info, TriangleAlert } from 'lucide-react';
import { AiTag, Money, Panel, Score, Seg } from '../components/ui';
import { indicatorById } from '../data/indicators';
import { RINGS } from '../data/network';
import { SCREENING_LABEL, SUPPLIERS, type Screening } from '../data/suppliers';
import { fmtPct } from '../lib/format';
import { tr } from '../lib/i18n';

type Filter = 'all' | 'group' | 'screening';
const SCREEN_ICON: Record<Screening, typeof CircleCheck> = { clear: CircleCheck, debar: TriangleAlert, review: Clock3 };
const SCREEN_CLASS: Record<Screening, string> = { clear: 'ok', debar: 'sev critical', review: 'warn' };

/** Every supplier with a score, so an officer can start from the firm as well as from the tender. */
export function SupplierRegister({ onOpenGroup }: { onOpenGroup: (ringId: string) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const rows = useMemo(() => SUPPLIERS.filter((s) => (filter === 'group' ? !!s.ring : filter === 'screening' ? s.screening !== 'clear' : true)), [filter]);
  return (
    <Panel
      className="sr-panel"
      title={tr('Supplier risk register')}
      sub={tr('{n} sample suppliers, ranked by risk score · bids and awards in 2025 and 2026', { n: SUPPLIERS.length })}
      right={
        <>
          <Seg
            label={tr('Filter suppliers')}
            value={filter}
            onChange={setFilter}
            options={[
              { v: 'all', label: tr('All') },
              { v: 'group', label: tr('In a connected group') },
              { v: 'screening', label: tr('Screening match') },
            ]}
          />
          <AiTag kind="graph" label={tr('Entity resolution')} />
        </>
      }
    >
      <table className="sr-table">
        <thead>
          <tr>
            <th>{tr('Score')}</th>
            <th>{tr('Supplier')}</th>
            <th>{tr('Connected group')}</th>
            <th className="r">{tr('Bids')}</th>
            <th className="r">{tr('Awards')}</th>
            <th className="r">{tr('Win rate')}</th>
            <th className="r">{tr('Awarded value')}</th>
            <th>{tr('Indicators')}</th>
            <th>{tr('Screening')}</th>
            <th>
                  <span className="vh">{tr('Open')}</span>
                </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const ring = RINGS.find((r) => r.id === s.ring);
            const I = SCREEN_ICON[s.screening];
            const open = () => ring && onOpenGroup(ring.id);
            return (
              <tr key={s.id} className={ring ? 'link' : ''} onClick={open} tabIndex={ring ? 0 : undefined} onKeyDown={(e) => e.key === 'Enter' && open()}>
                <td>
                  <Score value={s.score} size={18} />
                </td>
                <td className="sr-name">
                  <b>{s.name}</b>
                  <span>{tr('Registered {y} · {c}', { y: s.reg, c: s.city })}</span>
                </td>
                <td>{ring ? <span className="chip warn">{ring.name}</span> : <span className="muted">{tr('None found')}</span>}</td>
                <td className="r num">{s.bids}</td>
                <td className="r num">{s.wins}</td>
                <td className="r num">{fmtPct(s.wins / s.bids)}</td>
                <td className="r num">{s.value ? <Money bn={s.value} prefix={false} /> : '—'}</td>
                <td>
                  <span className="sr-flags">
                    {s.flags.length ? s.flags.map((f) => <span key={f} className="chip">{indicatorById(f).name}</span>) : <span className="muted">{tr('None')}</span>}
                  </span>
                </td>
                <td>
                  <span className={`chip ${SCREEN_CLASS[s.screening]}`}>
                    <I size={11} strokeWidth={2.4} />
                    {SCREENING_LABEL[s.screening]}
                  </span>
                </td>
                <td className="sr-go">{ring && <ChevronRight size={15} className="flip" />}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="an-fine">
        <Info size={13} />
        {tr('The supplier score combines indicators raised on the supplier\'s tenders, membership of a connected group and screening against debarment, sanctions and politically exposed persons lists. For review only.')}
      </p>
    </Panel>
  );
}
