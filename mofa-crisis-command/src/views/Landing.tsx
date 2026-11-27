import { ArrowRight, ArrowUpRight, ChartColumn, Globe2, Network, Sparkles, Workflow } from 'lucide-react';
import { EarthHero } from '../components/EarthHero';
import { useNow } from '../components/ui';
import { CRISES, SEV_COUNTS, TOTALS } from '../data/crises';
import { SOURCES } from '../data/sources';
import { MODELS } from '../data/models';
import { AID_ROWS } from '../data/aid';
import { dohaTime, fmtInt, fmtUsdM } from '../lib/format';
import emblem from '../assets/mofa/qatar-emblem@3x.png';

type Dest = 'watch' | 'response' | 'executive' | 'fabric';

export function Landing({ onEnter, pending }: { onEnter: (t: Dest) => void; pending: number }) {
  const now = useNow();
  const { time, date } = dohaTime(new Date(now));
  const committed = AID_ROWS.reduce((s, r) => s + r.committed, 0);

  const modules: { id: Dest; icon: typeof Globe2; title: string; text: string; figure: string; unit: string }[] = [
    { id: 'watch', icon: Globe2, title: 'Global Watch', text: 'The world in one operating picture: crises, citizens, missions and routes.', figure: fmtInt(CRISES.length), unit: 'crises on watch' },
    { id: 'response', icon: Workflow, title: 'Response Desk', text: 'Agents prepare the response. Officers take the decisions.', figure: String(pending), unit: 'decisions awaiting approval' },
    { id: 'executive', icon: ChartColumn, title: 'Executive Brief', text: 'What leadership needs to know: funding, reach, citizens and outlook.', figure: fmtUsdM(committed, 0), unit: 'committed this year' },
    { id: 'fabric', icon: Network, title: 'Data & Models', text: 'Where every figure comes from, and how far each model can be trusted.', figure: `${SOURCES.length} · ${MODELS.length}`, unit: 'sources · models' },
  ];

  return (
    <div className="landing">
      <EarthHero />
      <div className="l-shade" />

      <header className="l-top">
        <div className="brand">
          <img src={emblem} alt="" />
          <div className="brand-text">
            <div className="brand-ar" lang="ar">وزارة الخارجية</div>
            <div className="brand-en">Ministry of Foreign Affairs</div>
          </div>
        </div>
        <span className="sp" />
        <span className="sim-flag">Simulated environment</span>
        <div className="clock">
          <b className="num">{time}</b>
          <small>Doha · {date.replace(/ \d{4}$/, '')}</small>
        </div>
      </header>

      <section className="l-hero">
        <div className="l-seal">
          <i /><i /><i />
          <img src={emblem} alt="State emblem" />
        </div>
        <p className="eyebrow">Ministry of Foreign Affairs · State of Qatar</p>
        <h2 className="l-ar" lang="ar">مركز إدارة الأزمات</h2>
        <h1 className="display">Crisis Management Command Center</h1>
        <p className="l-lede">Global situational awareness, citizen protection and humanitarian response — in one operating picture.</p>

        <div className="l-brief">
          <span><Sparkles size={13} /> Briefing</span>
          <p>
            <b>{CRISES.length}</b> crises on watch, <b>{SEV_COUNTS[0].n}</b> critical · <b>{fmtInt(TOTALS.citizensHighRisk)}</b> citizens in high-risk areas · <b>{pending}</b> decisions awaiting approval
          </p>
        </div>

        <button className="btn primary lg" onClick={() => onEnter('watch')}>
          Enter the command center <ArrowRight size={17} />
        </button>
      </section>

      <nav className="l-modules" aria-label="Sections">
        {modules.map((m) => (
          <button key={m.id} className={`l-mod ${m.id}`} onClick={() => onEnter(m.id)}>
            <span className="l-mod-top">
              <span className="l-mod-ic"><m.icon size={17} strokeWidth={1.7} /></span>
              <ArrowUpRight size={16} className="l-mod-go" />
            </span>
            <b>{m.title}</b>
            <span className="l-mod-text">{m.text}</span>
            <span className="l-mod-fig"><strong className="num">{m.figure}</strong><em>{m.unit}</em></span>
          </button>
        ))}
      </nav>

      <footer className="l-foot">
        <span>Demonstration environment</span>
        <i />
        <span>All incidents, figures and agent actions shown are synthetic</span>
        <i />
        <span>Not an official system of the State of Qatar</span>
      </footer>
    </div>
  );
}
