import { useEffect, useMemo, useRef, useState } from 'react';
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import { ArrowUpRight, Building2, FileText, Info, Landmark, ListChecks, MapPin, MousePointerClick, Phone, User, Waypoints, X } from 'lucide-react';
import { AiTag, ImplTag, Metric, Money, PageHead, Photo, Score, SimTag, useSize, useTip } from '../components/ui';
import { EVIDENCE, LINK_LABEL, LINKS, NODES, RINGS, ROTATION, VARIANTS, type GNode, type LinkKind, type NodeKind } from '../data/network';
import { recordFor } from '../data/records';
import { fmtCompact, fmtPct, iqdBare } from '../lib/format';
import { tr } from '../lib/i18n';
import { SupplierRegister } from './SupplierRegister';
import { photoForRing, SECTION_PHOTO } from '../data/photos';

export type SupplierView = 'graph' | 'register';

type SimNode = GNode & SimulationNodeDatum & { r: number; hx?: number; hy?: number };
type SimLink = SimulationLinkDatum<SimNode> & { kind: LinkKind; i: number };
type Placed = GNode & { x: number; y: number; r: number };

const OWN: LinkKind[] = ['director', 'owner'];
const SHARED: LinkKind[] = ['address', 'phone', 'account'];
const linkClass = (k: LinkKind) => (OWN.includes(k) ? 'own' : SHARED.includes(k) ? 'shared' : k);
const radius = (n: GNode, u: number) => u * (n.kind === 'company' ? (n.ring ? 20 + 6 * (n.size ?? 1) : 17) : n.kind === 'tender' ? 18 + 3 * (n.size ?? 1) : n.kind === 'person' ? 19 : 15);
/** What is written under a mark: a short name, and for suppliers, tenders and people one line of context. */
const nameOf = (n: GNode) => (n.kind === 'company' ? (n.short ?? n.label) : n.label);
const subOf = (n: GNode) => (n.kind === 'company' || n.kind === 'person' ? (n.sub ?? '') : n.kind === 'tender' ? (n.sub ?? '').split(' · ')[0] : '');
const KIND_ICON: Record<NodeKind, typeof User> = { company: Building2, person: User, address: MapPin, phone: Phone, account: Landmark, tender: FileText };
const KIND_LABEL: Record<NodeKind, string> = { company: tr('Supplier'), person: tr('Person'), address: tr('Address'), phone: tr('Phone'), account: tr('Bank account'), tender: tr('Tender') };

/**
 * One connected group at a time, drawn large enough to read: its suppliers, people, shared details and tenders,
 * with the unconnected bidders on those tenders at the edge for contrast. The force layout is settled, then fitted to the canvas.
 */
