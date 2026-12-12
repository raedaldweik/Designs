import { useState } from 'react';
import { ChevronDown, Database, FileCode2, Share2, Table2 } from 'lucide-react';
import { Tech } from '../../components/tech';
import { useChartTip } from '../../components/charts/tip';
import { COMPARABLES, GCP, PRICE_BASIS, PRICE_SQL } from '../../data/imaging';
import { DATASET_IDS, DATASET_NOTE, PRICE_JOB, PRICE_RESULT, QUERY_TABLES, TABLES, tableById, type DatasetId } from '../../data/foundation';
import { fmtInt } from '../../lib/format';
import { AR, L, tr } from '../../lib/i18n';
import { rowsText } from '../../data/documents';
import { Code } from './code';

const rowsShort = (n: number) => (n >= 1e6 ? (AR ? `${(n / 1e6).toFixed(1)} مليون` : `${(n / 1e6).toFixed(1)} M`) : n >= 1e4 ? (AR ? `${Math.round(n / 1e3)} ألف` : `${Math.round(n / 1e3)} K`) : fmtInt(n));

/** The project's datasets and their tables, as the console lists them. */
function Explorer({ sel, onSel }: { sel: string | null; onSel: (id: string) => void }) {
  const [shut, setShut] = useState<Record<string, boolean>>({});
  return (
    <section className="panel dt9-exp" aria-label={tr('Datasets and tables')}>
      <header className="dt9-ph">
        <h2>
          {tr('Explorer')}
          <span className="sub dt9-mono">{GCP.project}</span>
        </h2>
      </header>
      <div className="dt9-tree fit-scroll">
        {DATASET_IDS.map((d: DatasetId) => {
          const open = !shut[d];
          const ts = TABLES.filter((t) => t.dataset === d);
          return (
            <div key={d} className="dt9-ds">
              <button className="dt9-ds-h" aria-expanded={open} onClick={() => setShut((s) => ({ ...s, [d]: open }))} title={DATASET_NOTE[d]}>
                <ChevronDown size={14} className={open ? '' : 'is-shut'} aria-hidden="true" />
                <Database size={14} aria-hidden="true" />
                <span className="dt9-mono">{d}</span>
                <small>{ts.length}</small>
              </button>
              {open && (
                <ul>
                  {ts.map((t) => (
                    <li key={t.id}>
                      <button className={`dt9-tb ${sel === t.id ? 'is-sel' : ''}`} aria-pressed={sel === t.id} onClick={() => onSel(t.id)}>
                        <Table2 size={13} aria-hidden="true" />
                        <span className="dt9-mono" dir="ltr">
                          {t.id}
                        </span>
                        {QUERY_TABLES.includes(t.id) && <i className="dt9-inq" title={tr('Read by the price query')} />}
                        <small className="num">{rowsShort(t.rows)}</small>
                      </button>
                    </li>
                  ))}
                  {d === 'supplier_graph' && (
                    <li>
                      <span className="dt9-tb is-graph">
                        <Share2 size={13} aria-hidden="true" />
                        <span className="dt9-mono">links</span>
                        <small>{tr('property graph')}</small>
                      </span>
                    </li>
                  )}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      <footer className="dt9-exp-f">
        <i className="dt9-inq" /> {tr('Read by the price query')}
      </footer>
    </section>
  );
}

/** A table's schema: its columns, types and the policy tags that mask them. */
function Schema({ id }: { id: string }) {
  const t = tableById(id)!;
  return (
    <div className="dt9-schema fit-scroll">
      <dl className="dt9-meta">
        <div>
          <dt>{tr('Table rows')}</dt>
          <dd className="num">{fmtInt(t.rows)}</dd>
        </div>
        <div>
          <dt>{tr('Size')}</dt>
          <dd className="num">{t.size}</dd>
        </div>
        <div>
          <dt>{tr('Partitioned by')}</dt>
          <dd className="dt9-mono">{t.partition ?? '—'}</dd>
        </div>
        <div>
          <dt>{tr('Clustered by')}</dt>
          <dd className="dt9-mono">{t.cluster ?? '—'}</dd>
        </div>
      </dl>
      <p className="dt9-schema-note">{t.note}</p>
      <table className="dt9-grid">
        <thead>
          <tr>
            <th>{tr('Column')}</th>
            <th>{tr('Type')}</th>
            <th>{tr('Policy tag')}</th>
            <th>{tr('Description')}</th>
          </tr>
        </thead>
        <tbody>
          {t.cols.map((c) => (
            <tr key={c.name}>
              <td className="dt9-mono">{c.name}</td>
              <td className="dt9-mono dt9-type">
                {c.type}
                {c.mode && <small>{c.mode}</small>}
              </td>
              <td>{c.tag ? <span className="dt9-tag dt9-mono">{c.tag}</span> : <span className="dt9-dim">—</span>}</td>
              <td>{c.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const bidTip = (bid: number, med: number) => (
  <>
    <b>{AR ? 'عطاء T-1162' : 'T-1162 bid'}</b>
    <span>
      {AR ? `${bid.toFixed(2)} مليار د.ع · ${Math.round((bid / med) * 100)}% من الوسيط` : `IQD ${bid.toFixed(2)} bn · ${Math.round((bid / med) * 100)}% of the median`}
    </span>
  </>
);

/** The comparable unit prices the median came from, as a share of the median, with the bid beside them. */
function Spread() {
  const tip = useChartTip();
  const lo = 90;
  const hi = 150;
  const x = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const rows = [
    { id: 'mri', label: L('MRI 1.5 T', 'رنين 1.5 تسلا'), med: 4.05, bid: 5.9, vals: COMPARABLES.filter((c) => c.mri !== null).map((c) => ({ id: c.id, v: c.mri! })) },
    { id: 'ct', label: L('CT 128-slice', 'مفراس 128 مقطعاً'), med: 2.05, bid: 2.85, vals: COMPARABLES.filter((c) => c.ct !== null).map((c) => ({ id: c.id, v: c.ct! })) },
  ];
  const ticks = [90, 100, 110, 120, 130, 140, 150];
  return (
    <figure className="dt9-spread">
      <figcaption>
        {tr('Unit price as a share of the median of comparable contracts')}
        <span className="dt9-key">
          <span>
            <i className="is-cmp" />
            {tr('Comparable contract')}
          </span>
          <span>
            <i className="is-bid" />
            {tr('T-1162 bid')}
          </span>
        </span>
      </figcaption>
      <div className="dt9-sp-plot" dir="ltr">
        {rows.map((r) => (
          <div key={r.id} className="dt9-sp-row">
            <span className="dt9-sp-l" dir={AR ? 'rtl' : 'ltr'}>
              {r.label}
            </span>
            <div className="dt9-sp-track">
              <i className="dt9-sp-med" style={{ left: x(100) }} />
              {r.vals.map((p) => {
                const pct = (p.v / r.med) * 100;
                const body = (
                  <>
                    <b>{p.id}</b>
                    <span>
                      {AR ? `${p.v.toFixed(2)} مليار د.ع · ${Math.round(pct)}% من الوسيط` : `IQD ${p.v.toFixed(2)} bn · ${Math.round(pct)}% of the median`}
                    </span>
                  </>
                );
                return (
                  <i
                    key={p.id}
                    className="dt9-sp-dot"
                    style={{ left: x(pct) }}
                    tabIndex={0}
                    role="img"
                    aria-label={`${p.id}: ${p.v.toFixed(2)}`}
                    onMouseEnter={(e) => tip.over(e.currentTarget, body)}
                    onMouseLeave={tip.hide}
                    onFocus={(e) => tip.over(e.currentTarget, body)}
                    onBlur={tip.hide}
                  />
                );
              })}
              <i
                className="dt9-sp-bid"
                style={{ left: x((r.bid / r.med) * 100) }}
                tabIndex={0}
                role="img"
                aria-label={`${tr('T-1162 bid')}: ${r.bid.toFixed(2)}`}
                onMouseEnter={(e) => tip.over(e.currentTarget, bidTip(r.bid, r.med))}
                onMouseLeave={tip.hide}
                onFocus={(e) => tip.over(e.currentTarget, bidTip(r.bid, r.med))}
                onBlur={tip.hide}
              />
              <span className="dt9-sp-bidl num" style={{ left: x((r.bid / r.med) * 100) }}>
                +{Math.round((r.bid / r.med - 1) * 100)}%
              </span>
            </div>
          </div>
        ))}
        <div className="dt9-sp-axis">
          <span />
          <div>
            {ticks.map((v) => (
              <span key={v} style={{ left: x(v) }} className="num">
                {v === 100 ? (AR ? 'الوسيط' : 'median') : `${v}%`}
              </span>
            ))}
          </div>
        </div>
      </div>
      {tip.el}
    </figure>
  );
}

/** Datasets, a table's schema, and the price query with the result it returned. */
export function Tables() {
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<'query' | 'schema'>('query');
  const pick = (id: string) => {
    setSel(id);
    setTab('schema');
  };
  return (
    <div className="dt9-tables fit-grow">
      <Explorer sel={tab === 'schema' ? sel : null} onSel={pick} />

      <section className="panel dt9-editor" data-tour="data-query" aria-label={tr('Query editor')}>
        <div className="dt9-etabs" role="tablist" aria-label={tr('Query editor')}>
          <button role="tab" aria-selected={tab === 'query'} onClick={() => setTab('query')}>
            <FileCode2 size={14} aria-hidden="true" />
            <span className="dt9-mono">price_comparison.sql</span>
          </button>
          {sel && (
            <button role="tab" aria-selected={tab === 'schema'} onClick={() => setTab('schema')}>
              <Table2 size={14} aria-hidden="true" />
              <span className="dt9-mono">
                {tableById(sel)!.dataset}.{sel}
              </span>
            </button>
          )}
          <span className="sp" />
          <span className="dt9-loc">
            {tr('Location')} <b className="dt9-mono">{GCP.region}</b>
          </span>
        </div>
        {tab === 'query' ? (
          <div className="dt9-sql fit-scroll">
            <Code text={PRICE_SQL} lang="sql" label={tr('The price query')} />
          </div>
        ) : (
          sel && <Schema id={sel} />
        )}
        <footer className="dt9-pf">{tr('The same query is shown on Ask and Agents, so all three read the same SQL.')}</footer>
      </section>

      <section className="panel dt9-results" aria-label={tr('Query results')}>
        <header className="dt9-ph">
          <h2>
            {tr('Query results')}
            <span className="sub">{rowsText(PRICE_RESULT.length)}</span>
          </h2>
          <span className="sp" />
          <Tech name="BigQuery" state="prepared" />
        </header>
        <div className="dt9-res-in fit-scroll">
          <table className="dt9-grid dt9-res" dir="ltr">
            <thead>
              <tr>
                <th>
                  item_<wbr />
                  code
                </th>
                <th className="n">quantity</th>
                <th className="n">
                  bid_<wbr />
                  price
                </th>
                <th className="n">
                  median_<wbr />
                  price
                </th>
                <th className="n">
                  pct_<wbr />
                  above
                </th>
                <th className="n">contracts</th>
              </tr>
            </thead>
            <tbody>
              {PRICE_RESULT.map((r) => (
                <tr key={r.item_code}>
                  <td className="dt9-mono">{r.item_code}</td>
                  <td className="n">{r.quantity}</td>
                  <td className="n">{r.bid_price.toFixed(2)}</td>
                  <td className="n">{r.median_price.toFixed(2)}</td>
                  <td className="n dt9-up">+{r.pct_above}</td>
                  <td className="n">{r.contracts}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="dt9-res-note">{tr('Prices in IQD bn a unit; the tables store dinars.')} {PRICE_BASIS}</p>

          <Spread />

          <dl className="dt9-job">
            <div>
              <dt>{tr('Job')}</dt>
              <dd className="dt9-mono">{PRICE_JOB.id}</dd>
            </div>
            <div>
              <dt>{tr('Run by')}</dt>
              <dd>
                {PRICE_JOB.by} · {PRICE_JOB.at}
              </dd>
            </div>
            <div>
              <dt>{tr('Location')}</dt>
              <dd className="dt9-mono">{PRICE_JOB.location}</dd>
            </div>
            <div>
              <dt>{tr('Bytes processed')}</dt>
              <dd className="num">
                {PRICE_JOB.processed} <small>· {tr('billed {b}', { b: PRICE_JOB.billed })}</small>
              </dd>
            </div>
            <div>
              <dt>{tr('Duration')}</dt>
              <dd className="num">{PRICE_JOB.duration}</dd>
            </div>
            <div>
              <dt>{tr('Slot time')}</dt>
              <dd className="num">{PRICE_JOB.slot}</dd>
            </div>
            <div>
              <dt>{tr('Partitions')}</dt>
              <dd>{PRICE_JOB.partitions}</dd>
            </div>
          </dl>
        </div>
        <footer className="dt9-pf">{tr('Prepared in advance: the result and the job statistics were computed from the synthetic data. The query is not run now.')}</footer>
      </section>
    </div>
  );
}
