import { useEffect, useRef, useState } from 'react';

const still = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A list of numbers that glides to its target when the target changes, so a line or a figure moves to its new
 * place instead of jumping. A new target during a glide starts from where the glide has got to. With reduced
 * motion the target is shown at once.
 */
export function useGlide(target: number[], ms = 520): number[] {
  const [now, setNow] = useState(target);
  const at = useRef(target);
  const key = target.map((v) => v.toFixed(5)).join(',');
  useEffect(() => {
    const from = at.current;
    const to = target;
    if (still() || from.length !== to.length) {
      at.current = to;
      setNow(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const v = to.map((x, i) => from[i] + (x - from[i]) * e);
      at.current = v;
      setNow(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return now;
}
