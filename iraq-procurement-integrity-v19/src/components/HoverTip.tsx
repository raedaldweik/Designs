import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

type Tip = { x: number; y: number; below: boolean; h?: string; lines: string[]; act?: string };

/** What an element says about itself when pointed at: `tip` gives `data-tip` attributes, read by <HoverTip/>.
 *  Lines are separated by a line break; a line with a tab in it is drawn as a label and its figure. */
export const hint = (h: string, lines: (string | [string, string] | false | null | undefined)[] = [], act?: string) => ({
  'data-tip': lines
    .filter(Boolean)
    .map((l) => (Array.isArray(l) ? l.join('\t') : l))
    .join('\n'),
  'data-tip-h': h,
  'data-tip-act': act,
});

/** One readout for the whole app. Anything that carries `data-tip` shows it on hover and on keyboard focus. */
export function HoverTip() {
  const [t, setT] = useState<Tip | null>(null);
  useEffect(() => {
    let cur: Element | null = null;
    const show = (el: Element) => {
      cur = el;
      const r = el.getBoundingClientRect();
      const d = (el as HTMLElement).dataset;
      const below = r.top < 170;
      setT({ x: r.left + r.width / 2, y: below ? r.bottom : r.top, below, h: d.tipH, lines: (d.tip ?? '').split('\n').filter(Boolean), act: d.tipAct });
    };
    const hide = () => {
      if (!cur) return;
      cur = null;
      setT(null);
    };
    const over = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.('[data-tip]') ?? null;
      if (el === cur) return;
      if (el) show(el);
      else hide();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', over);
    document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', hide);
    document.documentElement.addEventListener('pointerleave', hide);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', over);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('pointerdown', hide);
      document.documentElement.removeEventListener('pointerleave', hide);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('keydown', key);
    };
  }, []);
  if (!t) return null;
  return createPortal(
    <div className={`tip tip-above ht17 ${t.below ? 'is-below' : ''}`} role="tooltip" style={{ left: Math.min(Math.max(t.x, 156), window.innerWidth - 156), top: t.y }}>
      {t.h && <b>{t.h}</b>}
      {t.lines.map((l, i) => {
        const [a, b] = l.split('\t');
        return b === undefined ? (
          <p key={i} className="tip-p">
            {a}
          </p>
        ) : (
          <div key={i} className="tip-row">
            <span>{a}</span>
            <span>{b}</span>
          </div>
        );
      })}
      {t.act && <div className="tip-act">{t.act}</div>}
    </div>,
    document.body,
  );
}
