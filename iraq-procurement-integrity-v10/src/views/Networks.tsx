import { useEffect, useMemo, useState } from 'react';
import { Braces, ListChecks, Waypoints } from 'lucide-react';
import { BuiltWithButton } from '../components/BuiltWith';
import { Tech } from '../components/tech';
import { Score } from '../components/ui';
import { DEFAULT_RING, GRAPH_QUERIES, GROUPS_UNDER_REVIEW, LINKS, NODES, RING_ORDER, RINGS } from '../data/network';
import { SUPPLIERS } from '../data/suppliers';
import { fmtInt } from '../lib/format';
import { L, tr } from '../lib/i18n';
import { useNav } from '../lib/route';
import { Graph, Legend } from './suppliers/Graph';
import { Inspector, type Picked } from './suppliers/Inspector';
import { ringNodes } from './suppliers/layout';
import { nodeOfRow, rowOfNode } from './suppliers/model';
import { QueryPanel } from './suppliers/Query';
import { RegisterTools, SupplierRegister, type RegisterFilter } from './SupplierRegister';

export type SupplierView = 'graph' | 'register';

const ORDER = RING_ORDER as readonly string[];
const ringsWith = (id: string) => ORDER.filter((r) => ringNodes(r).some((n) => n.id === id));

/**
 * The supplier relationship workspace. A graph canvas takes most of the width, a wider entity inspector stands beside
 * it, and the register is a second view of the same workspace. The address carries the group (?ring=), the mark
 * selected in the graph (?n=) and the supplier selected in the register (#networks/register?s=), so a link from
 * another page opens the same view.
 */
