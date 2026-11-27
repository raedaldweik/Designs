/**
 * Crisis globe on Google Maps Platform 3D Maps (photorealistic Earth). Same contract as the offline
 * GlobeView: hotspots, citizen clusters, missions, routes from Doha and a cinematic fly-in to a crisis.
 *
 * API usage follows the Maps JavaScript "maps3d" reference (Map3DElement, Marker3D[Interactive]Element,
 * Polyline3DElement, Polygon3DElement, PinElement). Properties that were renamed between releases
 * (path / coordinates, defaultUIHidden / defaultUIDisabled) are feature-detected.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from 'react';
import { geoCircle, geoInterpolate, geoDistance } from 'd3-geo';
import { CRISES, DOHA, SEV_META, type Crisis } from '../data/crises';
import { CITIZEN_CITIES } from '../data/citizens';
import { MISSIONS } from '../data/missions';
import { loadMaps3d, onAuthFailure, type Maps3d } from '../lib/gmaps';
import { fmtInt } from '../lib/format';
import type { Layers } from './GlobeView';

const HOME = { center: { lat: 20, lng: 44, altitude: 0 }, range: 17_500_000, tilt: 0, heading: 0 };
const EARTH_KM = 6371;

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Assign properties one by one so an option unknown to the loaded release cannot break the rest. */
function assign(el: any, props: Record<string, unknown>) {
  for (const [k, v] of Object.entries(props)) {
    try { el[k] = v; } catch { /* property not supported in this release */ }
  }
  return el;
}
function setPoints(el: any, pts: { lat: number; lng: number; altitude?: number }[], legacy: string) {
  try {
    if ('path' in el) el.path = pts;
    else el[legacy] = pts;
  } catch { /* ignore */ }
}

const ring = (lat: number, lng: number, km: number) =>
  geoCircle().center([lng, lat]).radius((km / EARTH_KM) * (180 / Math.PI)).precision(6)().coordinates[0].map(([x, y]) => ({ lat: y, lng: x }));

/** Great-circle arc lifted off the surface, sampled as lat/lng/altitude points. */
function arc(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const interp = geoInterpolate([a.lng, a.lat], [b.lng, b.lat]);
  const km = geoDistance([a.lng, a.lat], [b.lng, b.lat]) * EARTH_KM;
  const peak = Math.min(900_000, km * 1000 * 0.16);
  const n = 72;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const [lng, lat] = interp(t);
    return { lat, lng, altitude: Math.sin(Math.PI * t) * peak + 2000 };
  });
}

