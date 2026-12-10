import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { MixBar, ScoreRing, Spark, StackedColumns } from '../components/charts/Charts';
import { MinistryGlyph } from '../components/ministry';
import { RosetteBand } from '../components/Seal';
import { AiTag, Money, Panel, Score, Seg } from '../components/ui';
import { FAMILIES, FLAGGED_BY_MONTH, METHODS, MINISTRIES, MONTHS, TOTALS, type Ministry } from '../data/ministries';
import { HERO_ID, TENDERS } from '../data/tenders';
import { fmtInt, iqd, sevOf } from '../lib/format';

type Lang = 'en' | 'ar';
type SortKey = 'risk' | 'flaggedValue' | 'singleBid';

// how a ministry buys is an ordered scale, open to closed, so it steps along one ramp
const MIX_COLORS = ['var(--o1)', 'var(--o2)', 'var(--o3)', 'var(--o4)'];
const FAMILY_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
const SEV_COLOR = { critical: 'var(--sev-critical)', high: 'var(--sev-high)', medium: 'var(--sev-medium)', low: 'var(--sev-low)' } as const;
const share = TOTALS.flaggedValue / TOTALS.value;

const COPY = {
  en: {
    kicker: 'Weekly integrity brief · Week of 6 December 2026',
    head: 'Thirty-seven new leads this week. Twenty-three awards can still be paused.',
    paras: [
      <>
        Across twelve ministries the platform is following <b>{iqd(TOTALS.value)}</b> of contracts in 2026. Indicators are raised on <b>{iqd(TOTALS.flaggedValue)}</b> of that, {(share * 100).toFixed(1)}% by value.
      </>,
      <>
        The most urgent file is at the Ministry of Electricity: a <b>IQD 186.4 bn</b> substation award whose objection period closes in three days. A ten-day hold is drafted and waits for an officer.
      </>,
      <>
        Single-bid tenders are rising in Transport and Electricity. Education and Higher Education keep improving as more of their purchasing moves to open tender.
      </>,
    ],
    by: 'Drafted by Case Writer · checked by R. A., duty officer',
    figs: [
      { label: 'Contract value followed', note: `${fmtInt(TOTALS.tenders)} tenders · 12 ministries` },
      { label: 'Value with indicators', note: `${(share * 100).toFixed(1)}% of value · ${fmtInt(TOTALS.flagged)} tenders` },
      { label: 'Awards that can still be paused', note: `${iqd(TOTALS.pausableValue)}, before signature` },
      { label: 'Protected after review', note: 'Paused, re-tendered or repriced in 2026' },
    ],
  },
  ar: {
    kicker: 'الموجز الأسبوعي للنزاهة · أسبوع 6 كانون الأول 2026',
    head: '37 حالة جديدة تستدعي المراجعة هذا الأسبوع، و23 إحالة ما زال إيقافها ممكناً.',
    paras: [
      <>
        تتابع المنصة عقوداً بقيمة <b>48.6 تريليون دينار</b> في اثنتي عشرة وزارة خلال عام 2026. ظهرت مؤشرات على عقود قيمتها <b>3.92 تريليون دينار</b>، أي {(share * 100).toFixed(1)}٪ من القيمة.
      </>,
      <>
        الملف الأكثر إلحاحاً في وزارة الكهرباء: إحالة محطات تحويل بقيمة <b>186.4 مليار دينار</b> تنتهي فترة الاعتراض عليها خلال ثلاثة أيام. قرار التريث لعشرة أيام عمل جاهز بانتظار الموظف المختص.
      </>,
      <>
        ترتفع نسبة المناقصات ذات العطاء الواحد في وزارتي النقل والكهرباء، ويستمر التحسن في وزارتي التربية والتعليم العالي مع التوسع في المناقصات العامة.
      </>,
    ],
    by: 'أعدّه كاتب القضايا · راجعه ر. ع.، الموظف المناوب',
    figs: [
      { label: 'قيمة العقود تحت المتابعة', note: `${fmtInt(TOTALS.tenders)} مناقصة · 12 وزارة` },
      { label: 'عقود عليها مؤشرات', note: `${(share * 100).toFixed(1)}٪ من القيمة · ${fmtInt(TOTALS.flagged)} مناقصة` },
      { label: 'إحالات يمكن إيقافها', note: '612 مليار دينار، قبل التوقيع' },
      { label: 'مبالغ حُفظت بعد المراجعة', note: 'إيقاف أو إعادة إعلان أو إعادة تسعير خلال 2026' },
    ],
  },
} as const;

