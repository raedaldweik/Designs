import { useMemo, useState } from 'react';
import { useSize } from '../../components/ui';
import { LINK_LABEL, LINKS } from '../../data/network';
import { AR, tr } from '../../lib/i18n';
import { linkTags, placeGraph, ringNodes, type Label, type Placed } from './layout';
import { IDENTITY, KIND_ICON, KIND_LABEL, leadTender, lineClass, linkName, stageOf } from './model';

/**
 * The group drawn on an open canvas: plain marks, names set in type with a halo of the canvas colour, and lines that
 * say what they are. A mark or a line is selected to read it in the inspector; the rest of the group steps back.
 */
export function Graph({
  ringId, node, link, lights, names, onNode, onLink, onClear,
}: {
  ringId: string;
  /** write on each connection what it is: same signatory, same phone, same address */
  names?: boolean;
  /** the selected mark, and the selected link (its index in LINKS) */
  node: string | null;
  link: number | null;
  /** marks a query result covers, lit while the query is open */
  lights: Set<string> | null;
  onNode: (id: string) => void;
  onLink: (i: number) => void;
  onClear: () => void;
}) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const g = useMemo(() => (w > 240 && h > 180 ? placeGraph(w, h, ringId) : null), [w, h, ringId]);
  const tags = useMemo(() => (g && names ? linkTags(g, (l) => (IDENTITY.includes(l.kind) ? linkName(l.link) : null)) : []), [g, names]);
  const lead = leadTender(ringId);
  // the firm the group's open tender is recommended to, or lowest on
  const bidder = lead ? LINKS.find((l) => l.t === lead.id && l.kind === 'rec')?.s : undefined;

  // what stays bright: the hovered or selected mark and its neighbours, the two ends of a selected link, or a query's result
  const at = hover ?? node;
  const near = useMemo(() => {
    if (at) {
      const s = new Set([at]);
      LINKS.forEach((l) => {
        if (l.s === at) s.add(l.t);
        if (l.t === at) s.add(l.s);
      });
      return s;
    }
    if (link !== null && LINKS[link]) return new Set([LINKS[link].s, LINKS[link].t]);
    return lights;
  }, [at, link, lights]);
  const lit = (id: string) => !near || near.has(id);
  const litLink = (s: string, t: string, i: number) => (at ? s === at || t === at : link !== null ? i === link : !near || (near.has(s) && near.has(t)));

  // the name starts with the words on screen, so speech input can say what it sees; then the full name and the stage
  const say = (n: Placed) => {
    const c = AR ? '، ' : ', ';
    const lab = g?.labels.get(n.id);
    const shown = lab ? `${lab.name}${lab.sub ? ` ${lab.sub}` : ''}` : n.label;
    const more = n.kind === 'tender' ? stageOf(n) : n.label !== lab?.name ? n.label : '';
    return `${shown}. ${KIND_LABEL[n.kind]}${more ? c + more : ''}. ${tr('Select to inspect')}`;
  };

  return (
    <div className="sp9-stage" ref={ref} data-tour="supplier-graph">
      {g && (
        <svg
          width={w}
          height={h}
          className={`sp9-svg ${near ? 'has-focus' : ''}`}
          role="group"
          aria-label={tr('Graph of suppliers, people, shared attributes and tenders')}
          onClick={(e) => e.target === e.currentTarget && onClear()}
        >
          <g className="sp9-links">
            {g.links.map((l) => {
              const on = litLink(l.a.id, l.b.id, l.i);
              const sel = l.i === link;
              const label = `${linkName(l.link)}: ${l.a.label} · ${l.b.label}. ${tr('Select to open the source record')}`;
              return (
                <g
                  key={l.i}
                  className={`sp9-link ${lineClass(l.kind)} ${on ? 'on' : 'off'} ${sel ? 'is-sel' : ''}`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={sel}
                  aria-label={label}
                  onClick={() => onLink(l.i)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    e.preventDefault();
                    onLink(l.i);
                  }}
                >
                  <line x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} className="ln" />
                  <line x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} className="hit" />
                </g>
              );
            })}
          </g>
          {tags.length > 0 && (
            <g className="sp14-tags" aria-hidden="true">
              {tags.map((t) => (
                <g key={t.i} className={litLink(t.a, t.b, t.i) ? 'on' : 'off'} transform={`translate(${t.x} ${t.y})`}>
                  <rect x={-t.w / 2} y={-10} width={t.w} height={20} rx={10} />
                  <text y={4} textAnchor="middle" direction={t.rtl ? 'rtl' : 'ltr'}>
                    {t.text}
                  </text>
                </g>
              ))}
            </g>
          )}
          <g className="sp9-nodes">
            {g.nodes.map((n) => (
              <Mark
                key={n.id}
                n={n}
                label={g.labels.get(n.id)}
                on={lit(n.id)}
                sel={node === n.id}
                lead={lead?.id === n.id}
                bidder={bidder === n.id}
                aria={say(n)}
                onPick={() => onNode(n.id)}
                onHover={(on) => setHover(on ? n.id : null)}
              />
            ))}
          </g>
        </svg>
      )}
    </div>
  );
}