export function GoogleGlobe({
  apiKey, selectedId, onSelect, layers, onFail,
}: {
  apiKey: string; selectedId: string | null; onSelect: (id: string | null) => void; layers: Layers; onFail: (reason: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const libRef = useRef<Maps3d | null>(null);
  const [ready, setReady] = useState(false);
  const [steady, setSteady] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;
  const userActive = useRef(0);
  const prevSel = useRef<Crisis | null>(null);

  /* create the map once */
  useEffect(() => {
    let dead = false;
    const fail = (why: string) => { if (!dead) onFailRef.current(why); };
    // watchdog: the map must report its first steady frame, otherwise hand over to the offline globe
    let gotSteady = false;
    const timer = window.setTimeout(() => { if (!gotSteady) fail('Google Maps did not finish loading'); }, 20000);
    const off = onAuthFailure(() => fail('Google Maps rejected the key (check API enablement, billing and referrer restrictions)'));
    loadMaps3d(apiKey)
      .then((L) => {
        if (dead || !host.current) return;
        const m = new L.Map3DElement();
        assign(m, { mode: 'HYBRID', center: HOME.center, range: HOME.range, tilt: HOME.tilt, heading: HOME.heading });
        if ('defaultUIHidden' in m) m.defaultUIHidden = true;
        else assign(m, { defaultUIDisabled: true });
        m.style.display = 'block';
        m.style.width = '100%';
        m.style.height = '100%';
        m.addEventListener('gmp-error', () => fail('Google Maps could not start'));
        m.addEventListener('gmp-steadychange', (e: any) => { if (e.isSteady) { gotSteady = true; setSteady(true); } });
        m.addEventListener('gmp-click', (e: any) => e.preventDefault?.()); // no place pop-ups over the dashboard
        host.current.append(m);
        libRef.current = L;
        mapRef.current = m;
        setReady(true);
      })
      .catch(() => fail('Google Maps could not be reached'));
    return () => {
      dead = true;
      window.clearTimeout(timer);
      off();
      try { mapRef.current?.remove(); } catch { /* already detached */ }
      mapRef.current = null;
    };
  }, [apiKey]);

  /* overlays: rebuilt whenever layers or the selection change */
  useEffect(() => {
    const L = libRef.current;
    const m = mapRef.current;
    if (!ready || !L || !m) return;
    const added: any[] = [];
    const add = (el: any) => { m.append(el); added.push(el); return el; };
    const sel = CRISES.find((c) => c.id === selectedId) ?? null;

    const polygon = (pts: { lat: number; lng: number }[], fill: string, stroke: string, width: number, z = 1) => {
      const p = new L.Polygon3DElement();
      assign(p, { altitudeMode: 'CLAMP_TO_GROUND', fillColor: fill, strokeColor: stroke, strokeWidth: width, drawsOccludedSegments: false, zIndex: z });
      setPoints(p, pts, 'outerCoordinates');
      return add(p);
    };
    const pin = (opts: Record<string, unknown>) => new L.PinElement(opts);

    try {
      /* crisis hot zones + clickable pins */
      if (layers.crises) {
        for (const c of CRISES) {
          const col = SEV_META[c.severity].color;
          const outer = c.footprintKm[c.footprintKm.length - 1];
          if (sel?.id === c.id) {
            const strokes = ['#ff7896', '#ffaa6e', '#ffd68c'];
            [...c.footprintKm].reverse().forEach((km, i, arr) => {
              const k = arr.length - 1 - i;
              polygon(ring(c.lat, c.lng, km), hexA(col, [0.2, 0.1, 0.05][k] ?? 0.05), strokes[k] ?? '#ffd68c', 2.5, 3 + k);
            });
          } else if (!sel) {
            polygon(ring(c.lat, c.lng, outer * 2.4), hexA(col, 0.1), hexA(col, 0.45), 1, 1);
            polygon(ring(c.lat, c.lng, outer), hexA(col, 0.3), hexA(col, 0.95), 1.5, 2);
          }
          const mk = new L.Marker3DInteractiveElement();
          assign(mk, {
            position: { lat: c.lat, lng: c.lng, altitude: 0 }, altitudeMode: 'CLAMP_TO_GROUND', label: c.country,
            title: `${c.country} — ${c.title}`, sizePreserved: true, zIndex: 100 + c.score,
          });
          mk.append(pin({ background: col, borderColor: '#ffffff', glyphColor: '#ffffff', scale: sel?.id === c.id ? 1.6 : 0.95 + SEV_META[c.severity].rank * 0.14 }));
          mk.addEventListener('gmp-click', () => onSelectRef.current(c.id));
          add(mk);
        }
      }

      /* Doha hub */
      const hub = new L.Marker3DElement();
      assign(hub, { position: { lat: DOHA.lat, lng: DOHA.lng, altitude: 0 }, altitudeMode: 'CLAMP_TO_GROUND', label: 'Doha', sizePreserved: true, zIndex: 400 });
      hub.append(pin({ background: '#ffffff', borderColor: '#8a1538', glyphColor: '#8a1538', scale: 1.05 }));
      add(hub);

      /* registered citizens: discs from orbit, labelled pins once inside a crisis */
      if (layers.citizens) {
        if (sel) {
          for (const c of CITIZEN_CITIES.filter((x) => x.crisisId === sel.id)) {
            const mk = new L.Marker3DElement();
            assign(mk, { position: { lat: c.lat, lng: c.lng, altitude: 0 }, altitudeMode: 'CLAMP_TO_GROUND', label: `${c.city} · ${fmtInt(c.count)} citizens`, sizePreserved: true, zIndex: 50 });
            mk.append(pin({ background: '#338ced', borderColor: '#ffffff', glyphColor: '#ffffff', scale: 0.8 }));
            add(mk);
          }
        } else {
          for (const c of CITIZEN_CITIES) {
            const km = 42 + Math.sqrt(c.count) * 1.5;
            polygon(ring(c.lat, c.lng, km), c.crisisId ? 'rgba(255,214,150,0.6)' : 'rgba(124,196,255,0.5)', c.crisisId ? 'rgba(255,236,200,0.95)' : 'rgba(205,235,255,0.95)', 1, 5);
          }
        }
      }

      /* diplomatic missions */
      if (layers.missions && !sel) {
        for (const ms of MISSIONS) {
          const mk = new L.Marker3DInteractiveElement();
          assign(mk, { position: { lat: ms.lat, lng: ms.lng, altitude: 0 }, altitudeMode: 'CLAMP_TO_GROUND', title: `${ms.kind} — ${ms.city} · ${ms.status}`, sizePreserved: true, zIndex: 20 });
          mk.append(pin({ background: '#ffffff', borderColor: ms.status === 'Operational' ? '#bdb3c6' : '#ffb84b', glyphColor: ms.status === 'Operational' ? '#6b6172' : '#ffb84b', scale: 0.55 }));
          add(mk);
        }
      }

      /* aid and evacuation routes from Doha */
      if (layers.routes) {
        for (const c of CRISES.filter((x) => x.route && (!sel || sel.id === x.id))) {
          const line = new L.Polyline3DElement();
          assign(line, {
            altitudeMode: 'ABSOLUTE', strokeColor: c.route === 'evac' ? '#a0e1ff' : '#ffd88a', strokeWidth: 3,
            outerColor: 'rgba(255,255,255,0.55)', outerWidth: 0.25, drawsOccludedSegments: false, zIndex: 10,
          });
          setPoints(line, arc(DOHA, c), 'coordinates');
          add(line);
        }
      }
    } catch (e) {
      console.warn('[globe] overlay error', e);
    }
    return () => added.forEach((el) => { try { el.remove(); } catch { /* gone */ } });
  }, [ready, layers, selectedId]);

  /* camera: fly into the selected crisis, back out to orbit when it closes */
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const sel = CRISES.find((c) => c.id === selectedId) ?? null;
    try {
      if (sel) {
        const outer = sel.footprintKm[sel.footprintKm.length - 1];
        m.flyCameraTo({
          endCamera: { center: { lat: sel.lat, lng: sel.lng, altitude: 0 }, tilt: 50, heading: 0, range: Math.max(300_000, outer * 1000 * 4.6) },
          durationMillis: 4200,
        });
      } else if (prevSel.current) {
        m.flyCameraTo({ endCamera: { ...HOME, center: { lat: 20, lng: prevSel.current.lng, altitude: 0 } }, durationMillis: 3200 });
      }
    } catch (e) {
      console.warn('[globe] camera error', e);
    }
    prevSel.current = sel;
  }, [ready, selectedId]);

  /* slow idle spin while nothing is selected and nobody is touching the globe */
  useEffect(() => {
    if (!ready || selectedId) return;
    let raf = 0;
    let last = performance.now();
    const startAt = last + 3800;
    const tick = (t: number) => {
      const dt = Math.min(64, t - last);
      last = t;
      const m = mapRef.current;
      if (m && t > startAt && t - userActive.current > 6000) {
        try {
          const c = m.center;
          if (c) m.center = { lat: c.lat, lng: ((c.lng + dt * 0.0011 + 540) % 360) - 180, altitude: c.altitude ?? 0 };
        } catch { return; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, selectedId]);

  const touch = () => { userActive.current = performance.now(); };

  return (
    <div className={`gmaps-host ${steady ? 'steady' : ''}`} ref={host} onPointerDown={touch} onWheel={touch} onPointerMove={(e) => e.buttons && touch()}>
      {!steady && <div className="gmaps-loading"><span className="live-dot" />Loading Google Maps 3D…</div>}
    </div>
  );
}
