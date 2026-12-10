import { useMemo, useState } from 'react';
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import { ArrowUpRight, Building2, FileText, Info, Landmark, ListChecks, MapPin, Phone, User, Waypoints } from 'lucide-react';
import { AiTag, ImplTag, Metric, Money, PageHead, Score, useSize, useTip } from '../components/ui';
import { EVIDENCE, LINK_LABEL, LINKS, NODES, RINGS, ROTATION, VARIANTS, type GNode, type LinkKind, type NodeKind } from '../data/network';
import { fmtCompact, fmtPct, iqdBare } from '../lib/format';
import { tr } from '../lib/i18n';
import { SupplierRegister } from './SupplierRegister';

export type SupplierView = 'graph' | 'register';

type SimNode = GNode & SimulationNodeDatum;
type SimLink = SimulationLinkDatum<SimNode> & { kind: LinkKind };
type Placed = GNode & { x: number; y: number; r: number };

// bidders with no links are parked around the edge so the rings stay legible
const ANCHOR: Record<string, [number, number]> = { i1: [0.13, 0.56], i2: [0.63, 0.1], i3: [0.24, 0.92], i4: [0.47, 0.95], i5: [0.96, 0.52], i6: [0.66, 0.62] };
const OWN: LinkKind[] = ['director', 'owner'];
const SHARED: LinkKind[] = ['address', 'phone', 'account'];
const linkClass = (k: LinkKind) => (OWN.includes(k) ? 'own' : SHARED.includes(k) ? 'shared' : k);
const radius = (n: GNode) => (n.kind === 'company' ? 11 + 6 * (n.size ?? 1) : n.kind === 'tender' ? 12 + 3 * (n.size ?? 1) : n.kind === 'person' ? 12 : 9);
const KIND_ICON: Record<NodeKind, typeof User> = { company: Building2, person: User, address: MapPin, phone: Phone, account: Landmark, tender: FileText };
const KIND_LABEL: Record<NodeKind, string> = { company: tr('Supplier'), person: tr('Person'), address: tr('Address'), phone: tr('Phone'), account: tr('Bank account'), tender: tr('Tender') };

function layout(w: number, h: number): { nodes: Placed[]; links: { a: Placed; b: Placed; kind: LinkKind }[] } {
  const nodes: SimNode[] = NODES.map((n) => ({ ...n }));
  const links: SimLink[] = LINKS.map((l) => ({ source: l.s, target: l.t, kind: l.kind }));
  const target = (n: SimNode): [number, number] => {
    const ring = RINGS.find((r) => r.id === n.ring);
    const a = ring ? [ring.cx, ring.cy] : (ANCHOR[n.id] ?? [0.5, 0.5]);
    return [a[0] * w, a[1] * h];
  };
  const loose = (l: SimLink) => !(l.source as SimNode).ring || !(l.target as SimNode).ring;
  const sim = forceSimulation(nodes)
    .force(
      'link',
      forceLink<SimNode, SimLink>(links)
        .id((d) => d.id)
        .distance((l) => {
          const big = (l.source as SimNode).ring === 'south' ? 1.55 : 1;
          return (l.kind === 'bid' ? 96 : l.kind === 'won' ? 84 : 66) * big;
        })
        .strength((l) => (loose(l) ? 0.01 : l.kind === 'bid' ? 0.2 : 0.55)),
    )
    .force('charge', forceManyBody<SimNode>().strength((d) => (d.ring === 'south' ? -950 : -240)).distanceMax(250))
    .force('x', forceX<SimNode>((d) => target(d)[0]).strength((d) => (d.ring === 'south' ? 0.13 : d.ring ? 0.22 : 0.5)))
    .force('y', forceY<SimNode>((d) => target(d)[1]).strength((d) => (d.ring === 'south' ? 0.17 : d.ring ? 0.26 : 0.5)))
    .force('collide', forceCollide<SimNode>((d) => radius(d) + (d.ring === 'south' ? 22 : 13)))
    .stop();
  for (let i = 0; i < 360; i++) sim.tick();
  const placed = new Map<string, Placed>();
  nodes.forEach((n) => {
    const r = radius(n);
    placed.set(n.id, { ...(n as GNode), r, x: Math.min(w - r - 46, Math.max(r + 30, n.x ?? 0)), y: Math.min(h - r - 62, Math.max(r + 62, n.y ?? 0)) });
  });
  return {
    nodes: [...placed.values()],
    links: links.map((l) => ({ a: placed.get((l.source as SimNode).id)!, b: placed.get((l.target as SimNode).id)!, kind: l.kind })),
  };
}

