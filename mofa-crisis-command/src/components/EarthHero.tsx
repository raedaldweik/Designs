/**
 * Landing artwork: the Earth from low orbit at dawn, with the routes that leave Doha.
 * Rendered live with the same shader as the command-centre globe, so it stays sharp at any size.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import { AmbientLight } from 'three';
import { CRISES, DOHA } from '../data/crises';
import { LOOK_DAWN, createEarthMaterial } from '../lib/earthMaterial';
import { useSize } from './ui';

export function EarthHero() {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const globe = useRef<GlobeMethods | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const material = useMemo(() => createEarthMaterial(LOOK_DAWN), []);
  const arcs = useMemo(
    () => CRISES.filter((c) => c.route).map((c) => ({ startLat: DOHA.lat, startLng: DOHA.lng, endLat: c.lat, endLng: c.lng })),
    [],
  );
  const hub = useMemo(() => [{ lat: DOHA.lat, lng: DOHA.lng }], []);

  useEffect(() => {
    const g = globe.current;
    if (!g || !ready) return;
    g.lights([new AmbientLight(0xffffff, 2)]);
    const c = g.controls();
    c.enabled = false;
    c.autoRotate = true;
    c.autoRotateSpeed = -0.045;
    g.pointOfView({ lat: -12, lng: 47, altitude: 0.62 }, 0);
  }, [ready]);

  return (
    <div className="earth-hero" ref={ref} aria-hidden>
      {w > 0 && h > 0 && (
        <Globe
          ref={globe}
          width={w}
          height={h}
          globeOffset={[0, Math.round(h * 0.9)]}
          backgroundColor="rgba(0,0,0,0)"
          globeMaterial={material}
          showAtmosphere
          atmosphereColor="#a9c6ff"
          atmosphereAltitude={0.2}
          enablePointerInteraction={false}
          onGlobeReady={() => setReady(true)}
          arcsData={arcs}
          arcColor={() => ['rgba(255,236,190,.95)', 'rgba(255,214,140,0)']}
          arcStroke={0.09}
          arcAltitudeAutoScale={0.14}
          arcDashLength={0.45}
          arcDashGap={0.5}
          arcDashAnimateTime={5200}
          arcsTransitionDuration={0}
          ringsData={hub}
          ringLat="lat"
          ringLng="lng"
          ringAltitude={0.004}
          ringColor={() => (t: number) => `rgba(255,236,190,${Math.max(0, 0.9 * (1 - t))})`}
          ringMaxRadius={2.2}
          ringPropagationSpeed={0.9}
          ringRepeatPeriod={2200}
        />
      )}
    </div>
  );
}
