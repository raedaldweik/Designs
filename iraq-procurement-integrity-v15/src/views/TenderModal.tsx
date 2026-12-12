import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, CircleAlert, FileText, Sparkles, X } from 'lucide-react';
import { CLAUSE, MODELS, REQUIREMENTS, T1162 } from '../data/imaging';
import { ministryById } from '../data/ministries';
import { RINGS } from '../data/network';
import { PRICE_RANGE } from '../data/tenders';
import type { Row } from '../data/tenderList';
import { arCount, iqd } from '../lib/format';
import { L } from '../lib/i18n';
import { useNav } from '../lib/route';
import { askGemini } from './GeminiDock';
import { Graph } from './suppliers/Graph';
import { ringTenders } from './suppliers/model';
import { signedIdx } from './tenders/data';
import { detailOf, type Detail } from './tenders/detail';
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

/** What a reviewer would do next, by the main reason the tender is flagged. Worded as a suggestion, never a finding. */
const NEXT: Record<string, string> = {
  price: L('Ask the committee to justify the price against similar contracts.', 'طلب تبرير السعر من اللجنة مقابل العقود المماثلة.'),
  single: L('Re-publish the notice so that the other registered suppliers can bid.', 'إعادة الإعلان ليتمكن بقية المجهّزين المسجّلين من التقديم.'),
  spec: L('Send the specification to an independent technical panel.', 'إحالة المواصفة إلى لجنة فنية مستقلة.'),
  linked: L('Ask the bidders to declare their owners and signatories.', 'طلب إفصاح مقدّمي العطاءات عن المالكين والمخوَّلين بالتوقيع.'),
  cover: L('Compare the bids line by line.', 'مقارنة العطاءات فقرة بفقرة.'),
  window: L('Extend the bidding period and re-publish the notice.', 'تمديد مدة التقديم وإعادة الإعلان.'),
  newco: L('Check the company’s capacity and past work.', 'التحقق من قدرة الشركة وأعمالها السابقة.'),
  amend: L('Review the change orders before the next payment.', 'مراجعة أوامر الغيار قبل الدفعة التالية.'),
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
function Summary({ r, d }: { r: Row; d: Detail }) {
  const similar = (r.value * 100) / r.price;
  const max = Math.max(r.value, d.estimate ?? 0, similar);
  const w = (v: number) => `${(v / max) * 100}%`;
  const high = r.price > PRICE_RANGE.hi;
  const low = r.price < PRICE_RANGE.lo;
  return (
    <div className="md14-grid is-3">
      <section className="c13">
        <header>
          <h2>{L('Why it is flagged', 'أسباب الملاحظات')}</h2>
        </header>
        <div className="c13-body is-scroll" tabIndex={0}>
          <ol className="tp13-why">
            {d.drivers.map((x, i) => (
              <li key={x.id}>
                <span className="n num">{i + 1}</span>
                <b>{WHY[x.id]}</b>
                <span>{x.note}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="md14-next">
          <ArrowRight size={16} className="flip13" aria-hidden="true" />
          <span>
            <small>{WHEN[r.group]}</small>
            <b>{nextStep(r, d)}</b>
          </span>
        </p>
      </section>
      <section className="c13">
        <header>
          <h2>{L('Price', 'السعر')}</h2>
          <span>{L('IQD billions', 'مليار دينار')}</span>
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
          <div className="b13 tp13-bars">
            <span className="bl">{d.valueLabel}</span>
            <span className="bt">
              <i className={high ? 'is-bad' : 'is-cta'} style={{ width: w(r.value) }} />
            </span>
            <span className="bv num">{r.value.toFixed(1)}</span>
            {d.estimate && (
              <>
                <span className="bl">{L('Ministry estimate', 'الكلفة التخمينية')}</span>
                <span className="bt">
                  <i className="is-mute" style={{ width: w(d.estimate) }} />
                </span>
                <span className="bv num">{d.estimate.toFixed(1)}</span>
              </>
            )}
            <span className="bl">{L('Similar contracts', 'العقود المماثلة')}</span>
            <span className="bt">
              <i style={{ width: w(similar) }} />
            </span>
            <span className="bv num">{similar.toFixed(1)}</span>
          </div>
          {high && (
            <p className="md14-stake">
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
              <li key={s.at + s.label} className={s.flag ? 'is-flag' : s.now || s.future ? 'is-next' : ''}>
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
function DocList({ d, short }: { d: Detail; short?: boolean }) {
  const pages = d.docs.reduce((s, x) => s + x.pages, 0);
  return (
    <section className="c13">
      <header>
        <h2>{short ? L('Documents', 'الوثائق') : L('Documents read by Gemini', 'وثائق قرأها Gemini')}</h2>
        <span>{short ? L(`${pages} pages`, `${pages} صفحة`) : L(`${d.docs.length} documents · ${pages} pages`, `${d.docs.length} وثائق · ${pages} صفحة`)}</span>
      </header>
      <div className="c13-body is-scroll" tabIndex={0}>
        <ul className="dc13-docs">
          {d.docs.map((x) => (
            <li key={x.id}>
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
  if (r.id !== T1162.id)
    return (
      <div className="md14-grid is-docs2">
        <DocList d={d} />
        <section className="c13">
          <header>
            <h2>{L('What they say, in plain words', 'ما تقوله بكلمات بسيطة')}</h2>
            <span>{L('Each fact with its page', 'كل معلومة مع صفحتها')}</span>
          </header>
          <div className="c13-body is-scroll" tabIndex={0}>
            <dl className="dc13-facts">
              {d.facts.map((f, i) => (
                <div key={f.k} className={i === d.facts.length - 1 ? 'is-find' : ''}>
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
  const title = (id: string) => d.docs.find((x) => x.id === id)!.title;
  const met = (m: (typeof MODELS)[number]) => REQUIREMENTS.filter((q) => m.meets[q.id]).length;
  return (
    <div className="md14-grid is-docs3">
      <DocList d={d} short />
      <section className="c13">
        <header>
          <h2>{L('In plain words', 'بكلمات بسيطة')}</h2>
          <span>{L('Each fact with its page', 'كل معلومة مع صفحتها')}</span>
        </header>
        <div className="c13-body is-scroll" tabIndex={0}>
          <dl className="dc13-facts">
            <div>
              <dt>{L('What is being bought', 'ما الذي يُشترى')}</dt>
              <dd>
                {L('6 MRI systems and 6 CT scanners for six teaching hospitals, with installation, training and five years of maintenance.', '6 أجهزة رنين مغناطيسي و6 أجهزة مفراس لستة مستشفيات تعليمية، مع النصب والتدريب وصيانة لخمس سنوات.')}
                <Src>{`${title('bid')} · ${p(31)}`}</Src>
              </dd>
            </div>
            <div>
              <dt>{L('Price', 'السعر')}</dt>
              <dd>
                {L(`${iqd(T1162.bid)} from the only bidder. The ministry’s own estimate was ${iqd(T1162.estimate)}.`, `${iqd(T1162.bid)} من مقدّم العطاء الوحيد. وكانت الكلفة التخمينية للوزارة ${iqd(T1162.estimate)}.`)}
                <Src>{`${title('eval')} · ${p(9)}`}</Src>
              </dd>
            </div>
            <div>
              <dt>{L('Who bid', 'من تقدّم')}</dt>
              <dd>
                {L(`${T1162.bidderName}, the sole distributor of MRI Model A in Iraq.`, `${T1162.bidderName}، الموزّع الحصري لجهاز الرنين من الطراز A في العراق.`)}
                <Src>{`${title('auth')} · ${p(1)}`}</Src>
              </dd>
            </div>
            <div>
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
      <section className="c13">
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
                    <td key={m.id} className={`${m.meets[q.id] ? 'ok' : 'no'} ${m.id === 'A' ? 'is-a' : ''}`}>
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
function Bidders({ r, d }: { r: Row; d: Detail }) {
  const { go } = useNav();
  const has = (id: string) => r.flags.includes(id);
  const ring = d.ring ? RINGS.find((x) => x.id === d.ring) : null;
  const checks: { k: string; ok: boolean; text: string }[] = [
    {
      k: L('Owners and signatories, company registry', 'المالكون والمخوَّلون بالتوقيع، سجل الشركات'),
      ok: !ring && !has('linked'),
      text: ring ? ring.pattern : has('linked') ? L('Two bidders share a director', 'مقدّما عطاءين يشتركان في مدير مفوّض') : L('No owner or signatory shared between bidders', 'لا مالك ولا مخوَّل مشترك بين مقدّمي العطاءات'),
    },
    {
      k: L('Addresses, phones and bank accounts', 'العناوين والهواتف والحسابات المصرفية'),
      ok: !ring && !has('linked'),
      text: ring || has('linked') ? L('Shared details found between bidders', 'تفاصيل مشتركة بين مقدّمي العطاءات') : L('Nothing shared', 'لا شيء مشترك'),
    },
    {
      k: L('Debarment list', 'القائمة السوداء'),
      ok: !has('debar'),
      text: has('debar') ? L('The winner matches a debarred firm under a variant name', 'الشركة الفائزة تطابق شركة مدرجة باسم مختلف') : L('No match', 'لا تطابق'),
    },
    {
      k: L('Past awards from this ministry', 'إحالات سابقة من الوزارة نفسها'),
      ok: !has('rotation') && !has('direct'),
      text: has('rotation')
        ? L('The same firms have taken turns winning', 'الشركات نفسها تناوبت على الفوز')
        : has('direct')
          ? L('Repeated direct awards to one contractor', 'دعوات مباشرة متكررة للمقاول نفسه')
          : L('No pattern across past awards', 'لا نمط في الإحالات السابقة'),
    },
    {
      k: L('Company age and size against the contract', 'عمر الشركة وحجمها مقابل العقد'),
      ok: !has('newco'),
      text: has('newco') ? L('Registered a few months before the notice', 'سُجّلت قبل الإعلان بأشهر قليلة') : L('In line with the contract', 'متناسب مع العقد'),
    },
    {
      k: L('Evaluation committee', 'لجنة تحليل وتقييم العطاءات'),
      ok: !has('coi'),
      text: has('coi') ? L('A member is linked to the lead bidder', 'عضو تربطه صلة بمقدّم العطاء الأول') : L('No link to any bidder', 'لا صلة بأي مقدّم عطاء'),
    },
  ];
  return (
    <div className={`md14-grid ${ring ? 'is-bid2' : 'is-bid1'}`}>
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
            <Graph ringId={ring.id} node={null} link={null} lights={null} names onNode={() => {}} onLink={() => {}} onClear={() => {}} />
          </div>
        </section>
      )}
      <section className="c13">
        <header>
          <h2>{L('Checks on the bidders', 'التدقيق في مقدّمي العطاءات')}</h2>
          <span>{d.contractor ? d.contractor : d.bidsLabel}</span>
        </header>
        <div className="c13-body is-scroll" tabIndex={0}>
          <ul className="ck14">
            {checks.map((c) => (
              <li key={c.k} className={c.ok ? 'is-ok' : 'is-flag'}>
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
                {ringTenders(ring.id).map(({ t, who }) => (
                  <li key={t.id}>
                    <span>
                      <b>{t.label}</b> {(t.sub ?? '').split(' · ')[0]}
                    </span>
                    <span>{who ? (who.short ?? who.label) : L('In evaluation', 'قيد التحليل')}</span>
                  </li>
                ))}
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
export function TenderModal({ row, tab, onTab, onClose }: { row: Row; tab: ModalTab; onTab: (t: ModalTab) => void; onClose: () => void }) {
  const d = detailOf(row);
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
  const size = current === 'summary' ? 'm' : current === 'documents' ? (row.id === T1162.id ? 'l' : d.docs.length > 5 ? 'm' : 's') : d.ring ? 'l' : 'xs';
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
            <div>
              <dt>{d.valueLabel}</dt>
              <dd className="num">{iqd(row.value)}</dd>
            </div>
            <div>
              <dt>{L('Ministry estimate', 'الكلفة التخمينية')}</dt>
              <dd className="num">{d.estimate ? iqd(d.estimate) : '—'}</dd>
            </div>
            <div>
              <dt>{L('Similar contracts', 'العقود المماثلة')}</dt>
              <dd className="num">
                {iqd(similar)} <em className={row.price > PRICE_RANGE.hi ? 'up' : ''}>{signedIdx(row.price)}</em>
              </dd>
            </div>
            <div>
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
            {L('Ask Gemini', 'اسأل Gemini')}
          </button>
        </div>
        <div className="md14-body">
          {current === 'summary' && <Summary r={row} d={d} />}
          {current === 'documents' && <Documents r={row} d={d} />}
          {current === 'bidders' && <Bidders r={row} d={d} />}
        </div>
      </div>
    </div>,
    document.body,
  );
}
