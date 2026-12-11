import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Flag, Hourglass, Info, MapPinned, Minimize2, Sparkles, TrendingUp, X } from 'lucide-react';
import { BarList, ScoreRing } from '../components/charts/Charts';
import { IraqMap, type MapPin } from '../components/IraqMap';
import { MinistryLogo } from '../components/ministry';
import { AiTag, Money, Panel, Photo, Score, Seg, SevChip, Stat, useNow, useTip } from '../components/ui';
import { OPEN_CASES, STAGE_COUNTS } from '../data/cases';
import { GOVERNORATES, govById, type Governorate, MAX_SHARE } from '../data/governorates';
import { indicatorById, INDICATORS, METHOD_LABEL, TOTAL_FLAGS } from '../data/indicators';
import { MINISTRIES, ministryById, TOTALS } from '../data/ministries';
import { HERO, HERO_ID, SEV_COUNTS, SIGNALS, STAGE_SPLIT, tenderById, TENDERS, type Tender } from '../data/tenders';
import { ago, arCount, countdown, daysLong, fmtInt, fmtPct, iqd, SEV_LABEL, usd } from '../lib/format';
import { AR, L, tr } from '../lib/i18n';
import { photoForMinistry } from '../data/photos';

type Filter = 'all' | 'open' | 'delivery';
type Layer = 'share' | 'value';

const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;

/** The paragraph an analyst would want first. Authored for the hero; composed from the indicators for the rest. */
function whyText(t: Tender): string {
  if (t.id === HERO_ID)
    return L(
      'Six indicators from four detection methods. The specification admits a single model, the two losing bids follow the winning bid line by line, and two of the three bidders share a director. The contract has not been signed.',
      'ستة مؤشرات من أربع طرائق كشف. المواصفة الفنية لا تقبل إلا طرازاً واحداً، والعطاءان الخاسران يتبعان العطاء الفائز بنداً بنداً، واثنان من مقدّمي العطاءات الثلاثة يشتركان في مدير مفوّض واحد. العقد لم يُوقَّع بعد.',
    );
  const names = t.flags.map((f) => indicatorById(f).name);
  if (AR) return `${t.lead}. في الملف ${arCount(names.length, 'مؤشر واحد', 'مؤشران', 'مؤشرات', 'مؤشراً')}: ${names.join('، ')}.`;
  return `${t.lead}. The file carries ${names.length === 1 ? 'one indicator' : `${names.length} indicators`}: ${names.map((n) => n.toLowerCase()).join(', ')}.`;
}

