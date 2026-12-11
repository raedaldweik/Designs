import { useMemo, useState } from 'react';
import { ArrowUpRight, Building2, ChevronDown, ChevronUp, CircleCheck, Clock3, Flag, Info, Search, TriangleAlert, Waypoints } from 'lucide-react';
import { ScoreRing } from '../components/charts/Charts';
import { Drawer } from '../components/Drawer';
import { AiTag, Empty, Money, Panel, Score, Seg } from '../components/ui';
import { indicatorById, METHOD_LABEL } from '../data/indicators';
import { LINK_LABEL, LINKS, NODES, RINGS } from '../data/network';
import { recordFor } from '../data/records';
import { SCREENING_LABEL, SUPPLIERS, type Screening, type SupplierRow } from '../data/suppliers';
import { fmtPct } from '../lib/format';
import { tr } from '../lib/i18n';

type Filter = 'all' | 'group' | 'screening';
const SCREEN_ICON: Record<Screening, typeof CircleCheck> = { clear: CircleCheck, debar: TriangleAlert, review: Clock3 };
const SCREEN_CLASS: Record<Screening, string> = { clear: 'ok', debar: 'sev critical', review: 'warn' };
const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;

/** Every supplier with a score, so an officer can start from the firm as well as from the tender. */
export function SupplierRegister({ onOpenGroup }: { onOpenGroup: (ringId: string, supplierId?: string) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [peek, setPeek] = useState<string | null>(null); // the supplier open in the preview drawer
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return SUPPLIERS.filter((s) => (filter === 'group' ? !!s.ring : filter === 'screening' ? s.screening !== 'clear' : true)).filter(
      (s) => !needle || `${s.name} ${s.city} ${RINGS.find((r) => r.id === s.ring)?.name ?? ''}`.toLowerCase().includes(needle),
    );
  }, [filter, q]);
  return (
    <Panel
      className="sr-panel"
      title={tr('Supplier risk register')}
      sub={tr('{n} sample suppliers, ranked by risk score · bids and awards in 2025 and 2026', { n: SUPPLIERS.length })}
      right={
        <>
          <label className="tn-search sr-search">
            <Search size={14} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search supplier, city or group')} aria-label={tr('Search supplier, city or group')} />
          </label>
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
            return (
              <tr key={s.id} className={`link ${peek === s.id ? 'on' : ''}`} onClick={() => setPeek(s.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && setPeek(s.id)}>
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
                <td className="sr-go">
                  {ring && (
                    <button
                      aria-label={`${tr('Open in the network')}: ${s.name}`}
                      title={tr('Open in the network')}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenGroup(ring.id, s.id);
                      }}
                    >
                      <Waypoints size={15} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && (
        <Empty
          icon={Search}
          title={tr('No supplier matches')}
          text={tr('Nothing in the sample fits this search and filter.')}
          action={tr('Clear filters')}
          onAction={() => {
            setQ('');
            setFilter('all');
          }}
        />
      )}
      <p className="an-fine">
        <Info size={13} />
        {tr('The supplier score combines indicators raised on the supplier\'s tenders, membership of a connected group and screening against debarment, sanctions and politically exposed persons lists. For review only.')}
      </p>
      {peek && <SupplierPreview s={SUPPLIERS.find((x) => x.id === peek)!} rows={rows} onStep={setPeek} onClose={() => setPeek(null)} onOpenGroup={onOpenGroup} />}
    </Panel>
  );
}

/** One supplier, read beside the register: its figures, its group, and the records that tie it to others. */
function SupplierPreview({
  s, rows, onStep, onClose, onOpenGroup,
}: {
  s: SupplierRow; rows: SupplierRow[]; onStep: (id: string) => void; onClose: () => void; onOpenGroup: (ringId: string, supplierId?: string) => void;
}) {
  const at = rows.findIndex((r) => r.id === s.id);
  const ring = RINGS.find((r) => r.id === s.ring);
  const I = SCREEN_ICON[s.screening];
  // ownership and shared details on record for this supplier, where it appears in the graph
  const ties = NODES.some((n) => n.id === s.id) ? LINKS.filter((l) => (l.s === s.id || l.t === s.id) && l.kind !== 'won' && l.kind !== 'bid') : [];
  return (
    <Drawer
      label={tr('Supplier preview')}
      icon={
        <span className="spark-badge">
          <Building2 size={15} />
        </span>
      }
      title={tr('Supplier preview')}
      onClose={onClose}
      head={
        at >= 0 && (
          <span className="pv-step">
            <span className="num">{tr('{a} of {b}', { a: at + 1, b: rows.length })}</span>
            <button className="bar-btn icon" disabled={at === 0} onClick={() => onStep(rows[at - 1].id)} aria-label={tr('Previous record')}>
              <ChevronUp size={15} />
            </button>
            <button className="bar-btn icon" disabled={at === rows.length - 1} onClick={() => onStep(rows[at + 1].id)} aria-label={tr('Next record')}>
              <ChevronDown size={15} />
            </button>
          </span>
        )
      }
      foot={
        ring ? (
          <button className="btn primary" onClick={() => onOpenGroup(ring.id, s.id)}>
            {tr('Open in the network')} <ArrowUpRight size={14} className="flip" />
          </button>
        ) : (
          <span className="pv-nofoot">{tr('No connected group found for this supplier.')}</span>
        )
      }
    >
      <div className="pv" key={s.id}>
        <div className="pv-who">
          <span className="pv-ico">
            <Building2 size={17} />
          </span>
          <span>
            <b>{tr('Supplier')}</b>
            <span>{tr('Registered {y} · {c}', { y: s.reg, c: s.city })}</span>
          </span>
        </div>
        <h3 className="display">{s.name}</h3>

        <div className="pv-score">
          <ScoreRing score={s.score} size={78} />
          <div>
            <span className="pv-chips">
              <span className={`chip ${SCREEN_CLASS[s.screening]}`}>
                <I size={11} strokeWidth={2.4} />
                {tr('Screening')}: {SCREENING_LABEL[s.screening]}
              </span>
            </span>
            <span className="pv-chips">{ring ? <span className="chip warn">{ring.name}</span> : <span className="chip">{tr('No connected group')}</span>}</span>
          </div>
        </div>

        <dl className="pv-figs">
          <div>
            <dt>{tr('Bids')}</dt>
            <dd className="num">{s.bids}</dd>
          </div>
          <div>
            <dt>{tr('Awards')}</dt>
            <dd className="num">{s.wins}</dd>
          </div>
          <div>
            <dt>{tr('Win rate')}</dt>
            <dd className="num">{fmtPct(s.wins / s.bids)}</dd>
          </div>
          <div>
            <dt>{tr('Awarded value')}</dt>
            <dd className="num">{s.value ? <Money bn={s.value} /> : '—'}</dd>
          </div>
        </dl>

        {ring && (
          <section className="pv-sec">
            <h4>{tr('Connected group')}</h4>
            <div className="pv-group">
              <span>
                <b>{ring.name}</b>
                <span>
                  {ring.pattern} · {tr('{a} firms · {b} awards', { a: ring.firms, b: ring.tenders })}
                </span>
              </span>
              <Score value={ring.score} size={20} />
            </div>
          </section>
        )}

        {ties.length > 0 && (
          <section className="pv-sec">
            <h4>
              {tr('Links on record')} <AiTag kind="graph" label={tr('Entity resolution')} />
            </h4>
            <ul className="pv-ties">
              {ties.map((l) => {
                const other = NODES.find((n) => n.id === (l.s === s.id ? l.t : l.s))!;
                const rec = recordFor(l);
                return (
                  <li key={`${l.s}-${l.t}-${l.kind}`}>
                    <span>
                      <b>
                        {LINK_LABEL[l.kind]} · {other.label}
                      </b>
                      <span>
                        {rec.source} · <span className="mono">{rec.ref}</span>
                      </span>
                    </span>
                    {rec.conf && <em className="num">{fmtPct(rec.conf)}</em>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="pv-sec">
          <h4>{tr('Indicators raised')}</h4>
          {s.flags.length ? (
            <ul className="pv-flags">
              {s.flags.map((f) => {
                const ind = indicatorById(f);
                return (
                  <li key={f}>
                    <Flag size={12} strokeWidth={2.2} />
                    <span>
                      <b>{ind.name}</b>
                      <span>{ind.what}</span>
                    </span>
                    <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">{tr('None')}</p>
          )}
        </section>

        <p className="lead-note">
          <Info size={13} />
          <span>
            <b>{tr('For review only.')}</b> {tr('Indicators do not establish wrongdoing.')}
          </span>
        </p>
      </div>
    </Drawer>
  );
}
