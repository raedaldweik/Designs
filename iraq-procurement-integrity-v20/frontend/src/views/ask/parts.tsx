import { useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowRight, Building2, Check, ChevronDown, Database, Landmark, Satellite, ScanText } from 'lucide-react';
import { Money } from '../../components/ui';
import type { Answer, Figure, Lang } from '../../data/answers';
import { SOURCES, type Source } from '../../data/spend';
import type { Place } from '../../data/tour';
import { AR, tr } from '../../lib/i18n';
import { follow, toHash, useNav } from '../../lib/route';
import type { Playback } from './usePlayback';

/** the interface language, in the form the answers use */
export const UI: Lang = AR ? 'ar' : 'en';
export { reducedMotion } from './usePlayback';

/** the language a question was asked in, as a sentence says it: "in Arabic" · «بالعربية» */
export const langName = (l: Lang) => (l === 'ar' ? tr('in Arabic') : tr('in English'));
/** the tag beside a question asked in the other language */
export const askedTag = (l: Lang) => (l === 'ar' ? tr('Asked in Arabic') : tr('Asked in English'));
/** The time every answer's data was copied to the platform this morning. */
export const asOf = () => tr('As of 9 Dec 2026, 06:00');

export const hrefOf = (p: Place) => toHash(p.tab, p.id ?? null, p.sub ?? null, p.q);

/** A link to another page of the platform: a real address, opened in place on a plain click. */
export function GoLink({ to, className = '', children, label }: { to: Place; className?: string; children: ReactNode; label?: string }) {
  const { go } = useNav();
  return (
    <a className={className} href={hrefOf(to)} aria-label={label} onClick={(e) => follow(e, () => go(to.tab, to.id ?? null, to.sub ?? null, to.q))}>
      {children}
    </a>
  );
}

/** Scripted copy with **bold** spans and [n] citations. */
export function Cited({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[\d\])/g).filter(Boolean);
  return (
    <>
      {parts.map((s, i) => {
        if (s.startsWith('**')) return <b key={i}>{s.slice(2, -2)}</b>;
        const c = /^\[(\d)\]$/.exec(s);
        if (c)
          return (
            <sup key={i} className="ak9-cite">
              <span className="vh">{tr('source')} </span>
              {c[1]}
            </sup>
          );
        return <span key={i}>{s}</span>;
      })}
    </>
  );
}

/**
 * A place in the workspace that fills when its step is done. Until then it holds the outline of what will come,
 * named by the step that makes it, so the page can be seen building itself.
 */
export function Slot({ show, area, n, name, className = '', children, label }: { show: boolean; area: string; n: number; name: string; className?: string; children: ReactNode; label?: string }) {
  if (!show)
    return (
      <div className={`ak9-ghost ak9-at-${area}`} aria-hidden="true">
        <span title={name}>
          <i className="num">{n}</i>
          {label ?? name}
        </span>
      </div>
    );
  return (
    <section className={`ak9-slot ak9-at-${area} ${className}`} aria-label={label}>
      {children}
    </section>
  );
}

/** A panel's head: its title, what it holds, and anything on the end side. */
export function Head({ title, sub, end, n }: { title: ReactNode; sub?: ReactNode; end?: ReactNode; n?: number }) {
  return (
    <header className="ak9-ph">
      <h2>
        {n !== undefined && (
          <i className="ak9-ph-n num" aria-hidden="true">
            {n}
          </i>
        )}
        {title}
        {sub && <span>{sub}</span>}
      </h2>
      {end}
    </header>
  );
}

/** IQD 19.0 bn, with the decimals the figure is stated with */
function Fixed({ bn, d }: { bn: number; d: number }) {
  if (AR)
    return (
      <>
        {bn.toFixed(d)}
        <small className="unit">مليار د.ع</small>
      </>
    );
  return (
    <>
      <small>IQD</small>
      {bn.toFixed(d)}
      <small className="unit">bn</small>
    </>
  );
}

/** A headline figure on frosted glass. */
export function Tile({ f, i, lead }: { f: Figure; i: number; lead?: boolean }) {
  const txt = typeof f.value === 'string' && !/^[\d+−-]/.test(f.value);
  return (
    <div className={`glass ak9-tile ${lead ? 'is-lead' : ''}`} style={{ '--i': i } as CSSProperties}>
      <span className="ak9-tile-k">{f.label}</span>
      <b className={`ak9-tile-v num ${txt ? 'is-txt' : ''}`}>{typeof f.value === 'string' ? f.value : f.value.d !== undefined ? <Fixed bn={f.value.bn} d={f.value.d} /> : <Money bn={f.value.bn} />}</b>
      {f.note && <span className="ak9-tile-n">{f.note}</span>}
    </div>
  );
}

