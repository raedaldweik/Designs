import { Fragment, type ReactNode } from 'react';
import {
  ArrowDown, ArrowRight, CalendarClock, Check, Footprints, Hash, KeyRound, Landmark, MapPin, ScrollText, UserCheck, UserRound, Wrench, X, type LucideIcon,
} from 'lucide-react';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import {
  CERT_DUE, CERT_LINES, CERT_TOTAL, CHECK_IDS, DOC_FIELDS, FIXED, KEY_IDS, KEY_LABEL, LOAD, LOAD_BY_SOURCE, OUTPUTS, QC_EXAMPLES, RAW, ROLES, SOURCE_META, SOURCE_SHORT,
  SOURCE_STEPS, STEP_IDS, STEP_LABEL, STEP_NOTE, TO_PERSON, WASIT_BUDGET_LINE, WASIT_TENDER, WS_COMPANY, WS_EVIDENCE, WS_SPELLINGS, AUTO_SHARE, OUT_IDS,
  type CheckId, type EvidenceId, type OutId, type RawCell, type SourceMeta, type StepId,
} from '../../data/foundation';
import { SOURCES } from '../../data/spend';
import { EXPOSURE, WASIT } from '../../data/story';
import { fmtInt, fmtPct, iqd } from '../../lib/format';
import { AR, tr } from '../../lib/i18n';
import { follow, toHash, useNav } from '../../lib/route';
import { CheckMark, dirOf, isAr, pct1 } from './shared';
import { idOf, iqdFull, kindOf, OUT_ICON, OUT_TO, SRC_ICON, STEP_ICON, WASIT_OUTS, type NodeKey } from './flowModel';

export type InspectorProps = {
  sel: NodeKey | null;
  tracing: boolean;
  onPick: (k: NodeKey | null) => void;
  onHover: (k: NodeKey | null) => void;
  onPathHot: (n: number | null) => void;
  onTrace: (on: boolean) => void;
};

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

const EV_ICON: Record<EvidenceId, LucideIcon> = { reg: Hash, dir: UserRound, addr: MapPin, acct: Landmark };
const RULES: { icon: LucideIcon; text: string }[] = [
  { icon: Landmark, text: tr('Each source stays with the ministry that owns it') },
  { icon: CalendarClock, text: tr('A copy is taken on a schedule') },
  { icon: UserCheck, text: tr('Each person sees what their role allows') },
  { icon: ScrollText, text: tr('Every query and answer is logged') },
];
const sourceById = (id: string) => SOURCES.find((s) => s.id === id)!;
const CONTRACT = WASIT.contract ?? '';

/* ───────────── small parts ───────────── */

function Illus({ label = tr('Illustrative') }: { label?: string }) {
  return <span className="df-illus">{label}</span>;
}

/** A link chip to another node of the flow: lights it on hover, opens it on click. */
function NodeChip({ k, label, icon: I, onPick, onHover }: { k: NodeKey; label: string; icon: LucideIcon; onPick: (k: NodeKey) => void; onHover: (k: NodeKey | null) => void }) {
  return (
    <li>
      <button className="df-chip" onClick={() => onPick(k)} onMouseEnter={() => onHover(k)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(k)} onBlur={() => onHover(null)}>
        <I size={12} strokeWidth={2} aria-hidden="true" />
        {label}
      </button>
    </li>
  );
}

function OpenLink({ o, primary, label }: { o: OutId; primary?: boolean; label?: string }) {
  const { go } = useNav();
  const t = OUT_TO[o];
  return (
    <a className={`btn sm ${primary ? 'primary' : 'gold'}`} href={toHash(t.tab, t.id, t.sub, t.q)} onClick={(e) => follow(e, () => go(t.tab, t.id ?? null, t.sub ?? null, t.q))}>
      {label ?? tr('Open {p}', { p: OUTPUTS[o].page })}
      <ArrowRight size={12} className="flip" aria-hidden="true" />
    </a>
  );
}

