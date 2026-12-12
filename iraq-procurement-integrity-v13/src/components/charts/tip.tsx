import { useEffect, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type Side = 'above' | 'right' | 'left';
type Place = { x: number; y: number; side: Side };

/**
 * A tooltip for a chart mark. It can be placed from the mark's own box, so a keyboard user gets the same
 * readout as a pointer, and it can sit beside a bar instead of over it. Escape and any scroll close it.
 */
export function useChartTip() {
  const [tip, setTip] = useState<{ p: Place; node: ReactNode } | null>(null);
  const open = tip !== null;
  useEffect(() => {
    if (!open) return;
    const key = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setTip(null);
    const off = () => setTip(null);
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', off, true);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('scroll', off, true);
    };
  }, [open]);
  /** above a point on the screen, such as the pointer or a point of a line */
  const at = (p: { clientX: number; clientY: number }, node: ReactNode) => setTip({ p: { x: p.clientX, y: p.clientY, side: 'above' }, node });
  /** above the middle of an element's box */
  const over = (el: Element, node: ReactNode) => {
    const r = el.getBoundingClientRect();
    setTip({ p: { x: r.left + r.width / 2, y: r.top, side: 'above' }, node });
  };
  /** beside an element's box, on whichever side has room, so the mark itself stays in view */
  const beside = (el: Element, node: ReactNode) => {
    const r = el.getBoundingClientRect();
    const right = r.right + 310 < window.innerWidth;
    setTip({ p: { x: right ? r.right + 10 : r.left - 10, y: r.top + r.height / 2, side: right ? 'right' : 'left' }, node });
  };
  const hide = () => setTip(null);
  const el = tip
    ? createPortal(
        <div
          className={`tip tip-${tip.p.side}`}
          role="tooltip"
          style={{
            left: tip.p.side === 'above' ? Math.min(Math.max(tip.p.x, 150), window.innerWidth - 150) : tip.p.x,
            top: tip.p.side === 'above' ? Math.max(tip.p.y, 90) : Math.min(Math.max(tip.p.y, 110), window.innerHeight - 110),
          }}
        >
          {tip.node}
        </div>,
        document.body,
      )
    : null;
  return { at, over, beside, hide, el, open };
}
export type ChartTip = ReturnType<typeof useChartTip>;

/**
 * What makes a mark readable and usable from the keyboard: it takes focus, shows its tooltip on hover and on
 * focus, and runs its action on click, Enter or Space. A mark with no action keeps the default cursor. Pass a role
 * for a div, span or SVG group: img for a bare mark, group for one that carries text, button for one with an action.
 */
export function markProps<E extends Element>(
  tip: ChartTip,
  node: () => ReactNode,
  o: { label?: string; onSelect?: () => void; place?: 'over' | 'beside'; role?: 'img' | 'group' | 'button' } = {},
) {
  const show = (el: Element) => (o.place === 'beside' ? tip.beside(el, node()) : tip.over(el, node()));
  return {
    tabIndex: 0,
    // a named mark on a generic element needs a role for its name to count; list items and rows keep their own
    ...(o.role ? { role: o.role } : {}),
    'aria-label': o.label,
    onMouseEnter: (e: MouseEvent<E>) => show(e.currentTarget),
    onMouseLeave: tip.hide,
    onFocus: (e: FocusEvent<E>) => show(e.currentTarget),
    onBlur: tip.hide,
    onClick: o.onSelect
      ? (e: MouseEvent<E>) => {
          e.stopPropagation();
          o.onSelect!();
        }
      : undefined,
    onKeyDown: o.onSelect
      ? (e: KeyboardEvent<E>) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          e.stopPropagation();
          o.onSelect!();
        }
      : undefined,
    'data-act': o.onSelect ? '' : undefined,
  };
}

/** A swatch and a figure, one row of a tooltip. */
export function TipRow({ color, label, value, on, dashed }: { color?: string; label: ReactNode; value: ReactNode; on?: boolean; dashed?: boolean }) {
  return (
    <div className={`tip-row ${on ? 'on' : ''}`}>
      <span>
        {color && <i className={`tip-dot ${dashed ? 'dashed' : ''}`} style={{ background: color }} />}
        {label}
      </span>
      <span>{value}</span>
    </div>
  );
}