function layout(w: number, h: number, ringId: string): { nodes: Placed[]; links: { a: Placed; b: Placed; kind: LinkKind; i: number }[] } {
  const u = Math.max(0.84, Math.min(1.16, Math.min(w, h) / 600));
  const members = NODES.filter((n) => n.ring === ringId);
  const has = new Set(members.map((n) => n.id));
  const outside = NODES.filter((n) => !n.ring && LINKS.some((l) => (l.s === n.id && has.has(l.t)) || (l.t === n.id && has.has(l.s))));
  outside.forEach((n) => has.add(n.id));
  const nodes: SimNode[] = [...members, ...outside].map((n) => ({ ...n, r: radius(n, u) }));
  // room for a mark and the name under it: names are wider than marks, so they set the spacing
  const room = (n: SimNode) => Math.max(n.r + 34, Math.min(74, Math.max(nameOf(n).length, subOf(n).length) * 3.5 + 12));
  const links: SimLink[] = LINKS.map((l, i) => ({ source: l.s, target: l.t, kind: l.kind, i })).filter((l) => has.has(l.source as string) && has.has(l.target as string));
  const core = nodes.filter((n) => n.ring);
  const coreIds = new Set(core.map((n) => n.id));
  const wide = Math.min(2.2, Math.max(1, w / h));

  // the group settles on its own
  forceSimulation(core)
    .force(
      'link',
      forceLink<SimNode, SimLink>(links.filter((l) => coreIds.has(l.source as string) && coreIds.has(l.target as string)).map((l) => ({ ...l })))
        .id((d) => d.id)
        .distance((l) => (l.kind === 'bid' ? 150 : l.kind === 'won' ? 125 : 100) * u)
        .strength((l) => (l.kind === 'bid' ? 0.22 : 0.6)),
    )
    .force('charge', forceManyBody<SimNode>().strength(-1500))
    .force('x', forceX<SimNode>(0).strength(0.05))
    .force('y', forceY<SimNode>(0).strength(0.05 * wide * wide))
    .force('collide', forceCollide<SimNode>(room))
    .stop()
    .tick(420);

  // then each unconnected bidder is parked just outside the tender it bid on, away from the middle of the group
  const mid = [core.reduce((a, n) => a + (n.x ?? 0), 0) / core.length, core.reduce((a, n) => a + (n.y ?? 0), 0) / core.length];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const spokes = new Map<string, number>();
  nodes
    .filter((n) => !n.ring)
    .forEach((n) => {
      const mine = LINKS.filter((l) => (l.s === n.id && coreIds.has(l.t)) || (l.t === n.id && coreIds.has(l.s))).map((l) => byId.get(l.s === n.id ? l.t : l.s)!);
      const tx = mine.reduce((a, t) => a + (t.x ?? 0), 0) / mine.length;
      const ty = mine.reduce((a, t) => a + (t.y ?? 0), 0) / mine.length;
      const k = spokes.get(mine[0].id) ?? 0;
      spokes.set(mine[0].id, k + 1);
      const turn = Math.atan2(ty - mid[1], (tx - mid[0]) / wide) + (k % 2 ? 0.5 : -0.5) * Math.ceil(k / 2);
      n.x = tx + Math.cos(turn) * 150 * u;
      n.y = ty + Math.sin(turn) * 120 * u;
    });

  // fit the settled layout to the room between the controls, without stretching a small group across the whole canvas
  const box = { l: 76, r: w - 76, t: 96, b: h - 136 };
  const xs = nodes.map((n) => n.x ?? 0);
  const ys = nodes.map((n) => n.y ?? 0);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = Math.min(1.7, (box.r - box.l) / Math.max(1, x1 - x0));
  const sy = Math.min(1.5, (box.b - box.t) / Math.max(1, y1 - y0));
  const cx = (box.l + box.r) / 2;
  const cy = (box.t + box.b) / 2;
  nodes.forEach((n) => {
    n.hx = cx + ((n.x ?? 0) - (x0 + x1) / 2) * sx;
    n.hy = cy + ((n.y ?? 0) - (y0 + y1) / 2) * sy;
    n.x = n.hx;
    n.y = n.hy;
    n.vx = 0;
    n.vy = 0;
  });
  // the fit can press marks together; ease them apart, each staying near its place
  const settle = forceSimulation(nodes)
    .force('x', forceX<SimNode>((d) => d.hx ?? 0).strength(0.2))
    .force('y', forceY<SimNode>((d) => d.hy ?? 0).strength(0.2))
    .force('collide', forceCollide<SimNode>((d) => room(d) - 4).iterations(3))
    .stop();
  for (let i = 0; i < 90; i++) settle.tick();

  const placed = new Map<string, Placed>();
  nodes.forEach((n) => {
    const { vx: _vx, vy: _vy, index: _i, hx: _hx, hy: _hy, fx: _fx, fy: _fy, ...rest } = n;
    placed.set(n.id, { ...(rest as GNode & { r: number }), x: Math.min(box.r + 20, Math.max(box.l - 20, n.x ?? 0)), y: Math.min(h - 98 - n.r, Math.max(58 + n.r, n.y ?? 0)) });
  });
  return {
    nodes: [...placed.values()],
    links: links.map((l) => ({ a: placed.get(l.source as string)!, b: placed.get(l.target as string)!, kind: l.kind, i: l.i })),
  };
}

