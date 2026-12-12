import { geoCentroid, geoMercator, geoPath, type GeoProjection } from 'd3-geo';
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

/** A map view: Mercator scale and the screen position of longitude 0, latitude 0. */
export type MapView = { k: number; x: number; y: number };
export const projectionAt = (v: MapView): GeoProjection => geoMercator().scale(v.k).translate([v.x, v.y]);

/** The view that fits the country, or one governorate, into the box left by the padding. A governorate is never magnified past `maxZoom` times the country view. */
export function fitView(w: number, h: number, pad: number | [number, number, number, number] = 16, focus?: string | null, maxZoom = 2.7): MapView {
  const [pt, pr, pb, pl] = typeof pad === 'number' ? [pad, pad, pad, pad] : pad;
  const base = makeProjection(w, h, pad);
  const f = focus ? GOV_FEATURES.find((g) => String(g.id) === focus) : undefined;
  if (!f) return { k: base.scale(), x: base.translate()[0], y: base.translate()[1] };
  const m = 34;
  const z = geoMercator().fitExtent(
    [
      [pl + m, pt + m],
      [Math.max(pl + m + 10, w - pr - m), Math.max(pt + m + 10, h - pb - m)],
    ],
    f,
  );
  if (z.scale() > base.scale() * maxZoom) {
    z.scale(base.scale() * maxZoom);
    const [cx, cy] = z(geoCentroid(f)) as [number, number];
    const [tx, ty] = z.translate();
    z.translate([tx + (pl + w - pr) / 2 - cx, ty + (pt + h - pb) / 2 - cy]);
  }
  return { k: z.scale(), x: z.translate()[0], y: z.translate()[1] };
}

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

/** The night image covers this box (longitude, latitude), in the same Mercator projection as the map. */
export const IMAGE_BOX = { west: 33, east: 54, south: 25, north: 41 };
/** The daytime relief covers this smaller box, in the same projection: Iraq and a margin, cut to the border when drawn. */
export const DAY_BOX = { west: 38.4, east: 49, south: 28.8, north: 37.7 };

/** Choropleth tint: one hue, more gold for more. Returns a fill opacity for --gold. */
export function tint(v: number): number {
  const x = Math.min(1, Math.max(0, v));
  return 0.015 + 0.5 * x ** 1.2;
}

/** Straight-segment path through projected points. */
export function polyline(pts: [number, number][]): string {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
}