export function Networks({
  view, onOpenFile, supplier,
}: {
  view: SupplierView;
  /** kept for the shell; the workspace moves between its views itself, so the group stays with it */
  onView?: (v: SupplierView) => void;
  /** opens a tender file; with no reference, the file of the tender built out in full */
  onOpenFile: (tid?: string) => void;
  /** the supplier selected in the register, from the address (#networks/register?s=<id>) */
  supplier?: string | null;
  onSupplier?: (id: string | null) => void;
}) {
  const { route, go, stay } = useNav();
  const q = route.q;
  const ringId = ORDER.includes(q.ring) ? q.ring : DEFAULT_RING;
  const ring = RINGS.find((r) => r.id === ringId)!;
  const nodeId = view === 'graph' && q.n && ringNodes(ringId).some((n) => n.id === q.n) ? q.n : null;
  const row = view === 'register' && supplier ? SUPPLIERS.find((s) => s.id === supplier) : undefined;
  // one link's source record, opened from the graph or from a list of connections
  const [linkI, setLinkI] = useState<number | null>(null);
  const [queryOpen, setQueryOpen] = useState(false);
  const [rq, setRq] = useState('');
  const [filter, setFilter] = useState<RegisterFilter>('all');

  const graphLink = linkI !== null && LINKS[linkI] && (view === 'register' || ringNodes(ringId).some((n) => n.id === LINKS[linkI].s)) ? linkI : null;
  const picked: Picked =
    graphLink !== null ? { kind: 'link', i: graphLink }
    : nodeId ? { kind: 'node', node: NODES.find((n) => n.id === nodeId)! }
    : row ? { kind: 'row', row }
    : { kind: 'ring' };

  const at = (r: string, extra: Record<string, string> = {}) => ({ ring: r, ...extra });
  const setRing = (r: string) => {
    setLinkI(null);
    stay('networks', null, null, at(r));
  };
  const pickNode = (id: string) => {
    setLinkI(null);
    if (view === 'graph' && ringNodes(ringId).some((n) => n.id === id)) return stay('networks', null, null, at(ringId, id === nodeId ? {} : { n: id }));
    // from the register, a person or a detail is read in the graph, where it is drawn
    const r = ringsWith(id).includes(ringId) ? ringId : (ringsWith(id)[0] ?? ringId);
    go('networks', null, null, at(r, { n: id }));
  };
  const pickRow = (sid: string) => {
    setLinkI(null);
    const s = SUPPLIERS.find((x) => x.id === sid);
    stay('networks', 'register', null, at(s?.ring ?? ringId, { s: sid }));
  };
  const clear = () => {
    setLinkI(null);
    stay('networks', view === 'register' ? 'register' : null, null, at(ringId));
  };
  const pickLink = (i: number) => setLinkI(i === linkI ? null : i);
  const setView = (v: SupplierView) => {
    if (v === view) return;
    setLinkI(null);
    if (v === 'register') {
      const s = nodeId ? rowOfNode(nodeId) : undefined;
      return go('networks', 'register', null, at(ringId, s ? { s: s.id } : {}));
    }
    // back to the graph with the supplier selected there, in its own group where it has one
    const n = row ? nodeOfRow(row) : undefined;
    const r = n ? (ringsWith(n.id).includes(ringId) ? ringId : (ringsWith(n.id)[0] ?? ringId)) : ringId;
    go('networks', null, null, at(r, n && ringsWith(n.id).length ? { n: n.id } : {}));
  };

  // Escape steps back: a record, then a selection, then the query panel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.drawer')) return;
      if (linkI !== null || nodeId || row) clear();
      else if (queryOpen) setQueryOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const lights = useMemo(() => (queryOpen && view === 'graph' && GRAPH_QUERIES[ringId] ? new Set(GRAPH_QUERIES[ringId].lights) : null), [queryOpen, view, ringId]);
  const ordered = ORDER.map((id) => RINGS.find((r) => r.id === id)!);

  return (
    <div className="view sp9">
      <header className="sp9-head">
        <div className="sp9-head-main">
          <h1>
            <span className="sp9-head-ic" aria-hidden>
              <Waypoints size={17} />
            </span>
            {tr('Supplier relationships')}
          </h1>
          <p>{tr('Companies, people and shared details, matched across registry, tax and bid records. Shown for review.')}</p>
        </div>
        <dl className="sp9-head-figs">
          <div>
            <dt>{tr('Companies matched')}</dt>
            <dd className="num">{fmtInt(63000)}</dd>
          </div>
          <div>
            <dt>{tr('Relationships')}</dt>
            <dd className="num">{tr('1.9 million')}</dd>
          </div>
          <div>
            <dt>{tr('Groups for review')}</dt>
            <dd className="num">{GROUPS_UNDER_REVIEW}</dd>
          </div>
        </dl>
        <BuiltWithButton />
      </header>

      <div className="sp9-work fit-grow">
        <section className={`sp9-frame is-${view}`} aria-label={view === 'graph' ? tr('Supplier graph') : tr('Supplier register')}>
          <div className="sp9-bar">
            {view === 'graph' ? (
              <div className="sp9-rings" role="group" aria-label={tr('Connected groups')}>
                {ordered.map((r) => (
                  <button key={r.id} aria-pressed={r.id === ringId} onClick={() => setRing(r.id)}>
                    <span>{r.name}</span>
                    <Score value={r.score} size={13} />
                  </button>
                ))}
              </div>
            ) : (
              <RegisterTools q={rq} onQ={setRq} filter={filter} onFilter={setFilter} />
            )}
            <span className="sp9-sp" />
            <div className="seg sp9-views" role="group" aria-label={tr('Supplier views')}>
              <button aria-pressed={view === 'graph'} onClick={() => setView('graph')}>
                <Waypoints size={15} aria-hidden />
                {/* the dictionary's "Graph" names the method (تحليل شبكي); here it is the view, the network itself */}
                {L('Graph', 'الشبكة')}
              </button>
              <button aria-pressed={view === 'register'} onClick={() => setView('register')}>
                <ListChecks size={15} aria-hidden />
                {tr('Register')}
              </button>
            </div>
          </div>

          {view === 'graph' ? (
            <Graph ringId={ringId} node={nodeId} link={graphLink} lights={lights} onNode={pickNode} onLink={pickLink} onClear={clear} />
          ) : (
            <SupplierRegister q={rq} filter={filter} selected={row?.id ?? null} onSelect={pickRow} onClear={clear} />
          )}

          {view === 'graph' && queryOpen && <QueryPanel ringId={ringId} onClose={() => setQueryOpen(false)} />}

          <div className="sp9-foot">
            {view === 'graph' ? (
              <>
                <Legend ringId={ringId} />
                <span className="sp9-sp" />
                <Tech name="BigQuery Graph" state="prepared" />
                <button className={`btn sm sp9-qbtn ${queryOpen ? 'is-on' : ''}`} aria-expanded={queryOpen} onClick={() => setQueryOpen((o) => !o)}>
                  <Braces size={14} aria-hidden />
                  {queryOpen ? tr('Hide the query') : tr('GQL query')}
                </button>
              </>
            ) : (
              <p className="sp9-reg-note">
                {tr('{n} suppliers, highest score first. The score combines indicators, group membership and screening. For review only.', { n: SUPPLIERS.length })}
              </p>
            )}
          </div>
        </section>

        <Inspector
          ring={ring}
          picked={picked}
          onNode={pickNode}
          onLink={pickLink}
          onBack={clear}
          onOpenFile={onOpenFile}
          onQuery={() => {
            if (view !== 'graph') go('networks', null, null, at(ringId));
            setQueryOpen((o) => (view !== 'graph' ? true : !o));
          }}
          queryOpen={queryOpen && view === 'graph'}
        />
      </div>
    </div>
  );
}
