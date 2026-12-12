import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { TOUR } from '../data/tour';
import { AR, tr } from '../lib/i18n';
import { useNav } from '../lib/route';
import { Tech } from './tech';

type Box = { top: number; left: number; width: number; height: number };
const PAD = 6;
const GAP = 16;
const CARD_W = 372;

const same = (a: Box | null, b: Box | null) => !!a && !!b && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5;

/** Where the card goes: beside the spotlight on the reading side first, then the other side, then below, then above. */
function place(r: Box | null, cw: number, ch: number): { top: number; left: number } {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const clampX = (x: number) => Math.min(Math.max(x, 16), W - cw - 16);
  const clampY = (y: number) => Math.min(Math.max(y, 72), H - ch - 16);
  if (!r) return { top: clampY(H / 2 - ch / 2), left: clampX(W / 2 - cw / 2) };
  const right = { ok: W - (r.left + r.width) - GAP >= cw + 16, at: { top: clampY(r.top), left: r.left + r.width + GAP } };
  const left = { ok: r.left - GAP >= cw + 16, at: { top: clampY(r.top), left: r.left - GAP - cw } };
  const below = { ok: H - (r.top + r.height) - GAP >= ch + 16, at: { top: r.top + r.height + GAP, left: clampX(AR ? r.left + r.width - cw : r.left) } };
  const above = { ok: r.top - GAP >= ch + 72, at: { top: r.top - GAP - ch, left: clampX(AR ? r.left + r.width - cw : r.left) } };
  for (const o of AR ? [left, right, below, above] : [right, left, below, above]) if (o.ok) return o.at;
  // the spotlight takes the whole window: the card sits in its lower corner on the reading side
  return { top: H - ch - 20, left: AR ? 24 : W - cw - 24 };
}

/**
 * The guided tour: opens each stop's page, lights the part of it that shows the capability and explains it
 * in a card beside it. Arrow keys move between stops, Escape ends the tour. The page stays live underneath.
 */
export function Tour({ step, onStep, onEnd }: { step: number; onStep: (n: number) => void; onEnd: () => void }) {
  const { go, route } = useNav();
  const s = TOUR[step];
  const last = step === TOUR.length - 1;
  const [box, setBox] = useState<Box | null>(null);
  const [size, setSize] = useState({ w: CARD_W, h: 240 });
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const away = route.tab !== s.to.tab || (s.to.id ?? null) !== route.id;

  // each stop opens its own page
  useEffect(() => {
    go(s.to.tab, s.to.id ?? null, s.to.sub ?? null, s.to.q);
    next.current?.focus({ preventScroll: true });
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // follow the lit part as the page lays out, scrolls or resizes
  useEffect(() => {
    let raf = 0;
    let prev: Box | null = null;
    let scrolled = false;
    const tick = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${s.target}"]`);
      if (el) {
        if (!scrolled) {
          el.scrollIntoView({ block: 'nearest' });
          scrolled = true;
        }
        const r = el.getBoundingClientRect();
        const b = { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
        if (!same(prev, b)) {
          prev = b;
          setBox(b);
        }
      } else if (prev) {
        prev = null;
        setBox(null);
      }
      raf = requestAnimationFrame(tick);
    };
    setBox(null);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [s.target]);

  useLayoutEffect(() => {
    const c = card.current;
    if (c && (Math.abs(c.offsetWidth - size.w) > 0.5 || Math.abs(c.offsetHeight - size.h) > 0.5)) setSize({ w: c.offsetWidth, h: c.offsetHeight });
  });

  // keys: the arrow that points onward in the reading direction moves on
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, [contenteditable="true"]') || t.isContentEditable)) return;
      const fwd = AR ? 'ArrowLeft' : 'ArrowRight';
      const back = AR ? 'ArrowRight' : 'ArrowLeft';
      if (e.key === 'Escape') onEnd();
      else if (e.key === fwd) last ? onEnd() : onStep(step + 1);
      else if (e.key === back && step > 0) onStep(step - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [step, last, onStep, onEnd]);

  const at = place(away ? null : box, size.w, size.h);
  const counter = tr('{n} of {t}', { n: step + 1, t: TOUR.length });

  return (
    <div className="tour" aria-live="polite">
      {box && !away ? <div className="tour-spot" style={box} /> : <div className="tour-dim" />}
      <div ref={card} className="tour-card" role="dialog" aria-modal="false" aria-labelledby="tour-title" style={{ top: at.top, left: at.left }}>
        <header>
          <span className="tour-cap">{s.cap}</span>
          <span className="tour-n num">{counter}</span>
          <button className="tour-x" onClick={onEnd} aria-label={tr('End the tour')} title={tr('End the tour')}>
            <X size={15} />
          </button>
        </header>
        <h2 id="tour-title">{s.title}</h2>
        <p>{s.body}</p>
        {s.tech && (
          <div className="tour-tech">
            {s.tech.map((t) => (
              <Tech key={t.name} {...t} />
            ))}
          </div>
        )}
        {away && (
          <button className="btn sm tour-back" onClick={() => go(s.to.tab, s.to.id ?? null, s.to.sub ?? null, s.to.q)}>
            {tr('Return to this stop')}
          </button>
        )}
        <footer>
          <ol className="tour-dots" aria-label={tr('Tour stops')}>
            {TOUR.map((t, i) => (
              <li key={i}>
                <button aria-current={i === step ? 'step' : undefined} aria-label={`${i + 1}. ${t.cap}`} title={t.cap} onClick={() => onStep(i)} />
              </li>
            ))}
          </ol>
          <span className="sp" />
          {step > 0 && (
            <button className="btn sm ghost" onClick={() => onStep(step - 1)}>
              <ArrowLeft size={13} className="flip" /> {tr('Back')}
            </button>
          )}
          <button ref={next} className="btn sm primary" onClick={() => (last ? onEnd() : onStep(step + 1))}>
            {last ? tr('Finish the tour') : tr('Next')} {!last && <ArrowRight size={13} className="flip" />}
          </button>
        </footer>
      </div>
    </div>
  );
}
