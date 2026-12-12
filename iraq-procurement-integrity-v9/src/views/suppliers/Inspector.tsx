import type { ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight, Braces, Clock3, FileSearch, Info, MessagesSquare, Workflow } from 'lucide-react';
import { Money, Score } from '../../components/ui';
import { Tech } from '../../components/tech';
import { GRAPH_QUERIES, LINKS, NODES, ROTATION, EVIDENCE, ringTally, ringValues, type GNode, type Ring } from '../../data/network';
import { MATCH_CONFIDENCE, RING, SPELLINGS, T1162 } from '../../data/imaging';
import { decidedBids, SCREEN_EVIDENCE, SCREENING_LABEL, tendersOf, type SupplierRow } from '../../data/suppliers';
import { arCount, fmtPct, iqd, iqdBare } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { QueryLines } from './Query';
import {
  firmsOf, KIND_ICON, KIND_LABEL, leadTender, lineClass, linkName, MATCH_KEY_LABEL, nodeById, OUTCOME, ringHubs, ringOf, ringTenders, rowOfNode,
  sourceOf, SPELLING_KEYS, stageOf, tendersFor, tiesOf, type MatchKey, type TenderLine,
} from './model';

/** A phone number reads left to right in both languages; its label has no letters to set the direction. */
const numDir = (n: GNode) => (n.kind === 'phone' ? 'ltr' : undefined);

export type Picked = { kind: 'ring' } | { kind: 'node'; node: GNode } | { kind: 'row'; row: SupplierRow } | { kind: 'link'; i: number };

type Go = {
  onNode: (id: string) => void;
  onLink: (i: number) => void;
  onBack: () => void;
  onOpenFile: (tid?: string) => void;
  onQuery: () => void;
  queryOpen: boolean;
};

/** In Arabic a percentage keeps its sign before the digits only inside a left-to-right isolate. */
const pct = (v: number) => (AR ? `⁦${fmtPct(v)}⁩` : fmtPct(v));
const winRate = (s: SupplierRow) => (decidedBids(s) ? fmtPct(s.wins / decidedBids(s)) : '—');

/**
 * The entity inspector: a smoked panel beside the canvas that reads whatever is selected (a group, a firm, a person,
 * a shared detail, a tender or one link) with the records behind it, and the ways on: the tender file, Ask, an agent
 * review. With nothing selected it reads the group.
 */
export function Inspector({ ring, picked, ...go }: { ring: Ring; picked: Picked } & Go) {
  const node = picked.kind === 'node' ? picked.node : picked.kind === 'row' ? NODES.find((n) => n.id === (picked.row.node ?? picked.row.id)) : undefined;
  const row = picked.kind === 'row' ? picked.row : node?.kind === 'company' ? rowOfNode(node.id) : undefined;
  const key = picked.kind === 'ring' ? `r-${ring.id}` : picked.kind === 'link' ? `l-${picked.i}` : `n-${node?.id ?? row?.id}`;
  return (
    <aside className="panel sp9-insp" aria-label={tr('Inspector')} key={key}>
      {picked.kind === 'ring' && <RingView ring={ring} {...go} />}
      {picked.kind === 'link' && <LinkView i={picked.i} ring={ring} {...go} />}
      {(picked.kind === 'node' || picked.kind === 'row') && (node || row) && <EntityView node={node} row={row} ring={ring} {...go} />}
    </aside>
  );
}

function Shell({ back, head, children, foot }: { back?: ReactNode; head: ReactNode; children: ReactNode; foot: ReactNode }) {
  return (
    <>
      <header className="sp9-i-head">
        {back}
        {head}
      </header>
      <div className="sp9-i-body fit-scroll scroll-cue" tabIndex={0} role="region" aria-label={tr('Details')}>
        {children}
      </div>
      <footer className="sp9-i-foot">{foot}</footer>
    </>
  );
}

function Back({ ring, onBack }: { ring: Ring; onBack: () => void }) {
  return (
    <button className="sp9-back" onClick={onBack}>
      <ArrowLeft size={14} className="flip" />
      {tr('Group summary: {g}', { g: ring.name })}
    </button>
  );
}

function Sec({ title, aside, children, className = '' }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`sp9-sec ${className}`}>
      <h3>
        <span>{title}</span>
        {aside}
      </h3>
      {children}
    </section>
  );
}

