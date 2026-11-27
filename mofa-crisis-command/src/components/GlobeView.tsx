/**
 * Offline crisis globe (WebGL). Real night-time Earth imagery with relief, rose atmosphere, glowing
 * hotspots and golden routes from Doha. Everything is bundled, so it renders with no network access —
 * it is the fallback for the Google Maps 3D globe in GoogleGlobe.tsx.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import { AmbientLight, Color, DirectionalLight, MeshPhongMaterial } from 'three';
import { feature } from 'topojson-client';
import { geoCircle } from 'd3-geo';
import worldTopo from 'world-atlas/countries-110m.json';
import { CRISES, DOHA, SEV_META, TYPE_META, type Crisis } from '../data/crises';
import { CITIZEN_CITIES, CITIZENS_BY_COUNTRY } from '../data/citizens';
import { MISSIONS } from '../data/missions';
import { useSize } from './ui';
import { fmtInt } from '../lib/format';
import earthNight from '../assets/globe/earth-night.jpg';
import earthRelief from '../assets/globe/earth-topology.png';

export interface Layers { crises: boolean; citizens: boolean; missions: boolean; routes: boolean }

interface CountryFeature { id?: string | number; properties: { name: string }; geometry: unknown }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const COUNTRIES: CountryFeature[] = (feature(worldTopo as any, (worldTopo as any).objects.countries) as any).features.filter(
  (f: CountryFeature) => String(f.id) !== '010', // Antarctica: visual noise at the pole
);

const crisisByIso = new Map(CRISES.map((c) => [c.isoNum, c]));
const NAME_TO_ISO2: Record<string, string> = { Turkey: 'TR', 'United Kingdom': 'GB', 'United States of America': 'US', 'Saudi Arabia': 'SA', 'United Arab Emirates': 'AE' };
const citizensByName = new Map(CITIZENS_BY_COUNTRY.map((c) => [c.country, c.count]));

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const HOME_ALT = 1.72;

interface Marker { kind: 'crisis' | 'hub'; id: string; lat: number; lng: number; crisis?: Crisis }

export function GlobeView({
  selectedId, onSelect, layers, focus,
}: {
  selectedId: string | null; onSelect: (id: string | null) => void; layers: Layers; focus: boolean;
}) {
  const [wrapRef, { w, h }] = useSize<HTMLDivElement>();
  const globe = useRef<GlobeMethods | undefined>(undefined);
  const els = useRef(new Map<string, HTMLElement>());
  const [ready, setReady] = useState(false);
  const selected = CRISES.find((c) => c.id === selectedId) ?? null;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // the library assigns the imagery and relief textures onto this material once they load
  const material = useMemo(() => new MeshPhongMaterial({ bumpScale: 7, shininess: 14, specular: new Color('#3a2a55') }), []);

  /* scene setup: lights, controls, initial camera */
  useEffect(() => {
    const g = globe.current;
    if (!g || !ready) return;
    // night imagery is dark by nature: light it evenly, then add a warm key and a violet rim for depth
    const key = new DirectionalLight(0xffe1ee, 2.6);
    key.position.set(-1.2, 1.1, 0.9);
    const rim = new DirectionalLight(0x9a6bff, 1.6);
    rim.position.set(1.4, -0.6, -0.4);
    g.lights([new AmbientLight(0xd9ccff, 4.6), key, rim]);

    const c = g.controls();
    c.enablePan = false;
    c.minDistance = 150;
    c.maxDistance = 520;
    c.autoRotate = true;
    c.autoRotateSpeed = 0.32;
    c.enableDamping = true;
    c.dampingFactor = 0.08;
    g.pointOfView({ lat: 21, lng: 43, altitude: HOME_ALT }, 0);
  }, [ready]);

  /* fly to the selected crisis; resume the slow spin when nothing is selected */
  useEffect(() => {
    const g = globe.current;
    if (!g || !ready) return;
    const c = g.controls();
    if (selected) {
      c.autoRotate = false;
      g.pointOfView({ lat: selected.lat - 2, lng: selected.lng, altitude: focus ? 0.95 : 1.5 }, 1500);
    } else {
      c.autoRotate = true;
      g.pointOfView({ altitude: HOME_ALT }, 1200);
    }
  }, [selected, focus, ready]);

  /* keep marker DOM in sync with the selection */
  useEffect(() => {
    els.current.forEach((el, id) => el.classList.toggle('sel', id === selectedId));
  }, [selectedId]);

  const markers: Marker[] = useMemo(
    () => [
      ...(layers.crises ? CRISES.map((c) => ({ kind: 'crisis' as const, id: c.id, lat: c.lat, lng: c.lng, crisis: c })) : []),
      { kind: 'hub' as const, id: 'DOHA', lat: DOHA.lat, lng: DOHA.lng },
    ],
    [layers.crises],
  );

  const rings = useMemo(() => (layers.crises ? CRISES : []), [layers.crises]);

  const arcs = useMemo(() => {
    if (!layers.routes) return [];
    return CRISES.filter((c) => c.route).flatMap((c) => {
      const base = { startLat: DOHA.lat, startLng: DOHA.lng, endLat: c.lat, endLng: c.lng, id: c.id, evac: c.route === 'evac' };
      return [{ ...base, solid: true }, { ...base, solid: false }];
    });
  }, [layers.routes]);

  const points = useMemo(() => {
    const pts: { lat: number; lng: number; r: number; color: string; label: string }[] = [];
    if (layers.citizens)
      for (const c of CITIZEN_CITIES)
        pts.push({
          lat: c.lat, lng: c.lng, r: 0.14 + Math.sqrt(c.count) * 0.0115, color: c.crisisId ? 'rgba(255,214,150,.95)' : 'rgba(132,214,255,.85)',
          label: `<b>${c.city}</b><br/>${fmtInt(c.count)} registered citizens`,
        });
    if (layers.missions)
      for (const m of MISSIONS)
        pts.push({
          lat: m.lat, lng: m.lng, r: 0.2, color: m.status === 'Operational' ? 'rgba(255,255,255,.95)' : 'rgba(255,184,75,1)',
          label: `<b>${m.kind} — ${m.city}</b><br/>${m.status}`,
        });
    return pts;
  }, [layers.citizens, layers.missions]);

  /* impact footprint rings for the selected crisis */
  const paths = useMemo(() => {
    if (!selected) return [];
    return selected.footprintKm.map((km, i) => ({
      i,
      coords: geoCircle().center([selected.lng, selected.lat]).radius(km / 111.2).precision(4)().coordinates[0].map(([lng, lat]) => [lat, lng]),
    }));
  }, [selected]);

  return (
    <div className="globe-wrap" ref={wrapRef}>
      <div className="globe-halo" style={{ width: Math.min(w, h) * 0.98, height: Math.min(w, h) * 0.98 }} />
      {w > 0 && h > 0 && (
        <Globe
          ref={globe}
          width={w}
          height={h}
          backgroundColor="rgba(0,0,0,0)"
          globeMaterial={material}
          globeImageUrl={earthNight}
          bumpImageUrl={earthRelief}
          showAtmosphere
          atmosphereColor="#f29ac0"
          atmosphereAltitude={0.2}
          onGlobeReady={() => setReady(true)}
          onGlobeClick={() => onSelectRef.current(null)}
          /* countries */
          polygonsData={COUNTRIES}
          polygonAltitude={(d) => (crisisByIso.has(String((d as CountryFeature).id)) ? 0.011 : 0.006)}
          polygonCapColor={(d) => {
            const f = d as CountryFeature;
            const c = crisisByIso.get(String(f.id));
            if (String(f.id) === '634') return 'rgba(255,255,255,.55)';
            if (!c) return 'rgba(0,0,0,0)';
            const a = c.id === selectedId ? 0.62 : [0.14, 0.24, 0.34, 0.46][SEV_META[c.severity].rank];
            return hexA(SEV_META[c.severity].color, a);
          }}
          polygonSideColor={() => 'rgba(0,0,0,0)'}
          polygonStrokeColor={(d) => (crisisByIso.has(String((d as CountryFeature).id)) ? 'rgba(255,214,226,.75)' : 'rgba(200,190,255,.16)')}
          polygonsTransitionDuration={0}
          polygonLabel={(d) => {
            const f = d as CountryFeature;
            const c = crisisByIso.get(String(f.id));
            const n = citizensByName.get(f.properties.name) ?? citizensByName.get(c?.country ?? '') ?? (NAME_TO_ISO2[f.properties.name] ? CITIZENS_BY_COUNTRY.find((x) => x.iso2 === NAME_TO_ISO2[f.properties.name])?.count : undefined);
            return `<b>${c?.country ?? f.properties.name}</b>${n ? `<br/>${fmtInt(n)} registered citizens` : ''}${c ? `<br/><span style="color:${SEV_META[c.severity].color}">● ${SEV_META[c.severity].label}</span> · ${c.title}` : ''}`;
          }}
          onPolygonClick={(d) => {
            const c = crisisByIso.get(String((d as CountryFeature).id));
            onSelectRef.current(c ? c.id : null);
          }}
          /* pulsing hotspots */
          ringsData={rings}
          ringLat="lat"
          ringLng="lng"
          ringAltitude={0.014}
          ringColor={(d: object) => (t: number) => hexA(SEV_META[(d as Crisis).severity].color, Math.max(0, 0.9 * (1 - t)))}
          ringMaxRadius={(d: object) => 2.6 + SEV_META[(d as Crisis).severity].rank * 1.5}
          ringPropagationSpeed={(d: object) => 1.3 + SEV_META[(d as Crisis).severity].rank * 0.5}
          ringRepeatPeriod={(d: object) => 1700 - SEV_META[(d as Crisis).severity].rank * 330}
          /* routes from Doha */
          arcsData={arcs}
          arcColor={(d: object) => {
            const a = d as { solid: boolean; evac: boolean };
            if (a.solid) return ['rgba(255,206,120,.34)', 'rgba(255,206,120,.16)'];
            return a.evac ? ['rgba(160,225,255,0)', 'rgba(160,225,255,1)'] : ['rgba(255,226,160,1)', 'rgba(255,150,170,0)'];
          }}
          arcStroke={(d: object) => ((d as { solid: boolean }).solid ? 0.22 : 0.5)}
          arcAltitudeAutoScale={0.42}
          arcDashLength={(d: object) => ((d as { solid: boolean }).solid ? 1 : 0.32)}
          arcDashGap={(d: object) => ((d as { solid: boolean }).solid ? 0 : 0.9)}
          arcDashInitialGap={(d: object) => ((d as { id: string }).id.charCodeAt(0) % 10) / 10}
          arcDashAnimateTime={(d: object) => ((d as { solid: boolean }).solid ? 0 : 2600)}
          arcsTransitionDuration={0}
          /* citizens & missions */
          pointsData={points}
          pointLat="lat"
          pointLng="lng"
          pointAltitude={0.013}
          pointRadius="r"
          pointColor="color"
          pointLabel="label"
          pointResolution={10}
          pointsMerge={false}
          pointsTransitionDuration={0}
          /* impact footprint */
          pathsData={paths}
          pathPoints="coords"
          pathPointLat={(p: number[]) => p[0]}
          pathPointLng={(p: number[]) => p[1]}
          pathPointAlt={0.013}
          pathColor={(d: object) => ['rgba(255,120,150,.95)', 'rgba(255,170,110,.8)', 'rgba(255,214,140,.6)'][(d as { i: number }).i] ?? 'rgba(255,214,140,.5)'}
          pathStroke={1.6}
          pathDashLength={0.02}
          pathDashGap={0.012}
          pathDashAnimateTime={60000}
          pathTransitionDuration={0}
          /* HTML markers */
          htmlElementsData={markers}
          htmlLat="lat"
          htmlLng="lng"
          htmlAltitude={0.02}
          htmlElement={(d: object) => {
            const m = d as Marker;
            const el = document.createElement('div');
            if (m.kind === 'hub') {
              el.className = 'gm hub';
              el.innerHTML = '<i></i><span><em></em>Doha</span>';
              return el;
            }
            const c = m.crisis!;
            el.className = `gm ${c.severity}${c.id === selectedId ? ' sel' : ''}`;
            el.style.setProperty('--c', SEV_META[c.severity].color);
            el.innerHTML = `<i></i><span>${c.country}<small>${TYPE_META[c.type].label}</small></span>`;
            el.addEventListener('click', (e) => { e.stopPropagation(); onSelectRef.current(c.id); });
            els.current.set(c.id, el);
            return el;
          }}
          htmlElementVisibilityModifier={(el, visible) => { el.style.opacity = visible ? '1' : '0'; el.style.pointerEvents = visible ? 'auto' : 'none'; }}
        />
      )}
    </div>
  );
}
