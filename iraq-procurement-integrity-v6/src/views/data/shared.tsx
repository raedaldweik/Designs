import { useEffect, useState } from 'react';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { SOURCES } from '../../data/spend';

/** The visitor's motion setting, followed live: flowing dots and drawn lines stop when it asks for less. */
export function useReducedMotion() {
  const q = '(prefers-reduced-motion: reduce)';
  const [r, setR] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setR(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return r;
}

/** Arabic letters anywhere: the value reads right to left; otherwise a code or a number reads left to right in both languages */
export const isAr = (s: string) => /[\u0600-\u06FF]/.test(s);
export const dirOf = (s: string): 'rtl' | 'ltr' => (isAr(s) ? 'rtl' : 'ltr');

export const sourceName = (id: string) => SOURCES.find((s) => s.id === id)?.name ?? id;

/** 99.5% · 100%: a share kept to one decimal where it matters */
export const pct1 = (v: number) => (v >= 0.9995 ? '100%' : `${(Math.floor(v * 1000) / 10).toFixed(1)}%`);

/** A passed or warned check: an icon and a word, never colour alone. */
export function CheckMark({ ok, size = 13 }: { ok: boolean; size?: number }) {
  return ok ? <CircleCheck size={size} strokeWidth={2.2} className="dt-ok" aria-hidden="true" /> : <TriangleAlert size={size} strokeWidth={2.2} className="dt-warn-ic" aria-hidden="true" />;
}

/** Bezier from one box edge to another, bowed along the reading axis */
export function curve(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  return `M${x1.toFixed(1)},${y1.toFixed(1)} C${mx.toFixed(1)},${y1.toFixed(1)} ${mx.toFixed(1)},${y2.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
}

export type Rect = { x: number; y: number; w: number; h: number };
/** an element's box in the coordinates of a container */
export function relRect(el: Element, o: DOMRect): Rect {
  const r = el.getBoundingClientRect();
  return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
}
/** the side of a box that faces a point across the reading axis */
export const facing = (r: Rect, towardX: number) => (r.x + r.w / 2 < towardX ? r.x + r.w : r.x);
