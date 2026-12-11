import { useState, type ReactNode } from 'react';
import { Workflow, X } from 'lucide-react';
import { IraqMap, MAP_STEPS } from '../../components/IraqMap';
import { SimTag, useSize } from '../../components/ui';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { EXPOSURE_BY_MIN, EXPOSURE_REST, EXPOSURE_ROWS, type Answer, type ExposureRow } from '../../data/answers';
import { govById } from '../../data/governorates';
import { ministryById } from '../../data/ministries';
import { STATUS_LABEL } from '../../data/spend';
import { EXPOSURE, WASIT } from '../../data/story';
import { arCount, fmtInt, fmtPct, iqd } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { asOf, SourceList, Strip, WsPanel } from './parts';

/**
 * The workspace for "more than 60% paid, less than 40% seen built": the figures and the next step across the top,
 * the map of where the 41 projects are, the projects ranked by the gap with paid and seen built drawn for each,
 * the gap by ministry and the sources. The map, the table and the ministries light each other: pointing at a
 * governorate or a ministry lights its rows, choosing one keeps only its rows, and pointing at a row lights its
 * governorate and ministry.
 */

type Filter = { kind: 'gov' | 'min'; id: string } | null;

const pct = (v: number) => fmtPct(v, 0);
const bn1 = (v: number) => v.toFixed(1);
const govName = (id: string) => govById(id)?.name ?? id;
const minName = (id: string) => ministryById(id).short;
const BY_GOV = Object.fromEntries(EXPOSURE.byGov.map((g) => [g.gov, g]));
const BY_MIN = Object.fromEntries(EXPOSURE_BY_MIN.map((m) => [m.ministry, m]));
const GAP_MAX = Math.max(...EXPOSURE.byGov.map((g) => g.gap));

/** the four classes the map is drawn in, by the gap in IQD bn */
const CLASS_EDGES = [30, 50];
const classOf = (gap: number) => (gap >= CLASS_EDGES[1] ? 3 : gap >= CLASS_EDGES[0] ? 2 : 1);
const MAP_VALUES = Object.fromEntries(EXPOSURE.byGov.map((g) => [g.gov, (classOf(g.gap) + 0.5) / 4]));

/** "and 31 more" · «و31 مشروعاً آخر», with where they are when the table is narrowed to one place */
function moreLabel(n: number, where?: string) {
  if (AR) {
    const c = arCount(n, 'مشروع آخر', 'مشروعان آخران', 'مشاريع أخرى', 'مشروعاً آخر');
    return `و${c}${where ? ` في ${where}` : ''}`;
  }
  return `and ${n} more${where ? ` in ${where}` : ''}`;
}
/** IQD 900,000,000 · 900,000,000 د.ع: an amount in dinars, as a payment request states it */
const dinars = (v: number) => (AR ? `${fmtInt(v)} د.ع` : `IQD ${fmtInt(v)}`);
/** "6 projects" · «6 مشاريع» */
const projects = (n: number) => (AR ? arCount(n, 'مشروع واحد', 'مشروعان', 'مشاريع', 'مشروعاً') : `${n} ${n === 1 ? 'project' : 'projects'}`);

