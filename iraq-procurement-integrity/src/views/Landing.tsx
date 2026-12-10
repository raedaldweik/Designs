import { useMemo } from 'react';
import { ArrowRight, ArrowUpRight, Sparkles } from 'lucide-react';
import { SECTIONS, type Section } from '../App';
import { IraqMap } from '../components/IraqMap';
import { Emblem } from '../components/ministry';
import { Clock, LangButton, Money } from '../components/ui';
import { GOVERNORATES } from '../data/governorates';
import { INDICATORS } from '../data/indicators';
import { MINISTRIES, TOTALS } from '../data/ministries';
import { RINGS } from '../data/network';
import { MODELS, SOURCES } from '../data/fabric';
import { fmtInt } from '../lib/format';
import { makeProjection } from '../lib/geo';
import { L, tr } from '../lib/i18n';

/* the tilted plane: wide enough that the imagery around Iraq fills the frame */
const PLANE = { w: 1700, h: 1500, pad: [430, 530, 430, 530] as [number, number, number, number] };

const BLURB: Record<Section, string> = {
  oversight: tr('Every ministry and governorate in one picture: value, flags and what needs attention first.'),
  tender: tr('One tender from notice to payment, with each indicator pinned to the evidence behind it.'),
  networks: tr('Who really stands behind a bid: shared owners, addresses and accounts, and who wins in turn.'),
  cases: tr('Agents assemble the case and draft the paperwork. An officer takes every decision.'),
  ministries: tr('What leadership needs to know: competition, pricing, speed and where risk is rising.'),
  fabric: tr('Where each figure comes from, how each score is built and how far it can be trusted.'),
};

export function Landing({ onEnter, pending }: { onEnter: (t: Section) => void; pending: number }) {
  // one beam of light per governorate, as tall as its flagged value
  const beams = useMemo(() => {
    const P = makeProjection(PLANE.w, PLANE.h, PLANE.pad);
    const max = Math.max(...GOVERNORATES.map((g) => g.flaggedValue));
    return GOVERNORATES.map((g) => {
      const [x, y] = P([g.lon, g.lat]) as [number, number];
      return { id: g.id, x, y, h: 22 + 230 * Math.pow(g.flaggedValue / max, 0.8), hot: g.flaggedValue / max > 0.42 };
    });
  }, []);

  const figure: Record<Section, { v: React.ReactNode; l: string }> = {
    oversight: { v: <Money bn={TOTALS.value} />, l: tr('under watch') },
    tender: { v: fmtInt(TOTALS.flagged), l: tr('tenders flagged') },
    networks: { v: RINGS.length, l: tr('rings detected') },
    cases: { v: pending, l: tr('awaiting an officer') },
    ministries: { v: MINISTRIES.length, l: tr('ministries compared') },
    fabric: { v: SOURCES.length + MODELS.length, l: tr('sources and models') },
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
            <small>{tr('Mizan · Procurement integrity')}</small>
          </span>
        </div>
        <span className="sp" />
        <span className="sim-flag">{tr('Demonstration environment')}</span>
        <Clock />
        <LangButton />
      </header>

      <main className="l-hero">
        <div className="l-kicker">
          <Sparkles size={14} />
          {tr('Government contracts oversight')}
        </div>
        <h1 className="display">
          {tr('National procurement')}
          <br />
          <em>{tr('integrity platform')}</em>
        </h1>
        <div className="l-alt" lang={L('ar', 'en')}>
          {L('المنصة الوطنية لنزاهة العقود الحكومية', 'National Procurement Integrity Platform')}
        </div>
        <p className="l-sub">{tr('Every tender, award and payment across the ministries, in one line of sight.')}</p>

        <div className="l-cta">
          <button className="btn primary lg" onClick={() => onEnter('oversight')}>
            {tr('Enter the platform')} <ArrowRight size={17} className="flip" />
          </button>
          <div className="l-brief">
            <span className="l-brief-tag">{tr('Today')}</span>
            <span>
              <b className="num">{fmtInt(TOTALS.flagged)}</b> {tr('tenders flagged')}
            </span>
            <i />
            <span>
              <b className="num">{TOTALS.pausable}</b> {tr('risky awards not yet signed')}
            </span>
            <i />
            <span>
              <b className="num">{pending}</b> {tr('decisions waiting')}
            </span>
          </div>
        </div>
      </main>

      <nav className="l-index" aria-label={tr('Sections')}>
        <ol>
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <button className="l-card" onClick={() => onEnter(s.id)}>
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
        <span>{tr('All tenders, suppliers, people and figures shown are synthetic. Not an official system of the Republic of Iraq.')}</span>
      </footer>
    </div>
  );
}
