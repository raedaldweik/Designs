import { ArrowRight, ArrowUpRight, Check, Flag, Hourglass, Info, ScanText, TriangleAlert } from 'lucide-react';
import { ScoreRing } from '../components/charts/Charts';
import { MinistryGlyph } from '../components/ministry';
import { RosetteBand } from '../components/Seal';
import { AiTag, Money, Panel, Score, SevChip, SimTag, useNow, useSize } from '../components/ui';
import { APPROVALS } from '../data/cases';
import { indicatorById, METHOD_LABEL } from '../data/indicators';
import { ministryById } from '../data/ministries';
import { HERO, HERO_ID, independentPoints, lineItemPoints, tenderById, TENDERS, type Tender } from '../data/tenders';
import { countdown, fmtPct, iqd, usd } from '../lib/format';

const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;

export function TenderFile({ id, onSelect, onOpenNetwork, onOpenCase }: { id: string; onSelect: (id: string) => void; onOpenNetwork: () => void; onOpenCase: () => void }) {
  const t = tenderById(id) ?? tenderById(HERO_ID)!;
  const full = t.id === HERO_ID;
  const m = ministryById(t.ministry);
  return (
    <div className="view tender">
      <aside className="panel tf-list">
        <header className="ph">
          <h3>Flagged tenders</h3>
          <span className="sp" />
          <span className="muted small num">{TENDERS.length} of 1,204</span>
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
            <div className="eyebrow">
              Tender file <span className="mono">{t.id}</span>
            </div>
            <h1 className="display">{t.title}</h1>
            {full && (
              <div className="tf-ar ar" lang="ar">
                {HERO.ar}
              </div>
            )}
            <div className="tf-meta">
              <MinistryGlyph id={t.ministry} size={26} />
              <span>
                {m.en} · {t.place}
              </span>
              <span className="chip">{full ? HERO.method : 'Sample record'}</span>
              <span className="chip">{t.stage}</span>
              {full && <span className="chip blue">Case {HERO.caseId}</span>}
            </div>
          </div>
          <ScoreBlock t={t} full={full} onOpenCase={onOpenCase} />
        </header>
        <RosetteBand />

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
        <div className="stat-label">Contract value</div>
        <div className="stat-val">
          <Money bn={t.value} />
        </div>
        <div className="muted small">
          {usd(t.value)}
          {full && <> · estimate {iqd(HERO.estimate)}</>}
        </div>
        {full ? (
          <div className="tf-clock">
            <Hourglass size={13} />
            <span>
              Objection period closes in
              <b className="num">
                {left.d}d {left.clock}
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
          Open case <ArrowUpRight size={14} />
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
          <Panel title="Prepared for an officer" right={<AiTag kind="agent" />}>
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
                Review and decide <ArrowRight size={14} />
              </button>
            </div>
          </Panel>
          <p className="lead-note">
            <Info size={13} />
            <span>
              <b>Leads, not findings.</b> Every indicator here is a reason to look closer. None of them is a conclusion about any company or person.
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
    <section className="tf-life">
      <header className="tf-sec">
        <h2 className="display">From plan to signature</h2>
        <span className="muted">117 days so far. Three steps carry an indicator.</span>
        <span className="sp" />
        <AiTag kind="sql" label="Timeline" />
      </header>
      <ol className="life">
        {steps.map((s, i) => {
          const gap = i > 0 ? s.day - steps[i - 1].day : 0;
          return (
            <li key={s.label} className={`${s.flag ? (s.atNode ? 'flagged-node' : 'flagged') : ''} ${s.now ? 'now' : ''} ${s.future ? 'future' : ''}`}>
              {i > 0 && <span className="life-gap num">{gap} d</span>}
              {s.flag && (
                <span className={`life-flag ${s.atNode ? 'at-node' : ''}`}>
                  <TriangleAlert size={11} strokeWidth={2.4} />
                  {s.flagText}
                </span>
              )}
              <i className="life-dot" />
              <time className="mono">{s.at}</time>
              <b>{s.label}</b>
            </li>
          );
        })}
      </ol>
      <div className="norms">
        {HERO.norms.map((n) => {
          const max = Math.max(n.here, n.norm) * 1.12;
          const worse = n.label.startsWith('Price') ? n.here > n.norm : n.here < n.norm;
          return (
            <div key={n.label} className="norm">
              <div className="stat-label">{n.label}</div>
              <div className="norm-row">
                <b className={`num ${worse ? 'bad' : ''}`}>
                  {n.here}
                  <small>{n.unit}</small>
                </b>
                <span>
                  comparable tenders{' '}
                  <b className="num">
                    {n.norm}
                    {n.unit}
                  </b>
                </span>
              </div>
              <div className="norm-bar">
                <i style={{ width: `${(n.here / max) * 100}%` }} />
                <u style={{ left: `${(n.norm / max) * 100}%` }} />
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
    <Panel className="bare" serif title="Three bids, one pattern" sub="Prices in IQD bn" right={<AiTag kind="ml" label="Bid pattern" />}>
      <div className="tf-tablewrap">
        <table className="tf-table">
          <thead>
            <tr>
              <th>Bidder</th>
              <th className="r">Bid price</th>
              <th className="r">Vs winner</th>
              <th className="r">Technical</th>
              <th>Registered</th>
              <th>Links found</th>
            </tr>
          </thead>
          <tbody>
            {HERO.bids.map((b, i) => (
              <tr key={b.id} className={i === 0 ? 'win' : ''}>
                <td>
                  <span className="bid-id">{b.id}</span>
                  <span className="bid-name">
                    <b>{b.name}</b>
                    <span className="ar" lang="ar">{b.ar}</span>
                  </span>
                </td>
                <td className="r num">
                  <b>{b.price.toFixed(1)}</b>
                </td>
                <td className="r num">{i === 0 ? <span className="chip warn">Recommended</span> : `+${fmtPct(b.price / win - 1, 1)}`}</td>
                <td className="r num">{b.tech}</td>
                <td className={i === 0 ? 'bad' : ''}>{b.registered}</td>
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
            <b>Unit prices, line by line</b>
            <span>Bidder B against the winner across {HERO.lineItems} lines of the bill of quantities</span>
          </figcaption>
          <LineItemScatter />
          <p className="fig-note">
            Independent bids scatter. These sit on one line: B is <b>{fmtPct(HERO.ratioB - 1, 1)}</b> above A on almost every item, correlation <b>{HERO.corr}</b>.
          </p>
        </figure>
        <figure>
          <figcaption>
            <b>Price against comparable contracts</b>
            <span>Cost per MVA for twelve 132 kV substations since 2023, benchmark = 100</span>
          </figcaption>
          <Comparables />
          <p className="fig-note">
            The recommended bid is <b>31%</b> above the benchmark and <b>16%</b> above the dearest comparable contract.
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
        <svg width={w} height={h} role="img" aria-label="Scatter of unit prices: bidder B against bidder A">
          <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} className="axis" />
          <line x1={pad.l} x2={pad.l} y1={pad.t} y2={h - pad.b} className="axis" />
          <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} className="grid" strokeDasharray="3 4" />
          {cloud.map((p, i) => (
            <circle key={`c${i}`} cx={x(p.x)} cy={y(p.y)} r={2.4} fill="#5d6884" opacity={0.8} />
          ))}
          {pts.map((p, i) => (
            <circle key={i} cx={x(p.x)} cy={y(p.y)} r={2.3} fill="var(--sev-high)" opacity={0.9} />
          ))}
          <text x={w - pad.r} y={h - 8} className="tick" textAnchor="end">
            Winner's unit price →
          </text>
          <text x={pad.l + 8} y={pad.t + 8} className="tick">
            ↑ Bidder B's unit price
          </text>
        </svg>
      )}
      <div className="legend fig-legend">
        <span>
          <i style={{ background: 'var(--sev-high)', borderRadius: '50%' }} />
          This tender
        </span>
        <span>
          <i style={{ background: '#5d6884', borderRadius: '50%' }} />
          Typical independent bids
        </span>
        <span>
          <i style={{ height: 0, borderTop: '1.5px dashed var(--text-3)', background: 'none', borderRadius: 0 }} />
          Equal price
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
        <svg width={w} height={h} role="img" aria-label="Dot strip of comparable contract prices">
          <rect x={x(88)} y={cy - 16} width={x(113) - x(88)} height={32} rx={8} fill="rgba(176,200,255,.06)" stroke="var(--line)" />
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
            benchmark
          </text>
          {HERO.comparables.map((v, i) => (
            <circle key={i} cx={x(v)} cy={cy + ((i % 3) - 1) * 7} r={4.5} fill="var(--s1)" opacity={0.9} stroke="var(--surface)" strokeWidth={1.5} />
          ))}
          <text x={x(88)} y={cy - 24} className="tick" textAnchor="start">
            12 comparable contracts
          </text>
          <line x1={x(here)} x2={x(here)} y1={cy - 26} y2={cy + 14} stroke="var(--sev-critical)" strokeWidth={1.5} />
          <circle cx={x(here)} cy={cy} r={7} fill="var(--sev-critical)" stroke="var(--surface)" strokeWidth={2} />
          <text x={x(here)} y={cy - 46} className="val" textAnchor="middle" style={{ fill: 'var(--text)', fontSize: 12 }}>
            This tender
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
const FINDINGS: { clause: string; mark: 'spec' | 'time'; en: string; why: string }[] = [
  { clause: '4.2.3', mark: 'spec', en: 'The 132 kV gas-insulated substations shall be model KT-145G only; equivalent alternatives are not accepted.', why: 'Names a single model and rules out equivalents.' },
  { clause: '4.2.4', mark: 'spec', en: "Bids shall include a type-test certificate issued in 2024 by the manufacturer's own laboratory.", why: 'One bidder held a certificate with that date and origin.' },
  { clause: '4.2.5', mark: 'time', en: 'Bids are due nine days after the notice is published.', why: 'Comparable tenders allow a median of 34 days.' },
];

function Evidence() {
  return (
    <Panel
      className="bare"
      serif
      title="What the document says"
      sub={`${HERO.docPages} pages read in Arabic`}
      right={
        <>
          <AiTag kind="doc" />
          <AiTag kind="genai" />
          <SimTag />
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
              <span>Page 47 of {HERO.docPages}</span>
              <span>Synthetic document</span>
            </div>
          </div>
        </div>
        <div className="findings">
          {FINDINGS.map((f) => (
            <div key={f.clause} className={`finding ${f.mark}`}>
              <div className="finding-head">
                <span className="mono">Clause {f.clause}</span>
                <span className="chip sev high">
                  <Flag size={10} strokeWidth={2.4} />
                  {f.mark === 'spec' ? 'Tailored specification' : 'Short submission window'}
                </span>
              </div>
              <blockquote>{f.en}</blockquote>
              <p>{f.why}</p>
            </div>
          ))}
          <div className="match">
            <ScanText size={15} />
            <div>
              <b>Clause 4.2.3 repeats the winner's technical offer</b>
              <span>The same model name and the same sentence order appear in both documents.</span>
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
    <Panel className="raised" title="What drives the score" right={<AiTag kind="ml" label="Explained" />}>
      <ul className="drivers">
        <li className="base">
          <span>Starting point for this ministry and value band</span>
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
                <b className="num pts">+{d.pts}</b>
              </div>
              <div className="drv-bar">
                <i style={{ width: `${(d.pts / max) * 100}%` }} />
              </div>
              <span className="drv-note">{d.note}</span>
            </li>
          );
        })}
        <li className="total">
          <span>Risk score</span>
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
    <Panel title="Connected parties" right={<AiTag kind="graph" />}>
      <div className="pb">
        <svg className="mini-graph" viewBox="0 0 328 170" role="img" aria-label="Bidders A and B share a director and an address; B and C share a phone number">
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
              <text dy="0.36em">{k}</text>
            </g>
          ))}
          {(
            [
              ['dir', 'Director', 'H. J. A.'],
              ['addr', 'Address', 'Al-Ashar'],
              ['phone', 'Phone', '•• 4471'],
            ] as const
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
          The winner <b>A</b> and the second bidder <b>B</b> share a director and an address. <b>B</b> and <b>C</b> list the same phone number. All three belong to a group of four firms with six awards since March 2025.
        </p>
        <button className="btn" style={{ width: '100%' }} onClick={onOpenNetwork}>
          Open the network <ArrowUpRight size={14} />
        </button>
      </div>
    </Panel>
  );
}

/* ───────────────────────── summary for the other sample files ───────────────────────── */

function SummaryFile({ t, onOpenHero }: { t: Tender; onOpenHero: () => void }) {
  return (
    <div className="tf-summary">
      <Panel className="bare" serif title="Indicators on this file" sub={t.lead}>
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
                <span className="chip">{ind.phase}</span>
                <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
              </li>
            );
          })}
        </ul>
      </Panel>
      <div className="panel sum-note">
        <Info size={15} />
        <div>
          <b>This is a short sample record.</b>
          <span>The complete evidence view, with the timeline, bids, document reading and network, is built out for one file in this demonstration.</span>
        </div>
        <button className="btn gold" onClick={onOpenHero}>
          Open {HERO_ID} <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}
