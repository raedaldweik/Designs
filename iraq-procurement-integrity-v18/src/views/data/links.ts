import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Curves between marked elements inside a box, measured from the page so they follow the layout in both reading
 * directions. Elements carry data-node="id". A link between two elements in the same column runs down from the
 * first to the second; otherwise it leaves the side facing the other element and arrives at the near side.
 */
export type Curve = { a: string; b: string; d: string };

export function useCurves(box: RefObject<HTMLElement | null>, pairs: [string, string][], deps: unknown[] = []) {
  const [curves, setCurves] = useState<Curve[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const b = el.getBoundingClientRect();
      /* measured against the content, so the curves stay put when the box scrolls */
      const o = { left: b.left - el.scrollLeft, top: b.top - el.scrollTop, width: el.scrollWidth, height: el.scrollHeight };
      const at = (id: string) => el.querySelector<HTMLElement>(`[data-node="${id}"]`)?.getBoundingClientRect();
      const out: Curve[] = [];
      for (const [a, b] of pairs) {
        const ra = at(a);
        const rb = at(b);
        if (!ra || !rb) continue;
        const ax = ra.left + ra.width / 2;
        const bx = rb.left + rb.width / 2;
        if (Math.abs(ax - bx) < Math.min(ra.width, rb.width) / 2) {
          const x = (Math.max(ra.left, rb.left) + Math.min(ra.right, rb.right)) / 2 - o.left;
          const [top, bottom] = ra.top < rb.top ? [ra, rb] : [rb, ra];
          out.push({ a, b, d: `M${x} ${top.bottom - o.top} L${x} ${bottom.top - o.top}` });
          continue;
        }
        const rightward = ax < bx;
        const x1 = (rightward ? ra.right : ra.left) - o.left;
        const x2 = (rightward ? rb.left : rb.right) - o.left;
        const y1 = ra.top + ra.height / 2 - o.top;
        const y2 = rb.top + rb.height / 2 - o.top;
        const k = (x2 - x1) * 0.5;
        out.push({ a, b, d: `M${x1} ${y1} C${x1 + k} ${y1}, ${x2 - k} ${y2}, ${x2} ${y2}` });
      }
      setCurves(out);
      setSize({ w: o.width, h: o.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { curves, size };
}
