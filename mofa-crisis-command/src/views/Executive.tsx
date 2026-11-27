import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Sparkles } from 'lucide-react';
import {
  AID_ROWS, ASSISTED_MONTHLY, CHANNELS, EVACUATED_MONTHLY, MONTHS, REACHED_AGE_SEX, REACHED_MONTHLY, REACHED_STATUS, RECIPIENTS, RESPONSE_SPEED,
  RISK_OUTLOOK, SECTORS, sumBy,
} from '../data/aid';
import { CITIZENS_BY_COUNTRY, CITIZENS_MONTHLY, CITIZEN_PURPOSE, TOTAL_ABROAD } from '../data/citizens';
import { CRISES, HERO_ID, SEV_COUNTS, crisisById } from '../data/crises';
import { AiTag, CountUp, Flag, Panel, Seg, SimTag, Stat } from '../components/ui';
import { BarList, Dumbbell, Pyramid, SegBar, Sparkline, StackedColumns } from '../components/charts/Charts';
import { dohaTime, fmtCompact, fmtInt, fmtUsdM } from '../lib/format';

type Period = 'ytd' | 'h2' | 'q4';
const PERIODS: { v: Period; label: string; from: number; name: string }[] = [
  { v: 'ytd', label: 'Year to date', from: 0, name: 'Jan – Nov 2026' },
  { v: 'h2', label: 'Last 6 months', from: 5, name: 'Jun – Nov 2026' },
  { v: 'q4', label: 'Last 3 months', from: 8, name: 'Sep – Nov 2026' },
];

const mins = (m: number) => (m >= 60 ? `${+(m / 60).toFixed(1)} h` : `${m} min`);
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
const SEQ = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];

