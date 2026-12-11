import { useMemo, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Banknote, FileSearch, HardHat, Play, ReceiptText, Send } from 'lucide-react';
import { SECTIONS } from '../App';
import { IraqMap } from '../components/IraqMap';
import { Emblem } from '../components/ministry';
import { Clock, LangButton, Money, Photo } from '../components/ui';
import { GOVERNORATES } from '../data/governorates';
import { TOTALS } from '../data/ministries';
import { SECTION_PHOTO } from '../data/photos';
import { GOV_PROJECTS, PROJECT_TOTALS, SOURCES, SPEND } from '../data/spend';
import { TOUR } from '../data/tour';
import { fmtInt, fmtPct } from '../lib/format';
import { makeProjection } from '../lib/geo';
import { AR, L, tr } from '../lib/i18n';
import { useNav, type Section, type Tab } from '../lib/route';

/* the tilted plane: wide enough that the imagery around Iraq fills the frame */
const PLANE = { w: 1700, h: 1500, pad: [430, 530, 430, 530] as [number, number, number, number] };

const BLURB: Record<Section, string> = {
  overview: tr('Where the budget stands, the projects to watch and the morning briefing.'),
  spending: tr('Budget execution by ministry, the year-end forecast and what-if scenarios.'),
  projects: tr('Progress measured from satellite imagery, set against what was paid.'),
  tender: tr('Tenders with prices compared to similar purchases, and indicators for review.'),
  networks: tr('Companies, owners, addresses and accounts as one graph.'),
  ask: tr('Questions in Arabic or English, answered with a chart and its sources.'),
  data: tr('Government systems joined, documents read and company records matched.'),
};

/** Follow the money: each step, what the platform holds for it, and the capability that watches it. */
const STEPS: { icon: typeof Banknote; step: string; fig: ReactNode; what: string; cap: string; to: [Tab, string?, string?] }[] = [
  { icon: Banknote, step: tr('Budget'), fig: <Money bn={SPEND.allocated} />, what: tr('allocated in 2026'), cap: tr('Forecasting'), to: ['spending', 'forecast'] },
  { icon: FileSearch, step: tr('Tender'), fig: fmtInt(TOTALS.tenders), what: tr('tenders this year'), cap: tr('Price benchmarking'), to: ['tender'] },
  { icon: ReceiptText, step: tr('Supplier'), fig: '63,000', what: tr('companies matched'), cap: tr('Graph analytics'), to: ['networks'] },
  { icon: Send, step: tr('Payment'), fig: fmtPct(SPEND.paid / SPEND.allocated, 1), what: tr('of the budget paid'), cap: tr('Document reading'), to: ['data', 'reading'] },
  { icon: HardHat, step: tr('Built'), fig: fmtInt(PROJECT_TOTALS.imaged), what: tr('projects checked from imagery'), cap: tr('Satellite imagery'), to: ['projects', 'PRJ-WA-0418'] },
];

