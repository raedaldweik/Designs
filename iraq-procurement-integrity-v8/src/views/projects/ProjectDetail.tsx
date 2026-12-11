import { useCallback, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, CircleCheck, MapPinned, Satellite, ScanSearch } from 'lucide-react';
import { Legend } from '../../components/charts/LineChart';
import { TipRow } from '../../components/charts/tip';
import { Money, PageHead, SevChip } from '../../components/ui';
import { govById } from '../../data/governorates';
import { ministryById } from '../../data/ministries';
import { SECTION_PHOTO } from '../../data/photos';
import { CERT6, numberOf, paidBeyond, SCENE_DATES, STATUS_SEV, supplierOf, tenderOf, trackOf } from '../../data/projects';
import { PROJECTS, STATUS_LABEL, type Project } from '../../data/spend';
import { WASIT } from '../../data/story';
import { baghdadTime, dayMonth, fmtInt, fmtPct, iqd } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { demoNow } from '../../lib/now';
import { follow, toHash, useNav } from '../../lib/route';
import { pctIn } from './fmt';
import { Imagery } from './Imagery';
import { PaidChart, SERIES, type ChartEvent } from './PaidChart';
import { requests, useRequests } from './store';

/** "9 Dec, 10:52" · "9 كانون الأول، 10:52": when a request was made */
const when = (at: number) => `${dayMonth(at)}${AR ? '،' : ','} ${baghdadTime(new Date(at)).time}`;
/** Keeps the date after the last " · " on one line, so a confirmation that wraps breaks before it. */
const keep = (s: string) => s.replace(/·\s([^·]+)$/, (_, d: string) => `· ${d.replace(/ /g, ' ')}`);
/** IQD 900,000,000 · 900,000,000 د.ع: an amount in dinars, as printed on a certificate */
const dinars = (n: number) => (AR ? `${fmtInt(n)} د.ع` : `IQD ${fmtInt(n)}`);
/** a code inside a sentence; in Arabic it sits in a left-to-right isolate */
const code = (s: string) => (AR ? `⁦${s}⁩` : s);

