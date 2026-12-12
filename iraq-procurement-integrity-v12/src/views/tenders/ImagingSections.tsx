import { useState, type FocusEvent, type MouseEvent, type ReactNode } from 'react';
import { ArrowUpRight, Check, FileText, Info, Phone, ScanText, UserRound, X } from 'lucide-react';
import { markProps, TipRow, useChartTip, type ChartTip } from '../../components/charts/tip';
import { Tech } from '../../components/tech';
import { AiTag, Panel, useSize } from '../../components/ui';
import { CLARIFICATION, CLAUSE, COMPARABLES, DOCS, LINES, MATCH_CONFIDENCE, MODELS, PRICE_BASIS, REQUIREMENTS, RING, SPEC_FINDING, SPELLINGS, T1162, type PriceLine } from '../../data/imaging';
import { tenderRecord } from '../../data/tenderRecords';
import { arCount, fmtPct } from '../../lib/format';
import { AR, L, tr } from '../../lib/i18n';
import { toHash, useNav, follow } from '../../lib/route';
import { bn1, firmName, firmShort, iso } from './data';
import { Ev } from './parts';
import { Lifecycle } from './Lifecycle';

/** Arabic inside a left-to-right drawing keeps its own order only inside a right-to-left isolate */
const rtl = (s: string) => (AR ? `\u2067${s}\u2069` : s);
/** reference codes such as 2015-B-04417 keep their order inside Arabic text */
const isoCodes = (s: string) => (AR ? s.replace(/([0-9A-Z•][0-9A-Z•.]*(?:-[0-9A-Z•.]+)+)/g, '\u2066$1\u2069') : s);
import { SqlPeek } from './SqlPeek';

const REC = tenderRecord(T1162.id)!;
/** a unit price in IQD bn, as the storyline writes it: two decimals */
const u2 = (v: number) => v.toFixed(2);
const plus = (v: number) => iso(`+${v}%`);
const LANG_LABEL: Record<string, string> = { ar: L('Arabic', 'عربي'), en: L('English', 'إنجليزي'), 'ar+en': L('Arabic and English', 'عربي وإنجليزي') };

/* ───────────────────────── 1 · the timeline ───────────────────────── */

