import type { CSSProperties, ReactNode } from 'react';
import { ArrowRight, Building2, CornerDownLeft, Database, Info, Landmark, Satellite, ScanText } from 'lucide-react';
import { Money, Rich } from '../../components/ui';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { answerById, type Answer, type AnswerId, type Lang } from '../../data/answers';
import { SOURCES, type Source } from '../../data/spend';
import { AR, tr } from '../../lib/i18n';
import { useNav } from '../../lib/route';
import { goTo } from './charts';

/** the interface language, in the form the answers use */
export const UI: Lang = AR ? 'ar' : 'en';
export const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** the language a question was asked in, as a sentence says it: "in Arabic" · «بالعربية» */
export const langName = (l: Lang) => (l === 'ar' ? tr('in Arabic') : tr('in English'));
/** the tag beside a question asked in the other language */
export const askedTag = (l: Lang) => (l === 'ar' ? tr('Asked in Arabic') : tr('Asked in English'));

/** The time every answer's data was copied to the platform this morning. */
export const asOf = () => tr('As of 9 Dec 2026, 06:00');

/**
 * One panel of the workspace. `area` places it in the grid; `i` is its place in the order the panels arrive,
 * which the build animation staggers by.
 */
export function WsPanel({ i, area, title, sub, right, className = '', children }: { i: number; area: string; title?: ReactNode; sub?: ReactNode; right?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <section className={`panel ask-p ask-at-${area} ${className}`} style={{ '--i': i } as CSSProperties}>
      {title && (
        <header className="ask-ph">
          <h2>
            {title}
            {sub && <span>{sub}</span>}
          </h2>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

/** The answer in a few sentences and its headline figures, across the top of the workspace. */
export function Strip({ a, i }: { a: Answer; i: number }) {
  return (
    <section className="panel ask-p ask-at-strip ask-strip" style={{ '--i': i } as CSSProperties} aria-label={tr('Answer')}>
      <div className="ask-lead">
        <p>
          <Rich text={a.lead ?? a.text} />
        </p>
        {a.caveat && (
          <p className="ask-caveat">
            <Info size={13} />
            <span>{a.caveat}</span>
          </p>
        )}
      </div>
      <dl className={`ask-figs n${a.figures.length}`}>
        {a.figures.map((f) => (
          <div key={f.label} className="ask-fig">
            <dt>{f.label}</dt>
            <dd className={`ask-fig-v num ${typeof f.value === 'string' && !/^\d/.test(f.value) ? 'is-txt' : ''}`}>{typeof f.value === 'string' ? f.value : <Money bn={f.value.bn} />}</dd>
            {f.note && <dd className="ask-fig-n">{f.note}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

const SOURCE_ICON: Record<Source['kind'], typeof Database> = { system: Database, documents: ScanText, imagery: Satellite, registry: Building2, bank: Landmark };
const bare = (s: Source) => /^[\d,.]+( M)?$/.test(s.records);
/** "4,180 records" where the count is bare; "1.24 million pages" as it stands */
const recordsOf = (s: Source) => (bare(s) ? (AR ? `${s.records} سجل` : `${s.records} records`) : s.records);

/** The sources an answer used, each opening the data sources page, with what was used of it. */
export function SourceList({ a }: { a: Answer }) {
  const tip = useChartTip();
  const { go } = useNav();
  const list = a.sources.map((id) => SOURCES.find((s) => s.id === id)!).filter(Boolean);
  return (
    <ul className="ask-src">
      {list.map((s) => {
        const I = SOURCE_ICON[s.kind];
        const used = a.sourceNote?.[s.id];
        return (
          <li key={s.id}>
            <button
              className="ask-src-b"
              {...markProps<HTMLButtonElement>(
                tip,
                () => (
                  <>
                    <b>{s.name}</b>
                    <span className="ak-tip-p">{s.holds}</span>
                    {used && <TipRow label={tr('Used here')} value={used} />}
                    <TipRow label={tr('Records')} value={s.records} />
                    <TipRow label={tr('Updated at source')} value={s.refreshed} />
                    <TipRow label={tr('Copied to the platform')} value={tr('Today 06:00')} />
                    <span className="tip-act">{tr('Select to open the data sources')}</span>
                  </>
                ),
                // named by what it shows, so the name holds the visible text
                { onSelect: () => go('data'), place: 'beside' },
              )}
            >
              <I size={14} aria-hidden="true" />
              <span>
                <b>{used ?? s.name}</b>{' '}
                <small className="num">{used ? s.name : recordsOf(s)}</small>
                <span className="vh">. {tr('Select to open the data sources')}</span>
              </span>
            </button>
          </li>
        );
      })}
      {tip.el}
    </ul>
  );
}

/** Pages of the platform the answer leads to. The first is the answer's main action. */
export function Links({ a, primary = true }: { a: Answer; primary?: boolean }) {
  const { go } = useNav();
  return (
    <div className="ask-links">
      {a.links.map((l, k) => (
        <button key={l.label} className={`btn sm ${primary && k === 0 ? 'primary' : ''}`} onClick={() => goTo(go, l.to)}>
          {l.label}
          <ArrowRight size={13} className="flip" />
        </button>
      ))}
    </div>
  );
}

/** Questions that follow on from this one, asked in the interface language. */
export function AskNext({ ids, onAsk }: { ids: AnswerId[]; onAsk: (id: AnswerId, lang?: Lang) => void }) {
  return (
    <section className="ask-nextq" aria-label={tr('Ask next')}>
      <h3>{tr('Ask next')}</h3>
      {ids.map((id) => (
        <button key={id} onClick={() => onAsk(id, UI)}>
          <CornerDownLeft size={12} className="flip" />
          <span>{answerById(id)!.q[UI]}</span>
        </button>
      ))}
    </section>
  );
}
