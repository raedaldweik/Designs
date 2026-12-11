import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Workflow } from 'lucide-react';
import { Metric, PageHead } from '../components/ui';
import { AGENTS, BRIEF, SOURCE_IDS, T_END, TOOLS, REQUEST } from '../data/agentrun';
import { SECTION_PHOTO } from '../data/photos';
import { tr } from '../lib/i18n';
import { useNav, type Query } from '../lib/route';
import { Briefing } from './agents/Briefing';
import { Canvas, srcState, type Sel } from './agents/Canvas';
import { Inspector } from './agents/Inspector';
import { Player } from './agents/Player';
import { usePlayer, useReducedMotion, useVerdict, verdict } from './agents/run';

/**
 * The agent review of one payment: a coordinator hands payment request PR-0418-06 to four agents, each calls
 * tools that read sources, the coordinator sets their findings side by side and drafts a briefing for a person
 * to approve. The run is simulated and plays on the canvas; any node opens its detail beside it.
 */
export function Agents({ q }: { q: Query }) {
  const { go, tourOn } = useNav();
  const reduced = useReducedMotion();
  const p = usePlayer(q.play === '1' && !tourOn && !reduced);
  const v = useVerdict();
  const [sel, setSel] = useState<Sel>(null);
  const [rev, setRev] = useState(0);

  // a link that asks for the run to play starts it again; the tour and a reduced-motion setting show the end
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (q.play === '1' && !tourOn && !reduced) restart();
  }, [q.play, q.run]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tourOn || reduced) {
      p.finish();
      if (tourOn) setSel(null);
    }
  }, [tourOn, reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  function restart() {
    verdict.reset();
    setSel(null);
    setRev((n) => n + 1);
    p.replay();
  }
  const player = { ...p, replay: restart, play: p.t >= T_END ? restart : p.play };

  const toolsDone = TOOLS.filter((x) => p.t >= x.span[1]).length;
  const srcRead = SOURCE_IDS.filter((s) => srcState(p.t, s) !== 'idle').length;
  const ended = p.t >= T_END;
  const showBrief = sel === null || sel === 'brief';

  return (
    <div className="view agents ag-page">
      <PageHead
        photo={SECTION_PHOTO.agents}
        icon={Workflow}
        crumb={[tr('Agents'), REQUEST.id]}
        title={tr('Payment review, Wasit irrigation')}
        lede={
          <>
            {tr('Request {id} ({amt}), checked by 5 agents before release.', { id: REQUEST.id, amt: REQUEST.amount })}
            <span className="ag-from">
              <button type="button" className="ag-link" onClick={() => go('ask', null, null, { q: 'exposure' })}>
                {tr('Asked in Ask')} <ArrowUpRight size={12} className="flip" />
              </button>
              <button type="button" className="ag-link" onClick={() => go('projects', REQUEST.project)} title={REQUEST.title}>
                <bdi>{REQUEST.project}</bdi> <ArrowUpRight size={12} className="flip" />
              </button>
            </span>
          </>
        }
      >
        <Metric label={tr('Agents')} value={AGENTS.length + 1} />
        <Metric
          label={tr('Tool calls')}
          value={
            <>
              {toolsDone}
              {!ended && <small className="unit">/ {TOOLS.length}</small>}
            </>
          }
        />
        <Metric label={tr('Sources read')} value={ended ? SOURCE_IDS.length : srcRead} />
        <Metric
          label={tr('Briefing')}
          value={p.t < BRIEF[0] ? tr('Not started') : !ended ? tr('Drafting') : v.state === 'approved' ? tr('Approved') : v.state === 'returned' ? tr('Returned') : tr('1 to approve')}
        />
      </PageHead>

      <div className="ag-work fit-grow">
        <section className="panel ag-canvas-panel" data-tour="agents-canvas" aria-labelledby="ag-canvas-h">
          <Canvas t={p.t} sel={sel} onSel={setSel} motion={!reduced && p.playing} />
          <Player p={player} />
        </section>

        <section className={`panel raised ag-side ${showBrief ? 'is-brief' : 'is-ins'}`} data-tour={showBrief ? 'agents-briefing' : undefined} aria-labelledby="ag-side-h">
          {showBrief ? <Briefing t={p.t} rev={rev} /> : <Inspector sel={sel!} t={p.t} onSel={setSel} />}
        </section>
      </div>
    </div>
  );
}
