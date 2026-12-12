import { T1162, DOCS } from '../../data/imaging';
import { TODAY, type Row } from '../../data/tenderList';
import { nextStep } from '../../data/tenders';
import { tenderRecord, type RecordStep } from '../../data/tenderRecords';
import { AR, L } from '../../lib/i18n';
import { iqd } from '../../lib/format';
import { factsOf, WHY } from './plain';

/** Synthetic. Everything the pop-up shows for a tender, in one shape, whether the tender is a built-out sample or a list row. */
export type DocLang = 'ar' | 'en' | 'ar+en';
export type Doc = { id: string; title: string; lang: DocLang; pages: number };
export type Fact = { k: string; text: string; src: string };
export type Detail = {
  method: string;
  valueLabel: string;
  estimate: number | null;
  bidsLabel: string;
  contractor?: string;
  drivers: { id: string; note: string }[];
  timeline: RecordStep[];
  ring?: string;
  next?: string;
  docs: Doc[];
  facts: Fact[];
};

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_AR = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const date = (iso: string) => new Date(`${iso}T12:00:00Z`);
const isoOf = (d: Date) => d.toISOString().slice(0, 10);
/** a working day: Friday and Saturday move to Sunday */
function add(iso: string, days: number): string {
  const d = date(iso);
  d.setUTCDate(d.getUTCDate() + days);
  const w = d.getUTCDay();
  if (w === 5) d.setUTCDate(d.getUTCDate() + 2);
  if (w === 6) d.setUTCDate(d.getUTCDate() + 1);
  return isoOf(d);
}
const min = (a: string, b: string) => (a < b ? a : b);
/** "12 Oct" · "12 تشرين الأول", with the year when it is not 2026 */
export function dayMonthOf(iso: string): string {
  const d = date(iso);
  const y = d.getUTCFullYear();
  const m = (AR ? MONTHS_AR : MONTHS_EN)[d.getUTCMonth()];
  return `${d.getUTCDate()} ${m}${y === 2026 ? '' : ` ${y}`}`;
}

const FIRMS = [
  L('Sawari Al-Janoub General Trading', 'صواري الجنوب للتجارة العامة'),
  L('Ufuq Dijla Engineering', 'أفق دجلة للهندسة'),
  L('Nakheel Al-Shatt Contracting', 'نخيل الشط للمقاولات'),
  L('Jisr Babil Construction', 'جسر بابل للإنشاءات'),
  L('Wahat Al-Furat Supplies', 'واحة الفرات للتجهيزات'),
  L('Qimam Al-Shamal Works', 'قمم الشمال للأعمال'),
  L('Manar Al-Ahwar Services', 'منار الأهوار للخدمات'),
  L('Darb Al-Hadar Logistics', 'درب الحضر للنقل'),
  L('Sada Al-Khaleej Technical', 'صدى الخليج الفنية'),
  L('Burj Al-Nahrain Industries', 'برج النهرين للصناعات'),
];

const bidsLabel = (n: number) => (n === 1 ? L('1 bid', 'عطاء واحد') : L(`${n} bids`, n === 2 ? 'عطاءان' : `${n} عطاءات`));

/** one sentence per reason, with the row's own numbers */
function noteOf(id: string, r: Row, h: number, W: number): string {
  const up = Math.round(r.price - 100);
  switch (id) {
    case 'price': return L(`Unit prices ${up}% above ${5 + (h % 5)} similar contracts`, `أسعار الوحدات أعلى بنسبة ${up}% من ${5 + (h % 5)} عقود مماثلة`);
    case 'single': return L(`1 bid received; ${4 + (h % 5)} suppliers are registered for this kind of purchase`, `عطاء واحد مستلم، و${4 + (h % 5)} مجهّزين مسجّلين لهذا النوع من المشتريات`);
    case 'spec': return L('The specification matches one product on the market', 'المواصفة تطابق منتجاً واحداً في السوق');
    case 'linked': return L('Two bidders share an address and a phone number', 'مقدّما عطاءين يشتركان في العنوان ورقم الهاتف');
    case 'cover': return L('The losing bids are priced a fixed step above the winner', 'العطاءات الخاسرة مسعّرة بفارق ثابت عن العطاء الفائز');
    case 'window': return L(`${W} days to bid; the usual is 21 or more`, `${W} أيام للتقديم، والمعتاد 21 يوماً فأكثر`);
    case 'newco': return L(`The recommended company was registered ${3 + (h % 4)} months before the notice`, `سُجّلت الشركة الموصى بها قبل الإعلان بـ${3 + (h % 4)} أشهر`);
    case 'amend': return L(`Value up ${18 + (h % 21)}% through ${3 + (h % 3)} variation orders`, `ارتفعت القيمة ${18 + (h % 21)}% عبر ${3 + (h % 3)} أوامر تغيير`);
    case 'lowball': return L(`Winning bid ${-up}% below similar contracts`, `العطاء الفائز أقل من العقود المماثلة بنسبة ${-up}%`);
    case 'extend': return L(`${3 + (h % 2)} time extensions since signing`, `${3 + (h % 2)} تمديدات للمدة منذ التوقيع`);
    case 'direct': return L('Awarded by direct invitation, without competition', 'أُحيلت بدعوة مباشرة بلا منافسة');
    case 'split': return L(`${11 + (h % 14)} orders placed just under the approval limit`, `${11 + (h % 14)} أمر شراء بقيمة تقل قليلاً عن سقف الصلاحية`);
    case 'rotation': return L('The same firms have taken turns winning this purchase', 'الشركات نفسها تناوبت على الفوز بهذا الشراء');
    case 'late': return L('The winning bid was logged after the closing time', 'سُجّل العطاء الفائز بعد وقت الغلق');
    case 'withdraw': return L('The lowest bidder withdrew; the next bid is recommended', 'انسحب صاحب أوطأ عطاء وأُوصي بالعطاء التالي');
    default: return WHY[id] ?? '';
  }
}

