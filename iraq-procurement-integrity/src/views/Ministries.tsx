import { useMemo, useState } from 'react';
import { ArrowUpRight, ChartColumn, ChevronRight } from 'lucide-react';
import { MixBar, ScoreRing, Spark, StackedColumns } from '../components/charts/Charts';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, Rich, Score, Seg } from '../components/ui';
import { FAMILIES, FLAGGED_BY_MONTH, METHODS, MINISTRIES, ministryById, MONTHS, TOTALS, type Ministry } from '../data/ministries';
import { HERO_ID, TENDERS } from '../data/tenders';
import { daysShort, fmtInt, fmtPct, iqd, sevOf } from '../lib/format';
import { L, tr } from '../lib/i18n';

type SortKey = 'risk' | 'flaggedValue' | 'singleBid';

// how a ministry buys is an ordered scale, open to closed, so it steps along one ramp
const MIX_COLORS = ['var(--o1)', 'var(--o2)', 'var(--o3)', 'var(--o4)'];
const FAMILY_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
const SEV_COLOR = { critical: 'var(--sev-critical)', high: 'var(--sev-high)', medium: 'var(--sev-medium)', low: 'var(--sev-low)' } as const;
const share = fmtPct(TOTALS.flaggedValue / TOTALS.value, 1);

/** The weekly brief, written for a minister's office. */
const PARAS = [
  tr('Across twelve ministries the platform is following **{v}** of contracts in 2026. Indicators are raised on **{f}** of that, {p} by value.', { v: iqd(TOTALS.value), f: iqd(TOTALS.flaggedValue), p: share }),
  tr('The most urgent file is at the Ministry of Electricity: a **{v}** substation award whose objection period closes in three days. A ten-day hold is drafted and waits for an officer.', { v: iqd(186.4) }),
  tr('Single-bid tenders are rising in Transport and Electricity. Education and Higher Education keep improving as more of their purchasing moves to open tender.'),
];
const FIGS = [
  { label: tr('Contract value followed'), value: <Money bn={TOTALS.value} />, note: tr('{n} tenders · 12 ministries', { n: fmtInt(TOTALS.tenders) }) },
  { label: tr('Value with indicators'), value: <Money bn={TOTALS.flaggedValue} />, note: tr('{p} of value · {n} tenders', { p: share, n: fmtInt(TOTALS.flagged) }) },
  { label: tr('Awards that can still be paused'), value: <>{TOTALS.pausable}</>, note: tr('{v}, before signature', { v: iqd(TOTALS.pausableValue) }), key: true },
  { label: tr('Protected after review'), value: <Money bn={TOTALS.protectedValue} />, note: tr('Paused, re-tendered or repriced in 2026') },
];

const ASKS = [
  { n: '1', title: tr('Hold the Basra North substation award'), ministry: 'moe', why: L('IQD 186.4 bn · the objection period closes in three days', '186.4 مليار د.ع · تنتهي مدة الاعتراض خلال ثلاثة أيام'), id: HERO_ID },
  { n: '2', title: tr('Re-benchmark imaging prices before signature'), ministry: 'moh', why: L('IQD 64.2 bn · unit prices 42% above comparable contracts', '64.2 مليار د.ع · أسعار الوحدات أعلى بـ42% من العقود المماثلة'), id: 'MOH-2026-T-1162' },
  { n: '3', title: tr('Review repeat direct awards for dredging'), ministry: 'mot', why: L('IQD 41 bn · fourth consecutive direct award to one contractor', '41 مليار د.ع · رابع دعوة مباشرة متتالية للمقاول نفسه'), id: 'MOT-2026-D-0214' },
];

