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
  reading: tr('Reading and extraction'),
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
  const { curves } = useCurves(box, LINKS);
  const onPath = (a: string, b: string) => t.path.some(([x, y]) => x === a && y === b);
  const lit = new Set<NodeId>(t.path.flat());

  return (
    <section className="panel dt9-lin fit-grow" aria-label={tr('Data lineage')}>
      <header className="dt9-ph">
        <h2>{tr('From source to page')}</h2>
        <span className="sp" />
        <span className="dt9-legend">
          <span>
            <i className="is-path" />
            {tr('The record followed')}
          </span>
          <span title={tr('Results computed in advance from the synthetic data; no service is called now')}>
            <i className="is-prepared" />
            {tr('Prepared in advance')}
          </span>
          <span title={tr('Played back in the page from a script; no service is called')}>
            <i className="is-simulated" />
            {tr('Simulated')}
          </span>
          <span title={tr('Part of the proposed design; not built in this demo')}>
            <i className="is-proposed" />
            {tr('Proposed')}
          </span>
        </span>
        <Seg<TraceId> value={trace} onChange={setTrace} label={tr('Follow a record')} options={[{ v: 'spec', label: TRACES.spec.label }, { v: 'bid', label: TRACES.bid.label }]} />
      </header>

      <div className="dt9-lin-in">
        <ol className="dt9-trace" aria-label={t.label}>
          {STAGE_IDS.map((s, i) => {
            const st = t.steps.find((x) => x.stage === s)!;
            return (
              <li key={s}>
                <span className="dt9-stage">
                  <b className="num">{i + 1}</b>
                  {STAGE_LABEL[s]}
                </span>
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
            );
          })}
        </ol>

        <div className="dt9-lin-map fit-scroll" ref={box} tabIndex={0} role="region" aria-label={tr('From source to page')}>
          <svg className="dt9-lin-svg" aria-hidden="true">
            {[...curves]
              .sort((x, y) => Number(onPath(x.a, x.b)) - Number(onPath(y.a, y.b)))
              .map((c) => (
                <path key={`${c.a}-${c.b}`} d={c.d} className={onPath(c.a, c.b) ? 'is-on' : ''} />
              ))}
          </svg>
          {STAGE_IDS.map((s) => (
            <div key={s} className={`dt9-col is-${s}`}>
              {LINEAGE.filter((c) => c.stage === s).map((c) => {
                const on = c.rows.some((r) => lit.has(r.id));
                const cls = `dt9-card ${on ? 'is-on' : ''} ${c.product === 'BigQuery' && s === 'warehouse' ? 'is-bq' : ''}`;
                /* a product doing one thing is one box: the curves meet the box itself */
                if (c.product && c.rows.length === 1) {
                  const r = c.rows[0];
                  return (
                    <div key={r.id} data-node={r.id} className={`${cls} is-one`}>
                      <Tech name={c.product} state={c.state} compact />
                      <span className="dt9-card-l">{r.label}</span>
                      {r.sub && <small>{r.sub}</small>}
                    </div>
                  );
                }
                return (
                  <div key={c.rows[0].id} className={cls}>
                    {c.product && <Tech name={c.product} state={c.state} compact />}
                    {c.note && <span className={`dt9-card-n ${s === 'warehouse' ? 'dt9-mono' : ''}`}>{c.note}</span>}
                    <ul>
                      {c.rows.map((r) => (
                        <li key={r.id} data-node={r.id} className={lit.has(r.id) ? 'is-on' : ''}>
                          <span className={r.mono && s === 'warehouse' ? 'dt9-mono' : ''}>{r.label}</span>
                          {r.sub && <small className={r.mono && s !== 'warehouse' ? 'dt9-mono' : ''}>{r.mono ? <bdi>{r.sub}</bdi> : r.sub}</small>}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
