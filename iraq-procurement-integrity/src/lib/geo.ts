import { geoMercator, geoPath, type GeoProjection } from 'd3-geo';
import { feature, merge } from 'topojson-client';
import topo from '../assets/geo/iraq-governorates.topo.json';

/* Governorate boundaries: Natural Earth admin-1, as packaged with `datamaps` (MIT). */
type AnyTopo = Parameters<typeof feature>[0];
const t = topo as unknown as AnyTopo & { objects: { irq: { geometries: unknown[] } } };

type Geom = GeoJSON.Polygon | GeoJSON.MultiPolygon;
export const GOV_FEATURES = (feature(t, t.objects.irq as never) as unknown as GeoJSON.FeatureCollection<Geom, { name: string }>).features;
export const COUNTRY: GeoJSON.MultiPolygon = merge(t as never, (t.objects.irq as { geometries: never[] }).geometries);
const COLLECTION: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: GOV_FEATURES };

/** Mercator fitted to a box, with padding. */
export function makeProjection(w: number, h: number, pad: number | [number, number, number, number] = 16): GeoProjection {
  const [pt, pr, pb, pl] = typeof pad === 'number' ? [pad, pad, pad, pad] : pad;
  return geoMercator().fitExtent(
    [
      [pl, pt],
      [Math.max(pl + 10, w - pr), Math.max(pt + 10, h - pb)],
    ],
    COLLECTION,
  );
}
export const pathFor = (p: GeoProjection) => geoPath(p);

/** Smooth open path through points (Catmull-Rom converted to cubic Béziers). */
export function smooth(pts: [number, number][], tension = 0.5): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + ((p2[0] - p0[0]) / 6) * tension * 2;
    const c1y = p1[1] + ((p2[1] - p0[1]) / 6) * tension * 2;
    const c2x = p2[0] - ((p3[0] - p1[0]) / 6) * tension * 2;
    const c2y = p2[1] - ((p3[1] - p1[1]) / 6) * tension * 2;
    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/** A shallow arc between two screen points, bowed to the left of the direction of travel. */
export function arc(a: [number, number], b: [number, number], bow = 0.22): string {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const cx = mx + dy * bow;
  const cy = my - dx * bow;
  return `M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
}

/** Sequential lapis ramp for the choropleth: deep ink (low) to bright glaze (high). */
const RAMP: [number, number, number][] = [
  [9, 17, 46],
  [15, 31, 84],
  [25, 52, 138],
  [44, 86, 204],
  [112, 152, 250],
];
export function lapis(v: number): string {
  const x = Math.min(1, Math.max(0, v)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x));
  const f = x - i;
  const c = RAMP[i].map((a, k) => Math.round(a + (RAMP[i + 1][k] - a) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
