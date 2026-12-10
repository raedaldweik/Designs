import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Flag, Hourglass, Info, Sparkles, TrendingUp } from 'lucide-react';
import { BarList, Funnel, ScoreRing } from '../components/charts/Charts';
import { IraqMap, type MapPin } from '../components/IraqMap';
import { MinistryGlyph } from '../components/ministry';
import { AiTag, Money, Panel, Score, Seg, SevChip, Stat, useNow, useTip } from '../components/ui';
import { OPEN_CASES, STAGE_COUNTS } from '../data/cases';
import { GOVERNORATES, govById, MAX_SHARE } from '../data/governorates';
import { FUNNEL, indicatorById, INDICATORS, METHOD_LABEL, TOTAL_FLAGS } from '../data/indicators';
import { MINISTRIES, ministryById, TOTALS } from '../data/ministries';
import { HERO, HERO_ID, SEV_COUNTS, SIGNALS, tenderById, TENDERS, type Tender } from '../data/tenders';
import { ago, countdown, fmtInt, fmtPct, iqd, SEV_LABEL, usd } from '../lib/format';

type Filter = 'all' | 'open' | 'delivery';
type Layer = 'share' | 'value';

const METHOD_KIND = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' } as const;

/** The paragraph an analyst would want first. Authored for the hero; composed from the indicators for the rest. */
function whyText(t: Tender): string {
  if (t.id === HERO_ID)
    return 'Four independent methods agree. The specification admits a single model, the two losing bids track the winner line by line, and two of the three bidders share a director. The contract is not yet signed.';
  const names = t.flags.map((f) => indicatorById(f).name.toLowerCase());
  return `${t.lead}. The file carries ${names.length === 1 ? 'one indicator' : `${names.length} indicators`}: ${names.join(', ')}.`;
}

