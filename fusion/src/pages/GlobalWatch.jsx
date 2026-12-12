import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { DISCIPLINES, UI, VERDICTS } from '../data/common';
import { DAYS, DEVELOPMENTS, TODAY, WATCH_TEXT as TX } from '../data/watch';
import { CASES } from '../data/studio';
import { AX } from '../data/assistant';
import WatchMap from '../components/WatchMap';
import { DirArrow, DisciplineSlots, Panel, VerdictChip } from '../components/ui';
import { Icon, Spark } from '../components/icons';

const LEGEND = ['pending', 'supported', 'inconclusive', 'contradicted'];
const MAX_VOL = Math.max(...DAYS.map((d) => d.vol));

export default function GlobalWatch() {
  const { t, lang, dir, cases, investigate, openBrief, askAssistant, watchFocus, setWatchFocus } = useApp();
  const mapRef = useRef(null);
  // Arriving from a "show on the map" link selects that development.
  const [selectedId, setSelectedId] = useState(watchFocus);
  const [filter, setFilter] = useState({ osint: true, geoint: true, data: true });
  // Narrow the watchlist to one verification status, or to what is new: null | tone | 'new'
  const [only, setOnly] = useState(null);
  const [layers, setLayers] = useState({ firms: true, water: true, govs: true, names: true });
  const [layersOpen, setLayersOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 720);
  const [day, setDay] = useState(TODAY);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!watchFocus) return;
    setDay(TODAY); setOnly(null); setFilter({ osint: true, geoint: true, data: true });
    setSelectedId(watchFocus);
    setWatchFocus(null);
  }, [watchFocus, setWatchFocus]);

  // What the watchlist looked like on the chosen day, with the status it had then.
  // Today, a case confirmed in the Studio shows its confirmed verdict.
  const onWatch = useMemo(
    () =>
      DEVELOPMENTS.filter((d) => d.seen <= day).map((d) => {
        let verdictNow = d.settled != null && day >= d.settled ? d.verdict : 'pending';
        if (d.caseId && day === TODAY && cases[d.caseId].status === 'confirmed') verdictNow = CASES[d.caseId].verdict;
        return { ...d, verdictNow, isNew: d.seen === day };
      }),
    [day, cases],
  );

  const visible = useMemo(
    () =>
      onWatch
        .filter((d) => d.e.some((on, i) => on && filter[DISCIPLINES[i].id]))
        .filter((d) => !only || (only === 'new' ? d.isNew : VERDICTS[d.verdictNow].tone === only)),
    [onWatch, filter, only],
  );
  const filtered = only !== null || !Object.values(filter).every(Boolean);
  const clearFilters = () => { setOnly(null); setFilter({ osint: true, geoint: true, data: true }); };
  const toggleOnly = (k) => { setOnly((o) => (o === k ? null : k)); setSelectedId(null); };
  const mapItems = useMemo(() => visible.map((d) => ({ ...d, title: t(d.title) })), [visible, t]);
  const selected = visible.find((d) => d.id === selectedId) || null;

  const counts = LEGEND.map((k) => ({
    k,
    n: onWatch.filter((d) => VERDICTS[d.verdictNow].tone === VERDICTS[k].tone).length,
  }));
  const stats = [
    { v: onWatch.length, l: TX.statDevs, on: false, go: clearFilters, tip: TX.showAll },
    { v: onWatch.filter((d) => d.isNew).length, l: day === TODAY ? TX.statNew : TX.statNewPast, on: only === 'new', go: () => toggleOnly('new'), tip: TX.newOnly },
    { v: onWatch.filter((d) => d.verdictNow === 'pending').length, l: TX.statPending, on: only === 'pending', go: () => toggleOnly('pending'), tip: TX.statPending },
  ];
  const dayLabel = `${t(DAYS[day].short)} ${t(TX.december)}${day === TODAY ? ` · ${t(TX.upTo)}` : ''}`;
  const meta = (d) => `${t(d.place)} · ${t(d.time)} · ${d.sources} ${t(TX.sourcesN)}`;

  const popup = selected && (
    <div dir={dir} lang={lang} className="p-3.5 w-[310px] max-w-[78vw]">
      <div className="flex items-start justify-between gap-2">
        <span className="wl-meta num">{meta(selected)}</span>
        <button type="button" className="icon-btn -mt-1.5 -me-1.5" onClick={() => setSelectedId(null)} aria-label={t(UI.close)}>
          <Icon name="close" size={14} />
        </button>
      </div>
      <h3 className="text-15 font-extrabold text-ink leading-snug mt-0.5">{t(selected.title)}</h3>
      <div className="flex items-center gap-2 mt-2 flex-wrap">
        <VerdictChip v={selected.verdictNow} />
        {selected.isNew && <span className="tag tag-new">{t(UI.newTag)}</span>}
      </div>
      <p className="text-13 text-ink-md leading-relaxed mt-2">{t(selected.summary)}</p>
      <div className="flex items-center gap-2 mt-2.5 text-12 font-semibold text-ink-dim flex-wrap">
        <span>{t(TX.evidence)}:</span>
        {DISCIPLINES.filter((_, i) => selected.e[i]).map((d) => (
          <span key={d.id} className="inline-flex items-center gap-1 text-ink">
            <Icon name={d.icon} size={13} /> {t(d.label)}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-1.5">
        {selected.caseId && !cases[selected.caseId].inBrief ? (
          <button type="button" className="btn btn-primary w-full" onClick={() => investigate(selected.caseId)}>
            {t(cases[selected.caseId].status === 'open' ? TX.investigate : TX.continueStudio)} <DirArrow />
          </button>
        ) : (
          <button type="button" className="btn btn-secondary w-full" onClick={() => openBrief(selected.brief)}>
            {t(selected.brief === 'fri' ? TX.inFriBrief : TX.inBrief)} · {t(TX.openBrief)} <DirArrow />
          </button>
        )}
        <button type="button" className="btn btn-ghost w-full" onClick={() => askAssistant(t(AX.askAbout(t(selected.title))), `dev:${selected.id}`)}>
          <span style={{ color: 'var(--brand)' }}><Spark size={13} /></span> {t(TX.askAbout)}
        </button>
      </div>
    </div>
  );

  return (
    <div className="watch-grid animate-fade-up">
      {/* ── Map, with its floating controls ── */}
      <div className="map-frame">
        <WatchMap
          ref={mapRef}
          items={mapItems}
          selectedId={selected ? selected.id : null}
          onSelect={setSelectedId}
          layers={layers}
          lang={lang}
          popup={popup}
          hotspotTip={t(TX.hotspotTip)}
          label={t(TX.mapLabel)}
          onOffline={setOffline}
        />

        {/* Evidence filter */}
        <div className="map-float absolute z-[3] top-3 start-3 px-3 py-2 flex items-center gap-2 flex-wrap max-w-[calc(100%-1.5rem)]" role="group" aria-label={t(TX.evidenceFilter)}>
          <span className="float-label upper">{t(TX.evidence)}</span>
          {DISCIPLINES.map((d) => (
            <button
              key={d.id} type="button" aria-pressed={filter[d.id]}
              className={`dchip ${filter[d.id] ? 'on' : 'off'}`}
              onClick={() => setFilter((f) => ({ ...f, [d.id]: !f[d.id] }))}
            >
              <Icon name={d.icon} />
              {t(d.label)}
              <span className="dcode">{d.code}</span>
            </button>
          ))}
        </div>

        {/* Layers + zoom */}
        <div className="absolute z-[3] top-[4.2rem] end-3 flex flex-col items-end gap-2 xl:top-3">
          <div className="map-float px-3 py-2 min-w-[11.5rem]">
            <button
              type="button" className="flex items-center justify-between gap-3 w-full border-0 bg-transparent"
              onClick={() => setLayersOpen((o) => !o)} aria-expanded={layersOpen}
            >
              <span className="float-label upper flex items-center gap-1.5"><Icon name="layers" size={14} /> {t(TX.layers)}</span>
              <Icon name="arrow" size={12} style={{ transform: `rotate(${layersOpen ? 90 : dir === 'rtl' ? 180 : 0}deg)`, transition: 'transform .2s', color: 'var(--text-dim)' }} />
            </button>
            {layersOpen && (
              <div className="mt-1.5">
                {[
                  { id: 'firms', label: TX.layerFirms, swatch: 'var(--hotspot)' },
                  { id: 'water', label: TX.layerWater, swatch: '#5a8fc4' },
                  { id: 'govs', label: TX.layerGovs },
                  { id: 'names', label: TX.layerNames },
                ].map((l) => (
                  <label key={l.id} className="layer-row">
                    <input type="checkbox" checked={layers[l.id]} onChange={() => setLayers((s) => ({ ...s, [l.id]: !s[l.id] }))} />
                    <span className="layer-box"><Icon name="check" size={11} stroke={3.2} /></span>
                    <span className="flex-1">{t(l.label)}</span>
                    {l.swatch && <span className="layer-swatch" style={{ background: l.swatch }} />}
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="map-float flex flex-col overflow-hidden" dir="ltr">
            <button type="button" className="icon-btn !rounded-none" onClick={() => mapRef.current?.zoomIn()} aria-label="+"><Icon name="plus" size={15} /></button>
            <button type="button" className="icon-btn !rounded-none border-t border-black/5" onClick={() => mapRef.current?.zoomOut()} aria-label="−"><Icon name="minus" size={15} /></button>
            <button type="button" className="icon-btn !rounded-none border-t border-black/5" onClick={() => mapRef.current?.recenter()} aria-label={t(TX.recenter)} title={t(TX.recenter)}><Icon name="target" size={15} /></button>
          </div>
        </div>

        {/* Verification legend + timeline scrubber */}
        <div className="map-float absolute z-[3] bottom-3 inset-x-3 px-3.5 pt-2.5 pb-1.5">
          <div className="flex items-end gap-x-5 gap-y-2 flex-wrap">
            <div className="shrink-0 max-w-full pb-1.5">
              <div className="float-label upper mb-1.5">{t(TX.verification)}</div>
              <div className="flex items-center gap-1.5 flex-wrap max-w-[21rem]">
                {counts.map(({ k, n }) => (
                  <span key={k} className="inline-flex items-center gap-1">
                    <VerdictChip v={k} pressed={only === k} onClick={() => toggleOnly(k)} title={`${t(TX.filterBy)}: ${t(VERDICTS[k].label)}`} />
                    <span className="text-12 font-extrabold text-ink num me-1">{n}</span>
                  </span>
                ))}
              </div>
            </div>
            <div className="flex-1 min-w-[280px]">
              <div className="flex items-center justify-between gap-2 mb-0.5 flex-wrap">
                <span className="float-label upper">{t(TX.timeline)}</span>
                <span className="text-12 font-bold text-ink num">{dayLabel}</span>
              </div>
              <div className="tl-days" dir="ltr" role="group" aria-label={t(TX.pickDay)}>
                {DAYS.map((d, i) => (
                  <button
                    key={i} type="button" className={`tl-day num ${day === i ? 'on' : ''}`} aria-pressed={day === i}
                    onClick={() => { setDay(i); setSelectedId(null); }}
                    title={`${t(d.short)}: ${d.vol} ${t(TX.reports)}${d.partial ? ` · ${t(TX.upTo)}` : ''}`}
                  >
                    <span className="tl-track"><span className="tl-bar" style={{ height: `${Math.round((d.vol / MAX_VOL) * 26) + 3}px` }} /></span>
                    <span dir={dir}>{t(d.short)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="text-10 text-ink-faint mt-0.5 flex justify-between gap-3 flex-wrap" dir="ltr">
            <span>
              {offline ? 'Natural Earth' : '© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors · Natural Earth'}
            </span>
            {offline && <span dir={dir}>{t(TX.offline)}</span>}
          </div>
        </div>
      </div>

      {/* ── Side column ── */}
      <div className="col">
        <Panel
          title={t(TX.periodSummary)}
          right={
            day === TODAY
              ? <span className="status-pill num">{t(TX.last24)}</span>
              : (
                <button type="button" className="status-pill pill-btn num" onClick={() => { setDay(TODAY); setSelectedId(null); }}>
                  <Icon name="undo" size={12} /> {t(TX.backToday)}
                </button>
              )
          }
          className="shrink-0"
        >
          <p className="text-13 leading-relaxed text-ink-md">{t(day === TODAY ? TX.summaryToday : TX.summaryPast)}</p>
          <div className="stat-trio mt-3 pt-3 border-t border-black/[0.07]">
            {stats.map((s, i) => (
              <button key={i} type="button" className={`stat-btn ${s.on ? 'on' : ''}`} aria-pressed={s.on} onClick={s.go} title={t(s.tip)}>
                <span className="stat-val num">{s.v}</span>
                <span className="stat-lbl">{t(s.l)}</span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel
          title={t(TX.watchlist)} sub={t(TX.watchlistSub)}
          right={<span className="status-pill num">{visible.length}</span>}
          className="flex-1" scroll
        >
          <div className="flex flex-col gap-1.5">
            {visible.length === 0 && (
              <p className="ev-empty">
                {t(filtered ? TX.none : TX.noneThatDay)}
                {filtered && (
                  <button type="button" className="link-btn ms-1.5" onClick={clearFilters}>{t(TX.clearFilters)}</button>
                )}
              </p>
            )}
            {visible.map((d) => (
              <button
                key={d.id} type="button" className={`wl-row ${selectedId === d.id ? 'on' : ''}`}
                aria-pressed={selectedId === d.id}
                onClick={() => setSelectedId(selectedId === d.id ? null : d.id)}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 flex-wrap">
                    <VerdictChip v={d.verdictNow} />
                    {d.isNew && <span className="tag tag-new">{t(UI.newTag)}</span>}
                  </span>
                  <DisciplineSlots e={d.e} />
                </span>
                <span className="wl-title block mt-1">{t(d.title)}</span>
                <span className="wl-meta block num">{meta(d)}</span>
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
