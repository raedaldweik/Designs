import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Building2, Check, Hash, Landmark, MapPin, Undo2, UserRound, Waypoints } from 'lucide-react';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { EVIDENCE, MATCH_RECORDS, PROFILE, REVIEW, REVIEW_WAITING, SOURCE_SHORT, type EvidenceId } from '../../data/foundation';
import { projectById } from '../../data/spend';
import { arCount, fmtInt } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { OFFICER } from '../../lib/session';
import { follow, toHash, useNav } from '../../lib/route';
import { curve, dirOf, facing, relRect, sourceName, useReducedMotion, type Rect } from './shared';

const EV_ICON: Record<EvidenceId, typeof Hash> = { reg: Hash, dir: UserRound, addr: MapPin, acct: Landmark };
const SOURCES_N = new Set(MATCH_RECORDS.map((r) => r.source)).size;
const sharedBy = (id: EvidenceId) => MATCH_RECORDS.filter((r) => r.has.includes(id)).length;
const fx = (v: number) => v.toFixed(2);

type Geo = { w: number; h: number; recs: Rect[]; node: Rect; result: Rect };

/** Seven records from six sources, drawn into one node, and the company they turn out to be. */
function Example() {
  const { go } = useNav();
  const tip = useChartTip();
  const box = useRef<HTMLDivElement>(null);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [rec, setRec] = useState<string | null>(null);
  const [ev, setEv] = useState<EvidenceId | null>(null);
  const reduced = useReducedMotion();
  const project = projectById(PROFILE.project);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const o = el.getBoundingClientRect();
      const node = el.querySelector('[data-node]');
      const result = el.querySelector('[data-result]');
      if (!node || !result) return;
      setGeo({ w: o.width, h: o.height, recs: [...el.querySelectorAll('[data-rec]')].map((n) => relRect(n, o)), node: relRect(node, o), result: relRect(result, o) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.querySelectorAll('[data-rec], [data-node], [data-result]').forEach((n) => ro.observe(n));
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, []);

  const recOn = (id: string) => (rec ? rec === id : ev ? MATCH_RECORDS.find((r) => r.id === id)!.has.includes(ev) : false);
  const evOn = (id: EvidenceId) => (ev ? ev === id : rec ? MATCH_RECORDS.find((r) => r.id === rec)!.has.includes(id) : false);
  const lit = rec !== null || ev !== null;

  const paths = geo
    ? geo.recs.map((r) => {
        const ncx = geo.node.x + geo.node.w / 2;
        const ncy = geo.node.y + geo.node.h / 2;
        // each line ends on the node's rim, on the side that faces the records
        const x2 = facing(geo.node, r.x + r.w / 2) + (ncx > r.x ? 6 : -6);
        return curve(facing(r, ncx), r.y + r.h / 2, x2, ncy);
      })
    : [];
  const out = geo ? curve(facing(geo.node, geo.result.x + geo.result.w / 2), geo.node.y + geo.node.h / 2, facing(geo.result, geo.node.x + geo.node.w / 2), geo.node.y + geo.node.h / 2) : '';

  return (
    <div className={`dt-mx ${reduced ? '' : 'is-anim'} ${lit ? 'is-lit' : ''}`} ref={box}>
      {geo && (
        <svg className="dt-links dt-mx-links" width={geo.w} height={geo.h} aria-hidden="true">
          {paths.map((d, i) => (
            <path key={i} d={d} pathLength={1} className={recOn(MATCH_RECORDS[i].id) ? 'on' : ''} style={{ animationDelay: `${0.25 + i * 0.07}s` }} />
          ))}
          <path d={out} pathLength={1} className="out" style={{ animationDelay: '1s' }} />
        </svg>
      )}

      <ul className="dt-recs" aria-label={tr('Records of the same company')}>
        {MATCH_RECORDS.map((r, i) => {
          const node = () => (
            <>
              <b>
                <bdi>{r.name}</bdi>
              </b>
              <TipRow label={tr('Source')} value={r.where ? `${sourceName(r.source)} · ${r.where}` : sourceName(r.source)} />
              <TipRow label={tr('Record')} value={<bdi dir={dirOf(r.ref)}>{r.ref}</bdi>} />
              <TipRow label={tr('Name similarity')} value={fx(r.name_score)} />
              <TipRow label={tr('Shares')} value={r.has.map((h) => EVIDENCE.find((e) => e.id === h)!.label).join(' · ')} />
              {r.note && <div className="tip-hint">{r.note}</div>}
            </>
          );
          return (
            <li key={r.id} style={{ animationDelay: `${i * 0.06}s` }}>
              <div
                data-rec
                className={`dt-rec ${recOn(r.id) ? 'on' : ''}`}
                {...markProps<HTMLDivElement>(tip, node, { place: 'beside', role: 'group', label: `${r.name}, ${sourceName(r.source)}, ${r.ref}` })}
                onMouseEnter={(e) => {
                  setRec(r.id);
                  tip.beside(e.currentTarget, node());
                }}
                onMouseLeave={() => {
                  setRec(null);
                  tip.hide();
                }}
                onFocus={(e) => {
                  setRec(r.id);
                  tip.beside(e.currentTarget, node());
                }}
                onBlur={() => {
                  setRec(null);
                  tip.hide();
                }}
              >
                <span className="dt-rec-name">
                  <bdi lang={r.script} dir={r.script === 'ar' ? 'rtl' : 'ltr'}>
                    {r.name}
                  </bdi>
                </span>
                <span className="dt-rec-src">
                  {SOURCE_SHORT[r.source]}
                  {r.where && <> · {r.where}</>}
                </span>
                <span className="dt-rec-ev" aria-hidden="true">
                  {EVIDENCE.map((e) => {
                    const I = EV_ICON[e.id];
                    return (
                      <i key={e.id} className={r.has.includes(e.id) ? 'has' : ''}>
                        <I size={11} strokeWidth={2.2} />
                      </i>
                    );
                  })}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="dt-node-col">
        <div className="dt-node" data-node>
          <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />
          <b className="num">1</b>
        </div>
        <span className="dt-node-cap">{tr('{a} records · {b} sources', { a: MATCH_RECORDS.length, b: SOURCES_N })}</span>
      </div>

      <div className="dt-result" data-result>
        <header>
          <span className="chip ok">
            <Check size={11} strokeWidth={2.6} aria-hidden="true" />
            {tr('One company')}
          </span>
          <span className="dt-result-score">
            {tr('Match {s} · merged automatically', { s: fx(PROFILE.score) })}
          </span>
        </header>
        <h3>
          <bdi lang="ar" dir="rtl">
            {PROFILE.ar}
          </bdi>
        </h3>
        <p className="dt-result-en">
          <bdi lang="en" dir="ltr">
            {PROFILE.en}
          </bdi>
        </p>
        <div className="dt-ev-h">{tr('Evidence that links the records')}</div>
        <ul className="dt-ev">
          {EVIDENCE.map((e) => {
            const I = EV_ICON[e.id];
            const k = sharedBy(e.id);
            const node = () => (
              <>
                <b>{e.label}</b>
                <TipRow label={tr('Value')} value={<bdi dir={dirOf(e.value)}>{e.value}</bdi>} />
                <TipRow label={tr('Records that carry it')} value={tr('{a} of {b}', { a: k, b: MATCH_RECORDS.length })} />
                <TipRow label={tr('Agreement score')} value={fx(e.score)} />
              </>
            );
            return (
              <li
                key={e.id}
                className={evOn(e.id) ? 'on' : ''}
                {...markProps<HTMLLIElement>(tip, node, { place: 'beside' })}
                onMouseEnter={(ev2) => {
                  setEv(e.id);
                  tip.beside(ev2.currentTarget, node());
                }}
                onMouseLeave={() => {
                  setEv(null);
                  tip.hide();
                }}
                onFocus={(ev2) => {
                  setEv(e.id);
                  tip.beside(ev2.currentTarget, node());
                }}
                onBlur={() => {
                  setEv(null);
                  tip.hide();
                }}
              >
                <I size={13} strokeWidth={2} aria-hidden="true" />
                <span className="dt-ev-main">
                  <span>{e.label}</span>
                  <b>
                    <bdi dir={dirOf(e.value)}>{e.value}</bdi>
                  </b>
                </span>
                <span className="dt-ev-n">{tr('{a} of {b}', { a: k, b: MATCH_RECORDS.length })}</span>
                <span className="dt-ev-score num">{fx(e.score)}</span>
              </li>
            );
          })}
        </ul>
        {project && (
          <a className="dt-result-link" href={toHash('projects', project.id)} onClick={(e) => follow(e, () => go('projects', project.id))}>
            <span>
              <small>{tr('Contractor on')}</small>
              <b>{project.title}</b>
            </span>
            <ArrowRight size={13} className="flip" aria-hidden="true" />
          </a>
        )}
      </div>
      {tip.el}
    </div>
  );
}

type Decision = { verdict: 'same' | 'separate' };

/** Pairs the model is unsure of. A person decides; the count goes down as they do. */
function Queue() {
  const [done, setDone] = useState<Record<string, Decision>>({});
  const left = REVIEW_WAITING - Object.keys(done).length;
  const leftLabel = AR ? arCount(left, 'زوج واحد بانتظار القرار', 'زوجان بانتظار القرار', 'أزواج بانتظار القرار', 'زوجاً بانتظار القرار') : `${left} waiting`;
  return (
    <section className="panel dt-queue fit-grow" aria-labelledby="dt-queue-h">
      <header className="ph">
        <h2 id="dt-queue-h">{tr('Waiting for a person')}</h2>
        <span className="sp" />
        <span className="chip warn num" aria-live="polite">
          {leftLabel}
        </span>
      </header>
      <ul className="dt-pairs fit-scroll" tabIndex={0} aria-label={tr('Pairs waiting for a person')}>
        {REVIEW.map((p) => {
          const d = done[p.id];
          return (
            <li key={p.id} className={`dt-pair ${d ? 'is-done' : ''}`}>
              <div className="dt-pair-names">
                {[p.a, p.b].map((x, i) => (
                  <span key={i}>
                    <b className="dt-pair-n">
                      <bdi dir="auto">{x.name}</bdi>
                    </b>
                    <small>{SOURCE_SHORT[x.source]}</small>
                  </span>
                ))}
              </div>
              <p className="dt-pair-why">
                <span className="num">{tr('Match {s}', { s: fx(p.score) })}</span> · {p.why}
              </p>
              <div className="dt-pair-acts">
                {d ? (
                  <>
                    <span className="chip ok">
                      <Check size={11} strokeWidth={2.6} aria-hidden="true" />
                      {d.verdict === 'same' ? tr('Merged by {who}', { who: OFFICER.name }) : tr('Kept separate by {who}', { who: OFFICER.name })}
                    </span>
                    <button
                      className="btn sm ghost"
                      onClick={() =>
                        setDone((o) => {
                          const n = { ...o };
                          delete n[p.id];
                          return n;
                        })
                      }
                    >
                      <Undo2 size={12} aria-hidden="true" />
                      {tr('Undo')}
                    </button>
                  </>
                ) : (
                  <>
                    <button className="btn sm" onClick={() => setDone((o) => ({ ...o, [p.id]: { verdict: 'same' } }))}>
                      {tr('Same company')}
                    </button>
                    <button className="btn sm ghost" onClick={() => setDone((o) => ({ ...o, [p.id]: { verdict: 'separate' } }))}>
                      {tr('Keep separate')}
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
        <li className="dt-pairs-more">{tr('{n} more pairs this week', { n: REVIEW_WAITING - REVIEW.length })}</li>
      </ul>
    </section>
  );
}

/** Registrations folded into companies, and this week's new ones. */
function Figures() {
  const tip = useChartTip();
  const rows = [
    { id: 'reg', label: tr('Registrations'), v: 88400 },
    { id: 'co', label: tr('Companies'), v: 63000 },
  ];
  return (
    <section className="panel dt-mfigs" aria-labelledby="dt-mfigs-h">
      <header className="ph">
        <h2 id="dt-mfigs-h">{tr('Company records')}</h2>
      </header>
      <div className="dt-mfigs-body">
        <ul className="dt-fold">
          {rows.map((r) => (
            <li
              key={r.id}
              {...markProps<HTMLLIElement>(
                tip,
                () => (
                  <>
                    <b>{r.label}</b>
                    <TipRow label={tr('Count')} value={fmtInt(r.v)} />
                    {r.id === 'co' && <TipRow label={tr('Registrations folded into a company already known')} value={fmtInt(88400 - 63000)} />}
                  </>
                ),
                { place: 'beside' },
              )}
            >
              <span>{r.label}</span>
              <span className="dt-fold-bar" aria-hidden="true">
                <i style={{ width: `${(r.v / 88400) * 100}%` }} />
              </span>
              <b className="num">{fmtInt(r.v)}</b>
            </li>
          ))}
        </ul>
        <p className="dt-week">
          {tr('This week')}: <b className="num">1,120</b> {tr('new registrations matched')} · <b className="num">14</b> {tr('for a person to confirm')}
        </p>
      </div>
      {tip.el}
    </section>
  );
}

export function Matching() {
  const { go } = useNav();
  return (
    <div className="dt-body fit-grow">
      <section className="panel dt-main dt-match" aria-labelledby="dt-match-h">
        <header className="ph">
          <h2 id="dt-match-h">
            {tr('{a} records, one company', { a: MATCH_RECORDS.length })}
            <span className="sub">{tr('Point at a record or a piece of evidence to see what links them')}</span>
          </h2>
          <span className="sp" />
          <span className="df-illus">{tr('Scores are illustrative')}</span>
        </header>
        <Example />
        <footer className="dt-graphline">
          <Waypoints size={14} strokeWidth={1.9} aria-hidden="true" />
          <span>{tr('One record per company is what lets the supplier graph link companies through shared people, addresses and accounts.')}</span>
          <a className="btn sm gold" href={toHash('networks')} onClick={(e) => follow(e, () => go('networks'))}>
            {tr('Open the supplier graph')}
            <ArrowRight size={12} className="flip" aria-hidden="true" />
          </a>
        </footer>
      </section>
      <div className="dt-side">
        <Figures />
        <Queue />
      </div>
    </div>
  );
}
