import { useMemo, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Database, MessagesSquare, Play, ScanText, TrendingUp, Waypoints, Workflow } from 'lucide-react';
import { IraqMap } from '../components/IraqMap';
import { Emblem } from '../components/ministry';
import { Clock, LangButton, Photo } from '../components/ui';
import { GOVERNORATES } from '../data/governorates';
import type { PhotoId } from '../data/photos';
import { GOV_PROJECTS, PROJECT_TOTALS, SOURCES, SPEND } from '../data/spend';
import { TOUR } from '../data/tour';
import { fmtInt, fmtPct } from '../lib/format';
import { makeProjection } from '../lib/geo';
import { AR, L, tr } from '../lib/i18n';
import { useNav, type Query, type Tab } from '../lib/route';

/* the tilted plane: wide enough that the imagery around Iraq fills the frame */
const PLANE = { w: 1700, h: 1500, pad: [430, 530, 430, 530] as [number, number, number, number] };

type Cap = { id: string; icon: typeof Database; photo: PhotoId; title: string; text: string; fig: ReactNode; figLabel: string; to: [Tab, string | null, Query?] };

/** Six capabilities, each named by what it does and opening the page that shows it best. */
const CAPS: Cap[] = [
  { id: 'join', icon: Database, photo: 'orbit', title: tr('Joining data'), text: tr('10 government systems checked, matched and joined into one record.'), fig: SOURCES.length, figLabel: tr('sources joined'), to: ['data', null] },
  { id: 'read', icon: ScanText, photo: 'highway', title: tr('Reading documents and imagery'), text: tr('Arabic certificates read into fields; progress counted from satellite scenes.'), fig: fmtInt(PROJECT_TOTALS.images), figLabel: tr('scenes read in 2026'), to: ['projects', 'PRJ-WA-0418'] },
  { id: 'forecast', icon: TrendingUp, photo: 'substation', title: tr('Forecasting'), text: tr('Year-end spending with its range, and levers that show what a decision changes.'), fig: fmtPct(SPEND.yearEnd[1], 0), figLabel: tr('forecast by 31 December'), to: ['spending', null] },
  { id: 'graph', icon: Waypoints, photo: 'port', title: tr('Connections'), text: tr('Companies, owners, addresses and accounts as one graph.'), fig: '63,000', figLabel: tr('companies in one graph'), to: ['networks', null] },
  { id: 'ask', icon: MessagesSquare, photo: 'campus', title: tr('Questions'), text: tr('Asked in Arabic or English, answered with a map, a table and the sources.'), fig: 2, figLabel: tr('languages: Arabic and English'), to: ['ask', null] },
  { id: 'agents', icon: Workflow, photo: 'civic', title: tr('Agents'), text: tr('Agents check a payment and draft a briefing; a person approves it.'), fig: 5, figLabel: tr('agents in one review'), to: ['agents', null, { run: 'wasit' }] },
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

      </main>

      <nav className="l-index" aria-label={tr('Capabilities')}>
        <ol>
          {CAPS.map((c) => (
            <li key={c.id}>
              <button className="l-card" onClick={() => go(c.to[0], c.to[1], null, c.to[2])}>
                <Photo id={c.photo} className="l-photo" />
                <span className="l-card-top">
                  <span className="l-ico">
                    <c.icon size={17} strokeWidth={1.8} />
                  </span>
                  <ArrowUpRight size={16} className="l-go flip" />
                </span>
                <span className="l-t">{c.title}</span>
                <span className="l-d">{c.text}</span>
                <span className="l-f">
                  <b className="num">{c.fig}</b>
                  {c.figLabel}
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
