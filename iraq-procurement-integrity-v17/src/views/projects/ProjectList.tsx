import { useState } from 'react';
import { ArrowUpRight, Banknote, Building2, ChevronDown, CircleSlash, Clock, Satellite, X } from 'lucide-react';
import { Head14 } from '../../components/Head14';
import { hint } from '../../components/HoverTip';
import { IraqMap, MAP_STEPS, type MapBox } from '../../components/IraqMap';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { MinistryLogo } from '../../components/ministry';
import { Money, Seg, SevChip, useSize } from '../../components/ui';
import { govById } from '../../data/governorates';
import { MINISTRIES } from '../../data/ministries';
import { LATE_EDGES, LATE_VALUES, lateShare, numberOf, paidBeyond, STATUS_ORDER, STATUS_SEV, trackOf } from '../../data/projects';
import { GOV_PROJECTS, ministryName, PROJECT_TOTALS, PROJECTS, STATUS_LABEL, type Project, type ProjectStatus } from '../../data/spend';
import { fmtInt, fmtPct, iqd } from '../../lib/format';
import { AR, L, tr } from '../../lib/i18n';
import { useNav, type Query } from '../../lib/route';
import { pctIn, qty } from './fmt';

type Filter = ProjectStatus | 'all';

/** The ministries in the picker, by name in the interface language. */
const PICK = [...MINISTRIES].sort((a, b) => a.short.localeCompare(b.short, AR ? 'ar' : 'en'));
const isMinistry = (id: string | undefined): id is string => !!id && MINISTRIES.some((x) => x.id === id);

/** The national totals for each status, so a filter on the sample can say how many there are in all. */
const STATUS_TOTAL: Record<ProjectStatus, number> = {
  stalled: PROJECT_TOTALS.stalled,
  paidAhead: PROJECT_TOTALS.paidAhead,
  delayed: PROJECT_TOTALS.delayed,
  onTrack: PROJECT_TOTALS.onTrack,
};

/** Paid against seen built, on one track: what is built, and the part of the payments that runs ahead of it. */
export function PaidBar({ p }: { p: Project }) {
  const ahead = Math.max(0, p.paid - p.built);
  return (
    <span className="pj-bar" aria-hidden="true">
      <span className="pj-bar-track">
        <i className="b" style={{ width: `${p.built * 100}%` }} />
        {ahead > 0 && <i className="a" style={{ width: `${ahead * 100}%`, insetInlineStart: `${p.built * 100}%` }} />}
        <i className="p" style={{ insetInlineStart: `${p.paid * 100}%` }} />
      </span>
      <span className="pj-bar-label">
        <span className="num">{tr('{p} paid', { p: pctIn(p.paid) })}</span> · <span className="num">{tr('{p} built', { p: pctIn(p.built) })}</span>
      </span>
    </span>
  );
}

/** The readout for a project, the same on the map and in the list. */
export function projectTip(p: Project, act?: string) {
  const t = trackOf(p);
  const beyond = paidBeyond(p);
  return (
    <>
      <b>{p.title}</b>
      <TipRow label={tr('Status')} value={STATUS_LABEL[p.status]} />
      <TipRow color="var(--gold)" label={tr('Paid, by value')} value={fmtPct(p.paid)} />
      <TipRow color="var(--n-3)" label={tr('Certified, by value')} value={fmtPct(p.certified)} />
      <TipRow color="var(--text)" label={tr('Seen built, by value')} value={fmtPct(p.built)} />
      <TipRow color="var(--n-2)" dashed label={tr('Contract time elapsed')} value={fmtPct(t.elapsed[t.elapsed.length - 1])} />
      {beyond > 0.05 && <TipRow label={tr('Payment–progress gap to verify')} value={iqd(beyond)} />}
      {act && <span className="tip-act">{act}</span>}
    </>
  );
}

