import type { ReactNode } from 'react';
import { BarHead } from './BarHead';

export type Kpi = {
  icon: ReactNode;
  /** a CSS colour for the icon tile and the chip */
  color: string;
  value: ReactNode;
  chip?: ReactNode;
  label: string;
  /** a figure that filters the page is a button */
  onClick?: () => void;
  pressed?: boolean;
  title?: string;
  /** what the figure says when pointed at: the attributes from tip() */
  tip?: Record<string, string | undefined>;
};

/** The head every working page shares: its question, a thin rule, what the data is, and one strip of figures. */
export function Head14({ title, sub, kpis, label }: { title: ReactNode; sub: ReactNode; kpis: Kpi[]; label: string }) {
  return (
    <header className="h14">
      <BarHead title={title} sub={sub} />
      <section className="ks14" aria-label={label}>
        {kpis.map((k) => {
          const body = (
            <>
              <span className="ks14-ic" aria-hidden="true">
                {k.icon}
              </span>
              <span className="ks14-t">
                <span className="ks14-v num">
                  {k.value}
                  {k.chip && <span className="ks14-chip">{k.chip}</span>}
                </span>
                <span className="ks14-l">{k.label}</span>
              </span>
            </>
          );
          const style = { ['--kc' as string]: k.color };
          return k.onClick ? (
            <button key={k.label} style={style} onClick={k.onClick} aria-pressed={k.pressed} title={k.title} className={k.pressed ? 'is-on' : ''} {...k.tip}>
              {body}
            </button>
          ) : (
            <div key={k.label} style={style} title={k.title} {...k.tip}>
              {body}
            </div>
          );
        })}
      </section>
    </header>
  );
}