function Mark({
  n, label: lab, on, sel, lead, bidder, aria, onPick, onHover,
}: {
  n: Placed;
  label: Label | undefined;
  on: boolean;
  sel: boolean;
  lead: boolean;
  bidder: boolean;
  aria: string;
  onPick: () => void;
  onHover: (on: boolean) => void;
}) {
  const I = KIND_ICON[n.kind];
  const ico = Math.round(n.r * (n.kind === 'company' ? 0.86 : 0.8));
  const tender = n.kind === 'tender';
  const hw = n.r;
  const hh = n.r * 0.8;
  // the name sits where the placement put it, in the mark's own coordinates; each line is anchored by its own script
  const bx = lab ? { x0: lab.box.x0 - n.x, x1: lab.box.x1 - n.x, y0: lab.box.y0 - n.y, y1: lab.box.y1 - n.y } : null;
  const tx = !bx || !lab ? 0 : lab.align === 'center' ? (bx.x0 + bx.x1) / 2 : lab.align === 'left' ? bx.x0 + 3 : bx.x1 - 3;
  const anchor = (rtl: boolean) => (!lab || lab.align === 'center' ? 'middle' : (lab.align === 'left') !== rtl ? 'start' : 'end');
  return (
    <g
      transform={`translate(${n.x} ${n.y})`}
      className={`sp9-mark k-${n.kind} ${n.loose ? 'is-loose' : ''} ${lead ? 'is-lead' : ''} ${bidder ? 'is-bidder' : ''} ${sel ? 'is-sel' : ''} ${on ? 'on' : 'off'} ${n.state ?? ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={sel}
      aria-label={aria}
      onClick={onPick}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onPick();
      }}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
    >
      {sel && (tender ? <rect className="halo" x={-hw - 6} y={-hh - 6} width={hw * 2 + 12} height={hh * 2 + 12} rx={10} /> : <circle className="halo" r={n.r + 6} />)}
      {bidder && !sel && <circle className="ring2" r={n.r + 5} />}
      {tender ? <rect className="body" x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={7} /> : <circle className="body" r={n.r} />}
      <I x={-ico / 2} y={-ico / 2} width={ico} height={ico} strokeWidth={1.7} className="ico" aria-hidden />
      {lab && bx && (
        <g className="sp9-name">
          <text x={tx} y={bx.y0 + lab.size} className={`nm ${tender ? 'mono' : ''}`} style={{ fontSize: lab.size }} direction={lab.rtl ? 'rtl' : 'ltr'} textAnchor={anchor(lab.rtl)}>
            {lab.name}
          </text>
          {/* a space between the two lines, so the visible text reads as words to assistive technology */}
          {lab.sub && ' '}
          {lab.sub && (
            <text x={tx} y={bx.y0 + lab.size + lab.subSize + 5} className="sb" style={{ fontSize: lab.subSize }} direction={lab.subRtl ? 'rtl' : 'ltr'} textAnchor={anchor(lab.subRtl)}>
              {lab.sub}
            </text>
          )}
        </g>
      )}
    </g>
  );
}

/** The key under the canvas: only the kinds of line the group draws. */
export function Legend({ ringId }: { ringId: string }) {
  const ids = new Set(ringNodes(ringId).map((n) => n.id));
  const kinds = new Set(LINKS.filter((l) => ids.has(l.s) && ids.has(l.t)).map((l) => l.kind));
  const people = ringId === 'imaging' ? tr('Shares a signatory or a phone') : tr('Shares a person or a detail');
  return (
    <ul className="sp9-legend" aria-label={tr('Key')}>
      <li><i className="g company" />{tr('Supplier')}</li>
      <li><i className="g person" />{tr('Person')}</li>
      <li><i className="g detail" />{tr('Shared detail')}</li>
      <li><i className="g tender" />{tr('Tender')}</li>
      <li className="sep" aria-hidden />
      <li><i className="l tie" />{people}</li>
      {kinds.has('committee') && <li><i className="l committee" />{LINK_LABEL.committee}</li>}
      {kinds.has('won') && <li><i className="l won" />{tr('Won')}</li>}
      {kinds.has('rec') && <li><i className="l rec" />{tr('Recommended')}</li>}
      <li><i className="l bid" />{tr('Bid')}</li>
    </ul>
  );
}