export function ProjectList({ q }: { q: Query }) {
  const { go, stay } = useNav();
  const filter: Filter = STATUS_ORDER.includes(q.status as ProjectStatus) ? (q.status as ProjectStatus) : 'all';
  // the ministry filter is `m`, as on Spending and Overview, so other pages can link in with it
  const m = isMinistry(q.m) ? q.m : null;
  const setQuery = (status: Filter, min: string | null) => {
    const next: Query = {};
    if (status !== 'all') next.status = status;
    if (min) next.m = min;
    stay('projects', null, null, next);
  };
  const setFilter = (s: Filter) => setQuery(s, m);
  const setMinistry = (id: string | null) => setQuery(filter, id);
  const ofMinistry = PROJECTS.filter((p) => !m || p.ministry === m);
  const rows = ofMinistry.filter((p) => filter === 'all' || p.status === filter);
  const [hover, setHover] = useState<string | null>(null);
  const [mapBox, { w, h }] = useSize<HTMLDivElement>();
  const mapTip = useChartTip();
  const listTip = useChartTip();
  const [hoverGov, setHoverGov] = useState<string | null>(null);
  const open = (id: string) => go('projects', id);

  const pins = ofMinistry.map((p) => ({ id: p.id, n: numberOf(p.id), lon: p.lon, lat: p.lat, sev: STATUS_SEV[p.status], title: `${p.title} · ${STATUS_LABEL[p.status]}`, sub: `${ministryName(p.ministry)} · ${p.place}` }));
  // the legend sits in the empty corner to the south-west of the country; labels keep clear of it
  const legendW = Math.min(236, w * 0.46);
  const avoid: MapBox[] = [[0, h - 70, legendW + 16, h]];

  const govTip = (id: string) => {
    const g = GOV_PROJECTS[id];
    const gov = govById(id);
    if (!g || !gov) return null;
    return (
      <>
        <b>{gov.name}</b>
        <TipRow label={tr('Active projects')} value={fmtInt(g.projects)} />
        <TipRow label={tr('Delayed')} value={fmtInt(g.delayed)} />
        <TipRow label={tr('Stalled')} value={fmtInt(g.stalled)} />
        <TipRow label={tr('Paid ahead of works')} value={fmtInt(g.paidAhead)} />
        <TipRow label={tr('Share delayed or stalled')} value={fmtPct(lateShare(id))} />
      </>
    );
  };

  const count = m
    ? tr('{a} of {b} in the sample', { a: rows.length, b: PROJECTS.length })
    : filter === 'all'
      ? tr('{a} of {b} active projects', { a: rows.length, b: fmtInt(PROJECT_TOTALS.active) })
      : tr('{a} of {b} in this status', { a: rows.length, b: fmtInt(STATUS_TOTAL[filter]) });

  const edges = LATE_EDGES.map((e) => fmtPct(e));
  // the class edges read left to right in both languages
  const classes = [`< ${edges[0]}`, `${edges[0]}–${edges[1]}`, `${edges[1]}–${edges[2]}`, `≥ ${edges[2]}`].map((c) => (AR ? `\u2066${c}\u2069` : c));

  return (
    <div className="view projects pj-list-view">
      <Head14
        title={L('Is the work actually being built?', 'هل يُنفَّذ العمل فعلاً؟')}
        sub={L('Satellite images of each site against what has been paid · Wed 9 Dec 2026', 'صور الأقمار الصناعية لكل موقع مقابل ما صُرف · الأربعاء 9 كانون الأول 2026')}
        label={L('Project figures', 'أرقام المشاريع')}
        kpis={[
          { icon: <Building2 size={20} />, color: 'var(--k-blue)', value: fmtInt(PROJECT_TOTALS.active), chip: L('18 governorates', '18 محافظة'), label: L('Active projects', 'مشروع قيد التنفيذ'), onClick: () => setFilter('all'), tip: hint(L('Active projects', 'مشروع قيد التنفيذ'), [L('Projects with money in the 2026 investment budget, across 18 governorates.', 'مشاريع لها تخصيص في الموازنة الاستثمارية 2026 في 18 محافظة.')], L('Click to show all', 'انقر لعرض الكل')) },
          { icon: <Satellite size={20} />, color: 'var(--k-teal)', value: fmtInt(PROJECT_TOTALS.imaged), chip: L(`${pctIn(PROJECT_TOTALS.imaged / PROJECT_TOTALS.active)} this month`, `${pctIn(PROJECT_TOTALS.imaged / PROJECT_TOTALS.active)} هذا الشهر`), label: L('Checked from imagery', 'دُقّق بصور الأقمار'), tip: hint(L('Checked from imagery', 'دُقّق بصور الأقمار'), [[L('Not yet imaged', 'لم يُصوَّر بعد'), fmtInt(PROJECT_TOTALS.active - PROJECT_TOTALS.imaged)], L('Sites compared this month with a satellite image, to count what has been built.', 'مواقع قورنت هذا الشهر بصورة قمر صناعي لحساب ما أُنجز.')]) },
          { icon: <Clock size={20} />, color: 'var(--k-amber)', value: fmtInt(STATUS_TOTAL.delayed), chip: STATUS_LABEL.delayed, label: L('Behind schedule', 'متأخر عن الجدول'), tip: hint(L('Behind schedule', 'متأخر عن الجدول'), [L('Work on site is behind the contract programme.', 'العمل في الموقع متأخر عن برنامج العقد.')], L('Click to filter the list', 'انقر لتصفية القائمة')), onClick: () => setFilter(filter === 'delayed' ? 'all' : 'delayed'), pressed: filter === 'delayed' },
          { icon: <CircleSlash size={20} />, color: 'var(--k-red)', value: fmtInt(STATUS_TOTAL.stalled), chip: STATUS_LABEL.stalled, label: L('No change on site for 90 days', 'لا تغيّر في الموقع منذ 90 يوماً'), tip: hint(L('Stalled', 'متلكئ'), [L('Satellite images show no change on site for 90 days or more.', 'صور الأقمار لا تُظهر تغيّراً في الموقع منذ 90 يوماً أو أكثر.')], L('Click to filter the list', 'انقر لتصفية القائمة')), onClick: () => setFilter(filter === 'stalled' ? 'all' : 'stalled'), pressed: filter === 'stalled' },
          { icon: <Banknote size={20} />, color: 'var(--k-violet)', value: <Money bn={PROJECT_TOTALS.paidAheadValue} />, chip: L(`${fmtInt(STATUS_TOTAL.paidAhead)} projects`, `${fmtInt(STATUS_TOTAL.paidAhead)} مشروعاً`), label: L('Paid for work not seen on site', 'صُرف مقابل عمل لم يُرصد'), tip: hint(L('Paid for work not seen on site', 'صُرف مقابل عمل لم يُرصد'), [L('Payments run ahead of the progress counted in imagery. A gap to verify on site, not a finding.', 'المدفوعات تسبق الإنجاز المرصود في الصور. فجوة تُتحقَّق ميدانياً وليست إثباتاً.')], L('Click to filter the list', 'انقر لتصفية القائمة')), onClick: () => setFilter(filter === 'paidAhead' ? 'all' : 'paidAhead'), pressed: filter === 'paidAhead' },
        ]}
      />

      <div className="pj-body fit-grow">
        {/* ── the map ── */}
        <section className="panel pj-map">
          <header className="ph">
            <h2>
              {tr('Delayed or stalled, by governorate')}
              <span className="sub">{tr('Share of active projects')}</span>
            </h2>
          </header>
          <div className="pj-map-box" ref={mapBox}>
            {w > 0 && h > 0 && (
              <IraqMap
                w={w}
                h={h}
                pad={[20, 14, 12, 14]}
                values={LATE_VALUES}
                pins={pins}
                selected={hover}
                onSelect={open}
                hoverGov={hoverGov}
                onHoverGov={(id, at) => {
                  setHoverGov(id);
                  const node = id && govTip(id);
                  if (node && at) mapTip.at(at, node);
                  else mapTip.hide();
                }}
                onHoverPin={(id, at) => {
                  const p = id ? PROJECTS.find((x) => x.id === id) : null;
                  if (p && at) mapTip.at(at, projectTip(p, tr('Select to open the project')));
                  else mapTip.hide();
                }}
                hiSev={filter === 'all' ? null : STATUS_SEV[filter]}
                labels={w > 420}
                context
                avoid={avoid}
              />
            )}
            <div className="pj-legend" style={{ width: legendW }}>
              <span className="pj-legend-k">{tr('Share delayed or stalled')}</span>
              <span className="pj-ramp">
                {MAP_STEPS.map((s, i) => (
                  <span key={i} {...hint(tr('Share delayed or stalled'), [[L('Band', 'الفئة'), classes[i]], L('Governorates where this share of active projects is delayed or stalled.', 'محافظات تبلغ فيها نسبة المشاريع المتأخرة أو المتلكئة هذا الحد.')])}>
                    <i style={{ opacity: Math.min(1, s * 1.25 + 0.12) }} />
                    <small className="num">{classes[i]}</small>
                  </span>
                ))}
              </span>
            </div>
            {mapTip.el}
          </div>
          <footer className="pj-foot">
            <span className="pj-foot-k">{tr('Sample projects')}</span>
            {STATUS_ORDER.map((s) => (
              <button
                key={s}
                type="button"
                className={`pj-pin-key ${STATUS_SEV[s]} ${filter === s ? 'is-on' : ''}`}
                aria-pressed={filter === s}
                onClick={() => setFilter(filter === s ? 'all' : s)}
                {...hint(STATUS_LABEL[s], [], filter === s ? L('Click to show all', 'انقر لعرض الكل') : L('Click to filter the list', 'انقر لتصفية القائمة'))}
              >
                <i />
                {STATUS_LABEL[s]}
              </button>
            ))}
          </footer>
        </section>

        {/* ── the projects ── */}
        <section className="panel pj-list">
          <header className="ph">
            <h2>
              {tr('Sample projects')}
              <span className="sub">{count}</span>
            </h2>
            <span className="sp" />
            <div className="pj-mfilter">
              {m && <MinistryLogo id={m} size={20} />}
              <label className="pj-pick">
                {!m && <Building2 size={14} aria-hidden="true" />}
                <select aria-label={tr('Ministry')} value={m ?? ''} onChange={(e) => setMinistry(e.target.value || null)}>
                  <option value="">{tr('All ministries')}</option>
                  {PICK.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.short}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="pj-pick-chev" aria-hidden="true" />
              </label>
              {m && (
                <button className="pj-clear" onClick={() => setMinistry(null)} aria-label={tr('Show all ministries')} title={tr('Show all ministries')}>
                  <X size={14} strokeWidth={2.2} />
                </button>
              )}
            </div>
            <Seg
              label={tr('Status')}
              value={filter}
              onChange={setFilter}
              options={[{ v: 'all' as Filter, label: tr('All') }, ...STATUS_ORDER.map((s) => ({ v: s as Filter, label: <SevChip sev={STATUS_SEV[s]} label={STATUS_LABEL[s]} /> }))]}
            />
          </header>
          <div className="pj-cols" aria-hidden="true">
            <span />
            <span>{tr('Project and status')}</span>
            <span className="pj-meas">{tr('Counted in the latest scene')}</span>
            <span>{tr('Paid and seen built, by value')}</span>
            <span className="r">{tr('Value')}</span>
            <span />
          </div>
          <ul className="pj-rows fit-scroll" tabIndex={0} aria-label={tr('Sample projects')}>
            {rows.length === 0 && (
              <li className="pj-empty">
                <p>{m && filter === 'all' ? tr('No sample project for this ministry') : tr('Nothing in the sample fits these filters.')}</p>
                <button className="btn sm" onClick={() => setQuery('all', null)}>
                  {tr('Clear filters')}
                </button>
              </li>
            )}
            {rows.map((p) => {
              const mp = markProps<HTMLDivElement>(listTip, () => projectTip(p, tr('Select to open the project')), { role: 'button', place: 'beside', onSelect: () => open(p.id) });
              return (
                <li key={p.id}>
                  <div
                    className={`pj-row ${hover === p.id ? 'on' : ''}`}
                    {...mp}
                    onMouseEnter={(e) => {
                      setHover(p.id);
                      mp.onMouseEnter(e);
                    }}
                    onMouseLeave={() => {
                      setHover(null);
                      mp.onMouseLeave();
                    }}
                    onFocus={(e) => {
                      setHover(p.id);
                      mp.onFocus(e);
                    }}
                    onBlur={() => {
                      setHover(null);
                      mp.onBlur();
                    }}
                  >
                    <span className={`pj-n ${STATUS_SEV[p.status]}`}>{numberOf(p.id)}</span>
                    <span className="pj-name">
                      <b>{p.title}</b>
                      <span>
                        <SevChip sev={STATUS_SEV[p.status]} label={STATUS_LABEL[p.status]} />
                        <MinistryLogo id={p.ministry} size={16} />
                        <span>
                          {ministryName(p.ministry)} · {p.place}
                        </span>
                      </span>
                    </span>
                    <span className="pj-meas">
                      <b className="num">{qty(p, p.measure.seen)}</b> {tr('of {n}', { n: qty(p, p.measure.of) })}
                      <small>{p.measure.unit}</small>
                    </span>
                    <PaidBar p={p} />
                    <span className="pj-val num">
                      <Money bn={p.value} prefix={false} />
                    </span>
                    <ArrowUpRight size={15} className="pj-go flip" aria-hidden="true" />
                  </div>
                </li>
              );
            })}
          </ul>
          <footer className="pj-foot">
            <span className="pj-key-bar" {...hint(tr('Seen built in imagery'), [L('Share of the contract, by value, that the model counts as built in the latest satellite image.', 'نسبة قيمة العقد التي يعدّها النموذج منجزة في أحدث صورة.')])}>
              <i className="b" />
              {tr('Seen built in imagery')}
            </span>
            <span className="pj-key-bar" {...hint(tr('Payment–progress gap to verify'), [L('Paid beyond what is seen built. A reason for a site visit, not a finding.', 'ما صُرف زيادةً على المنجز المرصود. سبب لزيارة ميدانية وليس إثباتاً.')])}>
              <i className="a" />
              {tr('Payment–progress gap to verify')}
            </span>
            <span className="pj-key-bar" {...hint(tr('Paid'), [L('Share of the contract value paid to date.', 'نسبة قيمة العقد المصروفة حتى تاريخه.')])}>
              <i className="p" />
              {tr('Paid')}
            </span>
            <span className="sp" />
            <span>{tr('Value in IQD billions')}</span>
          </footer>
          {listTip.el}
        </section>
      </div>
    </div>
  );
}
