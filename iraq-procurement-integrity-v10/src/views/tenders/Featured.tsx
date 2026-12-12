import { ArrowUpRight, Hourglass, MessagesSquare, ScanText, Workflow } from 'lucide-react';
import { COMPARABLES, T1162 } from '../../data/imaging';
import { daysWithin } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { toHash, useNav, follow } from '../../lib/route';
import { bn1 } from './data';

/**
 * The one tender to look at first: T-1162, before signature. The price against comparable contracts, the bid
 * against the estimate, and the four ways in: its file, the documents, Ask and the agents' assessment.
 */
export function Featured() {
  const { go } = useNav();
  const bars = [
    { k: 'bid', label: tr('Recommended bid'), v: T1162.bid },
    { k: 'est', label: tr('Ministry estimate'), v: T1162.estimate },
    { k: 'cmp', label: tr('At comparable prices'), v: T1162.comparable },
  ];
  const max = T1162.bid;
  const links = [
    { to: toHash('documents', 'compare'), go: () => go('documents', 'compare'), icon: ScanText, label: tr('Documents') },
    { to: toHash('ask', null, null, { q: 'imaging' }), go: () => go('ask', null, null, { q: 'imaging' }), icon: MessagesSquare, label: tr('Ask') },
    { to: toHash('agents'), go: () => go('agents'), icon: Workflow, label: tr('Agents') },
  ];
  return (
    <article className="glass tn9-feature" aria-labelledby="tn9-feature-title">
      <header className="tn9-ft-top">
        <span className="tn9-ft-when">
          <Hourglass size={13} />
          {tr('Before signature')}
        </span>
        <span className="tn9-ft-date">
          {tr('Signature planned for {d}', { d: T1162.dates.signature })} · {AR ? `خلال ${daysWithin(T1162.daysToSignature)}` : `in ${T1162.daysToSignature} days`}
        </span>
      </header>
      <div className="tn9-ft-name">
        <h2 id="tn9-feature-title">{T1162.title}</h2>
        <p>
          <bdi className="mono">{T1162.id}</bdi> · {T1162.buyer} · {tr('One bid, {b} suppliers registered', { b: T1162.registered })}
        </p>
      </div>
      <div className="tn9-ft-figs">
        <div className="tn9-ft-big">
          <b className="num">
            <bdi>+{T1162.abovePct}%</bdi>
          </b>
          <span>{tr('above {n} comparable contracts', { n: COMPARABLES.length })}</span>
          <span className="tn9-ft-diff">{tr('IQD {v} bn above them, at the recommended bid', { v: bn1(T1162.above) })}</span>
        </div>
        <ul className="tn9-ft-bars" aria-label={tr('Prices, IQD bn')}>
          {bars.map((b) => (
            <li key={b.k} className={b.k}>
              <span>{b.label}</span>
              <b className="num">{bn1(b.v)}</b>
              <i aria-hidden="true">
                <u style={{ width: `${(b.v / max) * 100}%` }} />
              </i>
            </li>
          ))}
        </ul>
      </div>
      <footer className="tn9-ft-go">
        <a className="btn primary" href={toHash('tender', T1162.id, 'bids')} onClick={(e) => follow(e, () => go('tender', T1162.id, 'bids'))}>
          {tr('Open the file')}
          <ArrowUpRight size={14} className="flip" />
        </a>
        {links.map((l) => {
          const I = l.icon;
          return (
            <a key={l.label} className="btn" href={l.to} onClick={(e) => follow(e, l.go)}>
              <I size={14} />
              {l.label}
            </a>
          );
        })}
      </footer>
    </article>
  );
}