const S = {
  notice: L('Notice published', 'نشر الإعلان'),
  invite: L('Invitation sent', 'توجيه الدعوة'),
  opened: L('Bids closed and opened', 'غلق المناقصة وفتح العطاءات'),
  evalSigned: L('Evaluation signed', 'توقيع محضر التحليل'),
  evalNow: L('Evaluation under way', 'التحليل جارٍ'),
  evalDue: L('Evaluation report due', 'موعد محضر التحليل'),
  award: L('Award recommended', 'التوصية بالإحالة'),
  signature: L('Signature planned', 'موعد التوقيع'),
  signed: L('Contract signed', 'توقيع العقد'),
  changed: L('Contract changed', 'تعديل العقد'),
};

function generated(r: Row): Omit<Detail, 'docs' | 'facts'> {
  const h = hash(r.id);
  const direct = r.flags.includes('direct');
  const W = r.flags.includes('window') ? 7 + (h % 3) : 21 + (h % 9);
  const note = (id: string) => noteOf(id, r, h, W);
  const has = (id: string) => r.flags.includes(id);
  const flagOn = (ids: string[]) => {
    const id = ids.find(has);
    return id ? { flag: id, flagText: note(id) } : {};
  };
  const past = add(TODAY, -2);
  const d1 = min(add(r.published, W), r.group === 'open' ? past : add(TODAY, -12));
  const steps: RecordStep[] = [{ at: dayMonthOf(r.published), label: direct ? S.invite : S.notice, ...flagOn(['direct']) }, { at: dayMonthOf(d1), label: S.opened, ...flagOn(['window', 'late', 'single']) }];
  let next: string | undefined;
  if (r.group === 'open') {
    const due = add(TODAY, 6 + (h % 10));
    steps.push({ at: L('Today', 'اليوم'), label: S.evalNow, now: true, ...flagOn(['cover', 'linked', 'spec', 'rotation', 'newco', 'withdraw', 'price']) });
    steps.push({ at: dayMonthOf(due), label: S.evalDue, future: true });
    next = L(`Evaluation report due ${dayMonthOf(due)}`, `محضر التحليل في ${dayMonthOf(due)}`);
  } else {
    const d2 = min(add(d1, 6 + (h % 8)), add(TODAY, -7));
    const d3 = min(add(d2, 4 + (h % 6)), add(TODAY, -3));
    steps.push({ at: dayMonthOf(d2), label: S.evalSigned, ...flagOn(['cover', 'linked', 'spec', 'rotation', 'newco', 'withdraw', 'split']) });
    steps.push({ at: dayMonthOf(d3), label: S.award, ...flagOn(['price', 'lowball']) });
    if (r.group === 'award') {
      const due = add(TODAY, 5 + (h % 14));
      steps.push({ at: dayMonthOf(due), label: S.signature, future: true });
      next = L(`Signature planned ${dayMonthOf(due)}`, `التوقيع في ${dayMonthOf(due)}`);
    } else {
      const d4 = min(add(d3, 14 + (h % 10)), add(TODAY, -20));
      steps.push({ at: dayMonthOf(d4), label: S.signed });
      if (has('amend') || has('extend')) steps.push({ at: dayMonthOf(min(add(d4, 120 + (h % 60)), add(TODAY, -6))), label: S.changed, ...flagOn(['amend', 'extend']) });
    }
  }
  const similar = (r.value * 100) / r.price;
  return {
    method: direct ? L('Direct invitation', 'دعوة مباشرة') : r.flags.includes('split') ? L('Direct purchase orders', 'أوامر شراء مباشرة') : L('Open tender', 'مناقصة عامة'),
    valueLabel: r.group === 'signed' ? L('Contract value', 'قيمة العقد') : r.group === 'award' ? L('Recommended bid', 'العطاء الموصى به') : L('Lowest bid', 'أوطأ عطاء'),
    estimate: Math.round(similar * (1.04 + (h % 7) / 100) * 10) / 10,
    bidsLabel: bidsLabel(r.bids),
    contractor: r.group === 'signed' ? FIRMS[h % FIRMS.length] : undefined,
    drivers: r.flags.map((id) => ({ id, note: note(id) })),
    timeline: steps,
    next,
  };
}