export function Exposure({ a, build }: { a: Answer; build: boolean }) {
  const { go } = useNav();
  const [hot, setHot] = useState<string | null>(null);
  const [point, setPoint] = useState<Filter>(null);
  const [filter, setFilter] = useState<Filter>(null);
  const hotRow = EXPOSURE_ROWS.find((r) => r.id === hot) ?? null;
  const pick = (f: NonNullable<Filter>) => setFilter((cur) => (cur && cur.kind === f.kind && cur.id === f.id ? null : f));
  const review = () => go('agents', null, null, { run: 'wasit', play: '1' });

  return (
    <div className={`ask-ws is-exposure ${build ? 'is-build' : ''}`} role="region" aria-label={tr('Answer workspace')}>
      <Strip a={a} i={0} />
      <WsPanel i={1} area="act" className="ask-act is-review">
        <div className="ask-review">
          <button className="btn primary" onClick={review}>
            <Workflow size={15} />
            {tr('Start an agent review')}
          </button>
          <p>
            {tr('Agents check the certificate, imagery, payments and registry for {id} and draft a briefing for approval.', { id: WASIT.project })} <SimTag label={tr('Simulated run on synthetic data')} />
          </p>
        </div>
      </WsPanel>
      {/* the map and the ranked table are what the tour lights; the column beside them stays free for its card */}
      <div className="ask-pair" data-tour="ask-workspace">
        <WsPanel i={2} area="map" className="ask-mapp" title={tr('Gap by governorate')} sub={tr('IQD bn')}>
          <ExpoMap hover={point?.kind === 'gov' ? point.id : (hotRow?.gov ?? null)} chosen={filter?.kind === 'gov' ? filter.id : null} onPoint={(id) => setPoint(id ? { kind: 'gov', id } : null)} onPick={(id) => pick({ kind: 'gov', id })} />
        </WsPanel>
        <WsPanel
          i={3}
          area="rank"
          className="ask-rankp"
          title={tr('Ranked by the gap between paid and seen built')}
          right={
            filter ? (
              <button
                className="ask-filter"
                onClick={() => setFilter(null)}
                aria-label={tr('Show all rows. Now showing: {x}', {
                  x: filter.kind === 'gov' ? govName(filter.id) : minName(filter.id),
                })}
              >
                {filter.kind === 'gov' ? govName(filter.id) : minName(filter.id)}
                <X size={12} />
              </button>
            ) : (
              <RankKey />
            )
          }
        >
          <RankTable hot={hot} onHot={setHot} point={point} filter={filter} onReview={review} />
        </WsPanel>
      </div>
      <WsPanel i={4} area="min" className="ask-minp" title={tr('Gap by ministry')} sub={tr('IQD bn')}>
        <ByMinistry
          hover={point?.kind === 'min' ? point.id : (hotRow?.ministry ?? null)}
          chosen={filter?.kind === 'min' ? filter.id : null}
          onPoint={(id) => setPoint(id ? { kind: 'min', id } : null)}
          onPick={(id) => pick({ kind: 'min', id })}
        />
      </WsPanel>
      <WsPanel i={5} area="side" className="ask-side-p" title={tr('Sources')} sub={asOf()}>
        <div className="ask-side-in fit-scroll" tabIndex={0} role="region" aria-label={tr('Sources')}>
          <SourceList a={a} />
        </div>
      </WsPanel>
    </div>
  );
}

/* ───────────────────────── the map ───────────────────────── */

function ExpoMap({ hover, chosen, onPoint, onPick }: { hover: string | null; chosen: string | null; onPoint: (id: string | null) => void; onPick: (id: string) => void }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const tip = useChartTip();
  const node = (id: string) => {
    const g = BY_GOV[id];
    const shown = EXPOSURE_ROWS.filter((r) => r.gov === id).length;
    return (
      <>
        <b>{govName(id)}</b>
        {g ? (
          <>
            <TipRow color="var(--map-gold)" label={tr('Projects')} value={g.n} on />
            <TipRow label={tr('Paid beyond progress seen')} value={iqd(g.gap)} />
            <TipRow label={tr('In the table')} value={tr('{a} of {b}', { a: shown, b: g.n })} />
            <span className="tip-act">{chosen === id ? tr('Select again to show all rows') : tr('Select to show only its rows')}</span>
          </>
        ) : (
          <span className="ak-tip-p">{tr('None of the 41 projects')}</span>
        )}
      </>
    );
  };
  // the three classes the governorates with any of the 41 projects fall in; the rest stay unfilled
  const classes = [tr('Under 30'), '30–49', tr('50 or more')];
  return (
    <div className="ask-map">
      <div ref={ref} className="ask-map-geo">
        {w > 40 && h > 40 && (
          <IraqMap
            w={w}
            h={h}
            pad={6}
            values={MAP_VALUES}
            tone="gold"
            labels={w > 300 && h > 260}
            hoverGov={hover ?? chosen}
            onHoverGov={(id, p) => {
              onPoint(id);
              if (id && p) tip.at(p, node(id));
              else tip.hide();
            }}
            onPickGov={(id) => BY_GOV[id] && onPick(id)}
          />
        )}
      </div>
      <div className="ask-map-key">
        {MAP_STEPS.slice(1).map((s, k) => (
          <span key={k} className="ask-map-k">
            <i style={{ opacity: Math.min(1, s * 1.25 + 0.12) }} />
            <small>{classes[k]}</small>
          </span>
        ))}
      </div>
      <p className="ask-hint">{tr('Select a governorate to show only its rows')}</p>
      {tip.el}
      <span className="vh">
        {tr('Highest: {g}, {v}', {
          g: govName(EXPOSURE.byGov[0].gov),
          v: iqd(GAP_MAX),
        })}
      </span>
    </div>
  );
}

