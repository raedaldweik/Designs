import { ArrowRight, ArrowUpRight, Check, FileSearch, Flag, Hourglass, Info, ScanText, TriangleAlert } from 'lucide-react';
import { ScoreRing } from '../components/charts/Charts';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, Rich, Score, SevChip, useNow, useSize } from '../components/ui';
import { APPROVALS } from '../data/cases';
import { indicatorById, METHOD_LABEL, PHASE_LABEL } from '../data/indicators';
import { ministryById, TOTALS } from '../data/ministries';
import { HERO, HERO_ID, independentPoints, lineItemPoints, tenderById, TENDERS, type Tender } from '../data/tenders';
import { countdown, daysLong, daysShort, fmtInt, fmtPct, iqd, usd } from '../lib/format';
import { AR, L, tr } from '../lib/i18n';

const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;
/** Bidders are lettered; Arabic uses its own first three letters. */
const letter = (k: string) => (AR ? ({ A: 'أ', B: 'ب', C: 'ج' } as Record<string, string>)[k] ?? k : k);

export function TenderFile({ id, onSelect, onOpenNetwork, onOpenCase }: { id: string; onSelect: (id: string) => void; onOpenNetwork: () => void; onOpenCase: () => void }) {
  const t = tenderById(id) ?? tenderById(HERO_ID)!;
  const full = t.id === HERO_ID;
  const m = ministryById(t.ministry);
  return (
    <div className="view tender">
      <aside className="panel tf-list">
        <header className="ph">
          <h3>{tr('Flagged tenders')}</h3>
          <span className="sp" />
          <span className="muted small num">{tr('{n} of {m}', { n: TENDERS.length, m: fmtInt(TOTALS.flagged) })}</span>
        </header>
        <ol>
          {TENDERS.map((x) => (
            <li key={x.id}>
              <button className={x.id === t.id ? 'on' : ''} onClick={() => onSelect(x.id)}>
                <Score value={x.score} size={17} />
                <span>
                  <b>{x.title}</b>
                  <em>
                    {ministryById(x.ministry).short} · {iqd(x.value)}
                  </em>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </aside>

      <article className="tf-file" key={t.id}>
        <header className="tf-head">
          <div className="tf-title">
            <div className="crumb">
              <FileSearch size={14} />
              <span>{tr('Tender file')}</span>
              <i />
              <span className="mono">{t.id}</span>
            </div>
            <h1 className="display">{t.title}</h1>
            {full && (
              <div className="tf-alt" lang={L('ar', 'en')}>
                {HERO.alt}
              </div>
            )}
            <div className="tf-meta">
              <MinistryLogo id={t.ministry} size={30} />
              <span>
                {m.name} · {t.place}
              </span>
              <span className="chip">{full ? HERO.method : tr('Sample record')}</span>
              <span className="chip">{t.stage}</span>
              {full && (
                <span className="chip blue">
                  {tr('Case')} <span className="en">{HERO.caseId}</span>
                </span>
              )}
            </div>
          </div>
          <ScoreBlock t={t} full={full} onOpenCase={onOpenCase} />
        </header>

        {full ? (
          <FullFile onOpenNetwork={onOpenNetwork} onOpenCase={onOpenCase} />
        ) : (
          <SummaryFile t={t} onOpenHero={() => onSelect(HERO_ID)} />
        )}
      </article>
    </div>
  );
}

function ScoreBlock({ t, full, onOpenCase }: { t: Tender; full: boolean; onOpenCase: () => void }) {
  const now = useNow();
  const left = countdown((HERO.deadline - now) / 1000);
  return (
    <div className="tf-score">
      <ScoreRing score={t.score} size={112} />
      <div className="tf-score-figs">
        <div className="stat-label">{tr('Contract value')}</div>
        <div className="stat-val">
          <Money bn={t.value} />
        </div>
        <div className="muted small">
          {usd(t.value)}
          {full && <> · {tr('estimate {v}', { v: iqd(HERO.estimate) })}</>}
        </div>
        {full ? (
          <div className="tf-clock">
            <Hourglass size={13} />
            <span>
              {tr('Objection period closes in')}
              <b className="num">
                {AR ? daysLong(left.d) : `${left.d}d`} <span className="en">{left.clock}</span>
              </b>
            </span>
          </div>
        ) : (
          <div className="tf-clock quiet">
            <SevChip sev={t.sev} />
          </div>
        )}
      </div>
      {full && (
        <button className="btn primary" onClick={onOpenCase}>
          {tr('Open case')} <ArrowUpRight size={14} className="flip" />
        </button>
      )}
    </div>
  );
}

/* ───────────────────────── the full file ───────────────────────── */

function FullFile({ onOpenNetwork, onOpenCase }: { onOpenNetwork: () => void; onOpenCase: () => void }) {
  return (
    <>
      <Lifecycle />
      <div className="tf-grid">
        <div className="tf-main">
          <Bids />
          <Evidence />
        </div>
        <aside className="tf-side">
          <Drivers />
          <Connected onOpenNetwork={onOpenNetwork} />
          <Panel title={tr('Prepared for an officer')} right={<AiTag kind="agent" />}>
            <ul className="tf-next">
              {APPROVALS.map((a) => (
                <li key={a.id}>
                  <Check size={13} />
                  <div>
                    <b>{a.title}</b>
                    <span>{a.effect}</span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="pb">
              <button className="btn gold" style={{ width: '100%' }} onClick={onOpenCase}>
                {tr('Review and decide')} <ArrowRight size={14} className="flip" />
              </button>
            </div>
          </Panel>
          <p className="lead-note">
            <Info size={13} />
            <span>
              <b>{tr('Leads, not findings.')}</b> {tr('Every indicator here is a reason to look closer. None of them is a conclusion about any company or person.')}
            </span>
          </p>
        </aside>
      </div>
    </>
  );
}

function Lifecycle() {
  const steps = HERO.timeline;
  return (
    <section className="panel tf-life">
      <header className="tf-sec">
        <h2>{tr('From plan to signature')}</h2>
        <span className="muted">{tr('117 days so far. Three steps carry an indicator.')}</span>
        <span className="sp" />
        <AiTag kind="sql" label={tr('Timeline')} />
      </header>
      <ol className="life">
        {steps.map((s, i) => {
          const gap = i > 0 ? s.day - steps[i - 1].day : 0;
          return (
            <li key={s.label} className={`${s.flag ? (s.atNode ? 'flagged-node' : 'flagged') : ''} ${s.now ? 'now' : ''} ${s.future ? 'future' : ''}`}>
              {i > 0 && <span className="life-gap num">{daysShort(gap)}</span>}
              {s.flag && (
                <span className={`life-flag ${s.atNode ? 'at-node' : ''}`}>
                  <TriangleAlert size={11} strokeWidth={2.4} />
                  {s.flagText}
                </span>
              )}
              <i className="life-dot" />
              <time>{s.at}</time>
              <b>{s.label}</b>
            </li>
          );
        })}
      </ol>
      <div className="norms">
        {HERO.norms.map((n) => {
          const max = Math.max(n.here, n.norm) * 1.12;
          const worse = n.highIsWorse ? n.here > n.norm : n.here < n.norm;
          return (
            <div key={n.label} className="norm">
              <div className="stat-label">{n.label}</div>
              <div className="norm-row">
                <b className={`num ${worse ? 'bad' : ''}`}>
                  {n.here}
                  <small>{n.unit}</small>
                </b>
                <span>
                  {tr('comparable tenders')}{' '}
                  <b className="num">
                    {n.norm}
                    {n.unit}
                  </b>
                </span>
              </div>
              <div className="norm-bar">
                <i style={{ width: `${(n.here / max) * 100}%` }} />
                <u style={{ insetInlineStart: `${(n.norm / max) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Bids() {
  const win = HERO.bids[0].price;
  return (
    <Panel className="tf-card" serif title={tr('Three bids, one pattern')} sub={tr('Prices in IQD bn')} right={<AiTag kind="ml" label={tr('Bid pattern')} />}>
      <div className="tf-tablewrap">
        <table className="tf-table">
          <thead>
            <tr>
              <th>{tr('Bidder')}</th>
              <th className="r">{tr('Bid price')}</th>
              <th className="r">{tr('Vs winner')}</th>
              <th className="r">{tr('Technical')}</th>
              <th>{tr('Registered')}</th>
              <th>{tr('Links found')}</th>
            </tr>
          </thead>
          <tbody>
            {HERO.bids.map((b) => (
              <tr key={b.id} className={b.win ? 'win' : ''}>
                <td>
                  <span className="bid-cell">
                    <span className="bid-id">{letter(b.id)}</span>
                    <span className="bid-name">
                      <b>{b.name}</b>
                      <span className="alt" lang={L('ar', 'en')}>{b.alt}</span>
                    </span>
                  </span>
                </td>
                <td className="r num">
                  <b>{b.price.toFixed(1)}</b>
                </td>
                <td className="r num">{b.win ? <span className="chip warn">{tr('Recommended')}</span> : <span className="en">+{fmtPct(b.price / win - 1, 1)}</span>}</td>
                <td className="r num">{b.tech}</td>
                <td className={b.fresh ? 'bad' : ''}>{b.registered}</td>
                <td className="wrap">
                  <span className="bid-notes">
                    {b.notes.map((n) => (
                      <span key={n} className="chip sev high">
                        {n}
                      </span>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tf-charts">
        <figure>
          <figcaption>
            <b>{tr('Unit prices, line by line')}</b>
            <span>{tr('Bidder B against the winner across {n} lines of the bill of quantities', { n: HERO.lineItems })}</span>
          </figcaption>
          <LineItemScatter />
          <p className="fig-note">
            <Rich text={tr('Independent bids scatter. These sit on one line: B is **{p}** above A on almost every item, correlation **{r}**.', { p: fmtPct(HERO.ratioB - 1, 1), r: HERO.corr })} />
          </p>
        </figure>
        <figure>
          <figcaption>
            <b>{tr('Price against comparable contracts')}</b>
            <span>{tr('Cost per MVA for twelve 132 kV substations since 2023, benchmark = 100')}</span>
          </figcaption>
          <Comparables />
          <p className="fig-note">
            <Rich text={tr('The recommended bid is **31%** above the benchmark and **16%** above the dearest comparable contract.')} />
          </p>
        </figure>
      </div>
    </Panel>
  );
}

function LineItemScatter() {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const h = 210;
  const pad = { l: 30, r: 10, t: 8, b: 26 };
  const x = (v: number) => pad.l + v * (w - pad.l - pad.r);
  const y = (v: number) => h - pad.b - (v / 1.06) * (h - pad.t - pad.b);
  const pts = lineItemPoints(HERO.ratioB, 417);
  const cloud = independentPoints(99);
  return (
    <div ref={ref} className="chart" style={{ height: h }}>
      {w > 0 && (
        <svg width={w} height={h} role="img" aria-label={tr('Scatter of unit prices: bidder B against bidder A')}>
          <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} className="axis" />
          <line x1={pad.l} x2={pad.l} y1={pad.t} y2={h - pad.b} className="axis" />
          <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} className="grid" strokeDasharray="3 4" />
          {cloud.map((p, i) => (
            <circle key={`c${i}`} cx={x(p.x)} cy={y(p.y)} r={2.4} fill="#6b6861" opacity={0.8} />
          ))}
          {pts.map((p, i) => (
            <circle key={i} cx={x(p.x)} cy={y(p.y)} r={2.3} fill="var(--sev-high)" opacity={0.9} />
          ))}
          <text x={w - pad.r} y={h - 8} className="tick" textAnchor="end">
            {tr("Winner's unit price →")}
          </text>
          <text x={pad.l + 8} y={pad.t + 8} className="tick">
            {tr("↑ Bidder B's unit price")}
          </text>
        </svg>
      )}
      <div className="legend fig-legend">
        <span>
          <i style={{ background: 'var(--sev-high)', borderRadius: '50%' }} />
          {tr('This tender')}
        </span>
        <span>
          <i style={{ background: '#6b6861', borderRadius: '50%' }} />
          {tr('Typical independent bids')}
        </span>
        <span>
          <i style={{ height: 0, borderTop: '1.5px dashed var(--text-3)', background: 'none', borderRadius: 0 }} />
          {tr('Equal price')}
        </span>
      </div>
    </div>
  );
}

function Comparables() {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const h = 210;
  const pad = { l: 14, r: 22, t: 60, b: 44 };
  const lo = 80;
  const hi = 140;
  const x = (v: number) => pad.l + ((v - lo) / (hi - lo)) * (w - pad.l - pad.r);
  const cy = h - pad.b - 22;
  const here = Math.round((HERO.bids[0].price / HERO.benchmark) * 100);
  return (
    <div ref={ref} className="chart" style={{ height: h }}>
      {w > 0 && (
        <svg width={w} height={h} role="img" aria-label={tr('Dot strip of comparable contract prices')}>
          <rect x={x(88)} y={cy - 16} width={x(113) - x(88)} height={32} rx={8} fill="rgba(255,244,224,.06)" stroke="var(--line)" />
          <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} className="axis" />
          {[80, 100, 120, 140].map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={h - pad.b} y2={h - pad.b + 5} className="axis" />
              <text x={x(t)} y={h - pad.b + 18} className="tick" textAnchor="middle">
                {t}
              </text>
            </g>
          ))}
          <line x1={x(100)} x2={x(100)} y1={cy - 16} y2={h - pad.b} stroke="var(--text-3)" strokeDasharray="2 3" />
          <text x={x(100)} y={h - pad.b + 32} className="tick" textAnchor="middle">
            {tr('benchmark')}
          </text>
          {HERO.comparables.map((v, i) => (
            <circle key={i} cx={x(v)} cy={cy + ((i % 3) - 1) * 7} r={4.5} fill="#b6b2a8" opacity={0.85} stroke="var(--surface)" strokeWidth={1.5} />
          ))}
          <text x={x(88)} y={cy - 24} className="tick" textAnchor="start">
            {tr('12 comparable contracts')}
          </text>
          <line x1={x(here)} x2={x(here)} y1={cy - 26} y2={cy + 14} stroke="var(--sev-critical)" strokeWidth={1.5} />
          <circle cx={x(here)} cy={cy} r={7} fill="var(--sev-critical)" stroke="var(--surface)" strokeWidth={2} />
          <text x={x(here)} y={cy - 46} className="val" textAnchor="middle" style={{ fill: 'var(--text)', fontSize: 12 }}>
            {tr('This tender')}
          </text>
          <text x={x(here)} y={cy - 32} className="val" textAnchor="middle" style={{ fill: 'var(--sev-critical)', fontSize: 12 }}>
            {here}
          </text>
        </svg>
      )}
    </div>
  );
}

const CLAUSES: { n: string; ar: string; mark?: 'spec' | 'time' }[] = [
  { n: '٤-٢-١', ar: 'تُصمَّم المحطة للعمل في درجة حرارة محيطة تصل إلى (٥٥) درجة مئوية.' },
  { n: '٤-٢-٢', ar: 'تكون جميع المعدات مطابقة للمواصفة القياسية IEC 62271-203.' },
  { n: '٤-٢-٣', ar: 'تكون المحطات الغازية المعزولة جهد (١٣٢) ك.ف من الطراز KT-145G حصراً، ولا تُقبل البدائل المماثلة.', mark: 'spec' },
  { n: '٤-٢-٤', ar: 'تُرفق مع العطاء شهادة فحص نوعي صادرة خلال سنة ٢٠٢٤ عن مختبر الشركة المصنِّعة نفسها.', mark: 'spec' },
  { n: '٤-٢-٥', ar: 'مدة تقديم العطاءات (٩) أيام من تاريخ نشر الإعلان.', mark: 'time' },
  { n: '٤-٢-٦', ar: 'يلتزم المقاول بتدريب كوادر الوزارة على التشغيل والصيانة.' },
];
const FINDINGS: { clause: string; mark: 'spec' | 'time'; quote: string; why: string }[] = [
  {
    clause: '4.2.3', mark: 'spec',
    quote: L('The 132 kV gas-insulated substations shall be model KT-145G only; equivalent alternatives are not accepted.', 'تكون المحطات الغازية المعزولة جهد (132) ك.ف من الطراز KT-145G حصراً، ولا تُقبل البدائل المماثلة.'),
    why: L('Names a single model and rules out equivalents.', 'تسمّي طرازاً واحداً وتستبعد البدائل المماثلة.'),
  },
  {
    clause: '4.2.4', mark: 'spec',
    quote: L("Bids shall include a type-test certificate issued in 2024 by the manufacturer's own laboratory.", 'تُرفق مع العطاء شهادة فحص نوعي صادرة خلال سنة 2024 عن مختبر الشركة المصنِّعة نفسها.'),
    why: L('One bidder held a certificate with that date and origin.', 'متقدم واحد فقط يملك شهادة بهذا التاريخ ومن هذا المصدر.'),
  },
  {
    clause: '4.2.5', mark: 'time',
    quote: L('Bids are due nine days after the notice is published.', 'مدة تقديم العطاءات (9) أيام من تاريخ نشر الإعلان.'),
    why: L('Comparable tenders allow a median of 34 days.', 'المناقصات المماثلة تمنح 34 يوماً في الوسيط.'),
  },
];

function Evidence() {
  return (
    <Panel
      className="tf-card"
      serif
      title={tr('What the document says')}
      sub={tr('{n} pages read in Arabic', { n: HERO.docPages })}
      right={
        <>
          <AiTag kind="doc" />
          <AiTag kind="genai" />
        </>
      }
    >
      <div className="tf-evidence">
        <div className="paper-wrap">
          <div className="paper" lang="ar" dir="rtl">
            <div className="paper-head">
              <b>جمهورية العراق</b>
              <b>وزارة الكهرباء</b>
              <span>وثيقة المناقصة العامة رقم (٤١٧) لسنة ٢٠٢٦</span>
            </div>
            <h4>القسم الرابع — المواصفات الفنية</h4>
            {CLAUSES.map((c) => (
              <p key={c.n} className={c.mark ? `hl ${c.mark}` : ''}>
                <span className="cl-n">{c.n}</span>
                <span>{c.ar}</span>
              </p>
            ))}
            <div className="paper-foot" dir="ltr">
              <span>47 / {HERO.docPages}</span>
              <span>{L('Synthetic document', 'وثيقة تجريبية')}</span>
            </div>
          </div>
        </div>
        <div className="findings">
          {FINDINGS.map((f) => (
            <div key={f.clause} className={`finding ${f.mark}`}>
              <div className="finding-head">
                <span className="finding-n">
                  {tr('Clause')} <span className="en num">{f.clause}</span>
                </span>
                <span className="chip sev high">
                  <Flag size={10} strokeWidth={2.4} />
                  {indicatorById(f.mark === 'spec' ? 'spec' : 'window').name}
                </span>
              </div>
              <blockquote>{f.quote}</blockquote>
              <p>{f.why}</p>
            </div>
          ))}
          <div className="match">
            <ScanText size={15} />
            <div>
              <b>{tr("Clause 4.2.3 repeats the winner's technical offer")}</b>
              <span>{tr('The same model name and the same sentence order appear in both documents.')}</span>
              <div className="match-bar">
                <i style={{ width: `${HERO.docMatch * 100}%` }} />
              </div>
            </div>
            <b className="num match-n">{fmtPct(HERO.docMatch)}</b>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function Drivers() {
  const max = Math.max(...HERO.drivers.map((d) => d.pts));
  return (
    <Panel className="raised" title={tr('What drives the score')} right={<AiTag kind="ml" label={tr('Explained')} />}>
      <ul className="drivers">
        <li className="base">
          <span>{tr('Starting point for this ministry and value band')}</span>
          <b className="num">{HERO.base}</b>
        </li>
        {HERO.drivers.map((d) => {
          const ind = indicatorById(d.id);
          return (
            <li key={d.id}>
              <div className="drv-top">
                <b>{ind.name}</b>
                <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
                <span className="sp" />
                <b className="num pts en">+{d.pts}</b>
              </div>
              <div className="drv-bar">
                <i style={{ width: `${(d.pts / max) * 100}%` }} />
              </div>
              <span className="drv-note">{d.note}</span>
            </li>
          );
        })}
        <li className="total">
          <span>{tr('Risk score')}</span>
          <Score value={HERO.base + HERO.drivers.reduce((a, d) => a + d.pts, 0)} size={24} />
        </li>
      </ul>
    </Panel>
  );
}

/** The three bidders and what they share: a small, hand-placed excerpt of the network. */
function Connected({ onOpenNetwork }: { onOpenNetwork: () => void }) {
  const N = { A: [52, 44], B: [164, 118], C: [276, 44], dir: [80, 132], addr: [150, 30], phone: [244, 132] } as const;
  const edge = (a: keyof typeof N, b: keyof typeof N) => <line x1={N[a][0]} y1={N[a][1]} x2={N[b][0]} y2={N[b][1]} />;
  return (
    <Panel title={tr('Connected parties')} right={<AiTag kind="graph" />}>
      <div className="pb">
        <svg className="mini-graph" viewBox="0 0 328 170" role="img" aria-label={tr('Bidders A and B share a director and an address; B and C share a phone number')}>
          <g className="mg-edges">
            {edge('A', 'dir')}
            {edge('B', 'dir')}
            {edge('A', 'addr')}
            {edge('B', 'addr')}
            {edge('B', 'phone')}
            {edge('C', 'phone')}
          </g>
          {(['A', 'B', 'C'] as const).map((k) => (
            <g key={k} transform={`translate(${N[k][0]} ${N[k][1]})`} className="mg-co">
              <circle r={17} />
              <text dy="0.36em">{letter(k)}</text>
            </g>
          ))}
          {(
            [
              ['dir', tr('Director'), L('H. J. A.', 'ح. ج. ع.')],
              ['addr', tr('Address'), L('Al-Ashar', 'العشار')],
              ['phone', tr('Phone'), '•• 4471'],
            ] as [keyof typeof N, string, string][]
          ).map(([k, a, b]) => (
            <g key={k} transform={`translate(${N[k][0]} ${N[k][1]})`} className="mg-at">
              <rect x={-36} y={-17} width={72} height={34} rx={8} />
              <text y={-3}>{a}</text>
              <text y={10} className="s">
                {b}
              </text>
            </g>
          ))}
        </svg>
        <p className="mg-note">
          <Rich text={tr('The winner **A** and the second bidder **B** share a director and an address. **B** and **C** list the same phone number. All three belong to a group of four firms with six awards since March 2025.')} />
        </p>
        <button className="btn" style={{ width: '100%' }} onClick={onOpenNetwork}>
          {tr('Open the network')} <ArrowUpRight size={14} className="flip" />
        </button>
      </div>
    </Panel>
  );
}

/* ───────────────────────── summary for the other sample files ───────────────────────── */

function SummaryFile({ t, onOpenHero }: { t: Tender; onOpenHero: () => void }) {
  return (
    <div className="tf-summary">
      <Panel className="tf-card" serif title={tr('Indicators on this file')} sub={t.lead}>
        <ul className="sum-flags">
          {t.flags.map((f) => {
            const ind = indicatorById(f);
            return (
              <li key={f}>
                <Flag size={14} strokeWidth={2.2} />
                <div>
                  <b>{ind.name}</b>
                  <span>{ind.what}</span>
                </div>
                <span className="chip">{PHASE_LABEL[ind.phase]}</span>
                <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
              </li>
            );
          })}
        </ul>
      </Panel>
      <div className="panel sum-note">
        <Info size={15} />
        <div>
          <b>{tr('This is a short sample record.')}</b>
          <span>{tr('The complete evidence view, with the timeline, bids, document reading and network, is built out for one file in this demonstration.')}</span>
        </div>
        <button className="btn gold" onClick={onOpenHero}>
          {tr('Open the full file')} <ArrowRight size={14} className="flip" />
        </button>
      </div>
    </div>
  );
}