/** One project: the imagery of its site, scene by scene, set against what has been paid for it. */
export function ProjectDetail({ p }: { p: Project }) {
  const { go } = useNav();
  const t = useMemo(() => trackOf(p), [p]);
  const last = SCENE_DATES.length - 1;
  /** the scene shown; the later one when two are compared */
  const [month, setMonth] = useState(last);
  /** the earlier scene of a comparison, or null for one scene */
  const [before, setBefore] = useState<number | null>(null);
  const req = useRequests();
  const visitAt = req.visit[p.id];
  const imageryAt = req.imagery[p.id];
  const wasit = p.id === WASIT.project;

  /** choosing a date: the scene shown; when comparing, a date before the earlier scene moves it back */
  const pick = useCallback(
    (i: number) => {
      if (before === null || i > before) setMonth(i);
      else if (i < before) setBefore(i);
    },
    [before],
  );
  const compareFrom = useCallback(
    (b: number | null) => {
      setBefore(b);
      if (b !== null && month <= b) setMonth(last);
    },
    [month, last],
  );
  /** Wasit: the scenes either side of certificate 6, 10 Nov and 7 Dec */
  const certAfter = Math.ceil(CERT6.at);
  const across = () => {
    setBefore(certAfter - 1);
    setMonth(certAfter);
  };
  const acrossOn = before === certAfter - 1 && month === certAfter;

  const at = PROJECTS.findIndex((x) => x.id === p.id);
  const prev = PROJECTS[(at - 1 + PROJECTS.length) % PROJECTS.length];
  const next = PROJECTS[(at + 1) % PROJECTS.length];
  // the payment–progress gap: paid less seen built, by value. Wasit's is the one every page quotes.
  const gap = wasit ? WASIT.gap : paidBeyond(p);
  const hasGap = gap > 0.05;
  const keyGap = p.status === 'paidAhead' || p.status === 'stalled';
  const gov = govById(p.gov);
  const tender = tenderOf(p);
  const supplier = supplierOf(p);
  const sev = STATUS_SEV[p.status];
  const shares = tr('{b} seen built, by value · {p} paid · {c} certified', { b: pctIn(p.built), p: pctIn(p.paid), c: pctIn(p.certified) });

  const event: ChartEvent | undefined = wasit
    ? {
        at: CERT6.at,
        label: tr('Certificate {n}', { n: WASIT.certificate.no }),
        name: `${tr('Certificate {n}', { n: WASIT.certificate.no })}${AR ? '،' : ','} ${WASIT.certificate.date}: ${tr('{n} pivot units listed as installed', { n: WASIT.unitsCertified })}. ${tr('Select to compare the scenes either side of it')}`,
        on: acrossOn,
        onSelect: across,
        node: () => (
          <>
            <b>
              {tr('Certificate {n}', { n: WASIT.certificate.no })} · {WASIT.certificate.date}
            </b>
            <TipRow label={tr('Pivot units listed as installed')} value={tr('{a} of {b}', { a: WASIT.unitsCertified, b: WASIT.unitsInContract })} />
            <TipRow label={tr('Certified to date, by value')} value={fmtPct(WASIT.certified)} />
            <TipRow label={tr('Due on this certificate')} value={dinars(WASIT.certificate.due)} />
            <TipRow label={tr('Request {id}', { id: code(WASIT.request.id) })} value={WASIT.request.status} />
            {!acrossOn && <span className="tip-act">{tr('Select to compare the scenes either side of it')}</span>}
          </>
        ),
      }
    : undefined;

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
            {/* the contract in one line: who, for how much, and the tender it was let under */}
            <span className="pj-who">
              <span>{ministryById(p.ministry).short}</span>
              <i aria-hidden="true">·</i>
              {supplier ? (
                <a href={toHash('networks', 'register', null, { s: supplier })} onClick={(e) => follow(e, () => go('networks', 'register', null, { s: supplier }))} title={tr('Open in the supplier register')}>
                  {p.contractor}
                  <ArrowUpRight size={12} className="flip" />
                </a>
              ) : (
                <span>{p.contractor}</span>
              )}
              <i aria-hidden="true">·</i>
              <span className="num">{iqd(p.value)}</span>
              {tender && (
                <>
                  <i aria-hidden="true">·</i>
                  <a href={toHash('tender', tender)} onClick={(e) => follow(e, () => go('tender', tender))} title={tr('Open the tender file')}>
                    <bdi className="mono">{tender}</bdi>
                    <ArrowUpRight size={12} className="flip" />
                  </a>
                </>
              )}
            </span>
            <span className="pj-seen">{p.seen}</span>
          </span>
        }
      >
        <div className="metric">
          <span>{tr('Paid, by value')}</span>
          <b className="num">{fmtPct(p.paid)}</b>
        </div>
        <div className="metric">
          <span>{tr('Certified, by value')}</span>
          <b className="num">{fmtPct(p.certified)}</b>
        </div>
        <div className="metric pj-metric-seen">
          <span>{tr('Seen built, by value')}</span>
          <b className="num">{fmtPct(p.built)}</b>
        </div>
        {hasGap ? (
          <div className={`metric pj-metric-gap ${keyGap ? 'key' : ''}`}>
            <span>{tr('Payment–progress gap to verify')}</span>
            <b className="num">
              <Money bn={gap} />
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
        <Imagery p={p} t={t} month={month} before={before} onPick={pick} onBefore={compareFrom} onAcross={wasit ? across : undefined} />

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
                <span className="sub">{tr('Share of the contract by value, at each scene')}</span>
              </h2>
            </header>
            <p className="pj-reading">{shares}</p>
            <div className="an-key">
              <Legend items={SERIES.map((s) => ({ label: s.label, color: s.color, dashed: 'dashed' in s }))} />
            </div>
            <PaidChart p={p} t={t} month={month} before={before} event={event} gapLabel={hasGap ? tr('Gap to verify: {v}', { v: iqd(gap) }) : undefined} onMonth={pick} />
            <p className="pj-note">{p.kind === 'pivots' ? tr('Shares are by value: the certificate also bills pipework, pumps and concrete bases.') : tr('Shares are by value, across every item of the contract.')}</p>
          </section>

          {/* ── what to do ── */}
          <section className={`panel pj-facts ${wasit ? 'has-next' : ''}`} aria-label={wasit ? tr('Suggested next steps') : tr('Actions')}>
            {wasit && (
              <div className="pj-next">
                <header>
                  <h2>{tr('Suggested next steps')}</h2>
                  <a href={toHash('agents', null, null, { run: 'wasit' })} onClick={(e) => follow(e, () => go('agents', null, null, { run: 'wasit' }))}>
                    {tr('Agent review of {id}', { id: code(WASIT.request.id) })}
                    <ArrowUpRight size={13} className="flip" />
                  </a>
                </header>
                <ol>
                  {WASIT.next.map((s, i) => (
                    <li key={i}>
                      <span className="pj-next-n num" aria-hidden="true">
                        {i + 1}
                      </span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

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
