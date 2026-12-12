import { useEffect, useRef, useState } from 'react';
import { Workflow } from 'lucide-react';
import { Metric, PageHead } from '../components/ui';
import { CITES, T_END, TOOL_SPANS, citeByN, citeCheckedAt, spanById } from '../data/agentrun';
import { ASSESSMENT, T1162 } from '../data/imaging';
import { tr } from '../lib/i18n';
import { useNav, type Query } from '../lib/route';
import { Assessment } from './agents/Assessment';
import { Canvas } from './agents/Canvas';
import { Player } from './agents/Player';
import { Trace } from './agents/Trace';
import { usePlayer, useReducedMotion, useVerdict } from './agents/run';

/**
 * The agent run that prepares procurement assessment PA-1162-01 on tender T-1162. While it plays, the open canvas
 * shows the coordinator handing the work to four agents and the briefing writer, and the trace beside it lists
 * every agent, tool and model call as an ADK trace does. When the run completes the assessment opens in the
 * canvas's place, with each citation linked to the span that supplied it. A person decides.
 * The run is simulated; ?play=1 plays it from the start.
 */
export function Agents({ q }: { q: Query }) {
  const { tourOn } = useNav();
  const reduced = useReducedMotion();
  const auto = q.play === '1' && !tourOn && !reduced;
  const p = usePlayer(auto);
  const v = useVerdict();
  const [view, setView] = useState<'run' | 'doc'>(auto ? 'run' : 'doc');
  const [sel, setSel] = useState<string | null>(null);
  const [cite, setCite] = useState<number | null>(null);

  // a link that asks for the run to play starts it again; the tour and a reduced-motion setting show the end
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (q.play === '1' && !tourOn && !reduced) replay();
  }, [q.play]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tourOn || reduced) {
      p.finish();
      setView('doc');
      if (tourOn) pick(null);
    }
  }, [tourOn, reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  // the assessment opens when the run completes while playing
  const wasPlaying = useRef(p.playing);
  useEffect(() => {
    if (wasPlaying.current && !p.playing && p.t >= T_END) setView('doc');
    wasPlaying.current = p.playing;
  }, [p.playing, p.t]);

  // a span the run has not reached yet cannot stay open
  useEffect(() => {
    if (sel && p.t < spanById(sel).span[0]) pick(null);
  }, [p.t, sel]);

  function pick(id: string | null) {
    setSel(id);
    setCite(null);
  }
  function onCite(n: number) {
    setSel(citeByN(n).span);
    setCite(n);
  }
  function replay() {
    pick(null);
    setView('run');
    p.replay();
  }
  const player = {
    ...p,
    replay,
    play: () => {
      setView('run');
      if (p.t >= T_END) replay();
      else p.play();
    },
  };

  const calls = TOOL_SPANS.filter((x) => p.t >= x.span[1]).length;
  const checked = CITES.filter((c) => p.t >= citeCheckedAt(c.n)).length;
  const ended = p.t >= T_END;
  const status = p.t < spanById('w1').span[0] ? tr('Not started') : !ended ? tr('Drafting') : v.state === 'approved' ? tr('Approved') : v.state === 'returned' ? tr('Returned') : tr('For decision');

  return (
    <div className="view agents ag9-page">
      <PageHead
        icon={Workflow}
        crumb={[tr('Agents'), ASSESSMENT.id]}
        title={tr('Agent review, {id}', { id: T1162.short })}
        lede={tr('Five agents and a coordinator draft the assessment from the tender’s documents, prices and registers. A person decides.')}
      >
        <Metric
          label={tr('Tool calls')}
          value={
            <>
              {calls}
              {calls < TOOL_SPANS.length && <small className="unit">/ {TOOL_SPANS.length}</small>}
            </>
          }
        />
        <Metric
          label={tr('Citations checked')}
          value={
            <>
              {checked}
              {checked < ASSESSMENT.citations && <small className="unit">/ {ASSESSMENT.citations}</small>}
            </>
          }
        />
        <Metric label={tr('Assessment')} value={status} />
      </PageHead>

      <div className="ag9-work fit-grow">
        <section className={`canvas ag9-main is-${view}`} data-tour="agents-canvas" aria-label={tr('Orchestration')}>
          {view === 'run' ? (
            <Canvas t={p.t} sel={sel} onSel={pick} motion={!reduced && p.playing} onOpen={() => setView('doc')} />
          ) : (
            <Assessment t={p.t} cite={cite} onCite={onCite} onShowRun={() => setView('run')} />
          )}
          <Player p={player} />
        </section>
        <Trace t={p.t} sel={sel} cite={cite} onSel={pick} playing={p.playing} />
      </div>
    </div>
  );
}
