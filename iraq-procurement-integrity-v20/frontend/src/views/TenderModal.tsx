import { useEffect, useRef, useState, type KeyboardEvent as ReactKey } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, CircleAlert, FileText, RefreshCw, Sparkles, Undo2, X } from 'lucide-react';
import { CLAUSE, MODELS, REQUIREMENTS, T1162 } from '../data/imaging';
import { ministryById } from '../data/ministries';
import { RINGS } from '../data/network';
import { PRICE_RANGE } from '../data/tenders';
import { rowById, type Row } from '../data/tenderList';
import { hint } from '../components/HoverTip';
import { arCount, iqd } from '../lib/format';
import { L } from '../lib/i18n';
import { useNav } from '../lib/route';
import { OFFICER } from '../lib/session';
import { askGemini } from './GeminiDock';
import { Graph } from './suppliers/Graph';
import { ringTenders } from './suppliers/model';
import { signedIdx } from './tenders/data';
import { dayMonthOf, detailOf, type Detail } from './tenders/detail';
import type { Bidder, Live, Recorded } from './tenders/live';
import { WHY } from './tenders/plain';

export type ModalTab = 'summary' | 'documents' | 'bidders';
const STATUS = {
  open: L('Being evaluated', 'قيد التحليل'),
  award: L('Awaiting signature', 'بانتظار التوقيع'),
  signed: L('Signed', 'موقَّع'),
};
const LANG = { ar: L('Arabic', 'عربي'), en: L('English', 'إنجليزي'), 'ar+en': L('Arabic and English', 'عربي وإنجليزي') };
const pagesOf = (n: number) => L(`${n} ${n === 1 ? 'page' : 'pages'}`, arCount(n, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة'));
const p = (n: number) => L(`p. ${n}`, `ص ${n}`);
const Src = ({ children }: { children: string }) => <span className="dc13-src">{children}</span>;
/** a row that acts on click, Enter or Space */
const act = (fn: () => void) => ({
  tabIndex: 0,
  onClick: fn,
  onKeyDown: (e: ReactKey) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    fn();
  },
});
/** where the evidence for a reason is shown: the documents, the bidders, or the price panel beside the list */
const WHERE: Record<string, ModalTab> = {
  single: 'bidders', linked: 'bidders', cover: 'bidders', rotation: 'bidders', newco: 'bidders', debar: 'bidders', coi: 'bidders', withdraw: 'bidders',
  spec: 'documents', window: 'documents', late: 'documents', amend: 'documents', extend: 'documents', split: 'documents', prepay: 'documents', direct: 'documents', lowball: 'documents',
};
const OPEN_DOCS = L('Click to open the documents', 'انقر لفتح الوثائق');
const OPEN_BIDDERS = L('Click to open the bidders', 'انقر لفتح مقدّمي العطاءات');

/** What a reviewer would do next, by the main reason the tender is flagged. Worded as a suggestion, never a finding. */
const NEXT: Record<string, string> = {
  price: L('Ask the committee to justify the price against similar contracts.', 'طلب تبرير السعر من اللجنة مقابل العقود المماثلة.'),
  single: L('Re-publish the notice so that the other registered suppliers can bid.', 'إعادة الإعلان ليتمكن بقية المجهّزين المسجّلين من التقديم.'),
  spec: L('Send the specification to an independent technical panel.', 'إحالة المواصفة إلى لجنة فنية مستقلة.'),
  linked: L('Ask the bidders to declare their owners and signatories.', 'طلب إفصاح مقدّمي العطاءات عن المالكين والمخوَّلين بالتوقيع.'),
  cover: L('Compare the bids line by line.', 'مقارنة العطاءات فقرة بفقرة.'),
  window: L('Extend the bidding period and re-publish the notice.', 'تمديد مدة التقديم وإعادة الإعلان.'),
  newco: L('Check the company’s capacity and past work.', 'التحقق من قدرة الشركة وأعمالها السابقة.'),
  amend: L('Review the variation orders before the next payment.', 'مراجعة أوامر التغيير قبل الدفعة التالية.'),
  lowball: L('Ask the bidder for a price breakdown.', 'طلب تحليل السعر من مقدّم العطاء.'),
  extend: L('Review the reasons for each extension.', 'مراجعة أسباب كل تمديد.'),
  direct: L('Ask why a direct award was used instead of a tender.', 'السؤال عن سبب الدعوة المباشرة بدلاً من المناقصة.'),
  prepay: L('Hold the next payment until delivery is confirmed on site.', 'إيقاف الدفعة التالية إلى حين تأكيد التسليم في الموقع.'),
  split: L('Review the orders together against the approval limit.', 'مراجعة الأوامر مجتمعةً مقابل سقف الصلاحية.'),
  rotation: L('Review past awards to the same firms.', 'مراجعة الإحالات السابقة إلى الشركات نفسها.'),
  coi: L('Replace the committee member and repeat the evaluation.', 'استبدال عضو اللجنة وإعادة التحليل.'),
  late: L('Review the bid opening record.', 'مراجعة محضر فتح العطاءات.'),
  debar: L('Confirm the company’s identity against the debarment list.', 'التحقق من هوية الشركة مقابل القائمة السوداء.'),
  withdraw: L('Ask why the lowest bidder withdrew.', 'السؤال عن سبب انسحاب صاحب أوطأ عطاء.'),
};
const WHEN = {
  open: L('Suggested step during evaluation', 'خطوة مقترحة أثناء التحليل'),
  award: L('Suggested step before signing', 'خطوة مقترحة قبل التوقيع'),
  signed: L('Suggested step before the next payment', 'خطوة مقترحة قبل الدفعة التالية'),
};
const nextStep = (r: Row, d: Detail) =>
  r.id === T1162.id
    ? L('Hold the signature and reopen clause 2.4 so that more than one model can qualify.', 'تأجيل التوقيع وإعادة النظر في الفقرة 2.4 ليتأهل أكثر من طراز واحد.')
    : (NEXT[d.drivers[0]?.id] ?? L('Review the file with the contracting committee.', 'مراجعة الملف مع لجنة التعاقد.'));

/* ───────────────────────── Summary ───────────────────────── */
type Desk = { live: Live | null | undefined; onRecord: (kind: string, note: string, officer: string) => Promise<void>; onWithdraw: (id: number, officer: string) => Promise<void> };
const timeOf = (iso: string) => iso.slice(11, 16);

/** The suggested step, and the officer's decision on it: recorded in the database with the time and the name, and can be taken back. */
function NextStep({ r, d, desk }: { r: Row; d: Detail; desk: Desk }) {
  const [busy, setBusy] = useState(false);
  const step = nextStep(r, d);
  const done = desk.live?.actions.find((a: Recorded) => a.status === 'recorded');
  const run = (fn: () => Promise<void>) => {
    setBusy(true);
    fn().finally(() => setBusy(false));
  };
  return (
    <div className={`md14-next ${done ? 'is-done' : ''}`}>
      {done ? <Check size={16} aria-hidden="true" /> : <ArrowRight size={16} className="flip13" aria-hidden="true" />}
      <span>
        <small>{done ? L(`Recorded ${dayMonthOf(done.at.slice(0, 10))}, ${timeOf(done.at)} · ${done.officer}`, `سُجّل في ${dayMonthOf(done.at.slice(0, 10))}، ${timeOf(done.at)} · ${done.officer}`) : WHEN[r.group]}</small>
        <b>{done ? done.note : step}</b>
      </span>
      {desk.live &&
        (done ? (
          <button className="rec20 is-undo" disabled={busy} onClick={() => run(() => desk.onWithdraw(done.id, OFFICER.name))} {...hint(L('Take it back', 'تراجع'), [L('The record keeps both the decision and its withdrawal.', 'يبقى القرار والتراجع عنه في السجل.')])}>
            <Undo2 size={14} aria-hidden="true" />
            {L('Undo', 'تراجع')}
          </button>
        ) : (
          <button className="rec20" disabled={busy} onClick={() => run(() => desk.onRecord('step', step, OFFICER.name))} {...hint(L('Record this step', 'تسجيل هذه الخطوة'), [L('Saved with the time and your name, in the audit record.', 'تُحفظ مع الوقت واسمك في سجل التدقيق.')])}>
            {L('Record this step', 'تسجيل هذه الخطوة')}
          </button>
        ))}
    </div>
  );
}

function Summary({ r, d, onTab, desk }: { r: Row; d: Detail; onTab: (t: ModalTab) => void; desk: Desk }) {
  const [hot, setHot] = useState(false);
  const now = desk.live?.checksNow;
  const confirmed = now ? d.drivers.filter((x) => now.includes(x.id)).length : 0;
  const similar = (r.value * 100) / r.price;
  const max = Math.max(r.value, d.estimate ?? 0, similar);
  const w = (v: number) => `${(v / max) * 100}%`;
  const high = r.price > PRICE_RANGE.hi;
  const low = r.price < PRICE_RANGE.lo;
  // a small purchase is drawn in millions
  const small = max < 1;
  return (
    <div className="md14-grid is-3">
      <section className="c13">
        <header>
          <h2>{L('Why it is flagged', 'أسباب الملاحظات')}</h2>
          {now && (
            <span className="chk20" {...hint(L('Checked again just now', 'أُعيد الفحص الآن'), [L('Each check was run again on this tender’s records as you opened it.', 'أُعيد تشغيل كل فحص على سجلات هذه المناقصة عند فتحها.'), [L('Still found', 'ما زالت قائمة'), `${confirmed} / ${d.drivers.length}`]])}>
              <RefreshCw size={12} aria-hidden="true" />
              {L(`Re-checked now · ${confirmed} of ${d.drivers.length} found`, `أُعيد الفحص الآن · ${confirmed} من ${d.drivers.length}`)}
            </span>
          )}
        </header>
        <div className="c13-body is-scroll" tabIndex={0}>
          <ol className="tp13-why">
            {d.drivers.map((x, i) => (
              <li
                key={x.id}
                className="is-act"
                {...(WHERE[x.id] ? act(() => onTab(WHERE[x.id])) : { tabIndex: 0, onMouseEnter: () => setHot(true), onMouseLeave: () => setHot(false), onFocus: () => setHot(true), onBlur: () => setHot(false) })}
                {...hint(WHY[x.id], [x.note], WHERE[x.id] === 'bidders' ? OPEN_BIDDERS : WHERE[x.id] === 'documents' ? OPEN_DOCS : L('Shown in the price panel', 'معروض في لوحة السعر'))}
              >
                <span className="n num">{i + 1}</span>
                <b>{WHY[x.id]}</b>
                <span>{x.note}</span>
              </li>
            ))}
          </ol>
        </div>
        <NextStep r={r} d={d} desk={desk} />
      </section>
      <section className={`c13 ${hot ? 'is-hot' : ''}`}>
        <header>
          <h2>{L('Price', 'السعر')}</h2>
          <span>{small ? L('IQD millions', 'مليون دينار') : L('IQD billions', 'مليار دينار')}</span>
        </header>
        <div className="c13-body">
          <p className="tp13-price-big">
            <b className={`num ${high ? '' : 'is-flat'}`}>{signedIdx(r.price)}</b>
            <span>
              {high
                ? L('above similar contracts', 'أعلى من العقود المماثلة')
                : low
                  ? L('below similar contracts', 'أقل من العقود المماثلة')
                  : L('against similar contracts: within the usual range', 'مقابل العقود المماثلة: ضمن المدى المعتاد')}
            </span>
          </p>
          <div className="pc18" style={{ ['--r' as string]: similar / max }}>
            <span className="pc18-ref" aria-hidden="true" />
            {(
              [
                { k: 'sim', label: L('Similar contracts', 'العقود المماثلة'), v: similar, note: L('What the same items cost in past government purchases, adjusted for date and region.', 'كلفة المواد نفسها في مشتريات حكومية سابقة، معدّلة بحسب التاريخ والمنطقة.') },
                ...(d.estimate ? [{ k: 'est', label: L('Ministry estimate', 'الكلفة التخمينية'), v: d.estimate, note: L('The ministry’s own cost estimate, set before the bids were opened.', 'كلفة قدّرتها الوزارة قبل فتح العطاءات.') }] : []),
                { k: 'bid', label: d.valueLabel, v: r.value, note: '' },
              ] as const
            ).map((c) => (
              <div
                key={c.k}
                className={`pc18-c is-${c.k} ${c.k === 'bid' && high ? 'is-over' : ''}`}
                style={{ ['--v' as string]: c.v / max, ['--x' as string]: c.v > similar ? (c.v - similar) / c.v : 0 }}
                {...hint(c.label, [[L('Value', 'القيمة'), iqd(c.v)], c.k !== 'sim' && [L('Against similar contracts', 'مقابل العقود المماثلة'), signedIdx((c.v / similar) * 100)], c.note])}
              >
                <b className="num">{small ? Math.round(c.v * 1000) : c.v.toFixed(1)}</b>
                <span className="pc18-bar">
                  <i />
                </span>
                <span className="pc18-l">{c.label}</span>
              </div>
            ))}
          </div>
          {high && (
            <p className="md14-stake" {...hint(L('How this is worked out', 'كيف حُسب هذا'), [[d.valueLabel, iqd(r.value)], [L('Similar contracts', 'العقود المماثلة'), iqd(similar)], [L('Difference', 'الفرق'), iqd(r.value - similar)]])}>
              <b className="num">{iqd(r.value - similar)}</b>
              <span>{L('more than the same purchase at the price of similar contracts', 'أكثر من كلفة الشراء نفسه بأسعار العقود المماثلة')}</span>
            </p>
          )}
          <p className="tp13-note">
            {L('Similar contracts: what the same items cost in past government purchases, adjusted for date and region.', 'العقود المماثلة: كلفة المواد نفسها في مشتريات حكومية سابقة، معدّلة بحسب التاريخ والمنطقة.')}
          </p>
        </div>
      </section>
      <section className="c13">
        <header>
          <h2>{L('What happened, and when', 'ماذا جرى ومتى')}</h2>
          <span>{d.bidsLabel}</span>
        </header>
        <div className="c13-body is-scroll" tabIndex={0}>
          <ol className="tp13-steps">
            {d.timeline.map((s) => (
              <li
                key={s.at + s.label}
                className={`is-act ${s.flag ? 'is-flag' : s.now || s.future ? 'is-next' : ''}`}
                {...act(() => onTab('documents'))}
                {...hint(s.at, [s.label, s.flagText, s.flag ? L('A step with a reason to look.', 'خطوة فيها سبب للنظر.') : s.future ? L('Not yet happened.', 'لم تحدث بعد.') : null], OPEN_DOCS)}
              >
                <time>{s.at}</time>
                <b>{s.label}</b>
                {s.flagText && <em>{s.flagText}</em>}
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}

/* ───────────────────────── Documents ───────────────────────── */
function DocList({ d, short, sel, onSel, used }: { d: Detail; short?: boolean; sel: string | null; onSel: (id: string) => void; used: (id: string) => number }) {
  const pages = d.docs.reduce((s, x) => s + x.pages, 0);
  return (
    <section className="c13">
      <header>
        <h2>{short ? L('Documents', 'الوثائق') : L('Documents read by AI', 'وثائق قرأها الذكاء الاصطناعي')}</h2>
        <span>{short ? L(`${pages} pages`, `${pages} صفحة`) : L(`${d.docs.length} documents · ${pages} pages`, `${d.docs.length} وثائق · ${pages} صفحة`)}</span>
      </header>
      <div className="c13-body is-scroll" tabIndex={0}>
        <ul className="dc13-docs">
          {d.docs.map((x) => (
            <li
              key={x.id}
              className={`is-act ${sel === x.id ? 'is-on' : ''}`}
              aria-current={sel === x.id || undefined}
              {...act(() => onSel(x.id))}
              {...hint(x.title, [[L('Language', 'اللغة'), LANG[x.lang]], [L('Length', 'الطول'), pagesOf(x.pages)], [L('Cited on this screen', 'مستشهد بها في هذه الشاشة'), String(used(x.id))]], L('Click to light what was taken from it', 'انقر لإبراز ما استُخرج منها'))}
            >
              <FileText size={15} aria-hidden="true" />
              <b>{x.title}</b>
              <small>
                {LANG[x.lang]} · {pagesOf(x.pages)}
              </small>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Documents({ r, d }: { r: Row; d: Detail }) {
  const [sel, setSel] = useState<string | null>(null);
  const pick = (id: string) => setSel((v) => (v === id ? null : id));
  /** how a fact is drawn while a document is picked, and what a click on it does */
  const lit = (docs: string[]) => ({
    className: `is-act ${sel ? (docs.includes(sel) ? 'is-on' : 'is-dim') : ''}`,
    onClick: () => pick(docs[0]),
  });
  if (r.id !== T1162.id) {
    const docOf = (f: { src: string }) => d.docs.find((x) => f.src.includes(x.title))?.id ?? '';
    return (
      <div className="md14-grid is-docs2">
        <DocList d={d} sel={sel} onSel={pick} used={(id) => d.facts.filter((f) => docOf(f) === id).length} />
        <section className="c13">
          <header>
            <h2>{L('What they say, in plain words', 'ما تقوله بكلمات بسيطة')}</h2>
            <span>{L('Each fact with its page', 'كل معلومة مع صفحتها')}</span>
          </header>
          <div className="c13-body is-scroll" tabIndex={0}>
            <dl className="dc13-facts">
              {d.facts.map((f, i) => (
                <div key={f.k} {...lit([docOf(f)])} className={`${lit([docOf(f)]).className} ${i === d.facts.length - 1 ? 'is-find' : ''}`}>
                  <dt>{f.k}</dt>
                  <dd>
                    {f.text}
                    <Src>{f.src}</Src>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="tp13-note">{L('A flag is a reason to look. It is not a finding of wrongdoing.', 'الملاحظة سبب للنظر وليست إثباتاً لمخالفة.')}</p>
          </div>
        </section>
      </div>
    );
  }
  /** which documents each fact and the comparison were read from */
  const FROM = { what: ['bid'], price: ['eval', 'bid'], who: ['auth', 'bid'], must: ['spec', 'clar'], table: ['sheets', 'spec', 'clar'] };
  const used = (id: string) => Object.values(FROM).filter((v) => v.includes(id)).length;
  const title = (id: string) => d.docs.find((x) => x.id === id)!.title;
  const met = (m: (typeof MODELS)[number]) => REQUIREMENTS.filter((q) => m.meets[q.id]).length;
  return (
    <div className="md14-grid is-docs3">
      <DocList d={d} short sel={sel} onSel={pick} used={used} />
      <section className="c13">
        <header>
          <h2>{L('In plain words', 'بكلمات بسيطة')}</h2>
          <span>{L('Each fact with its page', 'كل معلومة مع صفحتها')}</span>
        </header>
        <div className="c13-body is-scroll" tabIndex={0}>
          <dl className="dc13-facts">
            <div {...lit(FROM.what)}>
              <dt>{L('What is being bought', 'ما الذي يُشترى')}</dt>
              <dd>
                {L('6 MRI systems and 6 CT scanners for six teaching hospitals, with installation, training and five years of maintenance.', '6 أجهزة رنين مغناطيسي و6 أجهزة مفراس لستة مستشفيات تعليمية، مع النصب والتدريب وصيانة لخمس سنوات.')}
                <Src>{`${title('bid')} · ${p(31)}`}</Src>
              </dd>
            </div>
            <div {...lit(FROM.price)}>
              <dt>{L('Price', 'السعر')}</dt>
              <dd>
                {L(`${iqd(T1162.bid)} from the only bidder. The ministry’s own estimate was ${iqd(T1162.estimate)}.`, `${iqd(T1162.bid)} من مقدّم العطاء الوحيد. وكانت الكلفة التخمينية للوزارة ${iqd(T1162.estimate)}.`)}
                <Src>{`${title('eval')} · ${p(9)}`}</Src>
              </dd>
            </div>
            <div {...lit(FROM.who)}>
              <dt>{L('Who bid', 'من تقدّم')}</dt>
              <dd>
                {L(`${T1162.bidderName}, the sole distributor of MRI Model A in Iraq.`, `${T1162.bidderName}، الموزّع الحصري لجهاز الرنين من الطراز A في العراق.`)}
                <Src>{`${title('auth')} · ${p(1)}`}</Src>
              </dd>
            </div>
            <div {...lit(FROM.must)}>
              <dt>{L('What the MRI must have', 'ما يجب أن يتوفر في جهاز الرنين')}</dt>
              <dd>
                {L('A magnet opening of at least 71 cm, a 48-channel head coil that plugs into the table, and cooling that loses no helium.', 'فتحة مغناطيس لا تقل عن 71 سم، وملف رأس بـ48 قناة يتصل بالطاولة، وتبريد بلا فقدان للهيليوم.')}
                <Src>{`${L('Clause', 'الفقرة')} ${CLAUSE.no} · ${p(CLAUSE.page)}`}</Src>
                <p className="dc13-ar" lang="ar">
                  {CLAUSE.ar}
                </p>
              </dd>
            </div>
          </dl>
        </div>
      </section>
      <section className={`c13 ${sel ? (FROM.table.includes(sel) ? 'is-hot' : 'is-dim') : ''}`}>
        <header>
          <h2>{L('What stands out', 'ما يلفت النظر')}</h2>
          <span>{L('Clause 2.4 against the four MRI models on the market', 'الفقرة 2.4 مقابل طرز الرنين الأربعة في السوق')}</span>
        </header>
        <div className="c13-body is-scroll" tabIndex={0}>
          <p className="dc13-find">
            <b>{L('Only one model can meet the specification.', 'طراز واحد فقط يستوفي المواصفة.')}</b>{' '}
            {L('It is Model A, and the only bidder is its sole distributor. Two other models miss by 1 cm.', 'هو الطراز A، ومقدّم العطاء الوحيد هو موزّعه الحصري. وطرازان آخران يقصّران بسنتيمتر واحد.')}
          </p>
          <table className="m13">
            <thead>
              <tr>
                <th>{L('The clause asks for', 'تطلب الفقرة')}</th>
                {MODELS.map((m) => (
                  <th key={m.id} className={m.id === 'A' ? 'is-a' : ''}>
                    <b>{m.name}</b>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {REQUIREMENTS.map((q) => (
                <tr key={q.id}>
                  <th scope="row">
                    {q.label}
                    <br />
                    <b>
                      <bdi>{q.need}</bdi>
                    </b>
                  </th>
                  {MODELS.map((m) => (
                    <td
                      key={m.id}
                      className={`${m.meets[q.id] ? 'ok' : 'no'} ${m.id === 'A' ? 'is-a' : ''}`}
                      {...hint(`${m.name} · ${q.label}`, [[L('The clause asks for', 'تطلب الفقرة'), q.need], [m.name, m.values[q.id]], m.meets[q.id] ? L('Meets the clause.', 'يستوفي الفقرة.') : L('Does not meet the clause.', 'لا يستوفي الفقرة.')])}
                    >
                      {m.meets[q.id] ? <Check size={14} aria-label={L('Meets', 'يستوفي')} /> : <X size={14} aria-label={L('Does not meet', 'لا يستوفي')} />}
                      <bdi>{m.values[q.id]}</bdi>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{L('Meets the clause', 'يستوفي الفقرة')}</th>
                {MODELS.map((m) => (
                  <td key={m.id} className={m.id === 'A' ? 'is-a' : ''}>
                    {L(`${met(m)} of ${REQUIREMENTS.length}`, `${met(m)} من ${REQUIREMENTS.length}`)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
          <p className="tp13-note">{L('A question for the committee before the contract is signed. It is not a finding of wrongdoing.', 'سؤال تجيب عنه اللجنة قبل توقيع العقد، وليس إثباتاً لمخالفة.')}</p>
        </div>
      </section>
    </div>
  );
}

/* ───────────────────────── Bidders ───────────────────────── */
const RESULT: Record<Bidder['status'], string> = {
  bid: L('Not selected', 'لم يُختر'),
  lowest: L('Lowest bid', 'أوطأ عطاء'),
  recommended: L('Recommended', 'موصى به'),
  won: L('Won', 'فاز'),
  withdrawn: L('Withdrew', 'انسحب'),
};
/** the bids as the opening record holds them, lowest first */
function Bids({ bidders }: { bidders: Bidder[] }) {
  return (
    <table className="bd20">
      <thead>
        <tr>
          <th>{L('Company', 'الشركة')}</th>
          <th>{L('Registered', 'التسجيل')}</th>
          <th className="r">{L('Bid', 'العطاء')}</th>
          <th>{L('Result', 'النتيجة')}</th>
        </tr>
      </thead>
      <tbody>
        {bidders.map((b) => (
          <tr key={b.id} className={b.status === 'won' || b.status === 'recommended' ? 'is-win' : b.status === 'withdrawn' ? 'is-out' : ''}>
            <td>
              <b>{b.name}</b>
              <small>
                {b.city} · <bdi>{b.id}</bdi>
              </small>
            </td>
            <td className="num">{b.registered.slice(0, 4)}</td>
            <td className="r num">{iqd(b.amount)}</td>
            <td>
              {RESULT[b.status]}
              {b.late && <em>{L('logged late', 'سُجّل متأخراً')}</em>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Bidders({ r, d, bidders }: { r: Row; d: Detail; bidders: Bidder[] | null }) {
  const { go } = useNav();
  const has = (id: string) => r.flags.includes(id);
  const [node, setNode] = useState<string | null>(null);
  const ring = d.ring ? RINGS.find((x) => x.id === d.ring) : null;
  const checks: { k: string; ok: boolean; text: string; how: string }[] = [
    {
      k: L('Owners and signatories, company registry', 'المالكون والمخوَّلون بالتوقيع، سجل الشركات'),
      how: L('Owners and authorised signatories of every bidder, compared in the company registry.', 'مالكو كل مقدّم عطاء ومخوَّلوه بالتوقيع، قورنوا في سجل الشركات.'),
      ok: !ring && !has('linked'),
      text: ring ? ring.pattern : has('linked') ? L('Two bidders share a director', 'مقدّما عطاءين يشتركان في مدير مفوّض') : L('No owner or signatory shared between bidders', 'لا مالك ولا مخوَّل مشترك بين مقدّمي العطاءات'),
    },
    {
      k: L('Addresses, phones and bank accounts', 'العناوين والهواتف والحسابات المصرفية'),
      how: L('Registered addresses, phone numbers and bank accounts, compared across the bidders.', 'العناوين المسجّلة وأرقام الهواتف والحسابات المصرفية، قورنت بين مقدّمي العطاءات.'),
      ok: !ring && !has('linked'),
      text: ring || has('linked') ? L('Shared details found between bidders', 'تفاصيل مشتركة بين مقدّمي العطاءات') : L('Nothing shared', 'لا شيء مشترك'),
    },
    {
      k: L('Debarment list', 'القائمة السوداء'),
      how: L('Bidders’ names, with their spelling variants, compared with the debarment list.', 'أسماء مقدّمي العطاءات بصيغ كتابتها المختلفة، قورنت بالقائمة السوداء.'),
      ok: !has('debar'),
      text: has('debar') ? L('The winner matches a debarred firm under a variant name', 'الشركة الفائزة تطابق شركة مدرجة باسم مختلف') : L('No match', 'لا تطابق'),
    },
    {
      k: L('Past awards from this ministry', 'إحالات سابقة من الوزارة نفسها'),
      how: L('This ministry’s past awards to the same companies.', 'إحالات الوزارة السابقة إلى الشركات نفسها.'),
      ok: !has('rotation') && !has('direct'),
      text: has('rotation')
        ? L('The same firms have taken turns winning', 'الشركات نفسها تناوبت على الفوز')
        : has('direct')
          ? L('Repeated direct awards to one contractor', 'دعوات مباشرة متكررة للمقاول نفسه')
          : L('No pattern across past awards', 'لا نمط في الإحالات السابقة'),
    },
    {
      k: L('Company age and size against the contract', 'عمر الشركة وحجمها مقابل العقد'),
      how: L('The company’s registration date and size, compared with the contract value.', 'تاريخ تسجيل الشركة وحجمها، مقارنةً بقيمة العقد.'),
      ok: !has('newco'),
      text: has('newco') ? L('Registered a few months before the notice', 'سُجّلت قبل الإعلان بأشهر قليلة') : L('In line with the contract', 'متناسب مع العقد'),
    },
    {
      k: L('Evaluation committee', 'لجنة تحليل وتقييم العطاءات'),
      how: L('Committee members, compared with the bidders’ owners and signatories.', 'أعضاء اللجنة، قورنوا بمالكي مقدّمي العطاءات ومخوَّليهم بالتوقيع.'),
      ok: !has('coi'),
      text: has('coi') ? L('A member is linked to the lead bidder', 'عضو تربطه صلة بمقدّم العطاء الأول') : L('No link to any bidder', 'لا صلة بأي مقدّم عطاء'),
    },
  ];
  return (
    <div className={`md14-grid ${ring ? 'is-bid2' : bidders ? 'is-bid1 has-bids' : 'is-bid1'}`}>
      {!ring && bidders && (
        <section className="c13">
          <header>
            <h2>{L('Bids received', 'العطاءات المستلمة')}</h2>
            <span>{d.bidsLabel}</span>
          </header>
          <div className="c13-body is-scroll" tabIndex={0}>
            <Bids bidders={bidders} />
          </div>
        </section>
      )}
      {ring && (
        <section className="c13">
          <header>
            <h2>{ring.name}</h2>
            <span>{L(`${ring.firms} connected companies · ${ring.tenders} tenders`, `${ring.firms} شركات مترابطة · ${ring.tenders} مناقصات`)}</span>
            <span className="sp" />
            <button className="link13" onClick={() => go('networks', null, null, { ring: ring.id })}>
              {L('Open in Suppliers', 'فتح في المجهّزين')}
              <ArrowRight size={14} className="flip13" aria-hidden="true" />
            </button>
          </header>
          <div className="su13-graph">
            <Graph ringId={ring.id} node={node} link={null} lights={null} names onNode={(id) => setNode(id === node ? null : id)} onLink={() => {}} onClear={() => setNode(null)} />
          </div>
        </section>
      )}
      <section className="c13">
        <header>
          <h2>{L('Checks on the bidders', 'التدقيق في مقدّمي العطاءات')}</h2>
          <span>{d.contractor ? d.contractor : d.bidsLabel}</span>
        </header>
        <div className="c13-body is-scroll" tabIndex={0}>
          {ring && bidders && (
            <>
              <p className="su13-h">{L('Bids received', 'العطاءات المستلمة')}</p>
              <Bids bidders={bidders} />
              <p className="su13-h">{L('Checks', 'الفحوص')}</p>
            </>
          )}
          <ul className="ck14">
            {checks.map((c) => (
              <li
                key={c.k}
                className={`is-act ${c.ok ? 'is-ok' : 'is-flag'}`}
                {...(!c.ok && ring ? act(() => go('networks', null, null, { ring: ring.id })) : { tabIndex: 0 })}
                {...hint(c.k, [[L('Result', 'النتيجة'), c.ok ? L('Nothing found', 'لا شيء') : L('A reason to look', 'سبب للنظر')], c.how], !c.ok && ring ? L('Click to open the group in Suppliers', 'انقر لفتح المجموعة في المجهّزين') : undefined)}
              >
                {c.ok ? <Check size={15} aria-hidden="true" /> : <CircleAlert size={15} aria-hidden="true" />}
                <span>
                  <b>{c.k}</b>
                  <span>{c.text}</span>
                </span>
              </li>
            ))}
          </ul>
          {ring && (
            <>
              <p className="su13-h">{L('Tenders of this group', 'مناقصات هذه المجموعة')}</p>
              <ul className="su13-tenders">
                {ringTenders(ring.id).map(({ t, who }) => {
                  const open = t.tid && t.tid !== r.id && rowById(t.tid) ? t.tid : null;
                  return (
                  <li
                    key={t.id}
                    className={open ? 'is-act' : t.tid === r.id ? 'is-here' : ''}
                    {...(open ? act(() => go('tender', open)) : {})}
                    {...hint(t.label, [(t.sub ?? '').split(' · ')[0], [L('Awarded to', 'أُحيلت إلى'), who ? (who.short ?? who.label) : L('In evaluation', 'قيد التحليل')]], open ? L('Click to open this tender', 'انقر لفتح هذه المناقصة') : t.tid === r.id ? L('The tender you are looking at', 'المناقصة المعروضة الآن') : undefined)}
                  >
                    <span>
                      <b>{t.label}</b> {(t.sub ?? '').split(' · ')[0]}
                    </span>
                    <span>{who ? (who.short ?? who.label) : L('In evaluation', 'قيد التحليل')}</span>
                  </li>
                  );
                })}
              </ul>
            </>
          )}
          <p className="tp13-note">{L('A connection is a reason to look, not proof of wrongdoing.', 'الصلة سبب للنظر وليست إثباتاً لمخالفة.')}</p>
        </div>
      </section>
    </div>
  );
}

/** One tender as a pop-up over the list: what stands out, what its documents say, and who is bidding. */
export function TenderModal({ row, live, onRecord, onWithdraw, tab, onTab, onClose }: { row: Row; tab: ModalTab; onTab: (t: ModalTab) => void; onClose: () => void } & Desk) {
  // a sample tender keeps the fuller record written for it; any other is shown as the database holds it
  const d: Detail = !rowById(row.id) && live ? live.detail : detailOf(row);
  const bidders = live?.bidders.length ? live.bidders : null;
  const desk: Desk = { live, onRecord, onWithdraw };
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    box.current?.focus({ preventScroll: true });
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const m = ministryById(row.ministry);
  const similar = (row.value * 100) / row.price;
  const current: ModalTab = tab === 'documents' || tab === 'bidders' ? tab : 'summary';
  const pages = d.docs.reduce((s, x) => s + x.pages, 0);
  const size = current === 'summary' ? 'm' : current === 'documents' ? (row.id === T1162.id ? 'l' : d.docs.length > 5 ? 'm' : 's') : d.ring ? 'l' : bidders ? 's' : 'xs';
  const TABS: [ModalTab, string][] = [
    ['summary', L('Summary', 'الملخّص')],
    ['documents', L(`Documents · ${pages} pages`, `الوثائق · ${pages} صفحة`)],
    ['bidders', L('Bidders', 'مقدّمو العطاءات')],
  ];
  // drawn over the whole window, the top bar included
  return createPortal(
    <div className="md14" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md14-box" data-size={size} role="dialog" aria-modal="true" aria-labelledby="md14-h" tabIndex={-1} ref={box}>
        <div className="md14-head">
          <span className={`md14-score num ${row.score >= 80 ? 'is-hi' : row.score >= 60 ? 'is-mid' : 'is-lo'}`} title={L('Risk score out of 100', 'درجة الخطورة من 100')}>
            {row.score}
            <small>{L('risk', 'خطورة')}</small>
          </span>
          <div className="md14-t">
            <h2 id="md14-h">{row.title}</h2>
            <p>
              <b>{m?.name}</b>
              <i className="dot" />
              <span>{row.place}</span>
              <i className="dot" />
              <span>{d.method}</span>
              <i className="dot" />
              <bdi>{row.id}</bdi>
              <i className="dot" />
              <span className={`st is-${row.group}`}>
                <i />
                {STATUS[row.group]}
              </span>
              {d.next && (
                <>
                  <i className="dot" />
                  <span className="is-due">{d.next}</span>
                </>
              )}
            </p>
          </div>
          <button className="md14-x" onClick={onClose} aria-label={L('Close', 'إغلاق')}>
            <X size={18} />
          </button>
        </div>
        <div className="md14-bar">
          <dl className="md14-k">
            <div {...hint(d.valueLabel, [[L('Against similar contracts', 'مقابل العقود المماثلة'), signedIdx(row.price)], d.estimate ? [L('Against the ministry estimate', 'مقابل الكلفة التخمينية'), signedIdx((row.value / d.estimate) * 100)] : null])}>
              <dt>{d.valueLabel}</dt>
              <dd className="num">{iqd(row.value)}</dd>
            </div>
            <div {...hint(L('Ministry estimate', 'الكلفة التخمينية'), [L('The ministry’s own cost estimate, set before the bids were opened.', 'كلفة قدّرتها الوزارة قبل فتح العطاءات.')])}>
              <dt>{L('Ministry estimate', 'الكلفة التخمينية')}</dt>
              <dd className="num">{d.estimate ? iqd(d.estimate) : '—'}</dd>
            </div>
            <div {...hint(L('Similar contracts', 'العقود المماثلة'), [L('What the same items cost in past government purchases, adjusted for date and region.', 'كلفة المواد نفسها في مشتريات حكومية سابقة، معدّلة بحسب التاريخ والمنطقة.')])}>
              <dt>{L('Similar contracts', 'العقود المماثلة')}</dt>
              <dd className="num">
                {iqd(similar)} <em className={row.price > PRICE_RANGE.hi ? 'up' : ''}>{signedIdx(row.price)}</em>
              </dd>
            </div>
            <div className="is-act" onClick={() => onTab('bidders')} {...hint(L('Bids', 'العطاءات'), [d.bidsLabel], OPEN_BIDDERS)}>
              <dt>{L('Bids', 'العطاءات')}</dt>
              <dd className="num">{row.bids}</dd>
            </div>
          </dl>
          <span className="sp" />
          <div className="seg13 md14-tabs" role="group" aria-label={L('Sections of the tender', 'أقسام المناقصة')}>
            {TABS.map(([id, label]) => (
              <button key={id} aria-pressed={current === id} onClick={() => onTab(id)}>
                {label}
              </button>
            ))}
          </div>
          <button className="md14-ask" onClick={() => askGemini(row.id === T1162.id ? { id: 'imaging' } : { text: L(`Tell me about tender ${row.id}`, `حدّثني عن المناقصة ${row.id}`) })}>
            <Sparkles size={15} aria-hidden="true" />
            {L('Ask AI', 'اسأل المساعد')}
          </button>
        </div>
        <div className="md14-body">
          {current === 'summary' && <Summary r={row} d={d} onTab={onTab} desk={desk} />}
          {current === 'documents' && <Documents r={row} d={d} />}
          {current === 'bidders' && <Bidders r={row} d={d} bidders={bidders} />}
        </div>
      </div>
    </div>,
    document.body,
  );
}