export function Landing() {
  const { go, startTour } = useNav();
  // one beam of light per governorate capital, as tall as its number of projects; brighter where more of them are late
  const beams = useMemo(() => {
    const P = makeProjection(PLANE.w, PLANE.h, PLANE.pad);
    const max = Math.max(...Object.values(GOV_PROJECTS).map((g) => g.projects));
    return GOVERNORATES.flatMap((g) => {
      const d = GOV_PROJECTS[g.id];
      if (!d) return [];
      const [x, y] = P([g.lon, g.lat]) as [number, number];
      return [{ id: g.id, x, y, h: 22 + 230 * Math.pow(d.projects / max, 0.8), hot: (d.delayed + d.stalled) / d.projects > 0.4 }];
    });
  }, []);

  const figure: Record<Section, { v: ReactNode; l: string }> = {
    overview: { v: <Money bn={SPEND.allocated} />, l: tr('investment budget') },
    spending: { v: fmtPct(SPEND.yearEnd[1], 0), l: tr('forecast by 31 December') },
    projects: { v: fmtInt(PROJECT_TOTALS.imaged), l: tr('checked from imagery this month') },
    tender: { v: fmtInt(TOTALS.flagged), l: tr('flagged for review') },
    networks: { v: '63,000', l: tr('companies in one graph') },
    ask: { v: 2, l: tr('languages: Arabic and English') },
    data: { v: SOURCES.length, l: tr('sources joined') },
  };

  return (
    <div className="landing">
      {/* artwork: Iraq at night, seen from orbit, with a beam of light on each governorate */}
      <div className="l-art" aria-hidden>
        <div className="l-scene">
          <div className="l-plane" style={{ width: PLANE.w, height: PLANE.h }}>
            <IraqMap w={PLANE.w} h={PLANE.h} pad={PLANE.pad} art />
            {beams.map((b) => (
              <span key={b.id} className={`beam ${b.hot ? 'hot' : ''}`} style={{ left: b.x, top: b.y, height: b.h }} />
            ))}
          </div>
        </div>
        <div className="l-shade" />
      </div>

      <header className="l-top">
        <div className="brand">
          <Emblem size={46} />
          <span className="brand-name">
            <b>{tr('Republic of Iraq')}</b>
            <small>{tr('Public spending platform')}</small>
          </span>
        </div>
        <span className="sp" />
        <div className="l-tools">
          <span className="sim-flag">{tr('Demonstration environment')}</span>
          <Clock />
          <i className="bar-sep" />
          <LangButton />
        </div>
      </header>

      <main className="l-hero">
        <h1 className="display">
          {tr('National public')}
          <br />
          <em>{tr('spending platform')}</em>
        </h1>
        <div className="l-alt" lang={L('ar', 'en')}>
          {L('المنصة الوطنية للإنفاق العام', 'National Public Spending Platform')}
        </div>
        <p className="l-sub">{tr('The 2026 investment budget of 12 ministries, followed from allocation to tender, contract, payment and the works on the ground.')}</p>

        <div className="l-cta">
          <button className="btn primary lg" onClick={() => startTour(0)}>
            <Play size={16} /> {tr('Start the guided tour')}
          </button>
          <button className="btn lg l-own" onClick={() => go('overview')}>
            {tr('Explore on your own')} <ArrowRight size={16} className="flip" />
          </button>
          <span className="l-cta-note">{tr('{n} stops · about 6 minutes', { n: TOUR.length })}</span>
        </div>

        {/* follow the money: five steps, each with its figure and the capability that watches it */}
        <ol className="l-flow" aria-label={tr('From budget to building')}>
          {STEPS.map((s, i) => (
            <li key={i}>
              <button onClick={() => go(s.to[0], s.to[1] ?? null)}>
                <span className="lf-top">
                  <s.icon size={15} strokeWidth={1.9} />
                  <span>{s.step}</span>
                </span>
                <b className="num">{s.fig}</b>
                <span className="lf-what">{s.what}</span>
                <span className="lf-cap">{s.cap}</span>
              </button>
              {i < STEPS.length - 1 && <ArrowRight size={14} className="lf-arrow flip" aria-hidden="true" />}
            </li>
          ))}
        </ol>
      </main>

      <nav className="l-index" aria-label={tr('Sections')}>
        <ol>
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <button className="l-card" onClick={() => go(s.id)}>
                <Photo id={SECTION_PHOTO[s.id]} className="l-photo" />
                <span className="l-card-top">
                  <span className="l-ico">
                    <s.icon size={17} strokeWidth={1.8} />
                  </span>
                  <ArrowUpRight size={16} className="l-go flip" />
                </span>
                <span className="l-t">{s.title}</span>
                <span className="l-d">{BLURB[s.id]}</span>
                <span className="l-f">
                  <b className="num">{figure[s.id].v}</b>
                  {figure[s.id].l}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <footer className="l-foot">
        <span>
          {tr('12 ministries')} · {GOVERNORATES.length} {tr('governorates')} · {fmtInt(PROJECT_TOTALS.active)} {tr('projects')}
        </span>
        <span className="sp" />
        <span>{tr('All projects, tenders, companies, people and figures shown are synthetic, and the pictures and imagery are illustrations. Not an official system of the Republic of Iraq.')}</span>
      </footer>
    </div>
  );
}