export function Ministries({ onOpenFile }: { onOpenFile: (tid: string) => void }) {
  const [sort, setSort] = useState<SortKey>('risk');
  const [sel, setSel] = useState('moe');
  const rows = useMemo(() => [...MINISTRIES].sort((a, b) => b[sort] - a[sort]), [sort]);
  const maxFlagged = Math.max(...MINISTRIES.map((m) => m.flaggedValue));
  const m = MINISTRIES.find((x) => x.id === sel)!;

  return (
    <div className="view ministries">
      <header className="pagehead mb-head">
        <div className="ph-main">
          <div className="crumb">
            <ChartColumn size={14} />
            <span>{tr('Weekly integrity brief')}</span>
            <i />
            <span>{tr('Week of 6 December 2026')}</span>
          </div>
          <h1>
            {tr('Thirty-seven new leads this week.')}
            <br />
            <em>{tr('Twenty-three awards can still be paused.')}</em>
          </h1>
        </div>
      </header>

      <section className="mb-top">
        <article className="panel mb-lede">
          <div className="mb-body">
            {PARAS.map((p, i) => (
              <p key={i}>
                <Rich text={p} />
              </p>
            ))}
          </div>
          <footer>
            <AiTag kind="genai" label={tr('Drafted with Gemini')} />
            <span>{tr('Drafted by Case Writer · checked by R. A., duty officer')}</span>
          </footer>
        </article>
        <div className="mb-figs">
          {FIGS.map((f, i) => (
            <div key={i} className={`panel mb-fig ${f.key ? 'is-key' : ''}`}>
              <span className="mb-fig-label">{f.label}</span>
              <b className="num">{f.value}</b>
              <span className="mb-fig-note">{f.note}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-grid">
        <Panel
          className="mb-score"
          serif
          title={tr('Ministry scorecard')}
          sub={tr('2026 to date · twelve ministries')}
          right={
            <>
              <span className="label">{tr('Sort')}</span>
              <Seg
                label={tr('Sort by')}
                value={sort}
                onChange={setSort}
                options={[
                  { v: 'risk', label: tr('Risk index') },
                  { v: 'flaggedValue', label: tr('Flagged value') },
                  { v: 'singleBid', label: tr('Single bid') },
                ]}
              />
            </>
          }
        >
          <table className="sc-table">
            <thead>
              <tr>
                <th className="c-rank" />
                <th>{tr('Ministry')}</th>
                <th className="r">{tr('Followed')}</th>
                <th>{tr('Value with indicators')}</th>
                <th className="r">{tr('Single bid')}</th>
                <th className="r">{tr('Bidders')}</th>
                <th>
                  {tr('How it buys')}
                  <span className="mix-key">
                    {METHODS.map((x, i) => (
                      <i key={x} title={x} style={{ background: MIX_COLORS[i] }} />
                    ))}
                  </span>
                </th>
                <th>{tr('12 months')}</th>
                <th className="r">{tr('Index')}</th>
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
                        <MinistryLogo id={r.id} size={34} />
                        <div>
                          <b>{r.short}</b>
                          <span className="alt" lang={L('ar', 'en')}>{r.altShort}</span>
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
                        <span className="num muted">{fmtPct(r.flaggedValue / r.value, 1)}</span>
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
                        <span className={`num en ${d > 2 ? 'up' : d < -2 ? 'down' : ''}`}>
                          {d > 0 ? '+' : d < 0 ? '−' : ''}
                          {Math.abs(d)}
                        </span>
                      </div>
                    </td>
                    <td className="r">
                      <Score value={r.risk} size={17} />
                    </td>
                    <td className="c-go">
                      <ChevronRight size={15} className="flip" />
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
            <span className="muted">{tr('The index combines indicator rate, value at risk and competition. It ranks where to look first, not who is at fault.')}</span>
          </div>
        </Panel>

        <Profile m={m} rank={[...MINISTRIES].sort((a, b) => b.risk - a.risk).findIndex((x) => x.id === m.id) + 1} onOpenFile={onOpenFile} />
      </section>

      <section className="mb-lower">
        <Panel
          title={tr('Value with indicators, by month')}
          sub={tr('IQD bn · 2026')}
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
            <StackedColumns labels={MONTHS} series={FAMILIES} data={FLAGGED_BY_MONTH} colors={FAMILY_COLORS} unit={tr('bn')} height={236} />
          </div>
        </Panel>
        <Panel className="mb-asks" serif title={tr('For decision this week')}>
          <ol>
            {ASKS.map((a) => (
              <li key={a.n}>
                <MinistryLogo id={a.ministry} size={36} />
                <div>
                  <b>{a.title}</b>
                  <span>
                    {ministryById(a.ministry).short} · {a.why}
                  </span>
                </div>
                <button className="btn sm" onClick={() => onOpenFile(a.id)}>
                  {tr('Open file')} <ArrowUpRight size={12} className="flip" />
                </button>
              </li>
            ))}
          </ol>
          <p className="mb-fine">{tr('Ministry names are real. Every figure, ranking and case on this page is synthetic and written for the demonstration.')}</p>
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
    { k: tr('Single-bid tenders'), v: m.singleBid, nat: TOTALS.singleBid, max: 40, fmt: (v: number) => `${Math.round(v)}%`, worse: m.singleBid > TOTALS.singleBid },
    { k: tr('Direct and single source'), v: direct, nat: TOTALS.directShare, max: 40, fmt: (v: number) => `${Math.round(v)}%`, worse: direct > TOTALS.directShare },
    { k: tr('Average bidders'), v: m.avgBidders, nat: TOTALS.avgBidders, max: 6, fmt: (v: number) => v.toFixed(1), worse: m.avgBidders < TOTALS.avgBidders },
    { k: tr('Median days to award'), v: m.daysToAward, nat: TOTALS.daysToAward, max: 90, fmt: (v: number) => daysShort(Math.round(v)), worse: m.daysToAward > TOTALS.daysToAward },
  ];
  return (
    <aside className="panel raised mb-profile" key={m.id}>
      <header className="mp-head">
        <MinistryLogo id={m.id} size={52} />
        <div>
          <h3>{m.name}</h3>
          <div className="mp-alt" lang={L('ar', 'en')}>
            {m.alt}
          </div>
        </div>
      </header>
      <div className="mp-index">
        <ScoreRing score={m.risk} size={86} label={tr('Index')} />
        <div>
          <b>{tr('Rank {a} of {b}', { a: rank, b: MINISTRIES.length })}</b>
          <span>{d > 2 ? tr('Up {n} points over 12 months', { n: d }) : d < -2 ? tr('Down {n} points over 12 months', { n: Math.abs(d) }) : tr('Steady over 12 months')}</span>
          <Spark values={m.trend} w={150} h={30} color={SEV_COLOR[sevOf(m.risk)]} />
        </div>
      </div>
      <dl className="mp-compare">
        <div className="mp-cap">
          <span className="label">{tr('Against the national figure')}</span>
          <span className="nat-key">
            <i /> {tr('National')}
          </span>
        </div>
        {compare.map((r) => (
          <div key={r.k} className="mp-row">
            <dt>{r.k}</dt>
            <dd className={`num ${r.worse ? 'worse' : ''}`}>{r.fmt(r.v)}</dd>
            <span className="mp-track">
              <i style={{ width: `${Math.min(100, (r.v / r.max) * 100)}%` }} className={r.worse ? 'worse' : ''} />
              <em style={{ insetInlineStart: `${Math.min(100, (r.nat / r.max) * 100)}%` }} title={`${tr('National')} ${r.fmt(r.nat)}`} />
            </span>
            <span className="mp-nat num">{r.fmt(r.nat)}</span>
          </div>
        ))}
      </dl>
      <div className="mp-files">
        <span className="label">{tr("In this week's queue")}</span>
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
              <ArrowUpRight size={14} className="flip" />
            </button>
          ))
        ) : (
          <p className="muted small">{tr('No tender from this ministry is in the priority queue this week.')}</p>
        )}
      </div>
    </aside>
  );
}