export function Networks({ view, onView, onOpenFile }: { view: SupplierView; onView: (v: SupplierView) => void; onOpenFile: () => void }) {
  const [ringId, setRingId] = useState('south');
  const [hover, setHover] = useState<string | null>(null);
  const [pin, setPin] = useState<string | null>(null); // a node whose links stay lit
  const [pick, setPick] = useState<number | null>(null); // the link whose source record is open (index into LINKS)
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const tip = useTip();
  const g = useMemo(() => (w > 200 && h > 200 ? layout(w, h, ringId) : null), [w, h, ringId]);
  const ring = RINGS.find((r) => r.id === ringId)!;
  const openRing = (id: string) => {
    setRingId(id);
    setPick(null);
    setPin(null);
  };

  const at = hover ?? pin;
  const near = useMemo(() => {
    if (!at) return null;
    const s = new Set([at]);
    LINKS.forEach((l) => {
      if (l.s === at) s.add(l.t);
      if (l.t === at) s.add(l.s);
    });
    return s;
  }, [at]);
  const lit = (n: GNode) => (near ? near.has(n.id) : true);

  const picked = pick === null ? null : (g?.links.find((l) => l.i === pick) ?? null);
  const record = picked ? recordFor(LINKS[picked.i]) : null;
  // The record opens where it hides least: beside its link if there is room, otherwise in a free corner, joined to the link by a leader.
  const card = (() => {
    if (!picked || !g) return null;
    const mx = (picked.a.x + picked.b.x) / 2;
    const my = (picked.a.y + picked.b.y) / 2;
    const [cw, ch] = [324, 140 + 37 * recordFor(LINKS[picked.i]).rows.length];
    const fit = (x: number, y: number) => ({ left: Math.min(Math.max(12, x), w - cw - 12), top: Math.min(Math.max(62, y), Math.max(62, h - ch - 14)) });
    const spots = [
      ...[mx + 26, mx - 26 - cw].flatMap((x) => [my - ch / 2, my - ch - 16, my + 16].map((y) => fit(x, y))),
      fit(mx - cw / 2, my - ch - 30),
      fit(mx - cw / 2, my + 30),
      fit(w, 0),
      fit(w, h),
      fit(0, 0),
    ];
    const cost = (c: { left: number; top: number }) => {
      const inside = (x: number, y: number, m: number) => x > c.left - m && x < c.left + cw + m && y > c.top - m && y < c.top + ch + m + 24;
      const hidden = g.nodes.reduce((a, n) => a + (inside(n.x, n.y, n.r) ? (n.id === picked.a.id || n.id === picked.b.id ? 8 : n.ring ? 2 : 1) : 0), 0);
      const away = Math.hypot(Math.max(c.left - mx, 0, mx - c.left - cw), Math.max(c.top - my, 0, my - c.top - ch));
      return hidden + (inside(mx, my, 0) ? 8 : 0) + away / 500;
    };
    const best = spots.sort((p, q) => cost(p) - cost(q))[0];
    // the leader ends at the nearest point of the card's edge
    return { ...best, mx, my, ex: Math.min(Math.max(mx, best.left), best.left + cw), ey: Math.min(Math.max(my, best.top), best.top + ch) };
  })();
  // a record that opens below the fold is brought into view, so its last rows are never off screen
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pick === null) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    cardRef.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }, [pick]);
  useEffect(() => {
    if (pick === null && !pin) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      setPick(null);
      setPin(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pick, pin]);

  return (
    <div className={`view networks ${view === 'register' ? 'is-register' : ''}`}>
      <PageHead
        photo={SECTION_PHOTO.networks}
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
          onOpenGroup={(id, supplierId) => {
            openRing(id);
            // arriving from a supplier, that supplier's links are the ones lit
            setPin(supplierId ?? null);
            onView('graph');
          }}
        />
      )}

      <div className="nw-body" hidden={view === 'register'}>
        <div className="nw-canvas" ref={ref}>
          {g && (
            <svg
              width={w}
              height={h}
              role="img"
              aria-label={tr('Graph of suppliers, people, shared attributes and tenders')}
              onClick={(e) => {
                if (e.target !== e.currentTarget) return;
                setPick(null);
                setPin(null);
              }}
            >
              <g className="nw-links">
                {g.links.map((l) => {
                  const on = near ? l.a.id === at || l.b.id === at : true;
                  const open = l.i === pick;
                  return (
                    <g key={l.i} className={`${linkClass(l.kind)} ${on ? 'on' : ''} ${open ? 'open' : ''}`}>
                      <line x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} className="ln" />
                      <line
                        x1={l.a.x}
                        y1={l.a.y}
                        x2={l.b.x}
                        y2={l.b.y}
                        className="hit"
                        onClick={() => setPick(open ? null : l.i)}
                        onMouseMove={(e) =>
                          tip.show(
                            e,
                            <>
                              <b>{LINK_LABEL[l.kind]}</b>
                              <div style={{ color: 'var(--text-2)' }}>
                                {l.a.short ?? l.a.label} · {l.b.short ?? l.b.label}
                              </div>
                              <div className="tip-hint">{tr('Select to open the source record')}</div>
                            </>,
                          )
                        }
                        onMouseLeave={tip.hide}
                      />
                    </g>
                  );
                })}
              </g>
              {card && (
                <g className="nw-lead">
                  <line x1={card.mx} y1={card.my} x2={card.ex} y2={card.ey} />
                  <circle cx={card.mx} cy={card.my} r={5} className="nw-anchor" />
                </g>
              )}

              <g className="nw-nodes">
                {g.nodes.map((n) => {
                  const on = lit(n);
                  const I = KIND_ICON[n.kind];
                  const below = n.kind === 'tender' ? n.r * 0.72 : n.kind === 'person' ? n.r * 1.05 : n.r;
                  const ico = n.r * (n.kind === 'company' ? 0.92 : 0.86);
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x} ${n.y})`}
                      className={`nw-node ${n.kind} ${on ? 'on' : ''} ${n.key ? 'key' : ''} ${n.ring ? '' : 'loose'} ${pin === n.id ? 'pinned' : ''}`}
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
                      onClick={() => setPin(pin === n.id ? null : n.id)}
                    >
                      {n.kind === 'company' && <circle r={n.r} />}
                      {n.kind === 'tender' && <rect x={-n.r} y={-n.r * 0.72} width={n.r * 2} height={n.r * 1.44} rx={6} />}
                      {n.kind === 'person' && <rect x={-n.r * 0.74} y={-n.r * 0.74} width={n.r * 1.48} height={n.r * 1.48} rx={4} transform="rotate(45)" />}
                      {(n.kind === 'address' || n.kind === 'phone' || n.kind === 'account') && <circle r={n.r} />}
                      <I x={-ico / 2} y={-ico / 2} size={ico} strokeWidth={1.8} className="nw-ico" />
                      <text y={below + 17} className="nw-label">
                        {nameOf(n)}
                      </text>
                      {subOf(n) && (
                        <text y={below + 32} className="nw-sub">
                          {subOf(n)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {record && card && picked && (
            <div className="panel raised nw-record" ref={cardRef} style={{ left: card.left, top: card.top }} role="dialog" aria-label={tr('Source record')} key={picked.i}>
              <header>
                <span className="label">{tr('Source record')}</span>
                <SimTag label={tr('Synthetic')} />
                <button aria-label={tr('Close')} onClick={() => setPick(null)}>
                  <X size={14} />
                </button>
              </header>
              <h2>{record.title}</h2>
              <div className="rec-src">
                <i className={`l ${linkClass(picked.kind)}`} />
                {LINK_LABEL[picked.kind]} · {record.source}
              </div>
              <dl>
                {record.rows.map(([k, v], i) => (
                  <div key={i}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <footer>
                <span className="mono">{record.ref}</span>
                {record.conf ? (
                  <span>
                    {tr('Match confidence')} <b className="num">{fmtPct(record.conf)}</b>
                  </span>
                ) : (
                  <span>{tr('Recorded outcome')}</span>
                )}
              </footer>
            </div>
          )}

          <div className="nw-chips" role="group" aria-label={tr('Connected groups')}>
            {RINGS.map((r) => (
              <button key={r.id} aria-pressed={r.id === ringId} onClick={() => openRing(r.id)}>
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
            <span className="nw-hint">
              <MousePointerClick size={13} /> {tr('Select a link to open its source record')}
            </span>
            <AiTag kind="graph" />
            <ImplTag label={tr('Live layout')} />
          </div>
          {tip.el}
        </div>

        <aside className="panel raised nw-detail" key={ringId}>
          <Photo id={photoForRing(ringId)} className="card-photo" />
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
                  {EVIDENCE.map((e) => {
                    const i = LINKS.findIndex((l) => l.kind === e.kind && e.link.includes(l.s) && e.link.includes(l.t));
                    return (
                      <li key={e.text}>
                        <button aria-pressed={pick === i} onClick={() => setPick(pick === i ? null : i)} title={tr('Open the source record')}>
                          <i className={`l ${linkClass(e.kind)}`} />
                          <span>
                            <b>{e.text}</b>
                            <span>
                              {LINK_LABEL[e.kind]} · {e.source}
                            </span>
                          </span>
                          <em className="num">{fmtPct(e.conf)}</em>
                        </button>
                      </li>
                    );
                  })}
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
              <button className="btn gold" onClick={() => openRing('south')}>
                {tr('Show Southern substations')}
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