const p = (n: number) => L(`p. ${n}`, `ص ${n}`);

/** the papers of a tender and what they say, for every tender but T-1162, which has its own reading */
function papers(r: Row, d: Omit<Detail, 'docs' | 'facts'>): { docs: Doc[]; facts: Fact[] } {
  const h = hash(r.id);
  const direct = r.flags.includes('direct');
  const spec = 22 + (h % 34);
  const docs: Doc[] = [
    { id: 'notice', title: direct ? L('Invitation letter', 'كتاب الدعوة') : L('Tender notice and conditions', 'إعلان المناقصة وشروطها'), lang: 'ar', pages: direct ? 2 : 6 + (h % 6) },
    { id: 'spec', title: L('Technical specification', 'دفتر المواصفات الفنية'), lang: 'ar', pages: spec },
    { id: 'bids', title: r.bids === 1 ? L('Bid and price schedule', 'العطاء وجدول الأسعار') : L(`Bids and price schedules (${r.bids})`, `العطاءات وجداول الأسعار (${r.bids})`), lang: 'ar+en', pages: r.bids * (16 + (h % 13)) },
    { id: 'open', title: L('Bid opening minutes', 'محضر فتح العطاءات'), lang: 'ar', pages: 2 },
  ];
  if (r.group !== 'open') docs.push({ id: 'eval', title: L('Evaluation committee report', 'تقرير لجنة تحليل وتقييم العطاءات'), lang: 'ar', pages: 7 + (h % 6) });
  if (r.group === 'signed') docs.push({ id: 'contract', title: L('Contract and its changes', 'العقد وملاحقه'), lang: 'ar', pages: 28 + (h % 22) });
  const src = (id: string, page: number) => `${docs.find((x) => x.id === id)!.title} · ${p(page)}`;
  const last = r.group === 'open' ? 'open' : 'eval';
  const top = d.drivers[0];
  const facts: Fact[] = [
    { k: L('What is being bought', 'ما الذي يُشترى'), text: `${r.title} · ${r.place}`, src: src('spec', 3) },
    {
      k: L('Price', 'السعر'),
      text: d.estimate
        ? L(`${iqd(r.value)}. The ministry’s own estimate was ${iqd(d.estimate)}.`, `${iqd(r.value)}. وكانت الكلفة التخمينية للوزارة ${iqd(d.estimate)}.`)
        : iqd(r.value),
      src: src(last, r.group === 'open' ? 2 : 4 + (h % 3)),
    },
    {
      k: L('Who bid', 'من تقدّم'),
      text: d.contractor ? L(`${d.bidsLabel}. The contract went to ${d.contractor}.`, `${d.bidsLabel}. وأُحيل العقد إلى ${d.contractor}.`) : `${d.bidsLabel}. ${d.method}.`,
      src: src('open', 1),
    },
  ];
  if (top) facts.push({ k: L('What stands out', 'ما يلفت النظر'), text: `${WHY[top.id]}. ${top.note}.`, src: src(top.id === 'spec' ? 'spec' : r.group === 'signed' && (top.id === 'amend' || top.id === 'extend') ? 'contract' : last, 2 + (h % 5)) });
  return { docs, facts };
}

export function detailOf(r: Row): Detail {
  let base: Omit<Detail, 'docs' | 'facts'>;
  if (r.sample) {
    const f = factsOf(r.sample);
    const rec = tenderRecord(r.id);
    base = { method: f.method, valueLabel: f.valueLabel, estimate: f.estimate, bidsLabel: f.bids, contractor: rec?.contractor, drivers: f.drivers, timeline: f.timeline, ring: f.ring, next: r.group === 'signed' ? undefined : nextStep(r.sample) };
  } else base = generated(r);
  if (r.id === T1162.id) return { ...base, docs: DOCS.map((x) => ({ id: x.id, title: x.title, lang: x.lang as DocLang, pages: x.pages })), facts: [] };
  return { ...base, ...papers(r, base) };
}
