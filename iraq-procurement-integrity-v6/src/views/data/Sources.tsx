import { useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowRight, Building2, CalendarClock, Database, FileSearch, FileText, Image as ImageIcon, KeyRound, Landmark, MessagesSquare, Satellite, ScrollText, Server, UserCheck, Wallet, Waypoints,
} from 'lucide-react';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { SOURCES, type Source } from '../../data/spend';
import { CHECK_IDS, KEY_IDS, KEY_LABEL, ROLES, SOURCE_META, type CheckId, type SourceMeta } from '../../data/foundation';
import { fmtInt } from '../../lib/format';
import { tr } from '../../lib/i18n';
import { follow, toHash, useNav, type Query, type Section } from '../../lib/route';
import { CheckMark, curve, dirOf, facing, pct1, relRect, useReducedMotion, type Rect } from './shared';

const KIND_ICON: Record<Source['kind'], typeof Server> = { system: Server, documents: FileText, imagery: ImageIcon, registry: Building2, bank: Landmark };

const CHECK_LABEL: Record<CheckId, string> = {
  complete: tr('Completeness'),
  dupes: tr('Duplicates'),
  fresh: tr('Freshness'),
  format: tr('Formats'),
};

/** what one check found on one source at this morning's load */
function checkNote(c: CheckId, m: SourceMeta): { ok: boolean; text: string } {
  if (m.warn?.check === c) return { ok: false, text: m.warn.title };
  if (c === 'complete') return { ok: true, text: tr('{p} of rows complete', { p: pct1(m.quality) }) };
  if (c === 'dupes') return { ok: true, text: m.dupes ? tr('{n} duplicates removed', { n: fmtInt(m.dupes) }) : tr('No duplicates') };
  if (c === 'fresh') return { ok: true, text: tr('Loaded at {t}, on schedule', { t: m.loaded }) };
  return { ok: true, text: tr('Dates, amounts and numbers valid') };
}

const DUPES = Object.values(SOURCE_META).reduce((a, m) => a + m.dupes, 0);
const WARNED = SOURCES.filter((s) => SOURCE_META[s.id].warn);
/** the four checks across all sources, as the joining stage reports them */
const HUB_CHECKS: { id: CheckId; ok: boolean; value: string }[] = [
  { id: 'complete', ok: WARNED.length === 0, value: WARNED.length ? tr('1 warning') : tr('All passed') },
  { id: 'dupes', ok: true, value: tr('{n} removed', { n: fmtInt(DUPES) }) },
  { id: 'fresh', ok: true, value: tr('10 of 10 on time') },
  { id: 'format', ok: true, value: tr('All passed') },
];

const USE_LINKS: { tab: Section; label: string; note: string; icon: typeof Wallet }[] = [
  { tab: 'spending', label: tr('Spending'), note: tr('Budget and payments'), icon: Wallet },
  { tab: 'projects', label: tr('Projects'), note: tr('Paid against imagery'), icon: Satellite },
  { tab: 'tender', label: tr('Tenders'), note: tr('Bids and prices'), icon: FileSearch },
  { tab: 'networks', label: tr('Suppliers'), note: tr('Companies and links'), icon: Waypoints },
  { tab: 'ask', label: tr('Ask'), note: tr('Arabic or English'), icon: MessagesSquare },
];

type Geo = { w: number; h: number; src: Rect[]; hub: Rect; uses: Rect[] };

