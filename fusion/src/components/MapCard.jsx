import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { useApp } from '../context/AppContext';
import { VERDICTS } from '../data/common';
import { AX } from '../data/assistant';
import { iconPath } from './icons';
import { VerdictChip } from './ui';
import { STYLE_URL, FALLBACK_STYLE, IRAQ_BOUNDS, REGION_BOUNDS, decorate, applyLanguage, applyLayers, disposeMap } from './WatchMap';

const LAYERS = { firms: false, water: true, govs: true, names: true };

/*
 * MapCard: the assistant's map of Iraq (its render_map tool). The same basemap and
 * markers as Global Watch, sized for a chat answer: markers carry the verification
 * status by colour and icon, and selecting one opens it on the watch map.
 * The map only exists while the card is near the viewport, so a long conversation
 * never holds more than a couple of WebGL contexts.
 */
export default function MapCard({ spec }) {
  const { lang, t, showOnMap } = useApp();
  const boxRef = useRef(null);
  const elRef = useRef(null);
  const [near, setNear] = useState(false);
  const latest = useRef({});
  latest.current = { lang, showOnMap, hint: t(AX.mapOpen) };
  const points = Array.isArray(spec.points) ? spec.points.filter((p) => Array.isArray(p.lngLat)) : [];

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '300px' });
    io.observe(boxRef.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!near || !elRef.current) return undefined;
    const one = points.length === 1 ? points[0] : null;
    // Iraq, widened to take in any marker that sits outside it (the offshore terminals).
    const frame = points.reduce((b, p) => [
      [Math.min(b[0][0], p.lngLat[0]), Math.min(b[0][1], p.lngLat[1])],
      [Math.max(b[1][0], p.lngLat[0]), Math.max(b[1][1], p.lngLat[1])],
    ], IRAQ_BOUNDS);
    const map = new maplibregl.Map({
      container: elRef.current, style: STYLE_URL,
      ...(one ? { center: one.lngLat, zoom: 6.1 } : { bounds: frame, fitBoundsOptions: { padding: { top: 38, bottom: 38, left: 34, right: 34 } } }),
      maxBounds: REGION_BOUNDS, minZoom: 3.4, maxZoom: 11,
      dragRotate: false, pitchWithRotate: false, touchPitch: false, scrollZoom: false, attributionControl: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');

    let settled = false;
    let offline = false;
    const goOffline = () => { if (settled) return; settled = true; offline = true; map.setStyle(FALLBACK_STYLE); };
    const timer = setTimeout(goOffline, 12000);
    map.on('error', () => { if (!settled) goOffline(); });
    const markers = [];
    const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 18, className: 'fx-popup', maxWidth: '260px' });
    map.on('style.load', () => {
      decorate(map, offline);
      if (!offline) applyLanguage(map, latest.current.lang);
      applyLayers(map, LAYERS, false);
      markers.splice(0).forEach((m) => m.remove());
      for (const p of points) {
        const v = VERDICTS[p.verdict] || VERDICTS.pending;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `dev-marker v-${v.tone}`;
        btn.setAttribute('aria-label', `${p.title} — ${p.label}. ${latest.current.hint}`);
        btn.innerHTML = `<span class="dev-marker-dot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPath(v.icon)}"/></svg></span>`;
        const show = () => {
          const node = document.createElement('div');
          node.dir = latest.current.lang === 'ar' ? 'rtl' : 'ltr';
          node.style.cssText = 'padding:8px 11px;font-size:12px;line-height:1.5';
          const b = document.createElement('b'); b.textContent = p.title; b.style.cssText = 'color:#0a1628;display:block';
          const s = document.createElement('div'); s.textContent = `${p.place} · ${p.label}`; s.style.color = '#475569';
          const h = document.createElement('div'); h.textContent = latest.current.hint; h.style.cssText = 'color:#1f4b8f;font-weight:700;margin-top:2px';
          node.append(b, s, h);
          tip.setLngLat(p.lngLat).setDOMContent(node).addTo(map);
        };
        btn.addEventListener('mouseenter', show);
        btn.addEventListener('focus', show);
        btn.addEventListener('mouseleave', () => tip.remove());
        btn.addEventListener('blur', () => tip.remove());
        btn.addEventListener('click', (ev) => { ev.stopPropagation(); latest.current.showOnMap(p.id); });
        // MapLibre positions the wrapper; the button inside keeps its own layout.
        const wrap = document.createElement('div');
        wrap.appendChild(btn);
        markers.push(new maplibregl.Marker({ element: wrap, anchor: 'center' }).setLngLat(p.lngLat).addTo(map));
      }
    });
    map.once('load', () => { settled = true; clearTimeout(timer); });
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(elRef.current);
    return () => {
      clearTimeout(timer);
      ro.disconnect();
      markers.forEach((m) => m.remove());
      tip.remove();
      disposeMap(map);
    };
    // The map is rebuilt when the card comes back into view or the language changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, lang, spec]);

  const verdicts = [...new Set(points.map((p) => p.verdict))].filter((v) => VERDICTS[v]);
  return (
    <div className="chart-card animate-fade-up" ref={boxRef}>
      <div className="chart-title">{spec.title}</div>
      {spec.subtitle && <div className="chart-sub">{spec.subtitle}</div>}
      <div className="chart-frame" style={{ padding: 4 }}>
        <div ref={elRef} className="chat-map" dir="ltr" role="application" aria-label={spec.title} />
      </div>
      {verdicts.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-1.5 px-1">
          {verdicts.map((v) => <VerdictChip key={v} v={v} />)}
        </div>
      )}
    </div>
  );
}
