import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, CircleCheck, MapPinned, Satellite, ScanSearch } from 'lucide-react';
import { Legend } from '../../components/charts/LineChart';
import { MinistryLogo } from '../../components/ministry';
import { Money, PageHead, SevChip } from '../../components/ui';
import { govById } from '../../data/governorates';
import { ministryById } from '../../data/ministries';
import { SECTION_PHOTO } from '../../data/photos';
import { numberOf, paidBeyond, SCENE_DATES, STATUS_SEV, supplierOf, tenderOf, trackOf } from '../../data/projects';
import { PROJECTS, STATUS_LABEL, type Project } from '../../data/spend';
import { baghdadTime, dayMonth, fmtPct, iqd } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { demoNow } from '../../lib/now';
import { follow, toHash, useNav } from '../../lib/route';
import { pctIn, qty } from './fmt';
import { Imagery } from './Imagery';
import { PaidChart, SERIES } from './PaidChart';
import { requests, useRequests } from './store';

/** "9 Dec, 10:52" · "9 كانون الأول، 10:52": when a request was made */
const when = (at: number) => `${dayMonth(at)}${AR ? '،' : ','} ${baghdadTime(new Date(at)).time}`;
/** Keeps the date after the last " · " on one line, so a confirmation that wraps breaks before it. */
const keep = (s: string) => s.replace(/·\s([^·]+)$/, (_, d: string) => `· ${d.replace(/ /g, '\u00a0')}`);

