import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import maplibregl from 'maplibre-gl';
import { VERDICTS } from '../data/common';
import { FALLBACK_LABELS, HAMMAR_AOI, HOTSPOTS } from '../data/watch';
import { iconPath } from './icons';
import iraq from '../geo/iraq.json';
import mask from '../geo/mask.json';
import governorates from '../geo/governorates.json';
import neighbours from '../geo/neighbours.json';
import rivers from '../geo/rivers.json';
import lakes from '../geo/lakes.json';

// Same pattern as Nabd's MapCard: a live vector basemap (overridable through
// VITE_BASEMAP_STYLE) with a bundled Natural Earth fallback, so the map still
// draws real geography when tiles cannot be reached.
export const STYLE_URL = import.meta.env.VITE_BASEMAP_STYLE || 'https://tiles.openfreemap.org/styles/positron';
export const FALLBACK_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#cddae6' } }],
};
export const IRAQ_BOUNDS = [[38.7, 29.0], [48.8, 37.45]];
// Room left for the floating controls, so Iraq sits in the clear part of the map.
const fitPadding = (width) => (width < 720
  ? { top: 118, bottom: 268, left: 14, right: 14 }
  : { top: 64, bottom: 130, left: 40, right: 40 });
export const REGION_BOUNDS = [[29, 21.5], [59, 43]];

// Arabic labels need the RTL text plugin for shaping; it is bundled in /public.
if (maplibregl.getRTLTextPluginStatus() === 'unavailable') {
  maplibregl
    .setRTLTextPlugin(`${import.meta.env.BASE_URL}vendor/mapbox-gl-rtl-text.js`, false)
    .catch(() => {});
}

const fc = (features) => ({ type: 'FeatureCollection', features });
const HOT_FC = fc(HOTSPOTS.map((h, i) => ({ type: 'Feature', properties: { i }, geometry: { type: 'Point', coordinates: h.lngLat } })));
const [w, s, e, n] = HAMMAR_AOI;
const AOI_FC = fc([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] } }]);

/**
 * Remove a map. A map taken down while its basemap is still loading cancels those
 * requests; the listener keeps MapLibre from reporting the cancellation as an error.
 */
export function disposeMap(map) {
  try { map.style?.on('error', () => {}); } catch { /* no style yet */ }
  map.remove();
}

/** Add FUSION's own layers on top of whichever basemap is active. */
export function decorate(map, offline) {
  const before = offline ? undefined : map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  const src = (id, data) => { if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data }); };
  const add = (layer) => { if (!map.getLayer(layer.id)) map.addLayer(layer, before); };

  src('fx-iraq', iraq); src('fx-govs', governorates); src('fx-lakes', lakes);
  src('fx-rivers', rivers); src('fx-hot', HOT_FC); src('fx-aoi', AOI_FC);

  if (offline) {
    src('fx-neigh', neighbours);
    add({ id: 'fx-neigh', type: 'fill', source: 'fx-neigh', paint: { 'fill-color': '#e9e3d6' } });
    add({ id: 'fx-neigh-line', type: 'line', source: 'fx-neigh', paint: { 'line-color': '#cdc5b3', 'line-width': 0.8 } });
    add({ id: 'fx-iraq-fill', type: 'fill', source: 'fx-iraq', paint: { 'fill-color': '#fbf8f1' } });
  } else {
    // Warm the neutral basemap towards the pearl palette and quieten everything outside Iraq.
    try {
      map.setPaintProperty('background', 'background-color', '#f7f3eb');
      map.setPaintProperty('water', 'fill-color', '#c6d6e5');
    } catch { /* a custom basemap may not have these layers */ }
    src('fx-mask', mask);
    add({ id: 'fx-mask', type: 'fill', source: 'fx-mask', paint: { 'fill-color': '#e6dece', 'fill-opacity': 0.46 } });
  }

  add({ id: 'fx-water-fill', type: 'fill', source: 'fx-lakes',
    paint: { 'fill-color': offline ? '#b9cfe4' : '#6f9bcb', 'fill-opacity': offline ? 1 : 0.34 } });
  add({ id: 'fx-water-line', type: 'line', source: 'fx-rivers', layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#5a8fc4', 'line-opacity': 0.85, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.7, 8, 2.2] } });
  add({ id: 'fx-govs', type: 'line', source: 'fx-govs',
    paint: { 'line-color': '#7f8a9c', 'line-width': 0.7, 'line-opacity': 0.75, 'line-dasharray': [2, 2] } });
  add({ id: 'fx-iraq-glow', type: 'line', source: 'fx-iraq',
    paint: { 'line-color': '#1f4b8f', 'line-width': 8, 'line-blur': 7, 'line-opacity': 0.22 } });
  add({ id: 'fx-iraq-line', type: 'line', source: 'fx-iraq',
    paint: { 'line-color': '#1f4b8f', 'line-width': 1.4, 'line-opacity': 0.8 } });
  add({ id: 'fx-aoi-fill', type: 'fill', source: 'fx-aoi', layout: { visibility: 'none' },
    paint: { 'fill-color': '#b8852e', 'fill-opacity': 0.07 } });
  add({ id: 'fx-aoi-line', type: 'line', source: 'fx-aoi', layout: { visibility: 'none' },
    paint: { 'line-color': '#7a5618', 'line-width': 1.3, 'line-dasharray': [3, 2] } });
  add({ id: 'fx-hot-glow', type: 'circle', source: 'fx-hot',
    paint: { 'circle-color': '#d9480f', 'circle-opacity': 0.2, 'circle-blur': 0.6,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 7, 8, 18] } });
  add({ id: 'fx-hot-core', type: 'circle', source: 'fx-hot',
    paint: { 'circle-color': '#d9480f', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.2,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 2.8, 8, 5] } });
}