/** passed, fixed, sent to a person: one bar, each part readable on hover and from the keyboard */
function LoadBar() {
  const tip = useChartTip();
  const parts = [
    { id: 'pass', label: tr('Passed as they came'), n: LOAD.passed },
    { id: 'fix', label: tr('Fixed automatically'), n: LOAD.fixed },
    { id: 'person', label: tr('Sent to a person'), n: LOAD.person },
  ];
  return (
    <div className="df-load">
      <div className="df-load-bar" role="group" aria-label={tr('Rows checked this morning')}>
        {parts.map((p) => (
          <span
            key={p.id}
            className={`df-load-seg ${p.id}`}
            style={{ flexGrow: Math.max(p.n, LOAD.rows * 0.012) }}
            {...markProps<HTMLSpanElement>(
              tip,
              () => (
                <>
                  <b>{p.label}</b>
                  <TipRow label={tr('Rows')} value={fmtInt(p.n)} />
                  <TipRow label={tr('Share of rows checked')} value={pct1(p.n / LOAD.rows)} />
                </>
              ),
              { role: 'img', label: `${p.label}: ${fmtInt(p.n)}` },
            )}
          />
        ))}
      </div>
      <dl className="df-load-key">
        {parts.map((p) => (
          <div key={p.id}>
            <dt>
              <i className={p.id} aria-hidden="true" />
              {p.label}
            </dt>
            <dd className="num">{fmtInt(p.n)}</dd>
          </div>
        ))}
      </dl>
      {tip.el}
    </div>
  );
}

function RawValue({ c }: { c: RawCell }) {
  const v = typeof c === 'string' ? c : c.v;
  if (!v) return <span className="df-raw-blank">{tr('(blank)')}</span>;
  return (
    <bdi dir={dirOf(v)} lang={isAr(v) ? 'ar' : undefined}>
      {v}
    </bdi>
  );
}

/** Records as they arrive, one delimited line each, untouched; the values the checks fixed or held are marked
    and explained below. A line reads left to right in both languages, as the systems send it. */
