import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, Check, Search, ScanText, Undo2, UserCheck } from 'lucide-react';
import { markProps, TipRow, useChartTip } from '../../components/charts/tip';
import { useSize } from '../../components/ui';
import { AUTO_SHARE, CERT_BEFORE, CERT_DUE, CERT_LINES, CERT_TOTAL, DOC_FIELDS, DOC_TYPES, PAGES_2026, PAGES_BY_MONTH, type BoxId, type DocField } from '../../data/foundation';
import { WASIT } from '../../data/story';
import { baghdadTime, fmtInt, fmtPct } from '../../lib/format';
import { tr } from '../../lib/i18n';
import { demoNow } from '../../lib/now';
import { OFFICER } from '../../lib/session';
import { follow, toHash, useNav } from '../../lib/route';
import { CheckMark, isAr } from './shared';

type Review = { state: 'waiting' } | { state: 'confirmed' | 'corrected'; at: number };
const n = (v: number) => fmtInt(v);
const TILT = -0.7;

/**
 * The completion certificate as a scanned page. It stays in Arabic in both interface languages: it is the
 * source paper. Every element a field was read from carries data-box, so it can be lit from the field list.
 */
function Certificate({ hot, review, copy }: { hot: BoxId | null; review: Review; copy?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const ink = `dt-ink-${uid}`;
  const ring = `dt-ring-${uid}`;
  const lit = (id: BoxId) => hot === id || (hot === 'items' && id.startsWith('item-'));
  const bx = (id: BoxId, extra = '') => ({
    'data-box': copy ? undefined : id,
    className: `dt-bx ${extra} ${lit(id) ? 'is-hot' : ''} ${id === 'received' ? (review.state === 'waiting' ? 'is-low' : 'is-done') : ''}`,
  });
  return (
    <div className="dt-paper-in">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <filter id={ink}>
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" />
        </filter>
      </svg>
      <div className="dt-p-head">
        <div className="dt-p-gov">
          <b>جمهورية العراق</b>
          <b>وزارة الزراعة</b>
          <span>مديرية زراعة واسط</span>
          <span>قسم المشاريع</span>
        </div>
        <div className="dt-p-ref">
          <span>
            العدد: <span className="dt-p-num">م.ز / 2417</span>
          </span>
          <span>
            التاريخ: <span {...bx('date', 'dt-p-num')}>1/12/2026</span>
          </span>
        </div>
      </div>
      <h3 className="dt-p-title">
        شهادة إنجاز مرحلية رقم <span {...bx('certno')}>(6)</span>
      </h3>
      <div className="dt-p-info">
        <p {...bx('contract')}>
          <b>رقم العقد:</b> <span dir="ltr">MOA-2026-C-0418</span>
        </p>
        <p {...bx('period')}>
          <b>مدة الشهادة:</b> من 1/11/2026 ولغاية 30/11/2026
        </p>
        <p {...bx('project')}>
          <b>اسم المشروع:</b> منظومات الري بالرش في محافظة واسط
        </p>
        <p {...bx('contractor')}>
          <b>المتعاقد:</b> شركة وادي الساقي للري
        </p>
      </div>
      <table className="dt-p-table">
        <thead>
          <tr>
            <th>ت</th>
            <th>الفقرة</th>
            <th>الوحدة</th>
            <th>الكمية المنجزة لغاية تاريخه</th>
            <th>سعر الوحدة (دينار)</th>
            <th>المبلغ (دينار)</th>
          </tr>
        </thead>
        <tbody>
          {CERT_LINES.map((l, i) => (
            <tr key={i} {...bx(`item-${i}` as BoxId)}>
              <td>{i + 1}</td>
              <td>{l.desc}</td>
              <td>{l.unit}</td>
              <td>{n(l.qty)}</td>
              <td>{n(l.price)}</td>
              <td>{n(l.qty * l.price)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr {...bx('total')}>
            <td colSpan={5}>مجموع الأعمال المنجزة لغاية تاريخه</td>
            <td>{n(CERT_TOTAL)}</td>
          </tr>
          <tr>
            <td colSpan={5}>ينزّل: المصروف بموجب الشهادات السابقة (1 – 5)</td>
            <td>{n(CERT_BEFORE)}</td>
          </tr>
          <tr {...bx('due')}>
            <td colSpan={5}>المستحق بموجب هذه الشهادة</td>
            <td>{n(CERT_DUE)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="dt-p-words">فقط تسعمائة مليون دينار عراقي لا غير</p>
      <div className="dt-p-foot">
        <div {...bx('signature', 'dt-p-sign')}>
          <span>المهندس المقيم</span>
          <svg viewBox="0 0 150 46" width="150" height="46" aria-hidden="true">
            <path
              d="M6 34 C 14 10, 26 6, 24 26 S 34 42, 44 22 S 58 6, 56 28 C 55 38, 66 32, 74 18 S 90 10, 92 27 C 93 36, 102 30, 108 22 L 144 17 M 30 40 C 60 36, 96 34, 140 30"
              filter={`url(#${ink})`}
            />
          </svg>
          <span>م. ت.</span>
        </div>
        <div {...bx('stamp', 'dt-p-stamp')}>
          <svg viewBox="0 0 120 120" width="112" height="112" aria-hidden="true">
            <defs>
              <path id={ring} d="M 60 60 m -43 0 a 43 43 0 1 1 86 0 a 43 43 0 1 1 -86 0" />
            </defs>
            <g filter={`url(#${ink})`}>
              <circle cx="60" cy="60" r="55" />
              <circle cx="60" cy="60" r="33" className="thin" />
              <text>
                <textPath href={`#${ring}`} startOffset="2%">
                  وزارة الزراعة ✦ مديرية زراعة واسط ✦ قسم المشاريع ✦
                </textPath>
              </text>
              <text x="60" y="57" textAnchor="middle" className="mid">
                قسم
              </text>
              <text x="60" y="74" textAnchor="middle" className="mid">
                المشاريع
              </text>
            </g>
          </svg>
        </div>
        <div {...bx('received', 'dt-p-hand')}>
          <span className="dt-p-handtext">وردنا 2/12</span>
          <svg viewBox="0 0 120 22" width="120" height="22" aria-hidden="true">
            <path d="M4 12 C 30 4, 70 18, 116 6" filter={`url(#${ink})`} />
            <path d="M58 20 c 6 -10, 10 -12, 14 -4 s 6 4, 12 -6" filter={`url(#${ink})`} />
          </svg>
        </div>
      </div>
    </div>
  );
}

/** The scanned page on its viewer, scaled to the space it has, with a magnifier under the pointer. */
function Scan({ hot, onHot, review }: { hot: BoxId | null; onHot: (b: BoxId | null) => void; review: Review }) {
  const [view, size] = useSize<HTMLDivElement>();
  const paper = useRef<HTMLDivElement>(null);
  const [nat, setNat] = useState({ w: 600, h: 560 });
  const [lens, setLens] = useState<{ x: number; y: number } | null>(null);
  const [magnify, setMagnify] = useState(true);
  useLayoutEffect(() => {
    const el = paper.current;
    if (!el) return;
    const measure = () => setNat((s) => (Math.abs(s.w - el.offsetWidth) > 0.5 || Math.abs(s.h - el.offsetHeight) > 0.5 ? { w: el.offsetWidth, h: el.offsetHeight } : s));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const s = size.w && size.h ? Math.max(0.3, Math.min((size.w - 28) / nat.w, (size.h - 22) / nat.h, 1.35)) : 0.5;
  const cx = size.w / 2;
  const cy = size.h / 2;
  const Z = 2.1; // the magnifier shows the page at about twice the size it is drawn
  const R = 92;
  const place = (x: number, y: number): CSSProperties => ({ left: x, top: y, transform: `translate(-50%, -50%) scale(${s}) rotate(${TILT}deg)` });
  return (
    <div className="dt-scan-wrap">
      <div
        ref={view}
        className={`dt-scan ${lens && magnify ? 'is-lens' : ''}`}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setLens({ x: e.clientX - r.left, y: e.clientY - r.top });
        }}
        onMouseLeave={() => {
          setLens(null);
          onHot(null);
        }}
      >
        <div
          ref={paper}
          className="dt-paper"
          dir="rtl"
          lang="ar"
          style={place(cx, cy)}
          onMouseOver={(e) => {
            const b = (e.target as Element).closest('[data-box]');
            onHot((b?.getAttribute('data-box') as BoxId) ?? null);
          }}
        >
          <Certificate hot={hot} review={review} />
        </div>
        {lens && magnify && (
          <div className="dt-lens" aria-hidden="true" style={{ left: lens.x - R, top: lens.y - R, width: R * 2, height: R * 2 }}>
            <div className="dt-paper" dir="rtl" lang="ar" style={{ left: R - Z * (lens.x - cx), top: R - Z * (lens.y - cy), transform: `translate(-50%, -50%) scale(${s * Z}) rotate(${TILT}deg)` }}>
              <Certificate hot={hot} review={review} copy />
            </div>
          </div>
        )}
      </div>
      <div className="dt-scan-cap">
        <span>
          <ScanText size={13} strokeWidth={1.9} aria-hidden="true" />
          {tr('Scanned page 1 of 1 · filed 2 Dec 2026')}
        </span>
        <button className={`dt-mag ${magnify ? 'on' : ''}`} aria-pressed={magnify} onClick={() => setMagnify((m) => !m)}>
          <Search size={12} strokeWidth={2.2} aria-hidden="true" />
          {tr('Magnifier')}
        </button>
      </div>
    </div>
  );
}

function Conf({ v }: { v: number }) {
  const level = v >= 0.95 ? 'hi' : v >= 0.8 ? 'mid' : 'low';
  return (
    <span className={`dt-conf ${level}`}>
      <span className="num">{fmtPct(v)}</span>
      <i aria-hidden="true">
        <i style={{ width: `${v * 100}%` }} />
      </i>
      <span className="vh">{level === 'hi' ? tr('high confidence') : level === 'mid' ? tr('medium confidence') : tr('low confidence')}</span>
    </span>
  );
}

function Value({ f }: { f: DocField }) {
  return (
    <span className="dt-f-val">
      <span className="dt-f-read">
        <bdi lang={isAr(f.read) ? 'ar' : undefined} dir={isAr(f.read) ? 'rtl' : 'ltr'}>
          {f.read}
        </bdi>
      </span>
      {f.norm && <small>{f.norm}</small>}
    </span>
  );
}

/** The field the model was unsure of, waiting for a person: what it read, how sure it was, and the decision. */
function ReviewCard({ hot, review, onReview }: { hot: BoxId | null; review: Review; onReview: (r: Review) => void }) {
  const f = DOC_FIELDS.find((x) => x.hand)!;
  const done = review.state !== 'waiting';
  const when = done ? baghdadTime(new Date(review.at)).time : '';
  return (
    <div data-field={f.id} tabIndex={0} className={`dt-review ${done ? 'is-done' : ''} ${hot === f.id ? 'on' : ''}`} aria-label={`${f.label}: ${f.read}`}>
      <div className="dt-review-top">
        {done ? (
          <span className="chip ok">
            <Check size={11} strokeWidth={2.6} aria-hidden="true" />
            {review.state === 'confirmed' ? tr('Confirmed by {who} at {t}', { who: OFFICER.name, t: when }) : tr('Corrected by {who} at {t}', { who: OFFICER.name, t: when })}
          </span>
        ) : (
          <span className="chip sev medium">
            <CheckMark ok={false} size={11} />
            {tr('Sent to a person to confirm')}
          </span>
        )}
        <span className="sp" />
        {done ? (
          <span className="dt-conf done">
            <UserCheck size={12} strokeWidth={2.2} aria-hidden="true" />
            {tr('Read by a person')}
          </span>
        ) : (
          <Conf v={f.conf} />
        )}
      </div>
      <div className="dt-review-main">
        <span className="dt-f-label">{f.label}</span>
        <span className="dt-f-val">
          <span className="dt-f-read">
            <bdi lang="ar" dir="rtl">
              {f.read}
            </bdi>
          </span>
          <small>{done ? (review.state === 'confirmed' ? tr('2 December 2026') : tr('7 December 2026')) : tr('Read as 2 Dec 2026 (61%) or 7 Dec 2026 (33%)')}</small>
        </span>
      </div>
      <div className="dt-f-acts">
        {done ? (
          <button className="btn sm ghost" onClick={() => onReview({ state: 'waiting' })}>
            <Undo2 size={12} aria-hidden="true" />
            {tr('Undo')}
          </button>
        ) : (
          <>
            <button className="btn sm primary" onClick={() => onReview({ state: 'confirmed', at: demoNow() })}>
              <Check size={12} strokeWidth={2.4} aria-hidden="true" />
              {tr('Confirm 2 Dec')}
            </button>
            <button className="btn sm ghost" onClick={() => onReview({ state: 'corrected', at: demoNow() })}>
              {tr('It reads 7 Dec')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** The fields read from the page. Pointing at one lights the place it was read from, and the reverse. */
function Fields({ hot, onHot, review, onReview }: { hot: BoxId | null; onHot: (b: BoxId | null) => void; review: Review; onReview: (r: Review) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const fromList = useRef(false);
  // a box lit from the page brings its field into view
  useEffect(() => {
    if (!hot || fromList.current) return;
    list.current?.querySelector(`ul [data-field="${hot}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hot]);
  const pick = (el: EventTarget | null) => {
    const f = (el as Element | null)?.closest?.('[data-field]');
    fromList.current = true;
    onHot((f?.getAttribute('data-field') as BoxId) ?? null);
  };
  const leave = () => {
    fromList.current = false;
    onHot(null);
  };
  const before = DOC_FIELDS.filter((f) => ['contract', 'project', 'contractor', 'certno', 'date', 'period'].includes(f.id));
  const after = DOC_FIELDS.filter((f) => !before.includes(f));
  const row = (f: DocField) => {
    const on = hot === f.id;
    const done = review.state !== 'waiting';
    const shown: DocField = f.hand && done ? { ...f, norm: review.state === 'confirmed' ? tr('2 December 2026') : tr('7 December 2026') } : f;
    return (
      <li key={f.id} data-field={f.id} tabIndex={0} className={`dt-f ${f.hand ? 'is-hand' : ''} ${f.hand && done ? 'is-done' : ''} ${on ? 'on' : ''}`}>
        <span className="dt-f-label">{f.label}</span>
        <Value f={shown} />
        {f.hand && done ? (
          <span className="dt-conf done">
            <UserCheck size={12} strokeWidth={2.2} aria-hidden="true" />
            {tr('Checked by a person')}
          </span>
        ) : (
          <Conf v={f.conf} />
        )}
      </li>
    );
  };
  const itemsOn = hot === 'items' || !!hot?.startsWith('item-');
  return (
    <div ref={list} className="dt-fcol" onMouseOver={(e) => pick(e.target)} onMouseLeave={leave} onFocus={(e) => pick(e.target)} onBlur={leave}>
      <ReviewCard hot={hot} review={review} onReview={onReview} />
      <ul className="dt-fields fit-scroll" tabIndex={0} aria-label={tr('Fields read from the page')}>
        {before.map(row)}
        <li data-field="items" tabIndex={0} className={`dt-f is-items ${itemsOn ? 'on' : ''}`}>
          <span className="dt-f-label">{tr('Line items')}</span>
          <table className="dt-f-items">
            <thead>
              <tr>
                <th>{tr('Item')}</th>
                <th>{tr('Quantity')}</th>
                <th>{tr('Amount, IQD')}</th>
                <th>
                  <span className="vh">{tr('Confidence')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {CERT_LINES.map((l, i) => (
                <tr key={i} data-field={`item-${i}`} className={hot === `item-${i}` ? 'on' : ''}>
                  <td>
                    <bdi lang="ar" dir="rtl">
                      {l.desc}
                    </bdi>
                    {l.gloss !== l.desc && <small>{l.gloss}</small>}
                  </td>
                  <td className="num">
                    {n(l.qty)} <small>{l.unit}</small>
                  </td>
                  <td className="num">{n(l.qty * l.price)}</td>
                  <td>
                    <Conf v={l.conf} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </li>
        {after.map(row)}
      </ul>
    </div>
  );
}

/** Pages read this year, the share read without a person, and the document types. */
function Figures() {
  const tip = useChartTip();
  const max = Math.max(...DOC_TYPES.map((d) => d.pages));
  const maxMonth = Math.max(...PAGES_BY_MONTH.map((m) => m.pages));
  const auto = AUTO_SHARE;
  const split = [
    { id: 'auto', label: tr('Read automatically'), v: auto },
    { id: 'person', label: tr('Sent to a person'), v: 1 - auto },
  ];
  return (
    <section className="panel dt-figs fit-grow" aria-labelledby="dt-figs-h">
      <header className="ph">
        <h2 id="dt-figs-h">
          {tr('Pages read in 2026')}
          <span className="sub num">{tr('1.24 M')}</span>
        </h2>
      </header>
      <div className="dt-figs-body fit-scroll" tabIndex={0} aria-label={tr('Pages read in 2026')}>
        <h3 className="dt-h3-first">
          {tr('Fields read from those pages')}
          <span className="df-illus">{tr('Illustrative')}</span>
        </h3>
        <div className="dt-split" role="group" aria-label={tr('Fields read automatically and sent to a person')}>
          {split.map((p) => (
            <span
              key={p.id}
              className={`dt-split-seg ${p.id}`}
              style={{ flexGrow: p.v }}
              {...markProps<HTMLSpanElement>(
                tip,
                () => (
                  <>
                    <b>{p.label}</b>
                    <TipRow label={tr('Share of fields read')} value={fmtPct(p.v)} />
                  </>
                ),
                { role: 'img', label: `${p.label}: ${fmtPct(p.v)}` },
              )}
            />
          ))}
        </div>
        <div className="dt-split-key">
          <span>
            <i className="auto" />
            {tr('Read automatically')} <b className="num">{fmtPct(auto)}</b>
          </span>
          <span>
            <i className="person" />
            {tr('Sent to a person')} <b className="num">{fmtPct(1 - auto)}</b>
          </span>
        </div>
        <h3>{tr('Document types')}</h3>
        <ul className="dt-types">
          {DOC_TYPES.map((d) => (
            <li
              key={d.name}
              {...markProps<HTMLLIElement>(
                tip,
                () => (
                  <>
                    <b>{d.name}</b>
                    <TipRow label={tr('Pages in 2026')} value={fmtInt(d.pages)} />
                    <TipRow label={tr('Share of pages')} value={fmtPct(d.pages / PAGES_2026)} />
                    <TipRow label={tr('Fields read automatically')} value={fmtPct(d.auto)} />
                  </>
                ),
                { place: 'beside' },
              )}
            >
              <span className="dt-types-name">{d.name}</span>
              <span className="dt-types-bar" aria-hidden="true">
                <i style={{ width: `${(d.pages / max) * 100}%` }} />
              </span>
              <b className="num">{fmtInt(d.pages)}</b>
            </li>
          ))}
        </ul>
        <div className="dt-months-wrap">
          <h3>
            {tr('Pages read by month')}
            <span>{tr('December to the 9th')}</span>
          </h3>
          <div className="dt-months" role="group" aria-label={tr('Pages read by month')}>
            {PAGES_BY_MONTH.map((m, i) => (
              <span
                key={m.full}
                className={`dt-mo ${i === PAGES_BY_MONTH.length - 1 ? 'part' : ''}`}
                {...markProps<HTMLSpanElement>(
                  tip,
                  () => (
                    <>
                      <b>{m.full}</b>
                      <TipRow label={tr('Pages read')} value={fmtInt(m.pages)} />
                    </>
                  ),
                  { role: 'img', label: `${m.full}: ${fmtInt(m.pages)}` },
                )}
              >
                <span className="dt-mo-bar" aria-hidden="true">
                  <i style={{ height: `${(m.pages / maxMonth) * 100}%` }} />
                </span>
                <small aria-hidden="true">{m.m}</small>
              </span>
            ))}
          </div>
        </div>
      </div>
      {tip.el}
    </section>
  );
}

/** This certificate's quantity is the one the Projects page sets beside the imagery. */
function ToProject() {
  const { go } = useNav();
  const tip = useChartTip();
  const seen = WASIT.unitsSeen;
  const certified = WASIT.unitsCertified;
  const of = WASIT.unitsInContract;
  const groups = [
    { id: 'seen', label: tr('Seen running, 7 Dec'), n: seen },
    { id: 'cert', label: tr('Certified, not seen running'), n: certified - seen },
    { id: 'rest', label: tr('Not yet certified'), n: of - certified },
  ];
  return (
    <section className="panel dt-toproj" aria-labelledby="dt-toproj-h">
      <header className="ph">
        <h2 id="dt-toproj-h">{tr('From this paper to the project')}</h2>
      </header>
      <div className="dt-toproj-body">
        <p>{tr('The certificate lists {c} pivot units as installed. Imagery of {d} shows {s} running, and the Projects page sets the two side by side.', { c: certified, s: seen, d: WASIT.sceneLatest })}</p>
        <div className="dt-pivots" role="group" aria-label={tr('Pivot units in the contract')}>
          {groups.map((g) => (
            <span
              key={g.id}
              className={`dt-pv ${g.id}`}
              {...markProps<HTMLSpanElement>(
                tip,
                () => (
                  <>
                    <b>{g.label}</b>
                    <TipRow label={tr('Pivot units')} value={tr('{a} of {b}', { a: g.n, b: of })} />
                  </>
                ),
                { role: 'img', label: `${g.label}: ${g.n}` },
              )}
            >
              {Array.from({ length: g.n }, (_, i) => (
                <i key={i} />
              ))}
            </span>
          ))}
        </div>
        <div className="dt-pv-key">
          {groups.map((g) => (
            <span key={g.id}>
              <i className={g.id} />
              {g.label} <b className="num">{g.n}</b>
            </span>
          ))}
        </div>
        <a className="btn sm gold dt-toproj-go" href={toHash('projects', WASIT.project)} onClick={(e) => follow(e, () => go('projects', WASIT.project))}>
          {tr('Open the Wasit project')}
          <ArrowRight size={12} className="flip" aria-hidden="true" />
        </a>
      </div>
      {tip.el}
    </section>
  );
}

export function Reading() {
  const [hot, setHot] = useState<BoxId | null>(null);
  const [review, setReview] = useState<Review>({ state: 'waiting' });
  const fieldsN = DOC_FIELDS.length + CERT_LINES.length;
  return (
    <div className="dt-body fit-grow">
      <section className="panel dt-main dt-read" data-tour="data-reading" aria-labelledby="dt-read-h">
        <header className="ph">
          <h2 id="dt-read-h">
            {tr('Completion certificate 6, contract MOA-2026-C-0418')}
            <span className="sub">{review.state === 'waiting' ? tr('{n} fields read · 1 sent to a person', { n: fieldsN }) : tr('{n} fields read · all confirmed', { n: fieldsN })}</span>
          </h2>
          <span className="sp" />
          <span className="df-illus">{tr('Confidence scores are illustrative')}</span>
        </header>
        <div className="dt-read-body">
          <Scan hot={hot} onHot={setHot} review={review} />
          <Fields hot={hot} onHot={setHot} review={review} onReview={setReview} />
        </div>
      </section>
      <div className="dt-side">
        <Figures />
        <ToProject />
      </div>
    </div>
  );
}