const isBaseLabel = (l) => l.type === 'symbol' && !l.id.startsWith('fx-');
const QUIET_LABELS = new Set(['label_state', 'label_other']);

export function applyLanguage(map, lang) {
  const expr = lang === 'ar'
    ? ['coalesce', ['get', 'name:ar'], ['get', 'name:nonlatin'], ['get', 'name']]
    : ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
  for (const l of map.getStyle().layers) {
    if (isBaseLabel(l) && l.layout?.['text-field'] && !/shield/.test(l.id)) {
      map.setLayoutProperty(l.id, 'text-field', expr);
    }
  }
}

export function applyLayers(map, layers, aoiOn) {
  const vis = (on) => (on ? 'visible' : 'none');
  const set = (id, on) => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis(on)); };
  set('fx-hot-glow', layers.firms); set('fx-hot-core', layers.firms);
  set('fx-water-fill', layers.water); set('fx-water-line', layers.water);
  set('fx-govs', layers.govs);
  set('fx-aoi-fill', aoiOn); set('fx-aoi-line', aoiOn);
  // Province and minor-place labels are dropped: at national scale they only add noise.
  for (const l of map.getStyle().layers) {
    if (isBaseLabel(l)) map.setLayoutProperty(l.id, 'visibility', vis(layers.names && !QUIET_LABELS.has(l.id)));
  }
}

/**
 * The Global Watch map.
 * items: [{ id, lngLat, verdictNow, isNew, title }] already filtered by the page.
 * popup: React node rendered inside the map popover for the selected item.
 */