/** The ways on from what is selected: its tender file, a question in Ask, an agent review. */
function Actions({ tid, tref, ringId, onOpenFile }: { tid?: string; tref?: string; ringId: string; onOpenFile: (tid?: string) => void }) {
  const { go } = useNav();
  return (
    <>
      {tid && (
        <button className="btn primary sp9-file" onClick={() => onOpenFile(tid)}>
          {tr('Open tender file {t}', { t: tref ?? tid })}
          <ArrowUpRight size={15} className="flip" />
        </button>
      )}
      <div className="sp9-i-more">
        <button className="btn" onClick={() => go('ask', null, null, { q: ringId === 'imaging' ? 'imaging' : 'suppliers' })}>
          <MessagesSquare size={15} />
          {tr('Ask about this')}
        </button>
        <button className="btn" onClick={() => go('agents')}>
          <Workflow size={15} />
          {tr('Start an agent review')}
        </button>
      </div>
    </>
  );
}

function Figs({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="sp9-figs">
      {items.map(([k, v], i) => (
        <div key={i}>
          <dt>{k}</dt>
          <dd className="num">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ───────────────────────── the group ───────────────────────── */

function RingView({ ring, onNode, onOpenFile, onQuery, queryOpen }: { ring: Ring } & Go) {
  const lead = leadTender(ring.id);
  const q = GRAPH_QUERIES[ring.id];
  const imaging = ring.id === 'imaging';
  return (
    <Shell
      head={
        <div className="sp9-i-title">
          <span className="sp9-i-kind">
            {tr('Connected group')} · {ring.where}
          </span>
          <h2>{ring.name}</h2>
          <span className="sp9-i-sub">{ring.pattern}</span>
          <span className="sp9-i-score" title={tr('Group score, for review')}>
            <Score value={ring.score} size={26} />
          </span>
        </div>
      }
      foot={<Actions tid={lead?.tid} tref={lead?.label} ringId={ring.id} onOpenFile={onOpenFile} />}
    >
      <Figs
        items={[
          [tr('Firms'), ring.firms],
          [tr('Tenders'), ring.tenders],
          [ring.pending?.kind === 'recommended' ? tr('Awarded or recommended') : tr('Awarded value'), ring.awarded ? <Money bn={ring.awarded} /> : tr('None yet')],
        ]}
      />
      <p className="sp9-tally">
        <b>{ringTally(ring)}</b>: {ringValues(ring)}
      </p>

      <Sec title={tr('What links them')}>
        {imaging ? (
          <ul className="sp9-facts">
            {RING.facts.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        ) : ring.id === 'south' ? (
          <ul className="sp9-facts is-ev">
            {EVIDENCE.filter((e) => !e.ring).map((e) => (
              <li key={e.text}>
                <span>{e.text}</span>
                <small>
                  {e.source} · <span className="num">{pct(e.conf)}</span>
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="sp9-facts is-ev">
            {ringHubs(ring.id).map(({ h, ties }) => (
              <li key={h.id}>
                <span>
                  <button className="sp9-inline" onClick={() => onNode(h.id)}>
                    <bdi dir={numDir(h)}>{h.label}</bdi>
                  </button>
                  {' · '}
                  {ties.map((t) => t.name).filter((v, i, a) => a.indexOf(v) === i).join(AR ? '، ' : ', ')}
                </span>
                <small>
                  {ties.map((t) => t.other.short ?? t.other.label).join(AR ? '، ' : ', ')}
                </small>
              </li>
            ))}
          </ul>
        )}
        <p className="sp9-caveat">
          <Info size={14} />
          {imaging ? RING.note : tr('Shown for review. A link on its own is not a finding.')}
        </p>
      </Sec>

      {ring.id === 'south' ? (
        <Sec title={tr('Award rotation')}>
          <Rotation onNode={onNode} />
        </Sec>
      ) : (
        <Sec title={tr('Tenders in this group')}>
          <ul className="sp9-list">
            {ringTenders(ring.id).map(({ t, who, bids }) => (
              <li key={t.id}>
                <button className="sp9-row" onClick={() => onNode(t.id)}>
                  <span className="sp9-row-main">
                    <b className="mono">{t.label}</b>
                    <span>{t.sub}</span>
                  </span>
                  <span className={`sp9-state ${t.state ?? 'won'}`}>
                    {who ? (t.state ? tr('Recommended: {s}', { s: who.short ?? who.label }) : tr('Won: {s}', { s: who.short ?? who.label })) : stageOf(t)}
                  </span>
                  <span className="sp9-row-meta">{AR ? arCount(bids, 'عطاء واحد', 'عطاءان', 'عطاءات', 'عطاءً') : `${bids} ${bids === 1 ? 'bid' : 'bids'}`}</span>
                </button>
              </li>
            ))}
          </ul>
        </Sec>
      )}

      {q && (
        <Sec title={tr('Query behind this group')} aside={<Tech name="BigQuery Graph" state="prepared" compact />} className="sp9-q-teaser">
          <p>{q.title}</p>
          <QueryLines ringId={ring.id} />
          <button className="btn sm" onClick={onQuery} aria-expanded={queryOpen}>
            <Braces size={14} />
            {queryOpen ? tr('Hide the query') : tr('Show the query and its rows')}
          </button>
        </Sec>
      )}
    </Shell>
  );
}

/** The southern ring, tender by tender: who won, who lost, and the margin of the other bids over the lowest. */
const CELL: Record<string, { cls: string; text: string; title: string }> = {
  W: { cls: 'w', text: tr('Won'), title: tr('Won') },
  L: { cls: 'l', text: tr('Lost'), title: tr('Bid and lost') },
  R: { cls: 'r', text: tr('Lowest'), title: tr('Lowest bid, recommended for award; contract not signed') },
  B: { cls: 'l', text: tr('Bid'), title: tr('Bid; not recommended') },
  '—': { cls: 'n', text: '—', title: tr('Did not bid') },
  '·': { cls: 'n', text: '—', title: tr('Not yet registered') },
};
function Rotation({ onNode }: { onNode: (id: string) => void }) {
  return (
    <>
      <table className="sp9-rot">
        <thead>
          <tr>
            <th>{tr('Tender')}</th>
            {ROTATION.firms.map((f) => (
              <th key={f.id} className="c">
                {f.short}
              </th>
            ))}
            <th className="r">{tr('Margin')}</th>
          </tr>
        </thead>
        <tbody>
          {ROTATION.rows.map((r) => {
            const node = NODES.find((n) => n.ring === 'south' && n.label === r.id);
            return (
              <tr key={r.id} className={r.cells.includes('R') ? 'is-open' : ''}>
                <td>
                  <button className="sp9-inline mono" onClick={() => node && onNode(node.id)}>
                    {r.id}
                  </button>
                  <small>
                    {r.when} · {iqdBare(r.value)}
                  </small>
                </td>
                {r.cells.map((c, i) => (
                  <td key={i} className="c">
                    <i className={CELL[c]?.cls ?? 'n'} title={CELL[c]?.title}>
                      {CELL[c]?.text ?? '—'}
                    </i>
                  </td>
                ))}
                <td className="r num">
                  <bdi>+{r.margin.toFixed(1)}%</bdi>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="sp9-note">{tr('The other bids land 4.6% to 5.3% above the lowest every time. Zaqurah was registered in June 2026 and is recommended for the largest tender five months later.')}</p>
    </>
  );
}

/* ───────────────────────── one entity ───────────────────────── */

function EntityView({ node, row, ring, onNode, onLink, onBack, onOpenFile }: { node?: GNode; row?: SupplierRow; ring: Ring } & Go) {
  const kind = node?.kind ?? 'company';
  const I = KIND_ICON[kind];
  const ties = node ? tiesOf(node) : [];
  const tenders: TenderLine[] = node ? tendersFor(node) : row ? tendersOf(row) : [];
  const own = ringOf(row?.ring ?? node?.ring);
  const isT1162 = node?.id === 'h1162';
  // the file to open: the tender itself, the one this firm is recommended for or bidding on, else the group's
  const fileOf = node?.kind === 'tender' ? (node.tid ? { tid: node.tid, ref: node.label } : null) : (() => {
    const t = tenders.find((x) => x.tid);
    if (t) return { tid: t.tid!, ref: t.ref };
    const l = own ? leadTender(own.id) : undefined;
    return l?.tid ? { tid: l.tid, ref: l.label } : null;
  })();
  const name = row?.name ?? node?.label ?? '';
  const screen = row ? SCREEN_EVIDENCE[row.id] : undefined;
  const sub =
    kind === 'company'
      ? row
        ? tr('Registered {y} · {c}', { y: row.reg, c: row.city })
        : (node?.sub ?? '')
      : kind === 'tender'
        ? (isT1162 ? T1162.title : (node?.sub ?? '').split(' · ')[0])
        : (node?.sub ?? '');
  return (
    <Shell
      back={<Back ring={own ?? ring} onBack={onBack} />}
      head={
        <div className="sp9-i-title">
          <span className={`sp9-i-kind k-${kind}`}>
            <I size={14} />
            {KIND_LABEL[kind]}
            {kind === 'tender' && node && <> · {stageOf(node)}</>}
          </span>
          <h2 className={kind === 'tender' || kind === 'phone' ? 'mono-ish' : ''}>
            <bdi dir={node ? numDir(node) : undefined}>{kind === 'tender' && node?.tid ? node.tid : name}</bdi>
          </h2>
          {sub && <span className="sp9-i-sub">{sub}</span>}
          {row && (
            <span className="sp9-i-score" title={tr('Supplier score, for review')}>
              <Score value={row.score} size={26} />
            </span>
          )}
        </div>
      }
      foot={<Actions tid={fileOf?.tid} tref={fileOf?.ref} ringId={own?.id ?? ring.id} onOpenFile={onOpenFile} />}
    >
      {kind === 'company' && row && (
        <>
          <Figs
            items={[
              [tr('Bids'), row.bids],
              [tr('Awards'), row.wins],
              [tr('Win rate'), winRate(row)],
              [tr('Awarded value'), row.value ? <Money bn={row.value} /> : '—'],
            ]}
          />
          <dl className="sp9-kv">
            <div>
              <dt>{tr('Connected group')}</dt>
              <dd>{own ? own.name : tr('None found')}</dd>
            </div>
            <div>
              <dt>{tr('Screening')}</dt>
              <dd>{SCREENING_LABEL[row.screening]}</dd>
            </div>
          </dl>
          {row.pending && (
            <p className="sp9-pending">
              <Clock3 size={14} />
              <span>
                {row.pending.kind === 'recommended'
                  ? tr('Recommended for {t} at {v}. The contract is not signed, so it is not counted as an award.', { t: row.pending.ref, v: iqd(row.pending.value) })
                  : tr('Lowest bidder on {t} at {v}. The bids are in evaluation, so it is not counted as an award.', { t: row.pending.ref, v: iqd(row.pending.value) })}
              </span>
            </p>
          )}
        </>
      )}
      {kind === 'company' && !row && node && <p className="sp9-pending is-plain">{tr('Not in the register sample. It appears here as a bidder on a tender of the group.')}</p>}

      {kind === 'tender' && node && <TenderFacts node={node} />}
      {kind === 'person' && node && (
        <dl className="sp9-kv">
          <div>
            <dt>{tr('Role on record')}</dt>
            <dd>{node.sub}</dd>
          </div>
          <div>
            <dt>{tr('Firms')}</dt>
            <dd>{firmsOf(node).map((f) => f.short ?? f.label).join(AR ? '، ' : ', ') || '—'}</dd>
          </div>
        </dl>
      )}
      {(kind === 'phone' || kind === 'address' || kind === 'account') && node && (
        <dl className="sp9-kv">
          <div>
            <dt>{tr('Listed by')}</dt>
            <dd>{firmsOf(node).map((f) => f.short ?? f.label).join(AR ? '، ' : ', ')}</dd>
          </div>
          <div>
            <dt>{tr('Read from')}</dt>
            <dd>{[...new Set(ties.map((t) => t.src.source))].join(AR ? '؛ ' : '; ')}</dd>
          </div>
        </dl>
      )}

      {screen && (
        <Sec title={tr('Screening evidence')}>
          <dl className="sp9-kv">
            <div>
              <dt>{tr('List')}</dt>
              <dd>{screen.list}</dd>
            </div>
            <div>
              <dt>{tr('Matched entry')}</dt>
              <dd>
                {screen.entity} · {screen.listed}
              </dd>
            </div>
            <div>
              <dt>{tr('Basis of the match')}</dt>
              <dd>
                <ul className="sp9-basis">
                  {screen.basis.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </dd>
            </div>
          </dl>
          <p className="sp9-caveat">
            <Info size={14} />
            {tr('For review only. A match is a lead to verify with the companies registrar. It is not a finding against the supplier.')}
          </p>
        </Sec>
      )}

      {ties.length > 0 && (
        <Sec title={kind === 'tender' ? tr('Bidders') : tr('Connections')} aside={<span className="sp9-count num">{ties.length}</span>}>
          <ul className="sp9-ties">
            {ties.map((t) => {
              const O = KIND_ICON[t.other.kind];
              const i = LINKS.indexOf(t.link);
              return (
                <li key={i}>
                  <button className="sp9-tie" onClick={() => onNode(t.other.id)}>
                    <i className={`sp9-tie-l ${lineClass(t.link.kind)}`} aria-hidden />
                    <span className="sp9-tie-main">
                      <b>
                        <O size={14} aria-hidden />
                        <bdi dir={numDir(t.other)}>{t.other.kind === 'company' ? (t.other.short ?? t.other.label) : t.other.label}</bdi>
                        <em>{t.name}</em>
                      </b>
                      <span>
                        {t.src.source} · <bdi className="mono">{t.src.ref}</bdi>
                      </span>
                    </span>
                    {t.src.conf ? <span className="sp9-conf num">{pct(t.src.conf)}</span> : <span />}
                  </button>
                  <button className="sp9-rec-btn" onClick={() => onLink(i)} aria-label={`${tr('Open the source record')}: ${t.src.title}`} title={tr('Open the source record')}>
                    <FileSearch size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
          {kind !== 'tender' && <p className="sp9-caveat"><Info size={14} />{own?.id === 'imaging' ? RING.note : tr('Shown for review. A link on its own is not a finding.')}</p>}
        </Sec>
      )}

      {kind !== 'tender' && tenders.length > 0 && (
        <Sec title={tr('Tenders and outcomes')} aside={<span className="sp9-count num">{tenders.length}</span>}>
          <ul className="sp9-list">
            {tenders.map((t) => (
              <li key={`${t.firm?.id ?? ''}${t.ref}`}>
                <div className="sp9-row is-static">
                  <span className="sp9-row-main">
                    <b className="mono">{t.ref}</b>
                    <span>
                      {t.firm && <>{t.firm.short ?? t.firm.label} · </>}
                      {t.what}
                    </span>
                  </span>
                  <span className={`sp9-state ${t.outcome}`}>{OUTCOME[t.outcome]}</span>
                  {t.tid ? (
                    <button className="sp9-file-btn" onClick={() => onOpenFile(t.tid)} aria-label={`${tr('Open tender file')} ${t.ref}`} title={tr('Open tender file')}>
                      <ArrowUpRight size={15} className="flip" />
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              </li>
            ))}
          </ul>
          {row && row.bids > tenders.length && <p className="sp9-note">{tr('{a} of {b} bids are in the sample', { a: tenders.length, b: row.bids })}</p>}
        </Sec>
      )}

      {node?.id === 'lam' && <Resolution />}
    </Shell>
  );
}

/** T-1162 as the storyline gives it; any other tender as the graph holds it. */
function TenderFacts({ node }: { node: GNode }) {
  if (node.id === 'h1162')
    return (
      <>
        <Figs
          items={[
            [tr('Bids received'), tr('{a} of {b} registered', { a: T1162.bids, b: T1162.registered })],
            [tr('Recommended'), <Money bn={T1162.bid} />],
            [tr('Comparable contracts'), <Money bn={T1162.comparable} />],
          ]}
        />
        <dl className="sp9-kv">
          <div>
            <dt>{tr('Buyer')}</dt>
            <dd>{T1162.buyer}</dd>
          </div>
          <div>
            <dt>{tr('Above comparable contracts')}</dt>
            <dd>
              <bdi>+{T1162.abovePct}%</bdi> · {AR ? `${T1162.above.toFixed(1)} مليار د.ع` : `IQD ${T1162.above.toFixed(1)} bn`}
            </dd>
          </div>
          <div>
            <dt>{tr('Signature planned')}</dt>
            <dd>{T1162.dates.signature}</dd>
          </div>
        </dl>
        <p className="sp9-caveat">
          <Info size={14} />
          {tr('A difference is a question for the committee, not a finding.')}
        </p>
      </>
    );
  const value = (node.sub ?? '').split(' · ')[1];
  const bids = LINKS.filter((l) => l.t === node.id && (l.kind === 'won' || l.kind === 'rec' || l.kind === 'bid')).length;
  return (
    <Figs
      items={[
        [tr('Value'), value ? <bdi>{value}</bdi> : '—'],
        [tr('Bids'), bids],
        [tr('Stage'), stageOf(node)],
      ]}
    />
  );
}

/** One company across six sources: the spellings, where each was read, and the keys that matched them. */
function Resolution() {
  const keys = (['registry', 'tax', 'address', 'phone'] as MatchKey[]).map((k) => ({ k, n: SPELLING_KEYS.filter((s) => s.includes(k)).length }));
  return (
    <Sec title={tr('Entity resolution')} aside={<span className="sp9-conf num">{pct(MATCH_CONFIDENCE)}</span>} className="sp9-res">
      <p className="sp9-res-lede">{tr('One company, matched across {n} spellings in {n} sources.', { n: SPELLINGS.length })}</p>
      <ul className="sp9-keys" aria-label={tr('Matched on')}>
        {keys.map(({ k, n }) => (
          <li key={k}>
            {MATCH_KEY_LABEL[k]} <span className="num">× {n}</span>
          </li>
        ))}
      </ul>
      <ol className="sp9-spell">
        {SPELLINGS.map((s, i) => (
          <li key={s.source}>
            <span className="sp9-spell-src">{s.source}</span>
            <b dir={s.dir} lang={s.dir === 'rtl' ? 'ar' : 'en'}>
              {s.text}
            </b>
            <span className="sp9-spell-on" title={SPELLING_KEYS[i].map((k) => MATCH_KEY_LABEL[k]).join(' · ')}>
              <bdi>{s.on}</bdi>
            </span>
          </li>
        ))}
      </ol>
    </Sec>
  );
}

/* ───────────────────────── one link ───────────────────────── */

function LinkView({ i, ring, onNode, onBack, onOpenFile }: { i: number; ring: Ring } & Go) {
  const l = LINKS[i];
  const a = nodeById(l.s)!;
  const b = nodeById(l.t)!;
  const rec = sourceOf(l);
  const own = ringOf(a.ring ?? b.ring) ?? ring;
  const t = a.kind === 'tender' ? a : b.kind === 'tender' ? b : undefined;
  return (
    <Shell
      back={<Back ring={own} onBack={onBack} />}
      head={
        <div className="sp9-i-title">
          <span className="sp9-i-kind">
            <FileSearch size={14} />
            {tr('Source record')} · {linkName(l)}
          </span>
          <h2>{rec.title}</h2>
          <span className="sp9-i-sub">{rec.source}</span>
        </div>
      }
      foot={<Actions tid={t?.tid ?? leadTender(own.id)?.tid} tref={t?.tid ? t.label : leadTender(own.id)?.label} ringId={own.id} onOpenFile={onOpenFile} />}
    >
      {rec.text && <p className="sp9-ev-text">{rec.text}</p>}
      <dl className="sp9-kv is-record">
        {rec.rows.map(([k, v], j) => (
          <div key={j}>
            <dt>{k}</dt>
            <dd>
              <bdi>{v}</bdi>
            </dd>
          </div>
        ))}
        <div>
          <dt>{tr('Reference')}</dt>
          <dd>
            <bdi className="mono">{rec.ref}</bdi> · {tr('Synthetic')}
          </dd>
        </div>
        <div>
          <dt>{rec.conf ? tr('Match confidence, illustrative') : tr('Recorded outcome')}</dt>
          <dd className="num">{rec.conf ? pct(rec.conf) : '—'}</dd>
        </div>
      </dl>
      <Sec title={tr('The two ends')}>
        <ul className="sp9-ties">
          {[a, b].map((n) => {
            const O = KIND_ICON[n.kind];
            return (
              <li key={n.id}>
                <button className="sp9-tie" onClick={() => onNode(n.id)}>
                  <i className={`sp9-tie-l ${lineClass(l.kind)}`} aria-hidden />
                  <span className="sp9-tie-main">
                    <b>
                      <O size={14} aria-hidden />
                      <bdi dir={numDir(n)}>{n.label}</bdi>
                    </b>
                    <span>{KIND_LABEL[n.kind]}</span>
                  </span>
                  <span />
                </button>
              </li>
            );
          })}
        </ul>
        <p className="sp9-caveat">
          <Info size={14} />
          {tr('Shown for review. A link on its own is not a finding.')}
        </p>
      </Sec>
    </Shell>
  );
}

