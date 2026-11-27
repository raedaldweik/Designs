'use client';

import { useEffect, useRef } from 'react';

interface Fibre {
  p: [number, number][];
  t: number;
  speed: number;
  width: number;
  hue: number;
  px: number;
  py: number;
}

/**
 * Canvas light-fibre flow for the landing hero. Extends the supplied shield
 * artwork with crisp motion; purely decorative and disabled for reduced motion.
 */
export function DataStreams({ focusX = 0.7, focusY = 0.46, count = 150 }: { focusX?: number; focusY?: number; count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    let running = true;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);

    const spawn = (f?: Fibre): Fibre => {
      const fx = focusX * w;
      const fy = focusY * h;
      const startY = rnd(0.5, 1.12) * h;
      const p: [number, number][] = [
        [rnd(-0.12, 0.42) * w, startY],
        [rnd(0.3, 0.55) * w, startY - rnd(0.02, 0.2) * h],
        [fx + rnd(-0.12, 0.06) * w, fy + rnd(-0.08, 0.3) * h],
        [rnd(0.86, 1.14) * w, rnd(-0.08, 0.5) * h],
      ];
      const out = f ?? ({} as Fibre);
      out.p = p;
      out.t = f ? 0 : Math.random();
      out.speed = rnd(0.0014, 0.0048);
      out.width = rnd(0.5, 1.9);
      out.hue = rnd(338, 356);
      const [x, y] = point(p, out.t);
      out.px = x;
      out.py = y;
      return out;
    };

    const point = (p: [number, number][], t: number): [number, number] => {
      const u = 1 - t;
      const a = u * u * u;
      const b = 3 * u * u * t;
      const c = 3 * u * t * t;
      const d = t * t * t;
      return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]];
    };

    let fibres: Fibre[] = [];
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fibres = Array.from({ length: count }, () => spawn());
    };
    resize();

    const step = (advance: boolean) => {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.055)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const f of fibres) {
        if (advance) f.t += f.speed;
        if (f.t >= 1) {
          spawn(f);
          continue;
        }
        const [x, y] = point(f.p, f.t);
        const alpha = Math.sin(Math.PI * f.t) * 0.85;
        ctx.strokeStyle = `hsla(${f.hue}, 100%, ${58 + f.t * 14}%, ${alpha})`;
        ctx.lineWidth = f.width;
        ctx.beginPath();
        ctx.moveTo(f.px, f.py);
        ctx.lineTo(x, y);
        ctx.stroke();
        if (f.width > 1.5 && f.t > 0.3 && f.t < 0.8) {
          ctx.fillStyle = `hsla(${f.hue + 6}, 100%, 82%, ${alpha * 0.9})`;
          ctx.beginPath();
          ctx.arc(x, y, f.width * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
        f.px = x;
        f.py = y;
      }
    };

    const loop = () => {
      if (!running) return;
      step(true);
      raf = requestAnimationFrame(loop);
    };

    if (reduce) {
      for (let i = 0; i < 90; i++) step(true);
    } else {
      raf = requestAnimationFrame(loop);
    }
    const onVis = () => {
      running = !document.hidden && !reduce;
      if (running) raf = requestAnimationFrame(loop);
      else cancelAnimationFrame(raf);
    };
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [focusX, focusY, count]);

  return <canvas ref={ref} aria-hidden />;
}
