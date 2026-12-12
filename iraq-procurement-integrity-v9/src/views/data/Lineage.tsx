import { useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Tech } from '../../components/tech';
import { Seg } from '../../components/ui';
import { LINEAGE, LINKS, STAGE_IDS, TRACES, type NodeId, type StageId, type TraceId } from '../../data/foundation';
import { tr } from '../../lib/i18n';
import { follow, toHash, useNav } from '../../lib/route';
import { useCurves } from './links';

const STAGE_LABEL: Record<StageId, string> = {
  sources: tr('Sources'),
  storage: tr('Landing'),
  reading: tr('Reading'),
  warehouse: tr('Warehouse'),
  serving: tr('Answering'),
  app: tr('Pages'),
};

/** From the ministry's systems and scanned files to the pages of this app, with one record followed through. */
export function Lineage() {
  const { go } = useNav();
  const [trace, setTrace] = useState<TraceId>('spec');
  const box = useRef<HTMLDivElement>(null);
  const t = TRACES[trace];
  /* every trace runs along links that are drawn anyway, so one set of curves serves both */
  const { curves, size } = useCurves(box, LINKS);
  const onPath = (a: string, b: string) => t.path.some(([x, y]) => x === a && y === b);
  const lit = new Set<NodeId>(t.path.flat());

  return (
    <section className="panel dt9-lin fit-grow" aria-label={tr('Data lineage')}>
      <header className="dt9-ph">
        <h2>
          {tr('From source to page')}
          <span className="sub">{tr('Choose a document to follow it through')}</span>
        </h2>
        <span className="sp" />
        <Seg<TraceId> value={trace} onChange={setTrace} label={tr('Follow a record')} options={[{ v: 'spec', label: TRACES.spec.label }, { v: 'bid', label: TRACES.bid.label }]} />
      </header>

      <div className="dt9-lin-in">
        <div className="dt9-lin-cols" aria-hidden="true">
          {STAGE_IDS.map((s, i) => (
            <span key={s}>
              <b className="num">{i + 1}</b>
              {STAGE_LABEL[s]}
            </span>
          ))}
        </div>

        <div className="dt9-lin-map canvas" ref={box}>
          <svg className="dt9-lin-svg" width={size.w} height={size.h} aria-hidden="true">
            {[...curves]
              .sort((x, y) => Number(onPath(x.a, x.b)) - Number(onPath(y.a, y.b)))
              .map((c) => (
                <path key={`${c.a}-${c.b}`} d={c.d} className={onPath(c.a, c.b) ? 'is-on' : ''} />
              ))}
          </svg>
          {STAGE_IDS.map((s) => (
            <div key={s} className={`dt9-col is-${s}`}>
              {LINEAGE.filter((c) => c.stage === s).map((c) => (
                <div key={c.rows[0].id} className={`dt9-card ${c.rows.some((r) => lit.has(r.id)) ? 'is-on' : ''} ${c.product === 'BigQuery' && s === 'warehouse' ? 'is-bq' : ''}`}>
                  {c.product && <Tech name={c.product} state={c.state} compact />}
                  {c.note && <span className={`dt9-card-n ${s === 'warehouse' ? 'dt9-mono' : ''}`}>{c.note}</span>}
                  <ul>
                    {c.rows.map((r) => (
                      <li key={r.id} data-node={r.id} className={lit.has(r.id) ? 'is-on' : ''}>
                        <span className={r.mono && s === 'warehouse' ? 'dt9-mono' : ''}>{r.label}</span>
                        {r.sub && <small className={r.mono && s !== 'warehouse' ? 'dt9-mono' : ''}>{r.sub}</small>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ))}
        </div>

        <ol className="dt9-trace" aria-label={t.label}>
          {t.steps.map((st, i) => (
            <li key={st.stage}>
              <b className="num">{i + 1}</b>
              <p>{st.text}</p>
              {st.code && (
                <code dir="ltr" className="dt9-ident">
                  {st.code}
                </code>
              )}
              {st.link && (
                <a
                  href={toHash(st.link.tab, st.link.id ?? null, st.link.sub ?? null)}
                  onClick={(e) => follow(e, () => go(st.link!.tab, st.link!.id ?? null, st.link!.sub ?? null))}
                >
                  {st.link.label} <ArrowRight size={12} className="flip" />
                </a>
              )}
            </li>
          ))}
        </ol>
      </div>
      <footer className="dt9-pf">{tr('Prepared in advance from the synthetic data. Proposed products are part of the design and are not built in this demo.')}</footer>
    </section>
  );
}