const ASKS = [
  { n: '1', title: 'Hold the Basra North substation award', who: 'Electricity', why: 'IQD 186.4 bn · the objection period closes in three days', id: HERO_ID },
  { n: '2', title: 'Re-benchmark imaging prices before signature', who: 'Health', why: 'IQD 64.2 bn · unit prices 42% above comparable contracts', id: 'MOH-2026-T-1162' },
  { n: '3', title: 'Review repeat direct awards for dredging', who: 'Transport', why: 'IQD 41 bn · fourth consecutive direct award to one contractor', id: 'MOT-2026-D-0214' },
];

export function Ministries({ onOpenFile }: { onOpenFile: (tid: string) => void }) {
  const [lang, setLang] = useState<Lang>('en');
  const [sort, setSort] = useState<SortKey>('risk');
  const [sel, setSel] = useState('moe');
  const c = COPY[lang];
  const rows = useMemo(() => [...MINISTRIES].sort((a, b) => b[sort] - a[sort]), [sort]);
  const maxFlagged = Math.max(...MINISTRIES.map((m) => m.flaggedValue));
  const m = MINISTRIES.find((x) => x.id === sel)!;

  const figVals = [
    <Money bn={TOTALS.value} />,
    <Money bn={TOTALS.flaggedValue} />,
    <>{TOTALS.pausable}</>,
    <Money bn={TOTALS.protectedValue} />,
  ];

  return (
    <div className="view ministries">
      <section className="mb-top">
        <article className={`mb-lede ${lang}`} dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
          <div className="mb-kicker">
            <span className="eyebrow">{c.kicker}</span>
          </div>
          <h1 className={lang === 'ar' ? 'naskh' : 'display'}>{c.head}</h1>
          <div className="mb-body">
            {c.paras.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          <footer>
            <AiTag kind="genai" label={lang === 'ar' ? 'صياغة Gemini' : 'Drafted with Gemini'} />
            <span>{c.by}</span>
          </footer>
        </article>
        <aside className={`mb-figs ${lang}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
          <div className="mb-tools" dir="ltr">
            <Seg
              label="Language"
              value={lang}
              onChange={setLang}
              options={[
                { v: 'en', label: 'English' },
                { v: 'ar', label: <span className="ar">عربي</span> },
              ]}
            />
          </div>
          {c.figs.map((f, i) => (
            <div key={i} className="mb-fig">
              <span className="mb-fig-label">{f.label}</span>
              <b className="num" dir="ltr">
                {figVals[i]}
              </b>
              <span className="mb-fig-note">{f.note}</span>
            </div>
          ))}
        </aside>
      </section>

      <RosetteBand />

      <section className="mb-grid">
        <Panel
          className="bare mb-score"
          serif
          title="Ministry scorecard"
          sub="2026 to date · twelve ministries"
          right={
            <>
              <span className="label">Sort</span>
              <Seg
                label="Sort by"
                value={sort}
                onChange={setSort}
                options={[
                  { v: 'risk', label: 'Risk index' },
                  { v: 'flaggedValue', label: 'Flagged value' },
                  { v: 'singleBid', label: 'Single bid' },
                ]}
              />
            </>
          }
        >
          <table className="sc-table">
            <thead>
              <tr>
                <th className="c-rank" />
                <th>Ministry</th>
                <th className="r">Followed</th>
                <th>Value with indicators</th>
                <th className="r">Single bid</th>
                <th className="r">Bidders</th>
                <th>
                  How it buys
                  <span className="mix-key">
                    {METHODS.map((x, i) => (
                      <i key={x} title={x} style={{ background: MIX_COLORS[i] }} />
                    ))}
                  </span>
                </th>
                <th>12 months</th>
                <th className="r">Index</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const d = r.trend[11] - r.trend[0];
                return (
                  <tr key={r.id} className={r.id === sel ? 'on' : ''} onClick={() => setSel(r.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSel(r.id)} aria-selected={r.id === sel}>
                    <td className="c-rank num">{i + 1}</td>
                    <td>
                      <div className="sc-name">
                        <MinistryGlyph id={r.id} size={30} />
                        <div>
                          <b>{r.short}</b>
                          <span className="ar">{r.ar.replace('وزارة ', '')}</span>
                        </div>
                      </div>
                    </td>
                    <td className="r num">
                      <Money bn={r.value} prefix={false} />
                    </td>
                    <td>
                      <div className="sc-flag">
                        <span className="sc-track">
                          <i style={{ width: `${(r.flaggedValue / maxFlagged) * 100}%` }} />
                        </span>
                        <b className="num">
                          <Money bn={r.flaggedValue} prefix={false} />
                        </b>
                        <span className="num muted">{((r.flaggedValue / r.value) * 100).toFixed(1)}%</span>
                      </div>
                    </td>
                    <td className={`r num ${r.singleBid >= 30 ? 'hot' : ''}`}>{r.singleBid}%</td>
                    <td className="r num">{r.avgBidders.toFixed(1)}</td>
                    <td>
                      <MixBar parts={r.mix} colors={MIX_COLORS} />
                    </td>
                    <td>
                      <div className="sc-trend">
                        <Spark values={r.trend} w={72} h={22} color={d > 2 ? 'var(--sev-high)' : d < -2 ? 'var(--sev-low)' : 'var(--text-3)'} />
                        <span className={`num ${d > 2 ? 'up' : d < -2 ? 'down' : ''}`}>
                          {d > 0 ? '+' : d < 0 ? '−' : ''}
                          {Math.abs(d)}
                        </span>
                      </div>
                    </td>
                    <td className="r">
                      <Score value={r.risk} size={17} />
                    </td>
                    <td className="c-go">
                      <ChevronRight size={15} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="sc-legend">
            {METHODS.map((x, i) => (
              <span key={x}>
                <i style={{ background: MIX_COLORS[i] }} />
                {x}
              </span>
            ))}
            <span className="sp" />
            <span className="muted">The index combines indicator rate, value at risk and competition. It ranks where to look first, not who is at fault.</span>
          </div>
        </Panel>

        <Profile m={m} rank={[...MINISTRIES].sort((a, b) => b.risk - a.risk).findIndex((x) => x.id === m.id) + 1} onOpenFile={onOpenFile} />
      </section>

      <section className="mb-lower">
        <Panel
          title="Value with indicators, by month"
          sub="IQD bn · 2026"
          right={
            <div className="fam-legend">
              {FAMILIES.map((f, i) => (
                <span key={f}>
                  <i style={{ background: FAMILY_COLORS[i] }} />
                  {f}
                </span>
              ))}
            </div>
          }
        >
          <div className="pb">
            <StackedColumns labels={MONTHS} series={FAMILIES} data={FLAGGED_BY_MONTH} colors={FAMILY_COLORS} unit=" bn" height={236} />
          </div>
        </Panel>
        <Panel className="mb-asks" serif title="For decision this week">
          <ol>
            {ASKS.map((a) => (
              <li key={a.n}>
                <span className="ask-n">{a.n}</span>
                <div>
                  <b>{a.title}</b>
                  <span>
                    {a.who} · {a.why}
                  </span>
                </div>
                <button className="btn sm" onClick={() => onOpenFile(a.id)}>
                  Open file <ArrowUpRight size={12} />
                </button>
              </li>
            ))}
          </ol>
          <p className="mb-fine">Ministry names are real. Every figure, ranking and case on this page is synthetic and written for the demonstration.</p>
        </Panel>
      </section>
    </div>
  );
}

function Profile({ m, rank, onOpenFile }: { m: Ministry; rank: number; onOpenFile: (tid: string) => void }) {
  const d = m.trend[11] - m.trend[0];
  const files = TENDERS.filter((t) => t.ministry === m.id);
  const direct = m.mix[2] + m.mix[3];
  const compare = [
    { k: 'Single-bid tenders', v: m.singleBid, nat: TOTALS.singleBid, max: 40, fmt: (v: number) => `${Math.round(v)}%`, worse: m.singleBid > TOTALS.singleBid },
    { k: 'Direct and single source', v: direct, nat: TOTALS.directShare, max: 40, fmt: (v: number) => `${Math.round(v)}%`, worse: direct > TOTALS.directShare },
    { k: 'Average bidders', v: m.avgBidders, nat: TOTALS.avgBidders, max: 6, fmt: (v: number) => v.toFixed(1), worse: m.avgBidders < TOTALS.avgBidders },
    { k: 'Median days to award', v: m.daysToAward, nat: TOTALS.daysToAward, max: 90, fmt: (v: number) => `${Math.round(v)} d`, worse: m.daysToAward > TOTALS.daysToAward },
  ];
  return (
    <aside className="panel raised mb-profile" key={m.id}>
      <header className="mp-head">
        <MinistryGlyph id={m.id} size={42} />
        <div>
          <h3>{m.en}</h3>
          <div className="naskh" lang="ar" dir="rtl">
            {m.ar}
          </div>
        </div>
      </header>
      <div className="mp-index">
        <ScoreRing score={m.risk} size={86} label="Index" />
        <div>
          <b>
            Rank {rank} of {MINISTRIES.length}
          </b>
          <span>
            {d > 2 ? `Up ${d} points` : d < -2 ? `Down ${Math.abs(d)} points` : 'Steady'} over 12 months
          </span>
          <Spark values={m.trend} w={150} h={30} color={SEV_COLOR[sevOf(m.risk)]} />
        </div>
      </div>
      <dl className="mp-compare">
        <div className="mp-cap">
          <span className="label">Against the national figure</span>
          <span className="nat-key">
            <i /> National
          </span>
        </div>
        {compare.map((r) => (
          <div key={r.k} className="mp-row">
            <dt>{r.k}</dt>
            <dd className={`num ${r.worse ? 'worse' : ''}`}>{r.fmt(r.v)}</dd>
            <span className="mp-track">
              <i style={{ width: `${Math.min(100, (r.v / r.max) * 100)}%` }} className={r.worse ? 'worse' : ''} />
              <em style={{ left: `${Math.min(100, (r.nat / r.max) * 100)}%` }} title={`National ${r.fmt(r.nat)}`} />
            </span>
            <span className="mp-nat num">{r.fmt(r.nat)}</span>
          </div>
        ))}
      </dl>
      <div className="mp-files">
        <span className="label">In this week's queue</span>
        {files.length ? (
          files.map((t) => (
            <button key={t.id} onClick={() => onOpenFile(t.id)}>
              <Score value={t.score} size={16} />
              <span>
                <b>{t.title}</b>
                <span>
                  {iqd(t.value)} · {t.lead}
                </span>
              </span>
              <ArrowUpRight size={14} />
            </button>
          ))
        ) : (
          <p className="muted small">No tender from this ministry is in the priority queue this week.</p>
        )}
      </div>
    </aside>
  );
}
