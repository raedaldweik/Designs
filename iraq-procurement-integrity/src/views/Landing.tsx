import { useMemo } from 'react';
import { ArrowRight, ArrowUpRight, Sparkles } from 'lucide-react';
import { SECTIONS, type Section } from '../App';
import { IraqMap } from '../components/IraqMap';
import { RosetteBand, Seal } from '../components/Seal';
import { Money, useNow } from '../components/ui';
import { GOVERNORATES, MAX_SHARE } from '../data/governorates';
import { INDICATORS } from '../data/indicators';
import { MINISTRIES, TOTALS } from '../data/ministries';
import { RINGS } from '../data/network';
import { MODELS, SOURCES } from '../data/fabric';
import { baghdadTime, fmtInt } from '../lib/format';
import { makeProjection } from '../lib/geo';

const MAP = 760;

const BLURB: Record<Section, string> = {
  oversight: 'Every ministry and governorate in one picture: value, flags and what needs attention first.',
  tender: 'One tender from notice to payment, with each indicator pinned to the evidence behind it.',
  networks: 'Who really stands behind a bid: shared owners, addresses and accounts, and who wins in turn.',
  cases: 'Agents assemble the case and draft the paperwork. An officer takes every decision.',
  ministries: 'What leadership needs to know: competition, pricing, speed and where risk is rising.',
  fabric: 'Where each figure comes from, how each score is built and how far it can be trusted.',
};

export function Landing({ onEnter, pending }: { onEnter: (t: Section) => void; pending: number }) {
  const now = useNow();
  const { time, long } = baghdadTime(new Date(now));

  const values = useMemo(() => Object.fromEntries(GOVERNORATES.map((g) => [g.id, 0.1 + 0.72 * Math.pow(g.share / MAX_SHARE, 2)])), []);
  // one beam of light per governorate, as tall as its flagged value
  const beams = useMemo(() => {
    const P = makeProjection(MAP, MAP, 26);
    const max = Math.max(...GOVERNORATES.map((g) => g.flaggedValue));
    return GOVERNORATES.map((g) => {
      const [x, y] = P([g.lon, g.lat]) as [number, number];
      return { id: g.id, x, y, h: 26 + 250 * Math.pow(g.flaggedValue / max, 0.8), hot: g.flaggedValue / max > 0.42 };
    });
  }, []);

  const figure: Record<Section, { v: React.ReactNode; l: string }> = {
    oversight: { v: <Money bn={TOTALS.value} />, l: 'under watch' },
    tender: { v: fmtInt(TOTALS.flagged), l: 'tenders flagged' },
    networks: { v: RINGS.length, l: 'rings detected' },
    cases: { v: pending, l: 'decisions awaiting an officer' },
    ministries: { v: MINISTRIES.length, l: 'ministries compared' },
    fabric: { v: `${SOURCES.length} · ${MODELS.length}`, l: 'sources · models' },
  };

  return (
    <div className="landing">
      {/* artwork: the map of Iraq as a table of light */}
      <div className="l-art" aria-hidden>
        <div className="l-horizon" />
        <div className="l-scene">
          <div className="l-plane">
            <div className="l-floor" />
            <IraqMap w={MAP} h={MAP} pad={26} values={values} art />
            {beams.map((b) => (
              <span key={b.id} className={`beam ${b.hot ? 'hot' : ''}`} style={{ left: b.x, top: b.y, height: b.h }} />
            ))}
          </div>
        </div>
      </div>

      <header className="l-top">
        <div className="l-brand">
          <Seal size={46} />
          <div>
            <div className="l-brand-ar" lang="ar">جمهورية العراق</div>
            <div className="l-brand-en">Republic of Iraq</div>
          </div>
        </div>
        <span className="sp" />
        <span className="sim-flag">Simulated environment</span>
        <div className="clock">
          <b className="num">{time}</b>
          <small>Baghdad · {long}</small>
        </div>
      </header>

      <main className="l-hero">
        <div className="eyebrow">Mizan · Government contracts oversight</div>
        <div className="l-ar" lang="ar">المنصة الوطنية لنزاهة العقود الحكومية</div>
        <h1 className="display">
          National Procurement
          <br />
          Integrity Platform
        </h1>
        <p className="l-sub">Every tender, award and payment across the ministries, in one line of sight.</p>

        <div className="l-brief">
          <span className="l-brief-tag">
            <Sparkles size={12} /> Today
          </span>
          <span>
            <b className="num">{fmtInt(TOTALS.flagged)}</b> tenders flagged · <b className="num">{TOTALS.pausable}</b> high-risk awards not yet signed ·{' '}
            <b className="num">{pending}</b> decisions awaiting an officer
          </span>
        </div>

        <div className="l-cta">
          <button className="btn primary lg" onClick={() => onEnter('oversight')}>
            Enter the platform <ArrowRight size={17} />
          </button>
          <span className="l-cta-note">
            {MINISTRIES.length} ministries · {GOVERNORATES.length} governorates · {INDICATORS.length} indicators
          </span>
        </div>
      </main>

      <nav className="l-index" aria-label="Sections">
        <RosetteBand />
        <ol>
          {SECTIONS.map((s, i) => (
            <li key={s.id}>
              <button onClick={() => onEnter(s.id)}>
                <span className="l-n mono">0{i + 1}</span>
                <span className="l-t">
                  {s.title}
                  <ArrowUpRight size={14} />
                </span>
                <span className="l-t-ar" lang="ar">{s.ar}</span>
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
        <b>Demonstration environment</b>
        <i />
        All tenders, suppliers, people and figures shown are synthetic
        <i />
        Not an official system of the Republic of Iraq
      </footer>
    </div>
  );
}