function RawTable({ id }: { id: string }) {
  const raw = RAW[id];
  const notes = raw.rows.flat().filter((c): c is Exclude<RawCell, string> => typeof c !== 'string');
  let n = 0;
  // the separator sits between spaces, so a long line breaks there and never inside a value
  const sep = (j: number) =>
    j > 0 && (
      <>
        {' '}
        <i className="df-raw-sep" aria-hidden="true">
          |
        </i>{' '}
      </>
    );
  return (
    <>
      <div className="df-raw" dir="ltr">
        <div className="df-raw-h" aria-hidden="true">
          {raw.cols.map((c, j) => (
            <Fragment key={c}>
              {sep(j)}
              <span>
                <bdi dir={dirOf(c)}>{c}</bdi>
              </span>
            </Fragment>
          ))}
        </div>
        <ol aria-label={`${tr('Records as they arrive')}: ${raw.cols.join(', ')}`}>
          {raw.rows.map((r, i) => (
            <li key={i}>
              {r.map((c, j) => {
                if (typeof c === 'string')
                  return (
                    <Fragment key={j}>
                      {sep(j)}
                      <span>
                        <RawValue c={c} />
                      </span>
                    </Fragment>
                  );
                n += 1;
                return (
                  <Fragment key={j}>
                    {sep(j)}
                    <span className={`df-raw-v is-${c.flag}`}>
                      <RawValue c={c} />
                      <sup className="num">{n}</sup>
                    </span>
                  </Fragment>
                );
              })}
            </li>
          ))}
        </ol>
      </div>
      {notes.length > 0 && (
        <ol className="df-raw-notes">
          {notes.map((c, i) => (
            <li key={i} className={`is-${c.flag}`}>
              <span className="num df-raw-n">{i + 1}</span>
              {c.flag === 'fix' ? <Wrench size={12} strokeWidth={2.2} aria-hidden="true" /> : <UserCheck size={12} strokeWidth={2.2} aria-hidden="true" />}
              <span>
                <span className="vh">{c.flag === 'fix' ? tr('Fixed automatically') : tr('Sent to a person')}: </span>
                {c.note}
              </span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/** what came in, and what the step made of it: one above the other, or side by side when both are short */
function BeforeAfter({ before, after, beforeLabel = tr('As it came'), afterLabel = tr('After'), row }: { before: ReactNode; after: ReactNode; beforeLabel?: string; afterLabel?: string; row?: boolean }) {
  return (
    <div className={`df-ba ${row ? 'is-row' : ''}`}>
      <div className="df-ba-box is-before">
        <span className="df-ba-l">{beforeLabel}</span>
        {before}
      </div>
      {row ? <ArrowRight size={14} className="flip df-ba-arrow" aria-hidden="true" /> : <ArrowDown size={14} className="df-ba-arrow" aria-hidden="true" />}
      <div className="df-ba-box is-after">
        <span className="df-ba-l">{afterLabel}</span>
        {after}
      </div>
    </div>
  );
}

function Rules() {
  return (
    <ul className="df-rules">
      {RULES.map((r) => (
        <li key={r.text}>
          <r.icon size={13} strokeWidth={1.9} aria-hidden="true" />
          {r.text}
        </li>
      ))}
    </ul>
  );
}

/* ───────────── what each node shows ───────────── */

function LoadView({ onTrace }: { onTrace: (on: boolean) => void }) {
  return (
    <>
      <p className="df-lede">{tr('10 systems copied, checked and joined since 06:00. Every page of this platform reads the joined record.')}</p>
      <h3>{tr('Rows checked this morning')}</h3>
      <LoadBar />
      <div className="df-try">
        <Footprints size={16} strokeWidth={1.9} aria-hidden="true" />
        <span>
          <b>{tr('Follow one record')}</b>
          {tr('Completion certificate 6 of the Wasit irrigation contract, from its scan to the pages that use it.')}
        </span>
        <button className="btn sm gold" onClick={() => onTrace(true)}>
          {tr('Follow the Wasit certificate')}
        </button>
      </div>
      <h3>{tr('Rules')}</h3>
      <Rules />
      <p className="df-hint">{tr('Select a source, a step or a page in the flow to see it here.')}</p>
    </>
  );
}

function SourceView({ id, onPick, onHover }: { id: string; onPick: (k: NodeKey) => void; onHover: (k: NodeKey | null) => void }) {
  const { stay } = useNav();
  const s = sourceById(id);
  const m = SOURCE_META[id];
  const raw = RAW[id];
  const outs = OUT_IDS.filter((o) => OUTPUTS[o].feeds.includes(id));
  return (
    <>
      <p className="df-owner">
        <Landmark size={13} strokeWidth={1.9} aria-hidden="true" />
        <span>
          {tr('Owned by')}: <b>{m.owner}</b>
        </span>
      </p>
      <dl className="df-facts">
        <div>
          <dt>{tr('Rows')}</dt>
          <dd className="num">{m.count}</dd>
        </div>
        <div>
          <dt>{tr('Copied')}</dt>
          <dd>{s.refreshed}</dd>
        </div>
        <div>
          <dt>{tr('Last copy')}</dt>
          <dd>
            {tr('Today')} <span className="num">{m.loaded}</span>
          </dd>
        </div>
        <div>
          <dt>{tr('This morning')}</dt>
          <dd className="num">{fmtInt(LOAD_BY_SOURCE[id])}</dd>
        </div>
      </dl>
      <p className="df-note">
        <Landmark size={13} strokeWidth={1.9} aria-hidden="true" />
        {tr('Stays with the ministry that owns it; a copy is taken on a schedule.')}
      </p>
      <h3>
        {tr('As it arrives')}
        <span>{raw.as}</span>
      </h3>
      <RawTable id={id} />
      {m.warn && (
        <div className="df-warnbox" role="note">
          <CheckMark ok={false} size={14} />
          <span>
            <b>{m.warn.title}</b>
            {m.warn.text}
          </span>
        </div>
      )}
      <h3>{tr('Passes through')}</h3>
      <ul className="df-chips">
        {SOURCE_STEPS[id].map((t) => (
          <NodeChip key={t} k={`step.${t}`} label={STEP_LABEL[t]} icon={STEP_ICON[t]} onPick={onPick} onHover={onHover} />
        ))}
      </ul>
      <h3>{tr('Joins on')}</h3>
      <ul className="df-chips is-keys">
        {m.keys.map((k) => (
          <li key={k}>
            <KeyRound size={11} strokeWidth={2.2} aria-hidden="true" />
            {KEY_LABEL[k]}
          </li>
        ))}
      </ul>
      <h3>{tr('Used by')}</h3>
      <ul className="df-chips">
        {outs.map((o) => (
          <NodeChip key={o} k={`out.${o}`} label={OUTPUTS[o].page} icon={OUT_ICON[o]} onPick={onPick} onHover={onHover} />
        ))}
      </ul>
      <h3>{tr('Checks at this morning’s load')}</h3>
      <ul className="df-checklist">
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
        <button className="btn sm gold df-more" onClick={() => stay('data', m.more)}>
          {m.more === 'reading' ? tr('See how a document is read') : tr('See how records are matched')}
          <ArrowRight size={12} className="flip" aria-hidden="true" />
        </button>
      )}
    </>
  );
}

function IngestView({ onPick, onHover }: { onPick: (k: NodeKey) => void; onHover: (k: NodeKey | null) => void }) {
  const order = [...SOURCES].sort((a, b) => SOURCE_META[a.id].loaded.localeCompare(SOURCE_META[b.id].loaded));
  return (
    <>
      <p className="df-note">
        <Landmark size={13} strokeWidth={1.9} aria-hidden="true" />
        {tr('Each source stays with the ministry that owns it. A copy is taken on a schedule; nothing is changed at the source.')}
      </p>
      <h3>{tr('Before and after')}</h3>
      <BeforeAfter
        before={
          <code className="df-line" dir="ltr">
            MOA/INV/2026/0418 | <bdi dir="rtl" lang="ar">منظومات الري بالرش - واسط</bdi> | 8000000000 | 6,600,000,000
          </code>
        }
        after={
          <dl className="df-kv">
            <div>
              <dt>{KEY_LABEL.budget}</dt>
              <dd className="num">{WASIT_BUDGET_LINE}</dd>
            </div>
            <div>
              <dt>{tr('Allocation')}</dt>
              <dd className="num">{iqdFull(8_000_000_000)}</dd>
            </div>
            <div>
              <dt>{tr('Released to date')}</dt>
              <dd className="num">{iqdFull(6_600_000_000)}</dd>
            </div>
            <div>
              <dt>{tr('Source')}</dt>
              <dd>{tr('{s}, copied today at {t}', { s: SOURCE_SHORT.budget, t: SOURCE_META.budget.loaded })}</dd>
            </div>
            <div>
              <dt>{tr('Original')}</dt>
              <dd>{tr('Kept as it came')}</dd>
            </div>
          </dl>
        }
      />
      <h3>{tr('This morning’s copies')}</h3>
      <ul className="df-rows">
        {order.map((s) => (
          <li key={s.id}>
            <button onClick={() => onPick(`src.${s.id}`)} onMouseEnter={() => onHover(`src.${s.id}`)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(`src.${s.id}`)} onBlur={() => onHover(null)}>
              <span className="num df-rows-t">{SOURCE_META[s.id].loaded}</span>
              <span className="df-rows-n">{SOURCE_SHORT[s.id]}</span>
              <span className="df-rows-s">{s.refreshed}</span>
              <b className="num">{fmtInt(LOAD_BY_SOURCE[s.id])}</b>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function QualityView({ onPick, onHover }: { onPick: (k: NodeKey) => void; onHover: (k: NodeKey | null) => void }) {
  return (
    <>
      <h3 className="df-h3-first">{tr('Rows checked this morning')}</h3>
      <LoadBar />
      <h3>{tr('Before and after')}</h3>
      <ul className="df-qc">
        {QC_EXAMPLES.map((x, i) => (
          <li key={i} className={`is-${x.flag}`}>
            <span className="df-qc-ref">
              <b className="num">{x.ref}</b> · {SOURCE_SHORT[x.source]} · {x.field}
            </span>
            <span className="df-qc-row">
              <span className="df-qc-b num">
                <bdi dir={dirOf(x.before)}>{x.before}</bdi>
              </span>
              <ArrowRight size={12} className="flip" aria-hidden="true" />
              <span className="df-qc-a">
                {x.flag === 'fix' ? <Wrench size={12} strokeWidth={2.2} aria-hidden="true" /> : <UserCheck size={12} strokeWidth={2.2} aria-hidden="true" />}
                <bdi dir={dirOf(x.after)}>{x.after}</bdi>
              </span>
            </span>
            <span className="df-qc-why">{x.why}</span>
          </li>
        ))}
      </ul>
      <div className="df-two">
        <div>
          <h3>{tr('Fixed automatically')}</h3>
          <ul className="df-tally">
            {FIXED.map((x) => (
              <li key={x.label}>
                <span>{x.label}</span>
                <b className="num">{fmtInt(x.n)}</b>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>{tr('Sent to a person')}</h3>
          <ul className="df-tally">
            {TO_PERSON.map((x) => (
              <li key={x.label}>
                <span>{x.label}</span>
                <b className="num">{fmtInt(x.n)}</b>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <h3>{tr('Quality by source')}</h3>
      <ul className="df-rows">
        {SOURCES.map((s) => {
          const m = SOURCE_META[s.id];
          return (
            <li key={s.id}>
              <button onClick={() => onPick(`src.${s.id}`)} onMouseEnter={() => onHover(`src.${s.id}`)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(`src.${s.id}`)} onBlur={() => onHover(null)}>
                <span className="df-rows-n">{SOURCE_SHORT[s.id]}</span>
                <span className="df-rows-s">{m.warn ? m.warn.title : tr('All passed')}</span>
                <b className={`num df-q ${m.warn ? 'warn' : ''}`}>
                  <CheckMark ok={!m.warn} size={12} />
                  {pct1(m.quality)}
                </b>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** a strip of the certificate's table, as scanned: the printed line the field was read from */
function ScanStrip() {
  const l = CERT_LINES[0];
  return (
    <div className="df-scan" dir="rtl" lang="ar">
      <span>1</span>
      <span>{l.desc}</span>
      <span>{l.unit}</span>
      <span className="df-scan-hot">{fmtInt(l.qty)}</span>
      <span>{fmtInt(l.price)}</span>
    </div>
  );
}

function ExtractView() {
  const { stay } = useNav();
  const line = CERT_LINES[0];
  const hand = DOC_FIELDS.find((x) => x.hand)!;
  return (
    <>
      <h3 className="df-h3-first">
        {tr('Before and after')}
        <span>{tr('Certificate 6, line 1')}</span>
      </h3>
      <BeforeAfter
        beforeLabel={tr('The scan')}
        afterLabel={tr('The field')}
        before={<ScanStrip />}
        after={
          <span className="df-field">
            <span>{tr('Pivot units installed')}</span>
            <b className="num">{fmtInt(line.qty)}</b>
            <span className="df-conf">
              {tr('Confidence {c}', { c: line.conf.toFixed(2) })} <Illus />
            </span>
          </span>
        }
      />
      <BeforeAfter
        row
        beforeLabel={tr('Handwritten')}
        afterLabel={tr('Sent to a person')}
        before={
          <span className="df-hand" dir="rtl" lang="ar">
            {hand.read}
          </span>
        }
        after={
          <span className="df-field">
            <span>{hand.label}</span>
            <b>{tr('2 Dec 2026 or 7 Dec 2026')}</b>
            <span className="df-conf">
              {tr('Confidence {c}', { c: hand.conf.toFixed(2) })} <Illus />
            </span>
          </span>
        }
      />
      <p className="df-note">
        <UserCheck size={13} strokeWidth={1.9} aria-hidden="true" />
        {tr('A reading the model is unsure of goes to a person. Each field keeps a link to its place on the page.')}
      </p>
      <h3>{tr('Pages read')}</h3>
      <dl className="df-facts">
        <div>
          <dt>{tr('This morning')}</dt>
          <dd className="num">{fmtInt(LOAD_BY_SOURCE.docs)}</dd>
        </div>
        <div>
          <dt>{tr('In 2026')}</dt>
          <dd className="num">{tr('1.24 M')}</dd>
        </div>
        <div>
          <dt>
            {tr('Fields read without a person')} <Illus />
          </dt>
          <dd className="num">{fmtPct(AUTO_SHARE)}</dd>
        </div>
      </dl>
      <button className="btn sm gold df-more" onClick={() => stay('data', 'reading')}>
        {tr('Open in full')}
        <ArrowRight size={12} className="flip" aria-hidden="true" />
      </button>
    </>
  );
}

function MatchView() {
  const { stay } = useNav();
  return (
    <>
      <h3 className="df-h3-first">
        {tr('Before and after')}
        <span>{tr('The Wasit contractor')}</span>
      </h3>
      <div className="df-mbox">
        <ul className="df-spell" aria-label={tr('{n} spellings of the same company', { n: WS_SPELLINGS.length })}>
          {WS_SPELLINGS.map((r) => (
            <li key={r.name}>
              <bdi lang={r.script} dir={r.script === 'ar' ? 'rtl' : 'ltr'}>
                {r.name}
              </bdi>
              <small>{SOURCE_SHORT[r.source]}</small>
              <span className="df-spell-ev">
                {WS_EVIDENCE.map((e) => {
                  const I = EV_ICON[e.id];
                  return <I key={e.id} size={11} strokeWidth={2.2} className={r.has.includes(e.id) ? 'has' : ''} aria-hidden="true" />;
                })}
                <span className="vh">{r.has.map((h) => WS_EVIDENCE.find((e) => e.id === h)!.label).join(', ')}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="df-mbox-arrow" aria-hidden="true">
          <ArrowRight size={14} className="flip" />
        </div>
        <div className="df-co">
          <span className="chip ok">
            <Check size={11} strokeWidth={2.6} aria-hidden="true" />
            {tr('One company')}
          </span>
          <b>
            <bdi lang={AR ? 'ar' : 'en'} dir={AR ? 'rtl' : 'ltr'}>
              {AR ? WS_COMPANY.ar : WS_COMPANY.en}
            </bdi>
          </b>
          <span className="df-conf">
            {tr('Match {s}', { s: WS_COMPANY.score.toFixed(2) })} <Illus />
          </span>
        </div>
      </div>
      <h3>{tr('Evidence that links the records')}</h3>
      <ul className="df-ev">
        {WS_EVIDENCE.map((e) => {
          const I = EV_ICON[e.id];
          const n = WS_SPELLINGS.filter((r) => r.has.includes(e.id)).length;
          return (
            <li key={e.id}>
              <I size={13} strokeWidth={2} aria-hidden="true" />
              <span>{e.label}</span>
              <b>
                <bdi dir={dirOf(e.value)}>{e.value}</bdi>
              </b>
              <small>{tr('{a} of {b}', { a: n, b: WS_SPELLINGS.length })}</small>
            </li>
          );
        })}
      </ul>
      <h3>{tr('Company records')}</h3>
      <dl className="df-facts">
        <div>
          <dt>{tr('Registrations')}</dt>
          <dd className="num">88,400</dd>
        </div>
        <div>
          <dt>{tr('Companies')}</dt>
          <dd className="num">63,000</dd>
        </div>
        <div>
          <dt>{tr('For a person this week')}</dt>
          <dd className="num">14</dd>
        </div>
      </dl>
      <button className="btn sm gold df-more" onClick={() => stay('data', 'matching')}>
        {tr('Open in full')}
        <ArrowRight size={12} className="flip" aria-hidden="true" />
      </button>
    </>
  );
}

function JoinView({ onPick, onHover }: { onPick: (k: NodeKey) => void; onHover: (k: NodeKey | null) => void }) {
  const keys: { k: (typeof KEY_IDS)[number]; v: string; from: string[] }[] = [
    { k: 'budget', v: WASIT_BUDGET_LINE, from: ['budget', 'plan'] },
    { k: 'tender', v: WASIT_TENDER, from: ['tenders', 'docs'] },
    { k: 'contract', v: CONTRACT, from: ['plan', 'docs', 'payments', 'imagery', 'prices'] },
    { k: 'company', v: WS_COMPANY.reg, from: ['registry', 'tenders', 'payments', 'bank', 'debar'] },
  ];
  const hangs = [
    { src: 'docs', what: tr('Certificate 6'), v: tr('{c} pivot units · {a} due', { c: WASIT.unitsCertified, a: iqdFull(CERT_DUE) }) },
    { src: 'payments', what: WASIT.request.id, v: WASIT.request.status },
    { src: 'imagery', what: tr('Scene of {d}', { d: WASIT.sceneLatest }), v: tr('{s} pivot units seen running', { s: WASIT.unitsSeen }) },
    { src: 'prices', what: tr('Unit price'), v: iqdFull(CERT_LINES[0].price) },
  ];
  return (
    <>
      <p className="df-lede">{tr('Every source carries at least one of four keys. Joined on them, the Wasit contract is one record.')}</p>
      <h3>{tr('The Wasit contract, joined')}</h3>
      <ul className="df-keys">
        {keys.map((x) => (
          <li key={x.k}>
            <span className="df-keys-k">
              <KeyRound size={12} strokeWidth={2.2} aria-hidden="true" />
              {KEY_LABEL[x.k]}
            </span>
            <b className="num">
              <bdi dir="ltr">{x.v}</bdi>
            </b>
            <span className="df-keys-from">{x.from.map((s) => SOURCE_SHORT[s]).join(' · ')}</span>
          </li>
        ))}
      </ul>
      <h3>{tr('On this record')}</h3>
      <ul className="df-rows is-two">
        {hangs.map((h) => (
          <li key={h.src}>
            <button onClick={() => onPick(`src.${h.src}`)} onMouseEnter={() => onHover(`src.${h.src}`)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(`src.${h.src}`)} onBlur={() => onHover(null)}>
              <span className="df-rows-n">
                <bdi dir={dirOf(h.what)}>{h.what}</bdi>
              </span>
              <span className="df-rows-s">{SOURCE_SHORT[h.src]}</span>
              <b>{h.v}</b>
            </button>
          </li>
        ))}
      </ul>
      <h3>{tr('Access by role')}</h3>
      <ul className="df-roles">
        {ROLES.map((r) => (
          <li key={r.name}>
            <b>{r.name}</b>
            <span>{r.sees}</span>
          </li>
        ))}
      </ul>
      <p className="df-note">
        <ScrollText size={13} strokeWidth={1.9} aria-hidden="true" />
        {tr('Every query and answer is logged')}
      </p>
    </>
  );
}

/** for Wasit, what each page shows of the record */
function wasitOn(o: OutId): string {
  switch (o) {
    case 'overview':
      return tr('Wasit has {n} of the {t} projects paid well ahead of what imagery can confirm.', { n: EXPOSURE.byGov.find((g) => g.gov === WASIT.gov)?.n ?? 0, t: EXPOSURE.projects });
    case 'spending':
      return tr('Request {r}, {a}, is in the payments still to be released this year.', { r: WASIT.request.id, a: iqdFull(WASIT.request.amount) });
    case 'projects':
      return tr('Certificate 6 lists {c} of {u} pivot units installed; imagery of {d} shows {s} running. By value, {p} is paid and {b} seen built.', {
        c: WASIT.unitsCertified, u: WASIT.unitsInContract, d: WASIT.sceneLatest, s: WASIT.unitsSeen, p: fmtPct(WASIT.paid), b: fmtPct(WASIT.seenBuilt),
      });
    case 'tenders':
      return tr('The contract’s unit price, {a} for each pivot unit, set against past contracts.', { a: iqdFull(CERT_LINES[0].price) });
    case 'suppliers':
      return tr('{c}, with its directors, address and account.', { c: WASIT.contractor });
    case 'ask':
      return tr('First of the {n} projects more than 60% paid and less than 40% seen built, by value.', { n: EXPOSURE.projects });
    case 'agents':
      return tr('A simulated review of request {r} suggests a site visit before it is released.', { r: WASIT.request.id });
  }
}

function OutView({ id, onPick, onHover }: { id: OutId; onPick: (k: NodeKey) => void; onHover: (k: NodeKey | null) => void }) {
  const o = OUTPUTS[id];
  return (
    <>
      <p className="df-lede">{o.text}</p>
      <div className="df-wasit-line">
        <span>{tr('For Wasit')}</span>
        <p>{wasitOn(id)}</p>
      </div>
      <h3>{tr('Reads from')}</h3>
      <ul className="df-chips">
        {o.feeds.map((s) => (
          <NodeChip key={s} k={`src.${s}`} label={SOURCE_SHORT[s]} icon={SRC_ICON[sourceById(s).kind]} onPick={onPick} onHover={onHover} />
        ))}
      </ul>
      <div className="df-open">
        <OpenLink o={id} primary />
      </div>
    </>
  );
}

/** Certificate 6 through the flow: the same seven steps the flow numbers. */
function WasitView({ onHover, onPathHot }: { onHover: (k: NodeKey | null) => void; onPathHot: (n: number | null) => void }) {
  const line = CERT_LINES[0];
  const steps: { n: number; at: NodeKey; title: string; body: ReactNode }[] = [
    { n: 1, at: 'src.docs', title: tr('Scanned and filed'), body: tr('Completion certificate 6, dated {d}, filed with the contract documents of the Ministry of Agriculture.', { d: WASIT.certificate.date }) },
    { n: 2, at: 'step.ingest', title: tr('Copied'), body: tr('Copied with the documents filed that day. The original stays with the ministry.') },
    { n: 3, at: 'step.quality', title: tr('Checked'), body: tr('Contract number found in the contract register; the lines add up to {t} to date.', { t: iqdFull(CERT_TOTAL) }) },
    {
      n: 4, at: 'step.extract', title: tr('Read'),
      body: (
        <>
          {tr('{c} pivot units installed and {a} due, read from the Arabic page. The handwritten receipt date went to a person.', { c: line.qty, a: iqdFull(CERT_DUE) })}{' '}
          <span className="df-conf">
            {tr('Confidence {c}', { c: line.conf.toFixed(2) })} <Illus />
          </span>
        </>
      ),
    },
    {
      n: 5, at: 'step.match', title: tr('Matched'),
      body: (
        <>
          <bdi lang="ar" dir="rtl">
            شركة وادي الساقي للري
          </bdi>{' '}
          {tr('is the registered company {c}, registration {r}.', { c: AR ? WS_COMPANY.ar : WS_COMPANY.en, r: WS_COMPANY.reg })}
        </>
      ),
    },
    { n: 6, at: 'step.join', title: tr('Joined'), body: tr('Joined to contract {c} and payment request {r}, {a}, waiting for release.', { c: CONTRACT, r: WASIT.request.id, a: iqdFull(WASIT.request.amount) }) },
  ];
  const hot = (n: number | null, k: NodeKey | null) => {
    onPathHot(n);
    onHover(k);
  };
  return (
    <>
      <ol className="df-path">
        {steps.map((s) => (
          <li key={s.n} tabIndex={0} onMouseEnter={() => hot(s.n, s.at)} onMouseLeave={() => hot(null, null)} onFocus={() => hot(s.n, s.at)} onBlur={() => hot(null, null)}>
            <span className="df-path-n num" aria-hidden="true">
              {s.n}
            </span>
            <span className="df-path-main">
              <b>
                <span className="vh">{s.n}. </span>
                {s.title}
              </b>
              <span>{s.body}</span>
            </span>
          </li>
        ))}
        <li className="is-out" tabIndex={0} onMouseEnter={() => hot(7, null)} onMouseLeave={() => hot(null, null)} onFocus={() => hot(7, null)} onBlur={() => hot(null, null)}>
          <span className="df-path-n num" aria-hidden="true">
            7
          </span>
          <span className="df-path-main">
            <b>
              <span className="vh">7. </span>
              {tr('Used on 3 pages')}
            </b>
            <ul className="df-path-outs">
              {WASIT_OUTS.map((o) => {
                const I = OUT_ICON[o];
                return (
                  <li key={o}>
                    <span className="df-path-oh">
                      <I size={13} strokeWidth={1.9} aria-hidden="true" />
                      <b>{OUTPUTS[o].page}</b>
                    </span>
                    <span>{wasitOn(o)}</span>
                    <OpenLink o={o} />
                  </li>
                );
              })}
            </ul>
          </span>
        </li>
      </ol>
      <p className="df-caveat">
        {tr('Gap to verify, by value: {g}.', { g: iqd(WASIT.gap) })} {WASIT.caveat}
      </p>
    </>
  );
}

/** The panel beside the flow: what the chosen node holds, or this morning's load when nothing is chosen. */
export function Inspector({ sel, tracing, onPick, onHover, onPathHot, onTrace }: InspectorProps) {
  const kind = sel ? kindOf(sel) : null;
  const id = sel ? idOf(sel) : '';
  let icon: LucideIcon = Footprints;
  let title = tr('This morning’s load');
  let sub = tr('Since 06:00');
  let body: ReactNode = <LoadView onTrace={onTrace} />;
  if (tracing && !sel) {
    icon = Footprints;
    title = tr('Certificate 6, from scan to review');
    sub = tr('Contract {c} · {r}', { c: CONTRACT, r: WASIT.request.id });
    body = <WasitView onHover={onHover} onPathHot={onPathHot} />;
  } else if (kind === 'src') {
    const s = sourceById(id);
    icon = SRC_ICON[s.kind];
    title = s.name;
    sub = tr('Source');
    body = <SourceView id={id} onPick={onPick} onHover={onHover} />;
  } else if (kind === 'step') {
    const t = id as StepId;
    icon = STEP_ICON[t];
    title = STEP_LABEL[t];
    sub = tr('Step {n} of {t}', { n: STEP_IDS.indexOf(t) + 1, t: STEP_IDS.length });
    body =
      t === 'ingest' ? (
        <IngestView onPick={onPick} onHover={onHover} />
      ) : t === 'quality' ? (
        <QualityView onPick={onPick} onHover={onHover} />
      ) : t === 'extract' ? (
        <ExtractView />
      ) : t === 'match' ? (
        <MatchView />
      ) : (
        <JoinView onPick={onPick} onHover={onHover} />
      );
  } else if (kind === 'out') {
    const o = id as OutId;
    icon = OUT_ICON[o];
    title = OUTPUTS[o].page;
    sub = OUTPUTS[o].shows;
    body = <OutView id={o} onPick={onPick} onHover={onHover} />;
  }
  const I = icon;
  const closable = !!sel || tracing;
  return (
    <section className={`panel df-ins fit-grow ${tracing && !sel ? 'is-path' : ''}`} aria-labelledby="df-ins-h">
      <header className="ph df-ins-head">
        <span className="df-ins-ic" aria-hidden="true">
          <I size={16} strokeWidth={1.9} />
        </span>
        <h2 id="df-ins-h">
          <span className="df-ins-t">{title}</span>
          <span className="sub">{kind === 'step' ? `${sub} · ${STEP_NOTE[id as StepId]}` : sub}</span>
        </h2>
        {closable && (
          <button className="df-x" aria-label={tr('Back to this morning’s load')} title={tr('Back to this morning’s load')} onClick={() => (sel ? onPick(null) : onTrace(false))}>
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </header>
      <div key={sel ?? (tracing ? 'wasit' : 'load')} className="df-ins-body fit-scroll" tabIndex={0} aria-label={title}>
        {body}
      </div>
    </section>
  );
}