/** The ten sources, the stage that checks and joins them, and the pages that use the result. */
function Flow({ sel, onPick }: { sel: string; onPick: (id: string) => void }) {
  const { go } = useNav();
  const box = useRef<HTMLDivElement>(null);
  const [geo, setGeo] = useState<Geo | null>(null);
  const reduced = useReducedMotion();
  const tip = useChartTip();

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const o = el.getBoundingClientRect();
      const hub = el.querySelector('[data-hub]');
      if (!hub) return;
      setGeo({
        w: o.width,
        h: o.height,
        src: [...el.querySelectorAll('[data-src]')].map((n) => relRect(n, o)),
        hub: relRect(hub, o),
        uses: [...el.querySelectorAll('[data-use]')].map((n) => relRect(n, o)),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.querySelectorAll('[data-src], [data-hub], [data-use]').forEach((n) => ro.observe(n));
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, []);

  const selKeys = SOURCE_META[sel].keys;
  const n = SOURCES.length;
  const inPaths = geo
    ? geo.src.map((r, i) => {
        const hx = geo.hub.x + geo.hub.w / 2;
        const y2 = geo.hub.y + geo.hub.h * (0.14 + (0.72 * i) / (n - 1));
        return curve(facing(r, hx), r.y + r.h / 2, facing(geo.hub, r.x + r.w / 2), y2);
      })
    : [];
  const outPaths = geo
    ? geo.uses.map((r, i) => {
        const y1 = geo.hub.y + geo.hub.h * (0.3 + (0.4 * i) / Math.max(1, geo.uses.length - 1));
        return curve(facing(geo.hub, r.x + r.w / 2), y1, facing(r, geo.hub.x + geo.hub.w / 2), r.y + r.h / 2);
      })
    : [];

  return (
    <div className="dt-flow" ref={box}>
      {geo && (
        <svg className="dt-links" width={geo.w} height={geo.h} aria-hidden="true">
          {inPaths.map((d, i) => (
            <path key={`i${i}`} d={d} className={SOURCES[i].id === sel ? 'on' : ''} />
          ))}
          {outPaths.map((d, i) => (
            <path key={`o${i}`} d={d} className="out" />
          ))}
          {!reduced && (
            <g className="dt-dots">
              {inPaths.map((d, i) => (
                <circle key={`di${i}`} r={SOURCES[i].id === sel ? 2.6 : 2} className={SOURCES[i].id === sel ? 'on' : ''}>
                  <animateMotion dur="3.4s" begin={`-${((i * 1.37) % 3.4).toFixed(2)}s`} repeatCount="indefinite" path={d} />
                </circle>
              ))}
              {outPaths.map((d, i) => (
                <circle key={`do${i}`} r={2.2} className="out">
                  <animateMotion dur="2.6s" begin={`-${((i * 0.9) % 2.6).toFixed(2)}s`} repeatCount="indefinite" path={d} />
                </circle>
              ))}
            </g>
          )}
        </svg>
      )}

      {/* the reading-start column: where the data comes from */}
      <div className="dt-col dt-col-src">
        <div className="dt-cap dt-cap-src">
          <span>{tr('10 systems, each kept by its owner')}</span>
          <span>{tr('Last load · quality')}</span>
        </div>
        <ul className="dt-srcs">
          {SOURCES.map((s) => {
            const m = SOURCE_META[s.id];
            const I = KIND_ICON[s.kind];
            const on = s.id === sel;
            const node = () => (
              <>
                <b>{s.name}</b>
                <div className="dt-tip-sub">{m.owner}</div>
                {CHECK_IDS.map((c) => {
                  const r = checkNote(c, m);
                  return <TipRow key={c} label={CHECK_LABEL[c]} value={r.ok ? r.text : tr('Warning: {x}', { x: r.text })} on={!r.ok} />;
                })}
                <div className="tip-act">{on ? tr('Shown in the detail') : tr('Select to see this source')}</div>
              </>
            );
            return (
              <li key={s.id}>
                <button data-src className={`dt-src ${on ? 'on' : ''} ${m.warn ? 'has-warn' : ''}`} aria-pressed={on} {...markProps<HTMLButtonElement>(tip, node, { place: 'beside', onSelect: () => onPick(s.id) })}>
                  <span className="dt-src-ic" aria-hidden="true">
                    <I size={14} strokeWidth={1.9} />
                  </span>
                  <span className="dt-src-main">
                    <b>{s.name}</b>
                    <span className="dt-src-meta">
                      <span className="num">{m.count}</span>
                      <i aria-hidden="true">·</i>
                      <span>{s.refreshed}</span>
                    </span>
                  </span>
                  <span className="dt-src-end">
                    <span className="dt-src-t">
                      <span className="vh">{tr('Last load today')}</span>
                      <span className="num">{m.loaded}</span>
                    </span>
                    <span className={`dt-q ${m.warn ? 'warn' : 'ok'}`}>
                      <CheckMark ok={!m.warn} size={12} />
                      <span className="num">{pct1(m.quality)}</span>
                      {m.warn && <span className="vh">{tr('1 warning')}</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* the middle: checks and the keys the sources share */}
      <div className="dt-col dt-col-hub">
        <div className="dt-cap">{tr('Checked and joined')}</div>
        <div className="dt-hub" data-hub>
          <header>
            <b>{tr('This morning’s load')}</b>
            <span className="num">06:00</span>
          </header>
          <ul className="dt-checks">
            {HUB_CHECKS.map((c) => {
              const node = () => (
                <>
                  <b>{CHECK_LABEL[c.id]}</b>
                  {SOURCES.map((s) => {
                    const r = checkNote(c.id, SOURCE_META[s.id]);
                    return <TipRow key={s.id} label={s.name} value={r.ok ? r.text : tr('Warning: {x}', { x: r.text })} on={!r.ok} />;
                  })}
                </>
              );
              return (
                <li key={c.id} className={c.ok ? '' : 'is-warn'} {...markProps<HTMLLIElement>(tip, node, { place: 'beside' })}>
                  <CheckMark ok={c.ok} />
                  <span>{CHECK_LABEL[c.id]}</span>
                  <b className="num">{c.value}</b>
                </li>
              );
            })}
          </ul>
          <div className="dt-hub-sub">{tr('Joined on')}</div>
          <ul className="dt-keys">
            {KEY_IDS.map((k) => {
              const on = selKeys.includes(k);
              return (
                <li key={k} className={on ? 'on' : ''}>
                  <KeyRound size={12} strokeWidth={2} aria-hidden="true" />
                  {KEY_LABEL[k]}
                  {on && <span className="vh">{tr('(used by the selected source)')}</span>}
                </li>
              );
            })}
          </ul>
          <footer className="dt-hub-out">
            <Database size={15} strokeWidth={1.9} aria-hidden="true" />
            <span>
              <b>{tr('One governed record')}</b>
              <small>{tr('Access by role, every query logged')}</small>
            </span>
          </footer>
        </div>
      </div>

      {/* the reading-end column: the pages built on it */}
      <div className="dt-col dt-col-uses">
        <div className="dt-cap">{tr('Used by')}</div>
        <ul className="dt-uses">
          {USE_LINKS.map((u) => (
            <li key={u.tab}>
              <a data-use href={toHash(u.tab)} onClick={(e) => follow(e, () => go(u.tab))}>
                <u.icon size={15} strokeWidth={1.9} aria-hidden="true" />
                <span>
                  <b>{u.label}</b>
                  <small>{u.note}</small>
                </span>
                <ArrowRight size={13} className="flip" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </div>
      {tip.el}
    </div>
  );
}

/** One source in full: who keeps it, what it holds, how it joins, a record from it and what the checks found. */
function Detail({ id }: { id: string }) {
  const { stay } = useNav();
  const s = SOURCES.find((x) => x.id === id)!;
  const m = SOURCE_META[id];
  const I = KIND_ICON[s.kind];
  return (
    <section className="panel dt-detail fit-grow" aria-labelledby="dt-detail-h">
      <header className="ph">
        <span className="dt-detail-ic" aria-hidden="true">
          <I size={15} strokeWidth={1.9} />
        </span>
        <h2 id="dt-detail-h">{s.name}</h2>
        <span className="sp" />
        <span className={`dt-q ${m.warn ? 'warn' : 'ok'}`}>
          <CheckMark ok={!m.warn} size={12} />
          <span className="num">{pct1(m.quality)}</span>
        </span>
      </header>
      <div className="dt-detail-body fit-scroll" tabIndex={0} aria-label={tr('Detail of {x}', { x: s.name })}>
        <p className="dt-owner">
          <Landmark size={13} strokeWidth={1.9} aria-hidden="true" />
          <span>
            {tr('Kept by')} <b>{m.owner}</b>
          </span>
        </p>
        <dl className="dt-facts">
          <div>
            <dt>{tr('Records')}</dt>
            <dd className="num">{m.count}</dd>
          </div>
          <div>
            <dt>{tr('Copied')}</dt>
            <dd>{s.refreshed}</dd>
          </div>
          <div>
            <dt>{tr('Last load')}</dt>
            <dd>
              {tr('Today')} <span className="num">{m.loaded}</span>
            </dd>
          </div>
        </dl>
        <p className="dt-holds">{s.holds}</p>
        {m.warn && (
          <div className="dt-warnbox" role="note">
            <CheckMark ok={false} size={14} />
            <span>
              <b>{m.warn.title}</b>
              {m.warn.text}
            </span>
          </div>
        )}
        <h3>{tr('Key fields')}</h3>
        <ul className="dt-chips">
          {m.fields.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <h3>{tr('Joins on')}</h3>
        <ul className="dt-chips is-keys">
          {m.keys.map((k) => (
            <li key={k}>
              <KeyRound size={11} strokeWidth={2.2} aria-hidden="true" />
              {KEY_LABEL[k]}
            </li>
          ))}
        </ul>
        <h3>{tr('Sample record')}</h3>
        <dl className="dt-sample">
          {m.sample.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>
                <bdi dir={dirOf(v)}>{v}</bdi>
              </dd>
            </div>
          ))}
        </dl>
        <h3>{tr('Checks at this morning’s load')}</h3>
        <ul className="dt-checklist">
          {CHECK_IDS.map((c) => {
            const r = checkNote(c, m);
            return (
              <li key={c} className={r.ok ? '' : 'is-warn'}>
                <CheckMark ok={r.ok} />
                <b>{CHECK_LABEL[c]}</b>
                <span>{r.ok ? r.text : tr('Warning: {x}', { x: r.text })}</span>
              </li>
            );
          })}
        </ul>
        {m.more && (
          <button className="btn sm dt-more" onClick={() => stay('data', m.more)}>
            {m.more === 'reading' ? tr('See how a document is read') : tr('See how records are matched')}
            <ArrowRight size={12} className="flip" />
          </button>
        )}
      </div>
    </section>
  );
}

const RULES: { icon: typeof Landmark; text: string; short: string }[] = [
  { icon: Landmark, text: tr('Each source stays with its ministry'), short: tr('Kept by its ministry') },
  { icon: CalendarClock, text: tr('A copy is taken on a schedule'), short: tr('Copied on a schedule') },
  { icon: UserCheck, text: tr('Each person sees what their role allows'), short: tr('Access by role') },
  { icon: ScrollText, text: tr('Every query and answer is logged'), short: tr('Every query logged') },
];

export function Sources({ q }: { q: Query }) {
  const { stay } = useNav();
  const sel = SOURCES.find((s) => s.id === q.s)?.id ?? 'payments';
  return (
    <div className="dt-body fit-grow">
      <section className="panel dt-main" data-tour="data-sources" aria-labelledby="dt-flow-h">
        <header className="ph">
          <h2 id="dt-flow-h">
            {tr('From 10 systems to one record')}
            <span className="sub">{tr('Select a source to see what it holds and how it was checked')}</span>
          </h2>
        </header>
        <Flow sel={sel} onPick={(id) => stay('data', null, null, { s: id })} />
        <footer className="dt-rules">
          {RULES.map((r) => (
            <span key={r.text}>
              <r.icon size={13} strokeWidth={1.9} aria-hidden="true" />
              <span className="dt-rule-l">{r.text}</span>
              <span className="dt-rule-s">{r.short}</span>
            </span>
          ))}
        </footer>
      </section>
      <div className="dt-side">
        <Detail id={sel} />
        <section className="panel dt-access" aria-labelledby="dt-access-h">
          <header className="ph">
            <h2 id="dt-access-h">{tr('Access by role')}</h2>
          </header>
          <ul className="dt-roles">
            {ROLES.map((r) => (
              <li key={r.name}>
                <b>{r.name}</b>
                <span>{r.sees}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
