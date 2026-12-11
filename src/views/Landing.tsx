import { useMemo } from 'react';
import { ArrowRight, ArrowUpRight, Sparkles } from 'lucide-react';
import { SECTIONS, type Query, type Section } from '../App';
import { IraqMap } from '../components/IraqMap';
import { Emblem } from '../components/ministry';
import { Clock, LangButton, Money, Photo } from '../components/ui';
import { GOVERNORATES } from '../data/governorates';
import { INDICATORS } from '../data/indicators';
import { MINISTRIES, TOTALS } from '../data/ministries';
import { PAY } from '../data/contracts';
import { GROUPS_UNDER_REVIEW } from '../data/network';
import { SECTION_PHOTO } from '../data/photos';
import { fmtInt } from '../lib/format';
import { makeProjection } from '../lib/geo';
import { heroStanding } from '../data/cases';
import { L, tr } from '../lib/i18n';
import { useSession } from '../lib/session';

/* the tilted plane: wide enough that the imagery around Iraq fills the frame */
const PLANE = { w: 1700, h: 1500, pad: [430, 530, 430, 530] as [number, number, number, number] };

const BLURB: Record<Section, string> = {
  oversight: tr('Contract value, flagged tenders and open cases by ministry and governorate.'),
  tender: tr('Worklist of flagged tenders with risk score, primary indicator and available action.'),
  contracts: tr('Payment requests screened before release, and payments set against delivery.'),
  networks: tr('Supplier risk register, ownership and account links, and award rotation analysis.'),
  cases: tr('Pending decisions, review observations and the activity log for each case.'),
  analytics: tr('Ministry benchmarking, change analysis and scenario simulation.'),
  fabric: tr('Indicator library, data coverage by ministry, models and architecture.'),
};

export function Landing({
  onEnter, onOpenTenders, onOpenCase, pending,
}: { onEnter: (t: Section) => void; onOpenTenders: (scope?: Query) => void; onOpenCase: () => void; pending: number }) {
  const held = heroStanding(useSession().rulings).held;
  // one beam of light per governorate, as tall as its flagged value
  const beams = useMemo(() => {
    const P = makeProjection(PLANE.w, PLANE.h, PLANE.pad);
    const max = Math.max(...GOVERNORATES.map((g) => g.flaggedValue));
    return GOVERNORATES.map((g) => {
      const [x, y] = P([g.lon, g.lat]) as [number, number];
      return { id: g.id, x, y, h: 22 + 230 * Math.pow(g.flaggedValue / max, 0.8), hot: g.flaggedValue / max > 0.42 };
    });
  }, []);

  /* the Suppliers page's count of groups under review; switched to the shared constant once network.ts exports it */
  const figure: Record<Section, { v: React.ReactNode; l: string }> = {
    oversight: { v: <Money bn={TOTALS.value} />, l: tr('monitored') },
    tender: { v: fmtInt(TOTALS.flagged), l: tr('flagged tenders') },
    contracts: { v: PAY.flagged, l: tr('requests to review') },
    networks: { v: GROUPS_UNDER_REVIEW, l: tr('groups under review') },
    cases: { v: pending, l: tr('decisions pending') },
    analytics: { v: MINISTRIES.length, l: tr('ministries benchmarked') },
    fabric: { v: INDICATORS.length, l: tr('indicators') },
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
            <small>{tr('Procurement integrity platform')}</small>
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
        <div className="l-kicker">
          <Sparkles size={14} />
          {tr('Public procurement oversight')}
        </div>
        <h1 className="display">
          {tr('National procurement')}
          <br />
          <em>{tr('integrity platform')}</em>
        </h1>
        <div className="l-alt" lang={L('ar', 'en')}>
          {L('المنصة الوطنية لنزاهة العقود الحكومية', 'National Procurement Integrity Platform')}
        </div>
        <p className="l-sub">{tr('Risk monitoring, investigation and case management for tenders, awards and contracts across the ministries.')}</p>

        <div className="l-cta">
          <button className="btn primary lg" onClick={() => onEnter('oversight')}>
            {tr('Enter the platform')} <ArrowRight size={17} className="flip" />
          </button>
          <div className="l-brief">
            <span className="l-brief-tag">{tr('Today')}</span>
            <button onClick={() => onOpenTenders()}>
              <b className="num">{fmtInt(TOTALS.flagged)}</b> {tr('flagged tenders')}
            </button>
            <i />
            <button onClick={() => onOpenTenders({ stage: 'award', score: '70' })}>
              <b className="num">{TOTALS.pausable - (held ? 1 : 0)}</b> {tr('high-risk awards pending signature')}
            </button>
            <i />
            <button onClick={onOpenCase}>
              <b className="num">{pending}</b> {tr('decisions pending')}
            </button>
          </div>
        </div>
      </main>

      <nav className="l-index" aria-label={tr('Sections')}>
        <ol>
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <button className="l-card" onClick={() => onEnter(s.id)}>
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
          {MINISTRIES.length} {tr('ministries')} · {GOVERNORATES.length} {tr('governorates')} · {INDICATORS.length} {tr('indicators')}
        </span>
        <span className="sp" />
        <span>{tr('All tenders, suppliers, people and figures shown are synthetic, and the pictures are illustrations. Not an official system of the Republic of Iraq.')}</span>
      </footer>
    </div>
  );
}
