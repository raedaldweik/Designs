import { useState } from 'react';
import { Footprints, Pause, Play } from 'lucide-react';
import { tr } from '../../lib/i18n';
import { useNav, type Query } from '../../lib/route';
import { Flow } from './Flow';
import { Inspector } from './Inspector';
import { isNode, litOf, type NodeKey } from './flowModel';
import { useReducedMotion } from './shared';

/**
 * The default Data view: the flow from 10 sources through the steps to the pages, and an inspector beside it.
 * The address keeps what is open: ?n=src.docs (a node) or ?follow=wasit (the path of certificate 6). During the
 * guided tour the path is shown unless the visitor turns it off.
 */
export function Sources({ q }: { q: Query }) {
  const { stay, tourOn } = useNav();
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState<boolean | null>(null);
  const [hover, setHover] = useState<NodeKey | null>(null);
  const [pathHot, setPathHot] = useState<number | null>(null);

  // an older address named a source as ?s=payments
  const fromQ = q.n ?? (q.s ? `src.${q.s}` : undefined);
  const sel: NodeKey | null = isNode(fromQ) ? fromQ : null;
  const tracing = !sel && (q.follow === 'wasit' || (tourOn && q.follow !== 'off'));
  const still = paused ?? reduced;

  // choosing the open node again closes it
  const pick = (k: NodeKey | null) => {
    const next = k && k === sel ? null : k;
    setHover(null);
    stay('data', null, null, next ? { n: next } : tourOn ? { follow: 'off' } : {});
  };
  const trace = (on: boolean) => {
    setHover(null);
    setPathHot(null);
    stay('data', null, null, on ? { follow: 'wasit' } : tourOn ? { follow: 'off' } : {});
  };

  const lit = litOf(hover ?? sel ?? (tracing ? 'wasit' : null));

  return (
    <div className="dt-body fit-grow">
      <section className="panel dt-main df-main" data-tour="data-flow" aria-labelledby="df-h">
        <header className="ph df-head">
          <h2 id="df-h">
            {tr('From 10 systems to every page')}
            <span className="sub">{tr('Select a source, a step or a page')}</span>
          </h2>
          <span className="sp" />
          <button className="btn sm ghost df-motion" onClick={() => setPaused(!still)}>
            {still ? <Play size={13} strokeWidth={2.2} aria-hidden="true" /> : <Pause size={13} strokeWidth={2.2} aria-hidden="true" />}
            {still ? tr('Play') : tr('Pause')}
          </button>
          <button className={`btn sm ${tracing ? 'gold' : 'primary'} df-follow`} aria-pressed={tracing} onClick={() => trace(!tracing)}>
            <Footprints size={14} strokeWidth={2} aria-hidden="true" />
            {tr('Follow the Wasit certificate')}
          </button>
        </header>
        <Flow sel={sel} tracing={tracing} lit={lit} paused={still} pathHot={pathHot} onHover={setHover} onPick={pick} />
      </section>
      <div className="dt-side">
        <Inspector sel={sel} tracing={tracing} onPick={pick} onHover={setHover} onPathHot={setPathHot} onTrace={trace} />
      </div>
    </div>
  );
}