/** One project: the imagery of its site, month by month, set against what has been paid for it. */
export function ProjectDetail({ p }: { p: Project }) {
  const { go } = useNav();
  const t = useMemo(() => trackOf(p), [p]);
  const last = SCENE_DATES.length - 1;
  const [month, setMonth] = useState(last);
  const req = useRequests();
  const visitAt = req.visit[p.id];
  const imageryAt = req.imagery[p.id];

  const at = PROJECTS.findIndex((x) => x.id === p.id);
  const prev = PROJECTS[(at - 1 + PROJECTS.length) % PROJECTS.length];
  const next = PROJECTS[(at + 1) % PROJECTS.length];
  const beyond = paidBeyond(p);
  const gov = govById(p.gov);
  const tender = tenderOf(p);
  const supplier = supplierOf(p);
  const sev = STATUS_SEV[p.status];

  return (
    <div className="view projects pj-detail-view">
      <PageHead
        photo={SECTION_PHOTO.projects}
        icon={Satellite}
        crumb={[
          <a key="all" className="pj-crumb" href={toHash('projects')} onClick={(e) => follow(e, () => go('projects'))}>
            {tr('Projects')}
          </a>,
          `${gov?.name ?? ''} · ${p.place}`,
          <bdi key="id" className="mono">
            {p.id}
          </bdi>,
        ]}
        title={p.title}
        lede={
          <span className="pj-lede">
            <SevChip sev={sev} label={STATUS_LABEL[p.status]} />
            <span>{p.seen}</span>
          </span>
        }
      >
        <div className="metric">
          <span>{tr('Paid')}</span>
          <b className="num">{fmtPct(p.paid)}</b>
        </div>
        <div className="metric">
          <span>{tr('Certified')}</span>
          <b className="num">{fmtPct(p.certified)}</b>
        </div>
        <div className="metric pj-metric-seen">
          <span>{tr('Seen built in imagery')}</span>
          <b className="num">{fmtPct(p.built)}</b>
        </div>
        {beyond > 0.05 ? (
          <div className={`metric pj-metric-gap ${p.status === 'paidAhead' || p.status === 'stalled' ? 'key' : ''}`}>
            <span>{tr('Paid ahead of what is built')}</span>
            <b className="num">
              <Money bn={beyond} />
            </b>
          </div>
        ) : (
          <div className="metric">
            <span>{tr('Contract time elapsed')}</span>
            <b className="num">{fmtPct(p.elapsed)}</b>
          </div>
        )}
      </PageHead>

      <div className="pj-detail fit-grow">
        <Imagery p={p} t={t} month={month} onMonth={setMonth} />

        <div className="pj-aside">
          {/* ── the other projects ── */}
          <nav className="pj-switch" aria-label={tr('Other projects')}>
            <a className="btn ghost sm" href={toHash('projects')} onClick={(e) => follow(e, () => go('projects'))}>
              <ArrowLeft size={14} className="flip" />
              {tr('All projects')}
            </a>
            <span className="sp" />
            <button className="pj-step" onClick={() => go('projects', prev.id)} aria-label={tr('Previous project: {t}', { t: prev.title })} title={prev.title}>
              <ChevronLeft size={15} className="flip" />
            </button>
            <ol className="pj-dots">
              {PROJECTS.map((x) => (
                <li key={x.id}>
                  <a
                    className={`pj-n ${STATUS_SEV[x.status]} ${x.id === p.id ? 'on' : ''}`}
                    href={toHash('projects', x.id)}
                    onClick={(e) => follow(e, () => go('projects', x.id))}
                    aria-current={x.id === p.id ? 'page' : undefined}
                    aria-label={`${numberOf(x.id)}. ${x.title}, ${STATUS_LABEL[x.status]}`}
                    title={`${x.title} · ${STATUS_LABEL[x.status]}`}
                  >
                    {numberOf(x.id)}
                  </a>
                </li>
              ))}
            </ol>
            <button className="pj-step" onClick={() => go('projects', next.id)} aria-label={tr('Next project: {t}', { t: next.title })} title={next.title}>
              <ChevronRight size={15} className="flip" />
            </button>
          </nav>

          {/* ── paid against built ── */}
          <section className="panel pj-paid">
            <header className="ph">
              <h2>
                {tr('Paid against built')}
                <span className="sub">{tr('Share of the contract, at each scene')}</span>
              </h2>
            </header>
            <div className="an-key">
              <Legend items={SERIES.map((s) => ({ label: s.label, color: s.color, dashed: 'dashed' in s }))} />
            </div>
            {beyond > 0.05 ? (
              <p className={`pj-gap ${p.status === 'paidAhead' || p.status === 'stalled' ? 'key' : ''}`}>
                <i aria-hidden="true" />
                <span>
                  {tr('Paid ahead of what is built')}: <b className="num">{iqd(beyond)}</b>
                  <small>{tr('{a} paid against {b} seen built', { a: pctIn(p.paid), b: pctIn(p.built) })}</small>
                </span>
              </p>
            ) : (
              <p className="pj-gap ok">
                <CircleCheck size={15} aria-hidden="true" />
                <span>
                  {tr('Payments in step with what is built')}
                  <small>{tr('{a} paid against {b} seen built', { a: pctIn(p.paid), b: pctIn(p.built) })}</small>
                </span>
              </p>
            )}
            <PaidChart p={p} t={t} month={month} onMonth={setMonth} />
          </section>

          {/* ── the contract, and what to do ── */}
          <section className="panel pj-facts" aria-label={tr('Contract')}>
            <dl>
              <div>
                <dt>{tr('Ministry')}</dt>
                <dd>
                  <MinistryLogo id={p.ministry} size={18} />
                  <span>{ministryById(p.ministry).short}</span>
                </dd>
              </div>
              <div>
                <dt>{tr('Contractor')}</dt>
                <dd>
                  {supplier ? (
                    <a href={toHash('networks', 'register', null, { s: supplier })} onClick={(e) => follow(e, () => go('networks', 'register', null, { s: supplier }))} title={tr('Open in the supplier register')}>
                      {p.contractor}
                      <ArrowUpRight size={12} className="flip" />
                    </a>
                  ) : (
                    <span>{p.contractor}</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>{tr('Value of the contract')}</dt>
                <dd className="num">
                  <span>{iqd(p.value)}</span>
                </dd>
              </div>
              <div>
                <dt>{tr('Contract time elapsed')}</dt>
                <dd>
                  <span>{tr('{p} of {m} months', { p: pctIn(p.elapsed), m: t.months })}</span>
                </dd>
              </div>
              <div>
                <dt>{tr('Measured from imagery')}</dt>
                <dd>
                  <span>
                    <b className="num">{qty(p, p.measure.seen)}</b> {tr('of {n}', { n: qty(p, p.measure.of) })} · {p.measure.unit}
                  </span>
                </dd>
              </div>
              {p.lastChange ? (
                <div className="warn">
                  <dt>{tr('Last visible change')}</dt>
                  <dd>
                    <span>{p.lastChange}</span>
                  </dd>
                </div>
              ) : tender ? (
                <div>
                  <dt>{tr('Tender number')}</dt>
                  <dd>
                    <a href={toHash('tender', tender)} onClick={(e) => follow(e, () => go('tender', tender))} title={tr('Open the tender file')}>
                      <bdi className="mono">{tender}</bdi>
                      <ArrowUpRight size={12} className="flip" />
                    </a>
                  </dd>
                </div>
              ) : (
                <div>
                  <dt>{tr('Governorate')}</dt>
                  <dd>
                    <span>{gov?.name}</span>
                  </dd>
                </div>
              )}
            </dl>

            <div className="pj-actions">
              {visitAt ? (
                <p className="pj-done" role="status">
                  <CircleCheck size={16} />
                  <span>{keep(tr('Site visit requested · {t}', { t: when(visitAt) }))}</span>
                </p>
              ) : (
                <button className="btn primary" onClick={() => requests.ask('visit', p.id, demoNow())}>
                  <MapPinned size={15} />
                  {tr('Request a site visit')}
                </button>
              )}
              {imageryAt ? (
                <p className="pj-done quiet" role="status">
                  <CircleCheck size={14} />
                  <span>{keep(tr('Newer imagery requested · 13 Dec'))}</span>
                </p>
              ) : (
                <button className="btn ghost" onClick={() => requests.ask('imagery', p.id, demoNow())}>
                  <ScanSearch size={15} />
                  {tr('Request newer imagery')}
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