export function Networks({ view, onView, onOpenFile }: { view: SupplierView; onView: (v: SupplierView) => void; onOpenFile: () => void }) {
  const [ringId, setRingId] = useState('south');
  const [hover, setHover] = useState<string | null>(null);
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const tip = useTip();
  const g = useMemo(() => (w > 200 && h > 200 ? layout(w, h) : null), [w, h]);
  const ring = RINGS.find((r) => r.id === ringId)!;

  const near = useMemo(() => {
    if (!hover) return null;
    const s = new Set([hover]);
    LINKS.forEach((l) => {
      if (l.s === hover) s.add(l.t);
      if (l.t === hover) s.add(l.s);
    });
    return s;
  }, [hover]);

  const hull = useMemo(() => {
    if (!g) return null;
    const ns = g.nodes.filter((n) => n.ring === ringId);
    const cx = ns.reduce((a, n) => a + n.x, 0) / ns.length;
    const cy = ns.reduce((a, n) => a + n.y, 0) / ns.length;
    return { cx, cy, r: Math.max(...ns.map((n) => Math.hypot(n.x - cx, n.y - cy) + n.r)) + 34 };
  }, [g, ringId]);

  const lit = (n: GNode) => (near ? near.has(n.id) : n.ring === ringId);

  return (
    <div className={`view networks ${view === 'register' ? 'is-register' : ''}`}>
      <PageHead
        icon={Waypoints}
        crumb={[tr('Suppliers'), view === 'register' ? tr('Risk register') : tr('Networks')]}
        title={tr('Supplier networks')}
        lede={tr('Ownership, address, phone and bank account links between suppliers, resolved across all data sources.')}
      >
        <Metric label={tr('Suppliers resolved')} value={fmtCompact(63000)} />
        <Metric label={tr('Relationships')} value={fmtCompact(1900000)} />
        <Metric label={tr('Groups under review')} value={9} />
      </PageHead>

      <nav className="an-tabs" aria-label={tr('Supplier views')}>
        <button aria-current={view === 'graph' ? 'page' : undefined} onClick={() => onView('graph')}>
          <Waypoints size={15} strokeWidth={1.9} />
          {tr('Networks')}
        </button>
        <button aria-current={view === 'register' ? 'page' : undefined} onClick={() => onView('register')}>
          <ListChecks size={15} strokeWidth={1.9} />
          {tr('Risk register')}
        </button>
      </nav>

      {view === 'register' && (
        <SupplierRegister
          onOpenGroup={(id) => {
            setRingId(id);
            onView('graph');
          }}
        />
      )}

      <div className="nw-body" hidden={view === 'register'}>
        <div className="nw-canvas" ref={ref}>
          {g && hull && (
            <svg width={w} height={h} role="img" aria-label={tr('Graph of suppliers, people, shared attributes and tenders')}>
              <defs>
                <radialGradient id="nw-hull">
                  <stop offset="0" stopColor="#f3f0e8" stopOpacity="0.2" />
                  <stop offset="0.75" stopColor="#f3f0e8" stopOpacity="0.07" />
                  <stop offset="1" stopColor="#f3f0e8" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx={hull.cx} cy={hull.cy} r={hull.r} fill="url(#nw-hull)" className="nw-hull" />
              <circle cx={hull.cx} cy={hull.cy} r={hull.r - 10} className="nw-hull-ring" />
              <text x={hull.cx} y={Math.max(84, hull.cy - hull.r + 4)} className="nw-hull-label">
                {tr('{name} group', { name: ring.name })}
              </text>

              <g className="nw-links">
                {g.links.map((l, i) => {
                  const on = near ? near.has(l.a.id) && near.has(l.b.id) && (l.a.id === hover || l.b.id === hover) : l.a.ring === ringId && l.b.ring === ringId;
                  return <line key={i} x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} className={`${linkClass(l.kind)} ${on ? 'on' : ''}`} />;
                })}
              </g>

              <g className="nw-nodes">
                {g.nodes.map((n) => {
                  const on = lit(n);
                  const I = KIND_ICON[n.kind];
                  const showLabel = on && (n.kind === 'company' || n.kind === 'tender' || n.kind === 'person' || hover === n.id);
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x} ${n.y})`}
                      className={`nw-node ${n.kind} ${on ? 'on' : ''} ${n.key ? 'key' : ''} ${n.ring ? '' : 'loose'}`}
                      onMouseEnter={(e) => {
                        setHover(n.id);
                        tip.show(e, (
                          <>
                            <b>{n.label}</b>
                            {n.sub && <div style={{ color: 'var(--text-2)' }}>{n.sub}</div>}
                            <div className="tip-row"><span>{tr('Type')}</span><span>{KIND_LABEL[n.kind]}</span></div>
                          </>
                        ));
                      }}
                      onMouseLeave={() => {
                        setHover(null);
                        tip.hide();
                      }}
                      onClick={() => n.ring && setRingId(n.ring)}
                    >
                      {n.kind === 'company' && <circle r={n.r} />}
                      {n.kind === 'tender' && <rect x={-n.r} y={-n.r * 0.72} width={n.r * 2} height={n.r * 1.44} rx={4} />}
                      {n.kind === 'person' && <rect x={-n.r * 0.74} y={-n.r * 0.74} width={n.r * 1.48} height={n.r * 1.48} rx={3} transform="rotate(45)" />}
                      {(n.kind === 'address' || n.kind === 'phone' || n.kind === 'account') && <circle r={n.r} />}
                      <I x={-n.r * 0.5} y={-n.r * 0.5} size={n.r} strokeWidth={1.9} className="nw-ico" />
                      {showLabel && (
                        <text y={n.r + 13} className="nw-label">
                          {n.short ?? n.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          <div className="nw-chips" role="group" aria-label={tr('Connected groups')}>
            {RINGS.map((r) => (
              <button key={r.id} aria-pressed={r.id === ringId} onClick={() => setRingId(r.id)}>
                {r.name}
                <Score value={r.score} size={12} />
              </button>
            ))}
          </div>
          <div className="nw-legend">
            <span><i className="k company" />{tr('Supplier')}</span>
            <span><i className="k tender" />{tr('Tender')}</span>
            <span><i className="k person" />{tr('Person')}</span>
            <span><i className="k attr" />{tr('Shared detail')}</span>
            <b />
            <span><i className="l own" />{tr('Owns or directs')}</span>
            <span><i className="l shared" />{tr('Shares')}</span>
            <span><i className="l won" />{tr('Won')}</span>
            <span><i className="l bid" />{tr('Bid and lost')}</span>
          </div>
          <div className="nw-tags">
            <AiTag kind="graph" />
            <ImplTag label={tr('Live layout')} />
          </div>
          {tip.el}
        </div>

        <aside className="panel raised nw-detail" key={ringId}>
          <div className="nw-d-head">
            <span className="chip warn">{ring.pattern}</span>
            <h2 className="display">{ring.name}</h2>
            <div className="muted small">{ring.where}</div>
          </div>
          <dl className="nw-facts">
            <div>
              <dt>{tr('Firms')}</dt>
              <dd className="num">{ring.firms}</dd>
            </div>
            <div>
              <dt>{tr('Awards')}</dt>
              <dd className="num">{ring.tenders}</dd>
            </div>
            <div>
              <dt>{tr('Awarded')}</dt>
              <dd className="num">
                <Money bn={ring.awarded} />
              </dd>
            </div>
            <div>
              <dt>{tr('Score')}</dt>
              <dd>
                <Score value={ring.score} size={20} />
              </dd>
            </div>
          </dl>

          {ringId === 'south' ? (
            <div className="nw-d-scroll" tabIndex={0} role="region" aria-label={ring.name}>
              <section>
                <h3>
                  {tr('Award rotation')} <AiTag kind="graph" label={tr('Rotation')} />
                </h3>
                <table className="rot">
                  <thead>
                    <tr>
                      <th>{tr('Tender')}</th>
                      {ROTATION.firms.map((f) => (
                        <th key={f.id} className="c">
                          {f.short}
                        </th>
                      ))}
                      <th className="r">{tr('Margin')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ROTATION.rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <b className="mono">{r.id}</b>
                          <span>
                            {r.when} · {iqdBare(r.value)}
                          </span>
                        </td>
                        {r.cells.map((c, i) => (
                          <td key={i} className="c">
                            <i className={c === 'W' ? 'w' : c === 'L' ? 'l' : c === '—' ? 'n' : 'x'} title={c === 'W' ? tr('Won') : c === 'L' ? tr('Bid and lost') : c === '—' ? tr('Did not bid') : tr('Not yet registered')}>
                              {c === 'W' ? tr('Won') : c === 'L' ? tr('Lost') : ''}
                            </i>
                          </td>
                        ))}
                        <td className="r num"><span className="en">+{r.margin.toFixed(1)}%</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="nw-cap">{tr('Losing bids land 4.6% to 5.3% above the winner every time. Zaqurah was registered in June 2026 and won the largest award five months later.')}</p>
              </section>

              <section>
                <h3>
                  {tr('Link evidence')} <AiTag kind="sql" label={tr('Sources')} />
                </h3>
                <ul className="ev">
                  {EVIDENCE.map((e) => (
                    <li key={e.text}>
                      <i className={`l ${linkClass(e.kind)}`} />
                      <div>
                        <b>{e.text}</b>
                        <span>
                          {LINK_LABEL[e.kind]} · {e.source}
                        </span>
                      </div>
                      <em className="num">{fmtPct(e.conf)}</em>
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <h3>
                  {tr('Name matching')} <AiTag kind="ml" label={tr('Entity match')} />
                </h3>
                <ul className="variants">
                  {VARIANTS.map((v) => (
                    <li key={v.text}>
                      <b className={v.ar ? 'is-ar' : ''} lang={v.ar ? 'ar' : 'en'}>
                        <bdi>{v.text}</bdi>
                      </b>
                      <span>{v.source}</span>
                      <em className="num">{v.score.toFixed(2)}</em>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          ) : (
            <div className="nw-d-scroll" tabIndex={0} role="region" aria-label={ring.name}>
              <p className="nw-sample">
                <Info size={14} />
                <span>
                  {tr('A short sample ring. The full view, with the rotation table, link evidence and name matching, is built out for the Southern substations ring.')}
                </span>
              </p>
            </div>
          )}

          <div className="nw-d-foot">
            {ringId === 'south' ? (
              <button className="btn primary" onClick={onOpenFile}>
                {tr('Open tender file T-0417')} <ArrowUpRight size={14} className="flip" />
              </button>
            ) : (
              <button className="btn gold" onClick={() => setRingId('south')}>
                {tr('Show Southern substations')}
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