export function Oversight({
  selectedId, onSelect, onOpenFile, onOpenCases, onOpenTenders, onAsk,
}: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpenFile: (id: string) => void;
  onOpenCases: () => void;
  onOpenTenders: () => void;
  onAsk: () => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [layer, setLayer] = useState<Layer>('share');
  const [hover, setHover] = useState<string | null>(null);
  // the governorate the map is zoomed to, and whether its summary or a tender's brief is in the side pane
  const [focus, setFocus] = useState<string | null>(null);
  const [govCard, setGovCard] = useState(false);
  // the map is drawn across the whole page; it is fitted to the gap between the panes
  const bgRef = useRef<HTMLDivElement>(null);
  const gapRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number; pad: [number, number, number, number] }>({ w: 0, h: 0, pad: [0, 0, 0, 0] });
  useLayoutEffect(() => {
    const measure = () => {
      const b = bgRef.current?.getBoundingClientRect();
      const g = gapRef.current?.getBoundingClientRect();
      if (!b || !g) return;
      const next: [number, number, number, number] = [g.top - b.top + 34, b.right - g.right + 4, b.bottom - g.bottom + 44, g.left - b.left + 4].map(Math.round) as [number, number, number, number];
      setBox((p) => (p.w === Math.round(b.width) && p.h === Math.round(b.height) && p.pad.join() === next.join() ? p : { w: Math.round(b.width), h: Math.round(b.height), pad: next }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (bgRef.current) ro.observe(bgRef.current);
    if (gapRef.current) ro.observe(gapRef.current);
    return () => ro.disconnect();
  }, []);
  const tip = useTip();
  const now = useNow();

  const sel = tenderById(selectedId ?? HERO_ID)!;
  const fg = focus ? (govById(focus) ?? null) : null;
  const list = TENDERS.filter((t) => (filter === 'all' ? true : filter === 'open' ? t.preSignature : !t.preSignature) && (!focus || t.gov === focus));
  const zoomTo = (id: string) => {
    setFocus(id);
    setGovCard(true);
    setHover(null);
    tip.hide();
  };
  const zoomOut = () => {
    setFocus(null);
    setGovCard(false);
  };
  const pick = (id: string) => {
    onSelect(id);
    setGovCard(false);
  };
  useEffect(() => {
    if (!focus) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && zoomOut();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focus]);
  const left = countdown((HERO.deadline - now) / 1000);

  const values = useMemo(() => {
    // four classes across the full range: equal steps of share, or of value on a compressed scale
    const maxV = Math.max(...GOVERNORATES.map((g) => g.value));
    const minS = Math.min(...GOVERNORATES.map((g) => g.share));
    const classed = (v: number) => (Math.min(3, Math.floor(v * 4)) + 0.5) / 4;
    return Object.fromEntries(
      GOVERNORATES.map((g) => [g.id, classed(layer === 'share' ? (g.share - minS) / (MAX_SHARE - minS) : Math.pow(g.value / maxV, 0.55))]),
    );
  }, [layer]);
  const pins: MapPin[] = useMemo(
    () => list.map((t) => ({ id: t.id, n: t.n, lon: t.lon, lat: t.lat, sev: t.sev, title: t.title, sub: `${ministryById(t.ministry).short} · ${iqd(t.value)} · ${tr('score {n}', { n: t.score })}` })),
    [list],
  );
  const topIndicators = useMemo(() => [...INDICATORS].sort((a, b) => b.count - a.count).slice(0, 4), []);
  const topMinistries = useMemo(() => [...MINISTRIES].sort((a, b) => b.flaggedValue - a.flaggedValue).slice(0, 4), []);
  const shares = GOVERNORATES.map((g) => g.share);

  return (
    <div className="view oversight">
      <h1 className="vh">{tr('National overview')}</h1>
      <div className="ov-stage">
      {/* ── Iraq at night, behind everything ── */}
      <div className="ov-bg" ref={bgRef}>
        <IraqMap
          w={box.w}
          h={box.h}
          pad={box.pad}
          values={values}
          pins={pins}
          selected={sel.id}
          onSelect={pick}
          focus={focus}
          onPickGov={zoomTo}
          flows
          labels
          context
          hoverGov={hover}
          onHoverGov={(id, e) => {
            setHover(id);
            const g = id ? govById(id) : null;
            if (!g || !e) return tip.hide();
            tip.show(
              e,
              <>
                <b>{g.name}</b> <span className="muted">{g.alt}</span>
                <div className="tip-row"><span>{tr('Contract value')}</span><span>{iqd(g.value)}</span></div>
                <div className="tip-row"><span>{tr('Flagged')}</span><span>{iqd(g.flaggedValue)} · {fmtPct(g.share, 1)}</span></div>
                <div className="tip-row"><span>{tr('Tenders flagged')}</span><span>{g.flagged}</span></div>
                <div className="tip-row"><span>{tr('Most frequent')}</span><span>{g.top}</span></div>
                {focus !== g.id && <div className="tip-hint">{tr('Select to zoom in')}</div>}
              </>,
            );
          }}
        />
      </div>

      {/* ── headline figures, one tile each ── */}
      <section className="ov-kpis">
        <div className="panel kpi">
          <Stat
            label={tr('Contract value monitored')}
            value={<Money bn={TOTALS.value} />}
            note={`${usd(TOTALS.value)} · ${tr('{n} tenders', { n: fmtInt(TOTALS.tenders) })} · ${tr('2026 to date')}`}
          />
        </div>
        <div className="panel kpi">
          <Stat
            label={tr('Flagged tenders')}
            value={fmtInt(TOTALS.flagged)}
            aside={
              <span className="delta bad">
                <TrendingUp size={12} strokeWidth={2.4} />
                {tr('+{n} this week', { n: TOTALS.flaggedThisWeek })}
              </span>
            }
            note={`${iqd(TOTALS.flaggedValue)} · ${tr('{p} of value', { p: fmtPct(TOTALS.flaggedValue / TOTALS.value, 1) })}`}
          />
        </div>
        <div className="panel kpi is-key">
          <Stat
            label={
              <>
                <Hourglass size={13} strokeWidth={2.2} /> {tr('High-risk awards pending signature')}
              </>
            }
            value={TOTALS.pausable}
            aside={<span className="delta gold">{tr('score 70 or above')}</span>}
            note={tr('{v} not yet committed', { v: iqd(TOTALS.pausableValue) })}
          />
        </div>
        <div className="panel kpi">
          <Stat label={tr('Open cases')} value={OPEN_CASES} note={tr('{a} under review · {b} referred', { a: STAGE_COUNTS[2].n, b: STAGE_COUNTS[3].n })} />
        </div>
        <div className="panel kpi">
          <Stat label={tr('Value protected')} value={<Money bn={TOTALS.protectedValue} />} note={tr('Paused, re-tendered or repriced in 2026')} />
        </div>
      </section>

      <div className="ov-mid">
        {/* ── priority queue ── */}
        <Panel className="ov-queue" title={tr('Priority queue')} right={<AiTag kind="ml" label={tr('Ranked by score')} />}>
          <div className="ov-filter">
            <Seg
              label={tr('Filter the queue')}
              value={filter}
              onChange={setFilter}
              options={[
                { v: 'all', label: tr('All {n}', { n: TENDERS.length }) },
                { v: 'open', label: tr('Before signature') },
                { v: 'delivery', label: tr('Signed') },
              ]}
            />
          </div>
          {fg && (
            <div className="q-scope">
              <MapPinned size={13} />
              <span>{tr('{n} in {g}', { n: list.length, g: fg.name })}</span>
              <button onClick={zoomOut}>
                {tr('Show all')} <X size={12} />
              </button>
            </div>
          )}
          {fg && list.length === 0 && <p className="q-none">{tr('No tender from this governorate is in the priority queue with this filter.')}</p>}
          <ol className="q-list">
            {list.map((t) => (
              <li key={t.id}>
                <button className={`q-row ${t.sev} ${t.id === sel.id ? 'on' : ''}`} onClick={() => pick(t.id)} onDoubleClick={() => onOpenFile(t.id)}>
                  <span className="q-n num">{String(t.n).padStart(2, '0')}</span>
                  <MinistryLogo id={t.ministry} size={34} />
                  <span className="q-main">
                    <span className="q-title">{t.title}</span>
                    <span className="q-sub">
                      {ministryById(t.ministry).short} · {iqd(t.value)}
                    </span>
                    <span className="q-meta">
                      <span>{indicatorById(t.flags[0]).name}</span>
                      {t.flags.length > 1 && <em className="num en">+{t.flags.length - 1}</em>}
                    </span>
                  </span>
                  <span className="q-score">
                    <Score value={t.score} size={24} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </Panel>

        {/* ── the gap the map shows through, with its controls ── */}
        <div className="ov-map" ref={gapRef}>
          <div className="map-top">
            <label className="gov-pick">
              <MapPinned size={14} />
              <select aria-label={tr('Governorate')} value={focus ?? ''} onChange={(e) => (e.target.value ? zoomTo(e.target.value) : zoomOut())}>
                <option value="">{tr('All of Iraq')}</option>
                {[...GOVERNORATES]
                  .sort((a, b) => a.name.localeCompare(b.name, AR ? 'ar' : 'en'))
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
              </select>
            </label>
            {focus && (
              <button className="map-reset" onClick={zoomOut}>
                <Minimize2 size={13} /> {tr('Whole country')}
              </button>
            )}
            <Seg
              label={tr('Map layer')}
              value={layer}
              onChange={setLayer}
              options={[
                { v: 'share', label: tr('Share of value flagged') },
                { v: 'value', label: tr('Contract value') },
              ]}
            />
          </div>
          <div className="map-legend">
            <span className="ml-ramp" title={tr('Four classes of equal width')}>
              {layer === 'share' ? fmtPct(Math.min(...shares), 0) : tr('Low')}
              <i />
              {layer === 'share' ? fmtPct(Math.max(...shares), 0) : tr('High')}
            </span>
            {SEV_COUNTS.filter((s) => s.n > 0).map((s) => (
              <span key={s.sev} className={`ml-sev ${s.sev}`}>
                <i />
                {SEV_LABEL[s.sev]} <b className="num">{s.n}</b>
              </span>
            ))}
            <span className="ml-line">
              <i />
              {tr('Funding line from Baghdad')}
            </span>
          </div>
          {tip.el}
        </div>

        {/* ── the side pane: a governorate's summary, or the risk brief for the selected tender ── */}
        {fg && govCard ? (
          <GovBrief g={fg} tenders={TENDERS.filter((t) => t.gov === fg.id)} onPick={pick} onClose={zoomOut} onOpenTenders={onOpenTenders} />
        ) : (
        <section className="panel raised ov-brief" key={sel.id}>
          <Photo id={photoForMinistry(sel.ministry)} className="card-photo" />
          {fg && (
            <button className="br-back" onClick={() => setGovCard(true)}>
              <ArrowLeft size={13} className="flip" /> {tr('{g} governorate', { g: fg.name })}
            </button>
          )}
          <div className="br-head">
            <MinistryLogo id={sel.ministry} size={30} />
            <span className="br-who">
              <b>{ministryById(sel.ministry).brief}</b>
              <span>
                {sel.place} · <span className="mono">{sel.id}</span>
              </span>
            </span>
            <span className="br-n num">{String(sel.n).padStart(2, '0')}</span>
          </div>
          <h2 className="display">{sel.title}</h2>

          <div className="br-score">
            <ScoreRing score={sel.score} size={78} />
            <div className="br-figs">
              <div className="br-value">
                <span className="stat-val" style={{ fontSize: 25 }}>
                  <Money bn={sel.value} />
                </span>
                <span className="muted small">{usd(sel.value)}</span>
              </div>
              <div className="br-stage">
                <SevChip sev={sel.sev} />
                <span className="chip">{sel.stage}</span>
              </div>
              {sel.id === HERO_ID ? (
                <div className="br-clock">
                  <Hourglass size={12} />
                  {tr('Objection closes in')}{' '}
                  <b className="num">
                    {AR ? daysLong(left.d) : `${left.d}d`} <span className="en">{left.clock}</span>
                  </b>
                </div>
              ) : (
                <div className="br-clock quiet">
                  {tr('Latest alert')} {ago(sel.mins)}
                </div>
              )}
            </div>
          </div>

          <div className="br-scroll" tabIndex={0} role="region" aria-label={tr('Risk summary')}>
            <div className="br-why">
              <div className="br-why-head">
                <span className="label">{tr('Risk summary')}</span>
                <AiTag kind="genai" />
              </div>
              <p>{whyText(sel)}</p>
            </div>

            <ul className="br-flags">
              {sel.flags.slice(0, 4).map((f) => {
                const ind = indicatorById(f);
                const drv = sel.id === HERO_ID ? HERO.drivers.find((d) => d.id === f) : undefined;
                return (
                  <li key={f}>
                    <Flag size={12} strokeWidth={2.2} />
                    <div>
                      <b>{ind.name}</b>
                      <span>{drv?.note ?? ind.what}</span>
                    </div>
                    <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
                  </li>
                );
              })}
              {sel.flags.length > 4 && <li className="more">{tr('and {n} more in the tender file', { n: sel.flags.length - 4 })}</li>}
            </ul>
          </div>

          <div className="br-actions">
            <button className="btn primary" onClick={() => onOpenFile(sel.id)}>
              {tr('Open tender file')} <ArrowUpRight size={14} className="flip" />
            </button>
            <button className="btn" onClick={onAsk}>
              <Sparkles size={13} /> {tr('Ask')}
            </button>
          </div>
          <p className="lead-note">
            <Info size={13} />
            <span>
              <b>{tr('For review only.')}</b> {tr('Indicators do not establish wrongdoing.')}
            </span>
          </p>
        </section>
        )}
      </div>
      </div>

      {/* ── lower band, one tile each ── */}
      <section className="ov-low">
        <div className="panel low-cell">
          <header>
            <h2>{tr('Flags by indicator')}</h2>
            <span className="muted small num">{tr('{a} flags on {b} tenders', { a: fmtInt(TOTAL_FLAGS), b: fmtInt(TOTALS.flagged) })}</span>
          </header>
          <BarList rows={topIndicators.map((i) => ({ key: i.id, label: i.name, value: i.count }))} fmt={fmtInt} />
        </div>
        <div className="panel low-cell">
          <header>
            <h2>{tr('Flagged value by stage')}</h2>
            <button className="btn ghost sm" onClick={onOpenTenders}>
              {tr('Worklist')} <ArrowRight size={12} className="flip" />
            </button>
          </header>
          <div className="low-stage" role="img" aria-label={STAGE_SPLIT.map((g) => `${g.label}: ${iqd(g.value)}`).join(' · ')}>
            {STAGE_SPLIT.map((g) => (
              <i
                key={g.id}
                className={g.id}
                style={{ flexGrow: g.value }}
                onMouseMove={(e) =>
                  tip.show(
                    e,
                    <>
                      <b>{g.label}</b>
                      <div className="tip-row"><span>{tr('Flagged tenders')}</span><span>{fmtInt(g.n)}</span></div>
                      <div className="tip-row"><span>{tr('Value')}</span><span>{iqd(g.value)}</span></div>
                      <div>{g.can}</div>
                    </>,
                  )
                }
                onMouseLeave={tip.hide}
              />
            ))}
          </div>
          <ul className="low-stages">
            {STAGE_SPLIT.map((g) => (
              <li key={g.id}>
                <i className={g.id} />
                <span>
                  <b>{g.label}</b>
                  <span>{g.can}</span>
                </span>
                <b className="num">{iqd(g.value)}</b>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel low-cell">
          <header>
            <h2>{tr('Flagged value by ministry')}</h2>
            <span className="muted small">{tr('IQD bn')}</span>
          </header>
          <BarList rows={topMinistries.map((m) => ({ key: m.id, label: m.short, value: m.flaggedValue }))} fmt={fmtInt} color="var(--gold)" />
        </div>
        <div className="panel low-cell">
          <header>
            <h2>{tr('Recent alerts')}</h2>
            <button className="btn ghost sm" onClick={onOpenCases}>
              {tr('Cases')} <ArrowRight size={12} className="flip" />
            </button>
          </header>
          <ul className="low-signals">
            {SIGNALS.slice(0, 4).map((s) => (
              <li key={s.text} className={s.sev}>
                <i />
                <span>{s.text}</span>
                <time>{ago(s.mins)}</time>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

/** What a governorate looks like in the figures: shown when the map is zoomed to it. */
function GovBrief({ g, tenders, onPick, onClose, onOpenTenders }: { g: Governorate; tenders: Tender[]; onPick: (id: string) => void; onClose: () => void; onOpenTenders: () => void }) {
  const national = TOTALS.flaggedValue / TOTALS.value;
  const rank = [...GOVERNORATES].sort((a, b) => b.share - a.share).findIndex((x) => x.id === g.id) + 1;
  const max = Math.max(MAX_SHARE, national) * 1.06;
  const ind = indicatorById(g.topId);
  return (
    <section className="panel raised ov-brief ov-gov" key={g.id}>
      <div className="br-head">
        <span className="gov-ico">
          <MapPinned size={16} />
        </span>
        <span className="br-who">
          <b>{tr('Governorate')}</b>
          <span>{tr('Rank {a} of {b} by share of value flagged', { a: rank, b: GOVERNORATES.length })}</span>
        </span>
        <button className="gov-x" aria-label={tr('Whole country')} onClick={onClose}>
          <X size={15} />
        </button>
      </div>
      <h2 className="display">
        {g.name} <span className="gov-alt">{g.alt}</span>
      </h2>

      <div className="gov-share">
        <div className="gs-top">
          <span className="label">{tr('Share of value flagged')}</span>
          <b className="num">{fmtPct(g.share, 1)}</b>
        </div>
        <div className="gs-bar" role="img" aria-label={`${fmtPct(g.share, 1)} · ${tr('National average {p}', { p: fmtPct(national, 1) })}`}>
          <i style={{ width: `${(g.share / max) * 100}%` }} />
          <em style={{ insetInlineStart: `${(national / max) * 100}%` }} />
        </div>
        <div className="gs-note">
          <em /> {tr('National average {p}', { p: fmtPct(national, 1) })}
        </div>
      </div>

      <dl className="gov-figs">
        <div>
          <dt>{tr('Contract value')}</dt>
          <dd className="num">{iqd(g.value)}</dd>
        </div>
        <div>
          <dt>{tr('Flagged value')}</dt>
          <dd className="num">{iqd(g.flaggedValue)}</dd>
        </div>
        <div>
          <dt>{tr('Tenders flagged')}</dt>
          <dd className="num">{fmtInt(g.flagged)}</dd>
        </div>
      </dl>

      <div className="br-scroll" tabIndex={0} role="region" aria-label={tr('Governorate summary')}>
        <div className="br-why">
          <div className="br-why-head">
            <span className="label">{tr('Most frequent indicator')}</span>
            <AiTag kind={METHOD_KIND[ind.method]} label={METHOD_LABEL[ind.method]} />
          </div>
          <p>
            <b>{ind.name}.</b> {ind.what}
          </p>
        </div>
        <div className="gov-q">
          <span className="label">{tr('In the priority queue')}</span>
          {tenders.length ? (
            <ul>
              {tenders.map((t) => (
                <li key={t.id}>
                  <button onClick={() => onPick(t.id)}>
                    <span className="q-n num">{String(t.n).padStart(2, '0')}</span>
                    <span className="gq-t">
                      <b>{t.title}</b>
                      <span>
                        {ministryById(t.ministry).short} · {iqd(t.value)}
                      </span>
                    </span>
                    <Score value={t.score} size={20} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="gq-none">{tr('None of its flagged tenders is in the national priority queue.')}</p>
          )}
        </div>
      </div>

      <div className="br-actions">
        <button className="btn primary" onClick={onOpenTenders}>
          {tr('Open the worklist')} <ArrowRight size={14} className="flip" />
        </button>
        <button className="btn" onClick={onClose}>
          <Minimize2 size={13} /> {tr('Whole country')}
        </button>
      </div>
      <p className="lead-note">
        <Info size={13} />
        <span>
          <b>{tr('For review only.')}</b> {tr('Indicators do not establish wrongdoing.')}
        </span>
      </p>
    </section>
  );
}