export type TraceStep = {
  title: string;
  /** a few words once the step is done: "14 rows · 41.4 MB · 2.3 s" */
  summary?: ReactNode;
  /** what the step did, opened from its row */
  detail?: (local: number, active: boolean) => ReactNode;
};

/**
 * How the answer was reached, as a list of steps that tick through while the answer assembles. The step being
 * worked on is open; once the answer is complete any step can be opened to see what it did.
 */
export function Trace({ steps, pb, start, head, foot, fill }: { steps: TraceStep[]; pb: Playback; start: number | null; head?: ReactNode; foot?: ReactNode; fill?: boolean }) {
  const [pick, setPick] = useState<number | null>(start);
  const open = pb.done ? pick : pb.step;
  const choose = (k: number) => {
    if (!pb.done) {
      pb.skip();
      setPick(k);
      return;
    }
    setPick((p) => (p === k ? null : k));
  };
  return (
    <section className={`panel ak9-trace ak9-at-trace ${fill ? 'is-fill' : ''}`} data-tour="ask-trace" aria-label={tr('How this was answered')}>
      <Head title={tr('How this was answered')} end={head} />
      <ol className={`ak9-steps ${fill ? '' : 'fit-scroll'}`} tabIndex={fill ? undefined : 0}>
        {steps.map((s, k) => {
          const state = pb.has(k) ? 'done' : pb.step === k ? 'active' : 'wait';
          const isOpen = open === k && !!s.detail && state !== 'wait';
          const mark = (
            <i className={`ak9-st is-${state}`} aria-hidden="true">
              {state === 'done' ? <Check size={12} strokeWidth={3} /> : <span className="num">{k + 1}</span>}
            </i>
          );
          const label = (
            <>
              {mark}
              <span className="ak9-step-t">
                <b>{s.title}</b>
                {state === 'done' && s.summary && <small>{s.summary}</small>}
                {state === 'active' && <small className="ak9-working">{tr('Working')}</small>}
                <span className="vh">{state === 'done' ? `, ${tr('done')}` : state === 'active' ? '' : `, ${tr('waiting')}`}</span>
              </span>
            </>
          );
          return (
            <li key={k} className={`ak9-step is-${state} ${isOpen ? 'is-open' : ''}`} style={{ '--p': state === 'active' ? pb.local : state === 'done' ? 1 : 0 } as CSSProperties}>
              {s.detail ? (
                <button type="button" className="ak9-step-b" aria-expanded={isOpen} aria-controls={`ak9-step-${k}`} disabled={state === 'wait'} onClick={() => choose(k)}>
                  {label}
                  <ChevronDown size={14} className="ak9-chev" aria-hidden="true" />
                </button>
              ) : (
                <div className="ak9-step-b">{label}</div>
              )}
              {s.detail && (
                // the open step can scroll on a short window, so it takes focus for the keyboard
                <div id={`ak9-step-${k}`} className="ak9-step-d" hidden={!isOpen} role="region" aria-label={s.title} tabIndex={isOpen ? 0 : undefined}>
                  {isOpen && s.detail(state === 'active' ? pb.local : 1, state === 'active')}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {foot && <footer className="ak9-trace-f">{foot}</footer>}
    </section>
  );
}

const SOURCE_ICON: Record<Source['kind'], typeof Database> = { system: Database, documents: ScanText, imagery: Satellite, registry: Building2, bank: Landmark };

/** The sources an answer used, with what was used of each. */
export function SourceList({ a }: { a: Answer }) {
  const list = a.sources.map((id) => SOURCES.find((s) => s.id === id)!).filter(Boolean);
  return (
    <ul className="ak9-srcs">
      {list.map((s) => {
        const I = SOURCE_ICON[s.kind];
        const used = a.sourceNote?.[s.id];
        return (
          <li key={s.id}>
            <I size={14} aria-hidden="true" />
            <span>
              <b>{used ?? s.name}</b>
              <small>
                {used ? s.name : s.records}
                {' · '}
                {s.refreshed}
              </small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Pages of the platform an answer leads to. */
export function Links({ a }: { a: Answer }) {
  return (
    <div className="ak9-links">
      {a.links.map((l, k) => (
        <GoLink key={l.label} to={l.to} className={`btn sm ${k === 0 ? 'gold' : 'ghost'}`}>
          {l.label}
          <ArrowRight size={13} className="flip" />
        </GoLink>
      ))}
    </div>
  );
}