export function Executive({ onOpenFile }: { onOpenFile: (id: string) => void }) {
  const [period, setPeriod] = useState<Period>('ytd');
  const [lang, setLang] = useState<'en' | 'ar'>('en');
  const p = PERIODS.find((x) => x.v === period)!;
  const today = dohaTime(new Date()).date;

  const d = useMemo(() => {
    const rows = AID_ROWS.filter((r) => r.month >= p.from);
    const committed = sum(rows.map((r) => r.committed));
    const disbursed = sum(rows.map((r) => r.disbursed));
    const labels = MONTHS.slice(p.from);
    const byMC = sumBy(rows, (r) => `${r.month}|${r.channel}`);
    const byM = sumBy(rows, (r) => r.month);
    const series = CHANNELS.map((c) => ({ key: c.key, name: c.name, color: c.color, values: labels.map((_, i) => byMC.get(`${p.from + i}|${c.key}`)?.committed ?? 0) }));
    const paid = labels.map((_, i) => byM.get(p.from + i)?.disbursed ?? 0);
    const byC = sumBy(rows, (r) => r.iso2);
    const recipients = RECIPIENTS.filter((r) => r.iso2 !== 'XX' && byC.has(r.iso2))
      .map((r) => ({ ...r, amt: byC.get(r.iso2)!.committed }))
      .sort((a, b) => b.amt - a.amt)
      .slice(0, 8);
    const bySector = sumBy(rows, (r) => r.sector);
    const sectors = SECTORS.map((s) => ({ key: s.key, value: bySector.get(s.key)?.committed ?? 0 })).sort((a, b) => b.value - a.value);
    const byCh = sumBy(rows, (r) => r.channel);
    const countries = RECIPIENTS.filter((r) => byC.has(r.iso2)).reduce((s, r) => s + (r.iso2 === 'XX' ? 14 : 1), 0);
    return {
      committed, disbursed, labels, series, paid, recipients, sectors, countries,
      channels: CHANNELS.map((c) => ({ ...c, value: byCh.get(c.key)?.committed ?? 0 })),
      reached: sum(REACHED_MONTHLY.slice(p.from)) * 1e6,
      assisted: sum(ASSISTED_MONTHLY.slice(p.from)),
      evacuated: sum(EVACUATED_MONTHLY.slice(p.from)),
    };
  }, [p.from]);

  const ytd = useMemo(() => {
    const c = sum(AID_ROWS.map((r) => r.committed));
    return { committed: c, pct: Math.round((sum(AID_ROWS.map((r) => r.disbursed)) / c) * 100), reached: sum(REACHED_MONTHLY) };
  }, []);
  const hero = crisisById(HERO_ID)!;

  const briefEn = `${CRISES.length} crises are on watch and ${SEV_COUNTS[0].n} are critical. The İzmir earthquake is the priority: ${hero.citizens.inArea} citizens are in the affected area, ${hero.citizens.safe} are confirmed safe, and three operational decisions are awaiting approval. Year to date, Qatar has committed ${fmtUsdM(ytd.committed)} in humanitarian funding across 26 countries, ${ytd.pct}% of it disbursed, reaching an estimated ${ytd.reached.toFixed(1)} million people. The median time from first signal to a verified incident is now 11 minutes.`;
  const outlookEn = 'Escalation risk is rising in Lebanon and remains very high in Sudan. A cyclone landfall in Bangladesh is expected within 18 hours.';
  const briefAr = `تتم متابعة ${CRISES.length} أزمة، منها أزمتان حرجتان. يتصدر زلزال إزمير الأولويات: ${hero.citizens.inArea} مواطناً في المنطقة المتضررة، تأكدت سلامة ${hero.citizens.safe} منهم، وثلاثة قرارات تشغيلية بانتظار الاعتماد. منذ بداية العام التزمت دولة قطر بمبلغ ${Math.round(ytd.committed)} مليون دولار من التمويل الإنساني في 26 دولة، صُرف منها ${ytd.pct}%، ووصلت المساعدات إلى نحو ${ytd.reached.toFixed(1)} مليون شخص. يبلغ متوسط الزمن بين أول إشارة والتحقق من الحادثة 11 دقيقة.`;
  const outlookAr = 'يرتفع خطر التصعيد في لبنان ويبقى مرتفعاً جداً في السودان، ويُتوقع وصول الإعصار إلى اليابسة في بنغلاديش خلال 18 ساعة.';

  const crisisIdFor = (iso2: string) => CRISES.find((c) => c.iso2 === iso2)?.id;
  const sectorTotal = sum(d.sectors.map((s) => s.value));

  return (
    <div className="view executive">
      <header className="pagehead">
        <div>
          <p className="eyebrow">Executive brief · {today}</p>
          <h1>The state of crises and response</h1>
        </div>
        <span className="sp" />
        {/* one filter scopes every figure and chart below it */}
        <div className="filters">
          <Seg value={period} onChange={setPeriod} options={PERIODS.map((x) => ({ v: x.v, label: x.label }))} />
          <span className="muted small">{p.name} · US$ · reconciles to the aid ledger</span>
        </div>
      </header>

      {/* the brief itself: set as text, not as a card */}
      <section className="exec-lede">
        <article className="brief">
          <div className="brief-h">
            <span className="gem sm"><Sparkles size={12} /></span>
            <span className="label">Briefing note</span>
            <AiTag kind="genai" />
            <SimTag />
            <span className="sp" />
            <Seg value={lang} onChange={setLang} options={[{ v: 'en', label: 'EN' }, { v: 'ar', label: 'عربي' }]} />
          </div>
          {lang === 'en' ? (
            <>
              <p className="brief-text">{briefEn}</p>
              <p className="brief-outlook"><b>Outlook</b>{outlookEn}</p>
            </>
          ) : (
            <>
              <p className="brief-text ar" lang="ar">{briefAr}</p>
              <p className="brief-outlook ar" lang="ar"><b>التوقعات</b>{outlookAr}</p>
            </>
          )}
          <div className="brief-foot">
            <span className="muted small">Composed from the figures on this page · refreshed 4 min ago · 6 sources cited</span>
            <span className="sp" />
            <button className="btn gold sm" onClick={() => onOpenFile(HERO_ID)}>Open priority file <ArrowUpRight size={13} /></button>
          </div>
        </article>

        <aside className="glance" aria-label="At a glance">
          <Stat label="Aid committed" value={<CountUp value={d.committed} format={(n) => fmtUsdM(n, 0)} />} note={`${d.countries} countries supported`} />
          <Stat
            label="Disbursed"
            value={<CountUp value={d.disbursed} format={(n) => fmtUsdM(n, 0)} />}
            aside={<span className="delta flat">{Math.round((d.disbursed / d.committed) * 100)}%</span>}
            note={<span className="meter"><i style={{ width: `${(d.disbursed / d.committed) * 100}%` }} /></span>}
          />
          <Stat label="People reached" value={<CountUp value={d.reached} format={(n) => fmtCompact(n)} />} note={`$${((d.committed * 1e6) / d.reached).toFixed(0)} committed per person`} />
          <Stat label="Citizens assisted" value={<CountUp value={d.assisted} format={fmtInt} />} note="consular cases closed" />
          <Stat label="Citizens evacuated" value={<CountUp value={d.evacuated} format={fmtInt} />} note="on ministry-arranged flights" />
          <Stat
            label="Signal to verified incident"
            value={<>11<small>min</small></>}
            aside={<span className="delta good"><ArrowDown size={12} strokeWidth={2.6} />from 3.2 h</span>}
            note="median, current quarter"
          />
        </aside>
      </section>

      <div className="exec-row r75">
        <Panel className="bare" title="Commitments by channel" sub="US$ millions per month" right={<span className="muted small">{fmtUsdM(d.committed, 0)} committed · {fmtUsdM(d.disbursed, 0)} disbursed</span>}>
          <div className="pb">
            <div className="legend" style={{ marginBottom: 6 }}>
              {d.series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.name}</span>)}
              <span><i className="line" style={{ background: '#f3efe7' }} />Disbursed (all channels)</span>
            </div>
            <StackedColumns labels={d.labels} series={d.series} overlay={{ name: 'Disbursed', values: d.paid }} height={248} fmt={(v) => `$${Math.round(v)}M`} />
          </div>
        </Panel>

        <Panel className="bare" title="Top recipients" sub="committed · share of UN appeal funded by all donors">
          <div className="pb">
            <BarList
              fmt={(v) => fmtUsdM(v)}
              rows={d.recipients.map((r) => ({
                key: r.iso2,
                label: <><Flag iso2={r.iso2} size={18} />{r.country}</>,
                value: r.amt,
                sub: r.appealFunded !== undefined ? `appeal ${Math.round(r.appealFunded * 100)}%` : 'no appeal',
                tip: (
                  <>
                    <div className="t-h">{r.country}</div>
                    <div className="t-r"><i className="t-k" style={{ background: 'var(--s1)' }} /><b>{fmtUsdM(r.amt)}</b><span>committed by Qatar</span></div>
                    {r.appealReq && <div className="t-r"><i className="t-k" style={{ background: 'var(--s-muted)' }} /><b>{fmtUsdM(r.appealReq)}</b><span>UN appeal · {Math.round(r.appealFunded! * 100)}% funded</span></div>}
                    <div className="t-r"><i className="t-k" style={{ background: 'transparent' }} /><b>{r.flights}</b><span>relief flights · {fmtInt(r.tons)} t</span></div>
                  </>
                ),
              }))}
            />
            <p className="muted small" style={{ marginTop: 12 }}>Plus {fmtUsdM(sum(AID_ROWS.filter((r) => r.iso2 === 'XX' && r.month >= p.from).map((r) => r.committed)))} across 14 other responses.</p>
          </div>
        </Panel>
      </div>

      <div className="exec-row r3">
        <Panel className="bare" title="Where the money goes" sub="by sector">
          <div className="pb">
            <BarList dense fmt={(v) => `${Math.round((v / sectorTotal) * 100)}%`} rows={d.sectors.map((s) => ({ key: s.key, label: s.key, value: s.value, sub: fmtUsdM(s.value, 0) }))} />
            <div className="split">
              <span className="label">Delivery channel</span>
              <SegBar parts={d.channels.map((c) => ({ key: c.name, value: c.value, color: c.color }))} fmt={(v) => fmtUsdM(v)} />
              <div className="legend">{d.channels.map((c) => <span key={c.key}><i style={{ background: c.color }} />{c.key === 'UN' ? 'UN' : c.key === 'AIR' ? 'Air bridge' : c.key} {Math.round((c.value / d.committed) * 100)}%</span>)}</div>
            </div>
          </div>
        </Panel>

        <Panel className="bare" title="Who we reach" sub={`${fmtCompact(d.reached)} people`} right={<AiTag kind="ml" label="Estimated" />}>
          <div className="pb">
            <Pyramid rows={REACHED_AGE_SEX} total={d.reached} />
            <div className="split">
              <span className="label">Population group</span>
              <SegBar parts={REACHED_STATUS.map((s, i) => ({ key: s.key, value: s.share * d.reached, color: SEQ[i] }))} />
              <div className="legend">{REACHED_STATUS.map((s, i) => <span key={s.key}><i style={{ background: SEQ[i] }} />{s.key} {Math.round(s.share * 100)}%</span>)}</div>
            </div>
          </div>
        </Panel>

        <Panel className="bare" title="Citizens abroad" sub="registered today">
          <div className="pb">
            <div className="abroad-top">
              <div>
                <b className="abroad-n num">{fmtInt(TOTAL_ABROAD)}</b>
                <span className="muted small">in {CITIZENS_BY_COUNTRY.length} countries · peak {Math.max(...CITIZENS_MONTHLY).toFixed(1)}K in August</span>
              </div>
              <div className="abroad-spark"><Sparkline data={CITIZENS_MONTHLY} color="var(--c-blue)" height={44} /><span className="muted small">Jan → Nov</span></div>
            </div>
            <BarList dense color="var(--c-blue)" fmt={fmtInt} rows={CITIZENS_BY_COUNTRY.slice(0, 5).map((c) => ({ key: c.iso2, label: <><Flag iso2={c.iso2} size={18} />{c.country}</>, value: c.count }))} />
            <div className="split">
              <span className="label">Reason for travel</span>
              <SegBar parts={CITIZEN_PURPOSE.slice(0, 4).map((s, i) => ({ key: s.key, value: s.share, color: SEQ[i] })).concat({ key: 'Other', value: CITIZEN_PURPOSE.slice(4).reduce((s, x) => s + x.share, 0), color: 'var(--s-muted)' })} fmt={(v) => `${Math.round(v * 100)}%`} />
              <div className="legend">
                {CITIZEN_PURPOSE.slice(0, 4).map((s, i) => <span key={s.key}><i style={{ background: SEQ[i] }} />{s.key.split(' ')[0]} {Math.round(s.share * 100)}%</span>)}
              </div>
            </div>
          </div>
        </Panel>
      </div>

      <div className="exec-row r2">
        <Panel className="bare" title="Faster from signal to decision" sub="median minutes, log scale" right={<span className="legend"><span><i style={{ background: '#7d7f85', borderRadius: '50%' }} />Manual baseline</span><span><i style={{ background: 'var(--s1)', borderRadius: '50%' }} />AI-assisted</span></span>}>
          <div className="pb">
            <Dumbbell rows={RESPONSE_SPEED} fmt={mins} />
          </div>
        </Panel>

        <Panel className="bare" title="Risk outlook" sub="chance of escalation in the next 30 days" right={<><AiTag kind="ml" label="Escalation-risk model" /><SimTag /></>}>
          <div className="pb">
            <BarList
              dense
              max={1}
              color="var(--c-rose)"
              fmt={(v) => `${Math.round(v * 100)}%`}
              rows={RISK_OUTLOOK.map((r) => ({
                key: r.iso2,
                label: (
                  <button className="linkrow" onClick={() => { const id = crisisIdFor(r.iso2); if (id) onOpenFile(id); }}>
                    <Flag iso2={r.iso2} size={18} />{r.country}
                  </button>
                ),
                value: r.p,
                sub: (
                  <span className={`delta ${r.d > 0.005 ? 'bad' : r.d < -0.005 ? 'good' : 'flat'}`}>
                    {r.d > 0 ? <ArrowUp size={11} strokeWidth={2.6} /> : <ArrowDown size={11} strokeWidth={2.6} />}{Math.abs(Math.round(r.d * 100))} pts
                  </span>
                ),
              }))}
            />
            <p className="muted small" style={{ marginTop: 12 }}>Change is against last month’s forecast. Model AUC 0.87 on held-out country-months.</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