const WatchMap = forwardRef(function WatchMap(
  { items, selectedId, onSelect, layers, lang, popup, hotspotTip, label, onOffline },
  ref,
) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const labelMarkersRef = useRef([]);
  const popupRef = useRef(null);
  const tipRef = useRef(null);
  const easedRef = useRef(null);
  const popupNode = useMemo(() => document.createElement('div'), []);
  const [ready, setReady] = useState(0); // bumps every time a style finishes loading
  const [offline, setOffline] = useState(false);
  const latest = useRef({});
  latest.current = { onSelect, lang, hotspotTip, onOffline };

  const fit = (animate = true) => {
    const map = mapRef.current;
    if (!map) return;
    map.fitBounds(IRAQ_BOUNDS, {
      padding: fitPadding(map.getContainer().clientWidth),
      duration: animate ? 900 : 0,
    });
  };

  useImperativeHandle(ref, () => ({
    zoomIn: () => mapRef.current?.zoomIn(),
    zoomOut: () => mapRef.current?.zoomOut(),
    recenter: () => fit(true),
  }));

  // Create the map once.
  useEffect(() => {
    const map = new maplibregl.Map({
      container: elRef.current,
      style: STYLE_URL,
      bounds: IRAQ_BOUNDS,
      fitBoundsOptions: { padding: fitPadding(elRef.current.clientWidth) },
      maxBounds: REGION_BOUNDS,
      minZoom: 3.6, maxZoom: 12,
      dragRotate: false, pitchWithRotate: false, touchPitch: false,
      attributionControl: false,
    });
    map.touchZoomRotate.disableRotation();
    mapRef.current = map;

    let settled = false;
    let isOffline = false;
    const goOffline = () => {
      if (settled) return;
      settled = true; isOffline = true;
      setOffline(true);
      latest.current.onOffline?.(true);
      map.setStyle(FALLBACK_STYLE);
    };
    const timer = setTimeout(goOffline, 12000);
    map.on('error', () => { if (!settled) goOffline(); });
    map.on('style.load', () => {
      decorate(map, isOffline);
      setReady((r) => r + 1);
    });
    map.once('load', () => { settled = true; clearTimeout(timer); fit(false); });
    // Hotspot tip: on hover, and pinned on click or tap
    const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10, className: 'fx-popup' });
    tipRef.current = tip;
    let pinned = false;
    const showTip = (i) => {
      const h = HOTSPOTS[i];
      const { lang: lg, hotspotTip: txt } = latest.current;
      const node = document.createElement('div');
      node.dir = lg === 'ar' ? 'rtl' : 'ltr';
      node.style.cssText = 'padding:8px 11px;font-size:12px;line-height:1.5;max-width:230px';
      const b = document.createElement('b'); b.textContent = h.name[lg]; b.style.color = '#0a1628';
      const p = document.createElement('div'); p.textContent = txt; p.style.color = '#475569';
      node.append(b, p);
      tip.setLngLat(h.lngLat).setDOMContent(node).addTo(map);
    };
    map.on('click', (ev) => {
      const hit = map.getLayer('fx-hot-core') ? map.queryRenderedFeatures(ev.point, { layers: ['fx-hot-core'] }) : [];
      if (hit.length) { pinned = true; showTip(hit[0].properties.i); return; }
      pinned = false; tip.remove();
      latest.current.onSelect(null);
    });
    map.on('mouseenter', 'fx-hot-core', (ev) => {
      map.getCanvas().style.cursor = 'pointer';
      const f = ev.features?.[0];
      if (f) { pinned = false; showTip(f.properties.i); }
    });
    map.on('mouseleave', 'fx-hot-core', () => { map.getCanvas().style.cursor = ''; if (!pinned) tip.remove(); });

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(elRef.current);

    return () => {
      clearTimeout(timer);
      ro.disconnect();
      markersRef.current.forEach((m) => m.remove());
      labelMarkersRef.current.forEach((m) => m.remove());
      markersRef.current = []; labelMarkersRef.current = [];
      popupRef.current?.remove(); popupRef.current = null;
      tip.remove();
      disposeMap(map);
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Language + layer toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!offline) applyLanguage(map, lang);
    applyLayers(map, layers, selectedId === 'marsh');
  }, [ready, lang, layers, selectedId, offline]);

  // Offline fallback draws its own place labels (the live basemap brings its own).
  useEffect(() => {
    const map = mapRef.current;
    labelMarkersRef.current.forEach((m) => m.remove());
    labelMarkersRef.current = [];
    if (!map || !ready || !offline || !layers.names) return;
    labelMarkersRef.current = FALLBACK_LABELS.map((c) => {
      const el = document.createElement('div');
      el.className = `city-label ${c.country ? 'country' : ''}`;
      el.textContent = c.name[lang];
      return new maplibregl.Marker({ element: el, anchor: c.country ? 'center' : 'left', offset: c.country ? [0, 0] : [-3, 0] })
        .setLngLat(c.lngLat).addTo(map);
    });
  }, [ready, offline, lang, layers.names]);

  // Development markers
  useEffect(() => {
    const map = mapRef.current;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    if (!map || !ready) return;
    markersRef.current = items.map((it) => {
      const v = VERDICTS[it.verdictNow];
      const wrap = document.createElement('div');
      wrap.style.zIndex = it.id === selectedId ? '4' : it.isNew ? '3' : '2';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `dev-marker v-${v.tone} ${it.isNew ? 'is-new' : ''} ${it.id === selectedId ? 'selected' : ''}`;
      const text = `${it.title} — ${v.label[lang]}`;
      btn.setAttribute('aria-label', text);
      btn.title = text;
      btn.innerHTML = `<span class="dev-marker-dot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPath(v.icon)}"/></svg></span>`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        latest.current.onSelect(it.id === selectedId ? null : it.id);
      });
      wrap.appendChild(btn);
      return new maplibregl.Marker({ element: wrap, anchor: 'center' }).setLngLat(it.lngLat).addTo(map);
    });
  }, [items, selectedId, lang, ready]);

  // Popover for the selected development
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const it = items.find((d) => d.id === selectedId);
    if (!it) { popupRef.current?.remove(); easedRef.current = null; return; }
    if (!popupRef.current) {
      popupRef.current = new maplibregl.Popup({
        closeButton: false, closeOnClick: false, offset: 20, maxWidth: '340px', className: 'fx-popup', focusAfterOpen: false,
      }).setDOMContent(popupNode);
    }
    popupRef.current.setLngLat(it.lngLat).addTo(map);
    if (easedRef.current === selectedId) return; // only travel when the selection itself changes
    easedRef.current = selectedId;
    const narrow = map.getContainer().clientWidth < 720;
    map.easeTo({ center: it.lngLat, zoom: Math.max(map.getZoom(), 6.2), offset: [0, narrow ? 120 : 70], duration: 900 });
  }, [selectedId, items, ready, popupNode]);

  return (
    <>
      <div ref={elRef} className="map-canvas" dir="ltr" role="application" aria-label={label} />
      {createPortal(popup, popupNode)}
    </>
  );
});

export default WatchMap;