/* ───────────────────────── the ranked table ───────────────────────── */

function RankKey() {
  return (
    <div className="ak-key ask-rank-key">
      <span>
        <i className="dot" style={{ color: 'var(--gold)' }} />
        {tr('Paid')}
      </span>
      <span>
        <i className="dot" style={{ color: 'var(--text)' }} />
        {tr('Seen built, by value')}
      </span>
      <span>
        <i className="line dashed" style={{ color: 'var(--n-2)' }} />
        {tr('40% and 60%')}
      </span>
    </div>
  );
}

function RankTable({ hot, onHot, point, filter, onReview }: { hot: string | null; onHot: (id: string | null) => void; point: Filter; filter: Filter; onReview: () => void }) {
  const tip = useChartTip();
  const { go } = useNav();
  const match = (r: ExposureRow, f: NonNullable<Filter>) => (f.kind === 'gov' ? r.gov === f.id : r.ministry === f.id);
  const rows = filter ? EXPOSURE_ROWS.filter((r) => match(r, filter)) : EXPOSURE_ROWS;
  const [lo, hi] = [EXPOSURE.builtUnder, EXPOSURE.paidOver];

  // what is left out of the table: everything beyond the 10, or beyond the rows of the place chosen
  const total = filter ? (filter.kind === 'gov' ? BY_GOV[filter.id] : BY_MIN[filter.id]) : { n: EXPOSURE.projects, gap: EXPOSURE.gap };
  const where = filter ? (filter.kind === 'gov' ? govName(filter.id) : minName(filter.id)) : undefined;
  const restN = total.n - rows.length;
  const restGap = Math.round((total.gap - rows.reduce((s, r) => s + r.gapBn, 0)) * 10) / 10;

  const trackTip = (r: ExposureRow) => (
    <>
      <b>{r.title}</b>
      <span className="ak-tip-p">
        {r.id} · {govName(r.gov)} · {minName(r.ministry)}
      </span>
      <TipRow color="var(--gold)" label={tr('Paid')} value={pct(r.paid)} on />
      <TipRow color="var(--text)" label={tr('Seen built, by value')} value={pct(r.built)} />
      <TipRow label={tr('Gap')} value={tr('{n} points', { n: r.pts })} />
      <TipRow label={tr('Project value')} value={iqd(r.value)} />
      <TipRow label={tr('Paid beyond progress seen')} value={iqd(r.gapBn)} />
      {r.real && <span className="tip-act">{tr('Select to open the project')}</span>}
    </>
  );

  return (
    <>
      <div className="ask-rank-wrap fit-scroll" tabIndex={0} role="region" aria-label={tr('Projects ranked by the gap')}>
        <table className="ask-rank">
          <caption className="vh">{tr('Ranked by the gap between paid and seen built')}</caption>
          <thead>
            <tr>
              <th scope="col" className="ask-rk">
                <span className="vh">{tr('Rank')}</span>#
              </th>
              <th scope="col">{tr('Project')}</th>
              <th scope="col" className="ask-rank-tk">
                <span className="vh">{tr('Paid and seen built')}</span>
                <span className="ask-scale" aria-hidden="true">
                  {[lo, hi].map((t) => (
                    <i key={t} className={t === lo ? 'g lo' : 'g hi'} style={{ insetInlineStart: `${t * 100}%` }}>
                      {pct(t)}
                    </i>
                  ))}
                </span>
              </th>
              <th scope="col" className="ask-n">
                {tr('Gap, points')}
              </th>
              <th scope="col" className="ask-n">
                {tr('Gap, IQD bn')}
              </th>
              <th scope="col">{tr('Status')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr className="ask-rank-none">
                <td colSpan={6}>
                  {tr('None of the 10 widest gaps is in {x}.', {
                    x: where ?? '',
                  })}
                </td>
              </tr>
            )}
            {rows.flatMap((r) => {
              const dim = point && !match(r, point);
              const lead = r.id === WASIT.project;
              const name = `${r.rank}. ${r.title}: ${tr('Paid')} ${pct(r.paid)}, ${tr('Seen built, by value')} ${pct(r.built)}, ${tr('{n} points', { n: r.pts })}${r.real ? `. ${tr('Select to open the project')}` : ''}`;
              const mark = markProps<HTMLSpanElement>(tip, () => trackTip(r), {
                label: name,
                role: r.real ? 'button' : 'img',
                onSelect: r.real ? () => go('projects', r.id) : undefined,
                place: 'beside',
              });
              const rowCells: ReactNode = (
                <>
                  <td className="ask-rk num">{r.rank}</td>
                  <th scope="row" className="ask-proj">
                    {r.real ? (
                      <button className="ask-proj-t" onClick={() => go('projects', r.id)}>
                        {r.title}
                      </button>
                    ) : (
                      <span className="ask-proj-t">{r.title}</span>
                    )}
                    <span className="ask-proj-s">
                      <code>{r.id}</code> · {govName(r.gov)} · {minName(r.ministry)}
                    </span>
                  </th>
                  <td className="ask-rank-tk">
                    <span
                      className="ask-track"
                      {...mark}
                      onMouseEnter={(e) => {
                        onHot(r.id);
                        mark.onMouseEnter(e);
                      }}
                      onFocus={(e) => {
                        onHot(r.id);
                        mark.onFocus(e);
                      }}
                      onBlur={() => {
                        onHot(null);
                        tip.hide();
                      }}
                    >
                      <i className="g" style={{ insetInlineStart: `${lo * 100}%` }} />
                      <i className="g" style={{ insetInlineStart: `${hi * 100}%` }} />
                      <i
                        className="seg"
                        style={{
                          insetInlineStart: `${r.built * 100}%`,
                          width: `${(r.paid - r.built) * 100}%`,
                        }}
                      />
                      <i className="dot built" style={{ insetInlineStart: `${r.built * 100}%` }} />
                      <i className="dot paid" style={{ insetInlineStart: `${r.paid * 100}%` }} />
                      {/* the shares are in the mark's name; the labels only show them, drawn from data-v */}
                      <b className="lb built num" data-v={pct(r.built)} style={{ insetInlineEnd: `${(1 - r.built) * 100}%` }} />
                      <b className="lb paid num" data-v={pct(r.paid)} style={{ insetInlineStart: `${r.paid * 100}%` }} />
                    </span>
                  </td>
                  <td className="ask-n num ask-pts">{r.pts}</td>
                  <td className="ask-n num">{bn1(r.gapBn)}</td>
                  <td className="ask-st">{STATUS_LABEL.paidAhead}</td>
                </>
              );
              return [
                <tr
                  key={r.id}
                  className={`${hot === r.id ? 'on' : ''} ${dim ? 'dim' : ''} ${lead ? 'is-lead' : ''}`}
                  onMouseEnter={() => onHot(r.id)}
                  onMouseLeave={() => {
                    onHot(null);
                    tip.hide();
                  }}
                >
                  {rowCells}
                </tr>,
                lead && r.waiting ? (
                  <tr key={`${r.id}-next`} className={`ask-rank-next ${dim ? 'dim' : ''}`} onMouseEnter={() => onHot(r.id)} onMouseLeave={() => onHot(null)}>
                    <td />
                    <td colSpan={5}>
                      <div className="ask-next-in">
                        <span className="ask-wait">
                          {r.waiting}
                          <b className="num">{dinars(WASIT.request.amount)}</b>
                        </span>
                        <button className="btn sm" onClick={onReview}>
                          <Workflow size={13} />
                          {tr('Start an agent review')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : null,
              ].filter(Boolean);
            })}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <th scope="row" colSpan={2}>
                {rows.length ? moreLabel(restN, where) : `${projects(total.n)}${where ? (AR ? ` في ${where}` : ` in ${where}`) : ''}`}
              </th>
              <td />
              <td className="ask-n num">{bn1(rows.length ? restGap : total.gap)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      {tip.el}
    </>
  );
}

/* ───────────────────────── by ministry ───────────────────────── */

function ByMinistry({ hover, chosen, onPoint, onPick }: { hover: string | null; chosen: string | null; onPoint: (id: string | null) => void; onPick: (id: string) => void }) {
  const tip = useChartTip();
  const max = Math.max(...EXPOSURE_BY_MIN.map((m) => m.gap));
  return (
    <ul className="ask-mins fit-scroll">
      {EXPOSURE_BY_MIN.map((m) => {
        const shown = EXPOSURE_ROWS.filter((r) => r.ministry === m.ministry).length;
        const node = () => (
          <>
            <b>{ministryById(m.ministry).name}</b>
            <TipRow color="var(--gold)" label={tr('Paid beyond progress seen')} value={iqd(m.gap)} on />
            <TipRow label={tr('Projects')} value={m.n} />
            <TipRow label={tr('Share of the IQD 468 bn')} value={pct(m.gap / EXPOSURE.gap)} />
            <TipRow label={tr('In the table')} value={tr('{a} of {b}', { a: shown, b: m.n })} />
            <span className="tip-act">{chosen === m.ministry ? tr('Select again to show all rows') : tr('Select to show only its rows')}</span>
          </>
        );
        const props = markProps<HTMLLIElement>(tip, node, {
          label: `${minName(m.ministry)}: ${iqd(m.gap)}, ${projects(m.n)}${chosen === m.ministry ? `. ${tr('Showing only its rows')}` : ''}`,
          onSelect: () => onPick(m.ministry),
          place: 'beside',
        });
        return (
          <li
            key={m.ministry}
            className={`${hover === m.ministry ? 'on' : ''} ${chosen === m.ministry ? 'is-chosen' : ''} ${(hover || chosen) && hover !== m.ministry && chosen !== m.ministry ? 'dim' : ''}`}
            {...props}
            onMouseEnter={(e) => {
              onPoint(m.ministry);
              props.onMouseEnter(e);
            }}
            onMouseLeave={() => {
              onPoint(null);
              tip.hide();
            }}
            onFocus={(e) => {
              onPoint(m.ministry);
              props.onFocus(e);
            }}
            onBlur={() => {
              onPoint(null);
              tip.hide();
            }}
          >
            <span className="ask-min-l">{minName(m.ministry)}</span>
            <span className="ask-min-t">
              <i style={{ width: `${(m.gap / max) * 100}%` }} />
            </span>
            <b className="num">{m.gap}</b>
            <small className="num">{m.n}</small>
          </li>
        );
      })}
      {tip.el}
    </ul>
  );
}