export function Oversight({
  selectedId, onSelect, onOpenFile, onOpenCases, onAsk,
}: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpenFile: (id: string) => void;
  onOpenCases: () => void;
  onAsk: () => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [layer, setLayer] = useState<Layer>('share');
  const [hover, setHover] = useState<string | null>(null);
  // the map is drawn across the whole page; it is fitted to the gap between the panes
  const bgRef = useRef<HTMLDivElement>(null);
  const gapRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number; pad: [number, number, number, number] }>({ w: 0, h: 0, pad: [0, 0, 0, 0] });
  useLayoutEffect(() => {
    const measure = () => {
      const b = bgRef.current?.getBoundingClientRect();
      const g = gapRef.current?.getBoundingClientRect();
      if (!b || !g) return;
      const next: [number, number, number, number] = [g.top - b.top + 30, b.right - g.right + 4, b.bottom - g.bottom + 40, g.left - b.left + 4].map(Math.round) as [number, number, number, number];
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
  const list = TENDERS.filter((t) => (filter === 'all' ? true : filter === 'open' ? t.preSignature : !t.preSignature));
  const left = countdown((HERO.deadline - now) / 1000);

  const values = useMemo(() => {
    // stretched to the full range so the lowest governorate is nearly clear and the highest is lit
    const maxV = Math.max(...GOVERNORATES.map((g) => g.value));
    const minS = Math.min(...GOVERNORATES.map((g) => g.share));
    return Object.fromEntries(
      GOVERNORATES.map((g) => [g.id, layer === 'share' ? Math.pow((g.share - minS) / (MAX_SHARE - minS), 1.25) : Math.pow(g.value / maxV, 0.55)]),
    );
  }, [layer]);
  const pins: MapPin[] = useMemo(
    () => list.map((t) => ({ id: t.id, n: t.n, lon: t.lon, lat: t.lat, sev: t.sev, title: t.title, sub: `${ministryById(t.ministry).short} · ${iqd(t.value)} · score ${t.score}` })),
    [list],
  );
  const topIndicators = useMemo(() => [...INDICATORS].sort((a, b) => b.count - a.count).slice(0, 4), []);
  const topMinistries = useMemo(() => [...MINISTRIES].sort((a, b) => b.flaggedValue - a.flaggedValue).slice(0, 4), []);
  const shares = GOVERNORATES.map((g) => g.share);

  return (
    <div className="view oversight">
      {/* ── Iraq at night, behind everything ── */}
      <div className="ov-bg" ref={bgRef}>
        <IraqMap
            w={box.w}
            h={box.h}
            pad={box.pad}
            values={values}
            pins={pins}
            selected={sel.id}
            onSelect={(id) => onSelect(id)}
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
                  <b>{g.en}</b> <span className="ar" lang="ar" style={{ color: 'var(--text-2)' }}>{g.ar}</span>
                  <div className="tip-row"><span>Contract value</span><span>{iqd(g.value)}</span></div>
                  <div className="tip-row"><span>Flagged</span><span>{iqd(g.flaggedValue)} · {fmtPct(g.share, 1)}</span></div>
                  <div className="tip-row"><span>Tenders flagged</span><span>{g.flagged}</span></div>
                  <div className="tip-row"><span>Most frequent</span><span>{g.top}</span></div>
                </>,
              );
            }}
          />
      </div>

      {/* ── headline figures ── */}
      <section className="panel ov-kpis">
        <Stat label="Contract value under watch" value={<Money bn={TOTALS.value} />} note={`${usd(TOTALS.value)} · ${fmtInt(TOTALS.tenders)} tenders · 2026 to date`} />
        <Stat
          label="Flagged for review"
          value={fmtInt(TOTALS.flagged)}
          aside={
            <span className="delta bad">
              <TrendingUp size={12} strokeWidth={2.4} />
              {TOTALS.flaggedThisWeek} this week
            </span>
          }
          note={`${iqd(TOTALS.flaggedValue)} · ${fmtPct(TOTALS.flaggedValue / TOTALS.value, 1)} of value`}
        />
        <div className="stat is-key">
          <div className="stat-label">
            <Hourglass size={11} strokeWidth={2.2} /> Can still be paused
          </div>
          <div className="stat-row">
            <span className="stat-val">{TOTALS.pausable}</span>
            <span className="delta gold">high-risk awards, not yet signed</span>
          </div>
          <div className="stat-note">{iqd(TOTALS.pausableValue)} before any commitment is made</div>
        </div>
        <Stat label="Open cases" value={OPEN_CASES} note={`${STAGE_COUNTS[2].n} under review · ${STAGE_COUNTS[3].n} referred`} />
        <Stat label="Value protected" value={<Money bn={TOTALS.protectedValue} />} note="Paused, re-tendered or repriced in 2026" />
      </section>

      <div className="ov-mid">
        {/* ── priority queue ── */}
        <Panel
          className="ov-queue"
          title="Priority queue"
          right={<AiTag kind="ml" label="Ranked by score" />}
        >
          <div className="ov-filter">
            <Seg
              label="Filter the queue"
              value={filter}
              onChange={setFilter}
              options={[
                { v: 'all', label: `All ${TENDERS.length}` },
                { v: 'open', label: 'Before signature' },
                { v: 'delivery', label: 'Signed' },
              ]}
            />
          </div>
          <ol className="q-list">
            {list.map((t) => (
              <li key={t.id}>
                <button className={`q-row ${t.sev} ${t.id === sel.id ? 'on' : ''}`} onClick={() => onSelect(t.id)} onDoubleClick={() => onOpenFile(t.id)}>
                  <span className="q-n num">{String(t.n).padStart(2, '0')}</span>
                  <MinistryGlyph id={t.ministry} />
                  <span className="q-main">
                    <span className="q-title">{t.title}</span>
                    <span className="q-sub">
                      {ministryById(t.ministry).short} · {iqd(t.value)}
                    </span>
                    <span className="q-meta">
                      <Flag size={10} strokeWidth={2.2} />
                      {indicatorById(t.flags[0]).name}
                      {t.flags.length > 1 && <em>+{t.flags.length - 1}</em>}
                    </span>
                  </span>
                  <span className="q-score">
                    <Score value={t.score} />
                    <SevChip sev={t.sev} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </Panel>

        {/* ── the gap the map shows through, with its controls ── */}
        <div className="ov-map" ref={gapRef}>
          <div className="map-top">
            <Seg
              label="Map layer"
              value={layer}
              onChange={setLayer}
              options={[
                { v: 'share', label: 'Share of value flagged' },
                { v: 'value', label: 'Contract value' },
              ]}
            />
          </div>
          <div className="map-legend">
            <span className="ml-ramp">
              {layer === 'share' ? fmtPct(Math.min(...shares), 0) : 'Low'}
              <i />
              {layer === 'share' ? fmtPct(Math.max(...shares), 0) : 'High'}
            </span>
            {SEV_COUNTS.filter((s) => s.n > 0).map((s) => (
              <span key={s.sev} className={`ml-sev ${s.sev}`}>
                <i />
                {SEV_LABEL[s.sev]} <b className="num">{s.n}</b>
              </span>
            ))}
            <span className="ml-line">
              <i />
              Funding line from Baghdad
            </span>
          </div>
          {tip.el}
        </div>

        {/* ── risk brief for the selected tender ── */}
        <section className="panel raised ov-brief" key={sel.id}>
          <div className="br-head">
            <div className="eyebrow">Risk brief · {String(sel.n).padStart(2, '0')}</div>
            <span className="mono muted">{sel.id}</span>
          </div>
          <h2 className="display">{sel.title}</h2>
          <div className="br-who">
            <MinistryGlyph id={sel.ministry} size={24} />
            {ministryById(sel.ministry).en.replace(', Municipalities and Public Works', '')} · {sel.place}
          </div>

          <div className="br-score">
            <ScoreRing score={sel.score} size={78} />
            <div className="br-figs">
              <div className="br-value">
                <span className="stat-val" style={{ fontSize: 24 }}>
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
                  Objection period closes in <b className="num">{left.d}d {left.clock}</b>
                </div>
              ) : (
                <div className="br-clock quiet">Last signal {ago(sel.mins)}</div>
              )}
            </div>
          </div>

          <div className="br-scroll">
          <div className="br-why">
            <div className="br-why-head">
              <span className="label">Why it is flagged</span>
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
            {sel.flags.length > 4 && <li className="more">and {sel.flags.length - 4} more in the tender file</li>}
          </ul>
          </div>

          <div className="br-actions">
            <button className="btn primary" onClick={() => onOpenFile(sel.id)}>
              Open tender file <ArrowUpRight size={14} />
            </button>
            <button className="btn" onClick={onAsk}>
              <Sparkles size={13} /> Ask
            </button>
          </div>
          <p className="lead-note">
            <Info size={13} />
            <span>
              <b>Leads, not findings.</b> An indicator opens a review; only an officer reaches a conclusion.
            </span>
          </p>
        </section>
      </div>

      {/* ── lower band ── */}
      <section className="panel ov-low">
        <div className="low-cell">
          <header>
            <span className="label">Indicator mix</span>
            <span className="muted small num">{fmtInt(TOTAL_FLAGS)} flags on {fmtInt(TOTALS.flagged)} tenders</span>
          </header>
          <BarList rows={topIndicators.map((i) => ({ key: i.id, label: i.name, value: i.count }))} fmt={fmtInt} />
        </div>
        <div className="low-cell">
          <header>
            <span className="label">From documents to cases</span>
            <span className="muted small">Last 30 days</span>
          </header>
          <div className="low-funnel">
            <Funnel steps={FUNNEL} />
          </div>
        </div>
        <div className="low-cell">
          <header>
            <span className="label">Flagged value by ministry</span>
            <span className="muted small">IQD bn</span>
          </header>
          <BarList rows={topMinistries.map((m) => ({ key: m.id, label: m.short, value: m.flaggedValue }))} fmt={fmtInt} color="var(--gold)" />
        </div>
        <div className="low-cell">
          <header>
            <span className="label">Latest signals</span>
            <button className="btn ghost sm" onClick={onOpenCases}>
              Case desk <ArrowRight size={12} />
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
