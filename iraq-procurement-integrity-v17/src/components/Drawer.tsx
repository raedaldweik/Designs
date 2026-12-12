import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { tr } from '../lib/i18n';

/**
 * What every drawer does: focus moves in when it opens and back to where it was when it closes,
 * Escape closes it, and Tab stays inside while it is open.
 */
export function useDrawer(onClose: () => void) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => from?.focus?.();
  }, []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      const el = box.current;
      if (e.key !== 'Tab' || !el) return;
      const stops = el.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [href]');
      if (!stops.length) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === el)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !el.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  return box;
}

/** A preview drawer: a record read beside the list it came from, without leaving the list. */
export function Drawer({
  label, icon, title, head, foot, onClose, children, className = 'preview',
}: {
  /** accessible name of the dialog */
  label: string;
  icon?: ReactNode;
  title: ReactNode;
  /** controls that sit in the header, before the close button */
  head?: ReactNode;
  foot?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** the drawer's variant; a preview by default */
  className?: string;
}) {
  const box = useDrawer(onClose);
  // drawn at the top of the document, so no panel it was opened from can clip it or sit above it
  return createPortal(
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <div className={`drawer ${className}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={box}>
        <div className="drawer-head">
          {icon}
          <h2>{title}</h2>
          <span className="sp" />
          {head}
          <button className="bar-btn icon" onClick={onClose} aria-label={tr('Close')}>
            <X size={15} />
          </button>
        </div>
        {/* the body fades at its lower edge while there is more below */}
        <div className="drawer-body scroll-cue" tabIndex={0} role="group" aria-label={label}>
          {children}
        </div>
        {foot && <div className="drawer-foot">{foot}</div>}
      </div>
    </>,
    document.body,
  );
}
