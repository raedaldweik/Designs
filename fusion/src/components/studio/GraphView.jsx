import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { STUDIO_TEXT as TX, VIEWS } from '../../data/studio';
import { Icon } from '../icons';

/**
 * Knowledge graph: the claim, its sources, places and evidence.
 * Only topics, places, datasets and documents appear here; never people.
 * Positions are percentages; the layout mirrors in right-to-left.
 * Selecting a node lights its links and offers where to go next.
 */
export default function GraphView({ c, onEvidence, onView }) {
  const { t, dir, showOnMap } = useApp();
  const [sel, setSel] = useState(null);
  const flip = (x) => (dir === 'rtl' ? 100 - x : x);
  const pos = Object.fromEntries(c.graph.nodes.map((n) => [n.id, [flip(n.x), n.y]]));
  const byId = Object.fromEntries(c.graph.nodes.map((n) => [n.id, n]));
  const node = sel ? byId[sel] : null;
  const touches = (e) => e.a === sel || e.b === sel;
  const linked = new Set(sel ? c.graph.edges.filter(touches).flatMap((e) => [e.a, e.b]) : []);
  const neighbours = node ? c.graph.edges.filter(touches).map((e) => byId[e.a === sel ? e.b : e.a]) : [];

  return (
    <div className="flex flex-col gap-3 h-full">
      <div className={`kg flex-1 ${sel ? 'has-sel' : ''}`} onClick={() => setSel(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {c.graph.edges.map((e, i) => {
            const [x1, y1] = pos[e.a];
            const [x2, y2] = pos[e.b];
            const on = sel && touches(e);
            return (
              <line
                key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={on ? '#1f4b8f' : e.dashed ? 'rgba(15,23,42,0.4)' : 'rgba(31,75,143,0.55)'}
                strokeOpacity={sel && !on ? 0.3 : 1}
                strokeWidth={on ? 2.6 : e.dashed ? 1.4 : 1.8} strokeDasharray={e.dashed ? '5 5' : undefined}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
        {c.graph.edges.map((e, i) => {
          const [x1, y1] = pos[e.a];
          const [x2, y2] = pos[e.b];
          return (
            <span
              key={i} className={`kg-elabel ${sel ? (touches(e) ? 'on' : 'dim') : ''}`}
              style={{ left: `${(x1 + x2) / 2}%`, top: `${(y1 + y2) / 2}%` }}
            >
              {t(e.label)}
            </span>
          );
        })}
        {c.graph.nodes.map((n) => (
          <button
            key={n.id} type="button" data-node={n.id}
            className={`kg-node kg-${n.kind} ${sel === n.id ? 'sel' : ''} ${sel && !linked.has(n.id) ? 'dim' : ''}`}
            style={{ left: `${pos[n.id][0]}%`, top: `${pos[n.id][1]}%` }}
            aria-pressed={sel === n.id}
            onClick={(ev) => { ev.stopPropagation(); setSel(sel === n.id ? null : n.id); }}
          >
            <span className="k upper block">{t(n.k)}</span>
            <span className="t num block">{t(n.t)}</span>
          </button>
        ))}
      </div>

      <div className="kg-detail" aria-live="polite">
        {!node ? (
          <span className="kg-hint"><Icon name="graph" size={14} /> {t(TX.graphHint)}</span>
        ) : (
          <>
            <span className="kg-detail-t num">{t(node.t)}</span>
            <span className="kg-detail-links">
              <span className="kg-detail-k">{t(TX.links)} · {neighbours.length}</span>
              {neighbours.map((m) => (
                <button key={m.id} type="button" className="kg-link num" onClick={() => setSel(m.id)}>{t(m.t)}</button>
              ))}
            </span>
            <span className="kg-detail-actions">
              {node.ev && (
                <button type="button" className="link-btn" onClick={() => onEvidence(node.ev)}>
                  <Icon name="doc" size={13} /> {t(TX.citesEvidence)} {node.ev}
                </button>
              )}
              {node.view && (
                <button type="button" className="link-btn" onClick={() => onView(node.view)}>
                  <Icon name={VIEWS.find((v) => v.id === node.view).icon} size={13} /> {t(VIEWS.find((v) => v.id === node.view).label)}
                </button>
              )}
              {node.map && (
                <button type="button" className="link-btn" onClick={() => showOnMap(node.map)}>
                  <Icon name="pin" size={13} /> {t(TX.showOnMap)}
                </button>
              )}
            </span>
          </>
        )}
      </div>
      <p className="canvas-note">{t(TX.graphNote)}</p>
    </div>
  );
}
