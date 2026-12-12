import { useApp } from '../../context/AppContext';
import { STUDIO_TEXT as TX } from '../../data/studio';

/**
 * Knowledge graph: the claim, its sources, places and evidence.
 * Only topics, places, datasets and documents appear here; never people.
 * Positions are percentages; the layout mirrors in right-to-left.
 */
export default function GraphView({ c }) {
  const { t, dir } = useApp();
  const flip = (x) => (dir === 'rtl' ? 100 - x : x);
  const pos = Object.fromEntries(c.graph.nodes.map((n) => [n.id, [flip(n.x), n.y]]));
  return (
    <div className="flex flex-col gap-3 h-full">
      <div className="kg flex-1" role="img" aria-label={t(c.question)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {c.graph.edges.map((e, i) => {
            const [x1, y1] = pos[e.a];
            const [x2, y2] = pos[e.b];
            return (
              <line
                key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={e.dashed ? 'rgba(15,23,42,0.4)' : 'rgba(31,75,143,0.55)'}
                strokeWidth={e.dashed ? 1.4 : 1.8} strokeDasharray={e.dashed ? '5 5' : undefined}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
        {c.graph.edges.map((e, i) => {
          const [x1, y1] = pos[e.a];
          const [x2, y2] = pos[e.b];
          return (
            <span key={i} className="kg-elabel" style={{ left: `${(x1 + x2) / 2}%`, top: `${(y1 + y2) / 2}%` }}>
              {t(e.label)}
            </span>
          );
        })}
        {c.graph.nodes.map((n) => (
          <div key={n.id} className={`kg-node kg-${n.kind}`} style={{ left: `${pos[n.id][0]}%`, top: `${pos[n.id][1]}%` }}>
            <div className="k upper">{t(n.k)}</div>
            <div className="t num">{t(n.t)}</div>
          </div>
        ))}
      </div>
      <p className="canvas-note">{t(TX.graphNote)}</p>
    </div>
  );
}