export function Process() {
  const { go } = useNav();
  return (
    <>
      <Lifecycle
        steps={REC.timeline}
        norms={REC.norms}
        note={REC.span}
        title={<Ev id="process">{tr('Procurement timeline')}</Ev>}
        extra={
          <div className="tn9-clar" data-ev="spec">
            <span className="tn9-clar-date">{DOCS.find((d) => d.id === 'clar')!.title}</span>
            <p>{CLARIFICATION}</p>
          </div>
        }
      />
      <Panel
        className="tf-card tn9-docs"
        title={tr('Documents in the file')}
        sub={tr('{n} documents, read in Arabic and English', { n: DOCS.length })}
        right={
          <a className="btn sm" href={toHash('documents', 'compare')} onClick={(e) => follow(e, () => go('documents', 'compare'))}>
            <ScanText size={13} />
            {tr('Open in Documents')}
          </a>
        }
      >
        <table className="tn9-t">
          <thead>
            <tr>
              <th>{tr('Date')}</th>
              <th>{tr('Document')}</th>
              <th>{tr('Language')}</th>
              <th className="r">{tr('Pages')}</th>
              <th>{tr('Form')}</th>
            </tr>
          </thead>
          <tbody>
            {DOCS.map((d) => (
              <tr key={d.id}>
                <td className="nw">{d.date}</td>
                <td>
                  <span className="tn9-doc">
                    <FileText size={14} />
                    <b>{d.title}</b>
                  </span>
                </td>
                <td className="nw">{LANG_LABEL[d.lang]}</td>
                <td className="r num">{d.pages}</td>
                <td className="muted">{d.kind}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </>
  );
}

/* ───────────────────────── 2 · the prices ───────────────────────── */

/** one scale for every line: the bid's unit price over the median of comparable contracts */
const RLO = 0.85;
const RHI = 1.8;

/** A price line against the comparable prices: the range of comparable unit prices where it is known, the median, the bid. */
function LineDots({ l, w = 240 }: { l: PriceLine; w?: number }) {
  const h = 22;
  const x = (r: number) => 6 + ((Math.min(RHI, Math.max(RLO, r)) - RLO) / (RHI - RLO)) * (w - 12);
  const r = l.unit / l.median;
  const far = l.pct > 20;
  return (
    <svg className="tn9-ld" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <line x1={6} x2={w - 6} y1={h / 2} y2={h / 2} className="ld-track" />
      {l.lo != null && l.hi != null && <rect x={x(l.lo / l.median)} y={3} width={Math.max(3, x(l.hi / l.median) - x(l.lo / l.median))} height={h - 6} rx={3} className="ld-range" />}
      <line x1={x(1)} x2={x(1)} y1={1} y2={h - 1} className="ld-mid" />
      <line x1={x(1)} x2={x(r)} y1={h / 2} y2={h / 2} className={`ld-gap ${far ? 'far' : ''}`} />
      <circle cx={x(r)} cy={h / 2} r={6} className={`ld-dot ${far ? 'far' : ''}`} />
    </svg>
  );
}

export function Prices() {
  const tip = useChartTip();
  const totBid = LINES.reduce((a, l) => a + l.total, 0);
  const totMed = LINES.reduce((a, l) => a + l.totalMedian, 0);
  const figs = [
    { k: 'bid', label: tr('Recommended bid'), v: T1162.bid, note: firmName(T1162.bidder) },
    { k: 'cmp', label: tr('At comparable prices'), v: T1162.comparable, note: tr('median unit prices of {n} contracts', { n: COMPARABLES.length }) },
    { k: 'diff', label: tr('Difference'), v: T1162.above, note: tr('{p} above comparable contracts', { p: plus(T1162.abovePct) }) },
    { k: 'est', label: tr('Ministry estimate'), v: T1162.estimate, note: tr('bid {p} above it', { p: plus(T1162.aboveEstimatePct) }) },
  ];
  return (
    <>
      <Panel className="tf-card tn9-prices-sec" serif title={<Ev id="bids">{tr('Bids and prices')}</Ev>} sub={tr('One bid, {b} suppliers registered', { b: T1162.registered })} right={<AiTag kind="sql" label={tr('Price check')} />}>
        <dl className="tn9-figs">
          {figs.map((f) => (
            <div key={f.k} className={f.k} data-ev={f.k === 'diff' ? 'price' : f.k === 'bid' ? 'single' : undefined}>
              <dt>{f.label}</dt>
              <dd>
                <b className="num">{bn1(f.v)}</b>
                <small>{tr('IQD bn')}</small>
              </dd>
              <dd className="tn9-fig-note">{f.note}</dd>
            </div>
          ))}
        </dl>

        <div className="tn9-lines-wrap" data-tour="tender-prices">
          <table className="tn9-t tn9-lines">
            <thead>
              <tr>
                <th>{tr('Price line')}</th>
                <th className="r">{tr('Qty')}</th>
                <th className="r">{tr('Bid, a unit')}</th>
                <th className="r">{tr('Median, a unit')}</th>
                <th className="tn9-ld-h">
                  <span>{tr('Bid against the comparable median')}</span>
                  <span className="tn9-ld-key">
                    <i className="k-range" /> {tr('range of comparable prices')}
                  </span>
                </th>
                <th className="r">{tr('Above')}</th>
                <th className="r">{tr('Bid total')}</th>
                <th className="r">{tr('At the median')}</th>
              </tr>
            </thead>
            <tbody>
              {LINES.map((l) => (
                <tr
                  key={l.id}
                  data-ev={l.id === 'mri' || l.id === 'ct' ? 'price' : undefined}
                  {...markProps<HTMLTableRowElement>(tip, () => (
                    <>
                      <b>{l.item}</b>
                      <TipRow color="var(--sev-critical)" label={tr('Bid, a unit')} value={<bdi className="num">{u2(l.unit)}</bdi>} />
                      <TipRow color="var(--gold)" label={tr('Median of comparable contracts')} value={<bdi className="num">{u2(l.median)}</bdi>} />
                      {l.lo != null && l.hi != null && <TipRow label={tr('Range of comparable prices')} value={<bdi className="num">{u2(l.lo)}–{u2(l.hi)}</bdi>} />}
                      <TipRow label={tr('Contracts that priced this line')} value={<bdi className="num">{l.n}</bdi>} />
                      <div className="tip-act">{tr('IQD bn, adjusted to December 2026')}</div>
                    </>
                  ), { label: `${l.item}: ${plus(l.pct)}` })}
                >
                  <td>
                    <b className="tn9-item">{l.item}</b>
                    <span className="tn9-item-n">{tr('{n} comparable contracts', { n: l.n })}</span>
                  </td>
                  <td className="r num">{l.qty}</td>
                  <td className="r num strong">{u2(l.unit)}</td>
                  <td className="r num">{u2(l.median)}</td>
                  <td>
                    <LineDots l={l} />
                  </td>
                  <td className={`r num pct ${l.pct > 20 ? 'far' : 'out'}`}>{plus(l.pct)}</td>
                  <td className="r num strong">{bn1(l.total)}</td>
                  <td className="r num">{bn1(l.totalMedian)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4}>
                  <b>{tr('All five lines')}</b>
                </td>
                <td className="tn9-tot-note">{tr('IQD {v} bn above comparable contracts', { v: bn1(totBid - totMed) })}</td>
                <td className="r num pct far">{plus(T1162.abovePct)}</td>
                <td className="r num strong">{bn1(totBid)}</td>
                <td className="r num strong">{bn1(totMed)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="tn9-basis">
          <Info size={14} />
          <span>
            {tr('IQD bn. Unit prices for the six systems of each kind; maintenance is one line for all twelve.')} {PRICE_BASIS}
          </span>
        </p>
        <SqlPeek text={tr('The same query reads every unit price in the bid against comparable contract lines since 2024.')} place="up" />
        {tip.el}
      </Panel>
      <Comparables />
    </>
  );
}

/** The 9 comparable contracts: every unit price they paid for an MRI and a CT system, beside the bid. */
function Comparables() {
  const [hot, setHot] = useState<string | null>(null);
  const tip = useChartTip();
  const mri = LINES.find((l) => l.id === 'mri')!;
  const ct = LINES.find((l) => l.id === 'ct')!;
  const strips = [
    { id: 'mri' as const, line: mri, lo: 3.6, hi: 6.2, ticks: [4, 4.5, 5, 5.5, 6] },
    { id: 'ct' as const, line: ct, lo: 1.8, hi: 3.0, ticks: [2, 2.25, 2.5, 2.75, 3] },
  ];
  return (
    <Panel className="tf-card tn9-comp" title={tr('{n} comparable contracts', { n: COMPARABLES.length })} sub={tr('Supply contracts for the same systems, 2024 to 2026')}>
      <div className="tn9-comp-body">
        <div className="tn9-strips">
          {strips.map((s) => (
            <CompStrip key={s.id} item={s.id} line={s.line} lo={s.lo} hi={s.hi} ticks={s.ticks} hot={hot} setHot={setHot} tip={tip} />
          ))}
        </div>
        <table className="tn9-t tn9-comp-t">
          <thead>
            <tr>
              <th>{tr('Contract')}</th>
              <th>{tr('Buyer')}</th>
              <th className="r">{tr('Year')}</th>
              <th className="r">{tr('MRI, a unit')}</th>
              <th className="r">{tr('CT, a unit')}</th>
            </tr>
          </thead>
          <tbody>
            {COMPARABLES.map((c) => (
              <tr key={c.id} className={hot === c.id ? 'on' : ''} onMouseEnter={() => setHot(c.id)} onMouseLeave={() => setHot(null)}>
                <td>
                  <bdi className="mono">{c.id}</bdi>
                </td>
                <td>{c.buyer}</td>
                <td className="r num">{c.year}</td>
                <td className="r num">{c.mri != null ? u2(c.mri) : <span className="muted">—</span>}</td>
                <td className="r num">{c.ct != null ? u2(c.ct) : <span className="muted">—</span>}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>
                <b>{tr('Median')}</b>
              </td>
              <td className="r num strong">{u2(mri.median)}</td>
              <td className="r num strong">{u2(ct.median)}</td>
            </tr>
            <tr className="bid">
              <td colSpan={3}>
                <b>{tr('T-1162, as bid')}</b>
              </td>
              <td className="r num strong">{u2(mri.unit)}</td>
              <td className="r num strong">{u2(ct.unit)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {tip.el}
    </Panel>
  );
}

/** One item's comparable unit prices on a number line: their range, their median, each contract, and the bid. */
function CompStrip({ item, line, lo, hi, ticks, hot, setHot, tip }: { item: 'mri' | 'ct'; line: PriceLine; lo: number; hi: number; ticks: number[]; hot: string | null; setHot: (id: string | null) => void; tip: ChartTip }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const W = Math.max(300, size.w);
  const H = 92;
  const cy = 42;
  const x = (v: number) => 14 + ((v - lo) / (hi - lo)) * (W - 28);
  const pts = COMPARABLES.filter((c) => c[item] != null).sort((a, b) => a[item]! - b[item]!);
  /* stack the dots that would touch */
  const placed: { id: string; x: number; y: number }[] = [];
  for (const c of pts) {
    const px = x(c[item]!);
    let y = cy;
    for (let i = 0; i < 9; i++) {
      y = cy + Math.ceil(i / 2) * 11 * (i % 2 ? -1 : 1);
      if (placed.every((d) => Math.hypot(d.x - px, d.y - y) >= 11)) break;
    }
    placed.push({ id: c.id, x: px, y });
  }
  const bx = x(line.unit);
  return (
    <figure className="tn9-strip-fig" data-ev="price">
      <figcaption>
        <b>{line.item}</b>
        <span>{tr('{n} contracts, {a} to {b}; median {m}', { n: pts.length, a: u2(line.lo!), b: u2(line.hi!), m: u2(line.median) })}</span>
      </figcaption>
      <div ref={ref} className="tn9-cstrip-box">
        {size.w > 0 && (
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="tn9-cstrip" role="group" aria-label={`${line.item}: ${tr('Range of comparable prices')} ${u2(line.lo!)}–${u2(line.hi!)}, ${tr('Bid, a unit')} ${u2(line.unit)}`}>
            <line x1={14} x2={W - 14} y1={70} y2={70} className="cs-axis" />
            {ticks.map((t) => (
              <g key={t} transform={`translate(${x(t)} 70)`}>
                <line y2={5} className="cs-axis" />
                <text y={19} textAnchor="middle" className="cs-tick">
                  {t.toFixed(t % 1 ? 2 : 0)}
                </text>
              </g>
            ))}
            <rect x={x(line.lo!) - 8} y={cy - 22} width={x(line.hi!) - x(line.lo!) + 16} height={44} rx={8} className="cs-range" />
            <line x1={x(line.median)} x2={x(line.median)} y1={cy - 26} y2={70} className="cs-mid" />
            <text x={x(line.median)} y={10} textAnchor="middle" className="cs-midlabel">
              {tr('Median')} {u2(line.median)}
            </text>
            <line x1={x(line.hi!) + 10} x2={bx - 10} y1={cy} y2={cy} className="cs-gap" />
            {placed.map((d) => {
              const c = COMPARABLES.find((k) => k.id === d.id)!;
              return (
                <g
                  key={d.id}
                  transform={`translate(${d.x} ${d.y})`}
                  className={`cs-dot ${hot === d.id ? 'on' : ''}`}
                  {...hoverMark(markProps<SVGGElement>(tip, () => (
                    <>
                      <b>{c.id}</b>
                      <TipRow label={c.buyer} value={<bdi className="num">{c.year}</bdi>} />
                      <TipRow color="var(--gold)" label={tr('Unit price, IQD bn')} value={<bdi className="num">{u2(c[item]!)}</bdi>} />
                    </>
                  ), { role: 'img', label: `${c.id}, ${c.buyer}: ${u2(c[item]!)}` }), () => setHot(d.id), () => setHot(null))}
                >
                  <circle r={9} className="cs-hit" />
                  <circle r={5} />
                </g>
              );
            })}
            <g transform={`translate(${bx} ${cy})`} className="cs-bid">
              <circle r={8} />
              <text y={-16} textAnchor={bx > W - 120 ? 'end' : 'middle'} x={bx > W - 120 ? 8 : 0} className="cs-bidlabel">
                {tr('Bid')} {u2(line.unit)} · {plus(line.pct)}
              </text>
            </g>
          </svg>
        )}
      </div>
    </figure>
  );
}

/** a mark that also lights its row in the table beside it */
function hoverMark<E extends Element>(m: ReturnType<typeof markProps<E>>, on: () => void, off: () => void) {
  return {
    ...m,
    onMouseEnter: (e: MouseEvent<E>) => {
      on();
      m.onMouseEnter(e);
    },
    onFocus: (e: FocusEvent<E>) => {
      on();
      m.onFocus(e);
    },
    onMouseLeave: () => {
      off();
      m.onMouseLeave();
    },
    onBlur: () => {
      off();
      m.onBlur();
    },
  };
}

/* ───────────────────────── 3 · the specification ───────────────────────── */

/** clause 2.4 with the two requirements only Model A meets marked, in either language */
function Marked({ text, marks }: { text: string; marks: string[] }) {
  const parts: ReactNode[] = [];
  let rest = text;
  let k = 0;
  for (const m of marks) {
    const at = rest.indexOf(m);
    if (at < 0) continue;
    parts.push(rest.slice(0, at));
    parts.push(
      <mark key={k++} className="tn9-mark">
        {m}
      </mark>,
    );
    rest = rest.slice(at + m.length);
  }
  parts.push(rest);
  return <>{parts}</>;
}

export function Spec() {
  const { go } = useNav();
  const clar = DOCS.find((d) => d.id === 'clar')!;
  return (
    <>
      <Panel
        className="tf-card tn9-clause"
        serif
        title={<Ev id="doc">{tr('Document analysis')}</Ev>}
        sub={tr('Clause {c}, {doc}, page {p} of {n}', { c: CLAUSE.no, doc: CLAUSE.doc, p: CLAUSE.page, n: CLAUSE.pages })}
        right={<Tech name="Document AI" state="prepared" note={tr('Read from the scanned Arabic specification in advance; no service is called now')} />}
      >
        <div className="tn9-clause-body" data-ev="spec">
          <div className="tn9-paper" lang="ar" dir="rtl">
            <div className="tn9-paper-head">
              <b>وزارة الصحة</b>
              <span>دفتر المواصفات الفنية، الجزء الثاني · المناقصة MOH-2026-T-1162</span>
            </div>
            <p>
              <Marked text={CLAUSE.ar} marks={['لا يقل عن 71 سم', 'يتصل بموصل مدمج في طاولة المريض']} />
            </p>
            <div className="tn9-paper-foot" dir="ltr">
              <span>
                {CLAUSE.page} / {CLAUSE.pages}
              </span>
              <span>{L('Synthetic document', 'وثيقة افتراضية')}</span>
            </div>
          </div>
          <div className="tn9-reading">
            <span className="tn9-reading-k">{tr('English reading')}</span>
            <p className="tn9-reading-en" lang="en" dir="ltr">
              <Marked text={CLAUSE.en} marks={['magnet bore no less than 71 cm', 'connecting through a connector built into the patient table']} />
            </p>
            <p className="tn9-reading-why">{SPEC_FINDING}</p>
          </div>
        </div>
      </Panel>

      <Panel className="tf-card tn9-models" title={tr('Models A to D against clause {c}', { c: CLAUSE.no })} sub={tr('The four 1.5 T models on the market, read from their public datasheets')}>
        <div className="tn9-models-body">
          <table className="tn9-t tn9-mt">
            <thead>
              <tr>
                <th>{tr('Requirement')}</th>
                <th>{tr('Clause asks')}</th>
                {MODELS.map((m) => (
                  <th key={m.id} className={m.id === 'A' ? 'is-a' : ''}>
                    {m.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {REQUIREMENTS.map((r) => (
                <tr key={r.id} className={r.id === 'bore' || r.id === 'connector' ? 'key' : ''}>
                  <td>
                    <b>{r.label}</b>
                  </td>
                  <td className="muted">{r.need}</td>
                  {MODELS.map((m) => (
                    <td key={m.id} className={`${m.id === 'A' ? 'is-a' : ''} ${m.meets[r.id] ? 'yes' : 'no'}`}>
                      <span className="tn9-meet">
                        {m.meets[r.id] ? <Check size={14} strokeWidth={2.6} aria-label={tr('Meets')} /> : <X size={14} strokeWidth={2.6} aria-label={tr('Does not meet')} />}
                        <bdi>{m.values[r.id]}</bdi>
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}>
                  <b>{tr('Meets clause {c}', { c: CLAUSE.no })}</b>
                </td>
                {MODELS.map((m) => {
                  const all = Object.values(m.meets).every(Boolean);
                  return (
                    <td key={m.id} className={`${m.id === 'A' ? 'is-a' : ''} ${all ? 'yes' : 'no'}`}>
                      <b>{all ? tr('Yes') : tr('No')}</b>
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td colSpan={2}>{tr('Distributors in Iraq')}</td>
                {MODELS.map((m) => (
                  <td key={m.id} className={`num ${m.id === 'A' ? 'is-a' : ''}`}>
                    {m.distributors}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
          <aside className="tn9-models-side">
            <div className="tn9-fact">
              <b>{tr('The one bidder is Model A’s sole distributor in Iraq')}</b>
              <span>{tr('{f} bid Model A. Its manufacturer’s authorisation is in the file.', { f: firmName(T1162.bidder) })}</span>
            </div>
            <div className="tn9-fact tn9-clar2" data-ev="spec">
              <span className="tn9-clar-date">{T1162.dates.clarification}</span>
              <b>{tr('A request to accept 70 cm was declined')}</b>
              <span>{CLARIFICATION}</span>
              <small>
                {clar.title} · {AR ? arCount(clar.pages, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة') : tr('{n} pages', { n: clar.pages })} · {clar.kind}
              </small>
            </div>
            <a className="btn" href={toHash('documents', 'compare')} onClick={(e) => follow(e, () => go('documents', 'compare'))}>
              <ScanText size={14} />
              {tr('Compare the clause and the datasheets in Documents')}
              <ArrowUpRight size={13} className="flip" />
            </a>
          </aside>
        </div>
      </Panel>
    </>
  );
}

/* ───────────────────────── 4 · the connected firms ───────────────────────── */

type K = 'lam' | 'nim' | 'ash' | 'sig' | 'ph';
const POS: Record<K, [number, number]> = { lam: [80, 150], nim: [270, 150], ash: [460, 150], sig: [270, 46], ph: [365, 236] };
const EDGES: [K, K, 'sig' | 'ph'][] = [
  ['sig', 'lam', 'sig'],
  ['sig', 'nim', 'sig'],
  ['sig', 'ash', 'sig'],
  ['ph', 'nim', 'ph'],
  ['ph', 'ash', 'ph'],
];

export function Parties() {
  const { go } = useNav();
  const tip = useChartTip();
  const [hot, setHot] = useState<K | null>(null);
  const lit = (k: K) => hot != null && (hot === k || EDGES.some(([a, b]) => (a === hot && b === k) || (b === hot && a === k)));
  const mark = (k: K, node: () => ReactNode, label: string) => hoverMark(markProps<SVGGElement>(tip, node, { role: 'img', label }), () => setHot(k), () => setHot(null));
  const tenders = [
    ...RING.earlier.map((e) => ({ id: e.id, title: e.title, value: e.value, cell: (f: string) => (f === e.winner ? 'won' : e.bidders.includes(f) ? 'bid' : 'none') })),
    { id: T1162.short, title: T1162.shortTitle, value: T1162.bid, cell: (f: string) => (f === T1162.bidder ? 'rec' : 'none') },
  ];
  const CELL: Record<string, string> = { won: tr('Won'), bid: L('Bid', 'تقدّم'), rec: tr('Recommended'), none: tr('Did not bid') };
  const openGraph = () => go('networks', null, null, { ring: RING.id });
  return (
    <>
      <Panel className="tf-card tn9-ring" serif title={<Ev id="parties">{tr('Bidder relationships')}</Ev>} sub={tr('The bidder and two firms that share its signatory')} right={<AiTag kind="graph" />}>
        <div className="tn9-ring-body">
          <div className="tn9-ring-graph" data-ev="linked">
            <svg viewBox="0 0 540 282" className={`tn9-mg ${hot ? 'has-hot' : ''}`} role="group" aria-label={tr('One signatory for Lamassu, Nimrud and Ashur; Nimrud and Ashur list the same phone')}>
              <g className="mg-e">
                {EDGES.map(([a, b, kind]) => (
                  <line key={a + b} x1={POS[a][0]} y1={POS[a][1]} x2={POS[b][0]} y2={POS[b][1]} className={`${kind} ${hot === a || hot === b ? 'on' : ''}`} />
                ))}
              </g>
              {(['lam', 'nim', 'ash'] as const).map((f) => (
                <g
                  key={f}
                  transform={`translate(${POS[f][0]} ${POS[f][1]})`}
                  className={`mg-firm ${f === T1162.bidder ? 'is-bidder' : ''} ${lit(f) ? 'on' : ''}`}
                  {...mark(
                    f,
                    () => (
                      <>
                        <b>{firmName(f)}</b>
                        <TipRow label={T1162.short} value={f === T1162.bidder ? tr('Recommended') : tr('Did not bid')} />
                        {RING.earlier.map((e) => (
                          <TipRow key={e.id} label={e.id} value={CELL[e.winner === f ? 'won' : 'bid']} />
                        ))}
                      </>
                    ),
                    firmName(f),
                  )}
                >
                  <circle r={30} className="mg-hit" />
                  <circle r={24} />
                  <text className="mg-name" y={44}>
                    {rtl(firmShort(f))}
                  </text>
                  {f === T1162.bidder && (
                    <text className="mg-role" y={62}>
                      {rtl(tr('Bidder on T-1162'))}
                    </text>
                  )}
                </g>
              ))}
              <g transform={`translate(${POS.sig[0]} ${POS.sig[1]})`} className={`mg-att sig ${lit('sig') ? 'on' : ''}`} {...mark('sig', () => (
                <>
                  <b>{tr('Authorised signatory')} · {RING.signatory}</b>
                  <TipRow label={tr('Signs for')} value={RING.firms.map(firmShort).join(AR ? '، ' : ', ')} />
                  <TipRow label={tr('Source')} value={tr('Company registry')} />
                </>
              ), `${tr('Authorised signatory')} ${RING.signatory}`)}>
                <rect x={-92} y={-22} width={184} height={44} rx={10} />
                <UserRound size={15} x={-80} y={-8} />
                <text x={6} y={-3} textAnchor="middle">
                  {rtl(tr('Authorised signatory'))}
                </text>
                <text x={6} y={13} textAnchor="middle" className="v">
                  {rtl(RING.signatory)}
                </text>
              </g>
              <g transform={`translate(${POS.ph[0]} ${POS.ph[1]})`} className={`mg-att ph ${lit('ph') ? 'on' : ''}`} {...mark('ph', () => (
                <>
                  <b>{tr('Same phone')} · <bdi>{RING.phone}</bdi></b>
                  <TipRow label={tr('Listed by')} value={`${firmShort('nim')} · ${firmShort('ash')}`} />
                  <TipRow label={tr('Source')} value={tr('Bid documents')} />
                </>
              ), `${tr('Same phone')} ${RING.phone}`)}>
                <rect x={-84} y={-22} width={168} height={44} rx={10} />
                <Phone size={14} x={-72} y={-7} />
                <text x={8} y={-3} textAnchor="middle">
                  {rtl(tr('Same phone'))}
                </text>
                <text x={8} y={13} textAnchor="middle" className="v ltr">
                  {RING.phone}
                </text>
              </g>
            </svg>
            {tip.el}
          </div>
          <div className="tn9-ring-side">
            <ul className="tn9-facts">
              {RING.facts.map((f) => (
                <li key={f}>
                  <i aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
            <p className="tn9-note">
              <Info size={14} />
              {RING.note}
            </p>
            <a className="btn primary" href={toHash('networks', null, null, { ring: RING.id })} onClick={(e) => follow(e, openGraph)}>
              {tr('Open in the supplier graph')}
              <ArrowUpRight size={14} className="flip" />
            </a>
          </div>
        </div>
      </Panel>

      <div className="tn9-two">
        <Panel className="tf-card tn9-earlier" title={tr('The imaging tenders between them')} sub={tr('Two earlier awards and T-1162')}>
          <table className="tn9-t tn9-et">
            <thead>
              <tr>
                <th>{tr('Tender')}</th>
                <th className="r">{tr('Value, IQD bn')}</th>
                {RING.firms.map((f) => (
                  <th key={f} className="c">
                    {firmShort(f)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tenders.map((t) => (
                <tr key={t.id} className={t.id === T1162.short ? 'now' : ''}>
                  <td>
                    <bdi className="mono">{t.id}</bdi>
                    <span>{t.title}</span>
                  </td>
                  <td className="r num">{bn1(t.value)}</td>
                  {RING.firms.map((f) => {
                    const c = t.cell(f);
                    return (
                      <td key={f} className="c">
                        <span className={`tn9-cell ${c}`}>{CELL[c]}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel className="tf-card tn9-spell" title={tr('One company, as each source spells it')} sub={tr('Matched on registry and tax numbers, phone and address · {p}', { p: fmtPct(MATCH_CONFIDENCE) })}>
          <ul className="tn9-spellings">
            {SPELLINGS.map((s) => (
              <li key={s.source}>
                <span className="tn9-sp-src">{s.source}</span>
                <b dir={s.dir} lang={s.dir === 'rtl' ? 'ar' : 'en'}>
                  {s.text}
                </b>
                <span className="tn9-sp-on">{isoCodes(s.on)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
