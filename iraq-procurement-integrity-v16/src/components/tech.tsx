import type { ReactNode } from 'react';
import { tr } from '../lib/i18n';

/**
 * The technology moments. A product is named where it does visible work, always with what the demo really
 * does: live (a real call), simulated (scripted in the page), prepared (results computed in advance from the
 * synthetic data) or proposed (not built). Nothing is shown as running that is not. No product artwork.
 */
export type TechState = 'live' | 'simulated' | 'prepared' | 'proposed';

const STATE_LABEL: Record<TechState, string> = {
  live: tr('Live'),
  simulated: tr('Simulated'),
  prepared: tr('Prepared in advance'),
  proposed: tr('Proposed'),
};
const STATE_NOTE: Record<TechState, string> = {
  live: tr('A real call to the service, made now'),
  simulated: tr('Played back in the page from a script; no service is called'),
  prepared: tr('Results computed in advance from the synthetic data; no service is called now'),
  proposed: tr('Part of the proposed design; not built in this demo'),
};

/** A product chip: "BigQuery · Prepared in advance". */
export function Tech(_: { name: string; state?: TechState; note?: string; compact?: boolean }) {
  // V11: product chips are not shown to the executive audience
  return null;
}
export function TechChip({ name, state = 'prepared', note, compact }: { name: string; state?: TechState; note?: string; compact?: boolean }) {
  return (
    <span className={`tech is-${state} ${compact ? 'is-compact' : ''}`} title={note ?? STATE_NOTE[state]}>
      <i aria-hidden="true" />
      <b>{name}</b>
      {!compact && <small>{STATE_LABEL[state]}</small>}
      {compact && <span className="vh">{STATE_LABEL[state]}</span>}
    </span>
  );
}

/** A row of chips with one honest line about what the demo does here. */
export function TechBar(_: { items: { name: string; state?: TechState; note?: string }[]; children?: ReactNode; className?: string }) {
  return null;
}
export function TechBarFull({ items, children, className = '' }: { items: { name: string; state?: TechState; note?: string }[]; children?: ReactNode; className?: string }) {
  return (
    <div className={`tech-bar ${className}`}>
      <span className="tech-list">
        {items.map((x) => (
          <TechChip key={x.name} {...x} />
        ))}
      </span>
      {children && <span className="tech-note">{children}</span>}
    </div>
  );
}

export const techState = (s: TechState) => STATE_LABEL[s];
