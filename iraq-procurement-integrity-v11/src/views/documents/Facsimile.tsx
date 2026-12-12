import { createContext, useContext, useId, type ReactNode } from 'react';
import { CLAUSE, LINES, T1162 } from '../../data/imaging';
import { BID_PRINTED, dinars, SHEET, SHEET_PAGE, type ModelId } from '../../data/documents';

/**
 * The pages, drawn. A facsimile of one page of each document in the tender file, typed in a naskh face for the
 * Arabic, with the regions the layout reader found: each region is a field on the right. The lines carry the
 * numbers the citations use. Everything here is synthetic; no real person, company, manufacturer or hospital.
 */

export type RegionState = { lit: string | null; sel: string | null; person: Set<string> };
export const RegionContext = createContext<RegionState>({ lit: null, sel: null, person: new Set() });

/** A region of the page linked to a field. Pointer events are taken once, at the page, so nested regions work. */
function Rg({ id, children, block, className = '' }: { id: string; children: ReactNode; block?: boolean; className?: string }) {
  const c = useContext(RegionContext);
  const cls = `dc9-rg ${block ? 'dc9-rb' : ''} ${c.person.has(id) ? 'is-person' : ''} ${c.lit === id ? 'is-lit' : ''} ${c.sel === id ? 'is-sel' : ''} ${className}`;
  return block ? (
    <div className={cls} data-rg={id}>
      {children}
    </div>
  ) : (
    <span className={cls} data-rg={id}>
      {children}
    </span>
  );
}

/** A printed line, numbered in the margin as the layout reader numbered it. */
function Ln({ n, children, className = '' }: { n?: number; children?: ReactNode; className?: string }) {
  return (
    <div className={`dc9-ln ${className}`} data-n={n}>
      {children}
    </div>
  );
}

/** Ink on the page: a signature, written once with a pen. */
const SIGS = [
  'M6 30 C 18 4, 30 46, 42 22 S 62 6, 72 28 S 94 42, 102 18 C 107 8, 120 32, 136 20',
  'M4 26 C 14 8, 24 38, 34 20 C 42 8, 50 36, 60 24 L 74 16 C 84 12, 88 36, 100 26 S 122 10, 132 22',
  'M8 32 C 12 4, 32 6, 26 26 C 22 40, 8 30, 24 21 C 40 12, 52 38, 64 20 C 72 8, 82 32, 94 24 C 106 16, 114 10, 128 28',
  'M8 22 Q 20 42, 32 18 T 56 22 Q 64 6, 78 26 T 106 18 L 132 24',
];
export function Sig({ v = 0, className = '' }: { v?: number; className?: string }) {
  return (
    <svg className={`dc9-sig ${className}`} viewBox="0 0 140 46" aria-hidden="true">
      <path d={SIGS[v % SIGS.length]} />
      <path d="M18 40 C 50 36, 90 38, 124 34" className="u" />
    </svg>
  );
}

/** A round rubber stamp: a ring of text and a word in the middle. */
export function Stamp({ ring, mid, tone = 'violet', className = '', rtl }: { ring: string; mid: string; tone?: 'violet' | 'blue'; className?: string; rtl?: boolean }) {
  const id = `st${useId().replace(/:/g, '')}`;
  return (
    <svg className={`dc9-stamp is-${tone} ${className}`} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <path id={id} d="M60 60 m -44 0 a 44 44 0 1 1 88 0 a 44 44 0 1 1 -88 0" />
      </defs>
      <circle cx="60" cy="60" r="56" />
      <circle cx="60" cy="60" r="33" />
      <text className="ring" direction={rtl ? 'rtl' : 'ltr'}>
        <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">
          {ring}
        </textPath>
      </text>
      <text className="mid" x="60" y="66" textAnchor="middle" direction={rtl ? 'rtl' : 'ltr'}>
        {mid}
      </text>
    </svg>
  );
}

/** The sheet of paper. A scan is cream, grained and a little askew; a public PDF is clean white. */
function Paper({ look, dir, children, label }: { look: 'scan' | 'digital'; dir: 'rtl' | 'ltr'; children: ReactNode; label: string }) {
  return (
    <article className={`dc9-paper is-${look} is-${dir}`} dir={dir} lang={dir === 'rtl' ? 'ar' : 'en'} aria-label={label}>
      {children}
    </article>
  );
}

/** The letterhead of the ministry, as the tender documents carry it. */
function MohHead({ unit, right }: { unit: string; right: ReactNode }) {
  return (
    <header className="dc9-lh">
      <div className="dc9-lh-gov">
        <b>جمهورية العراق</b>
        <b>وزارة الصحة</b>
        <span>{unit}</span>
      </div>
      <div className="dc9-lh-ref">{right}</div>
    </header>
  );
}

/* ───────────────────────── the specification, page 23 ───────────────────────── */

/** clause 2.4 split at the regions, so the printed lines are exactly CLAUSE.ar */
function clauseParts() {
  const s = CLAUSE.ar;
  const at = (p: string) => {
    const i = s.indexOf(p);
    return [i, i + p.length] as const;
  };
  const head = s.slice(0, at('شدة المجال')[0]);
  return {
    head, // '2.4 جهاز الرنين المغناطيسي: '
    field: s.slice(...at('شدة المجال المغناطيسي 1.5 تسلا')),
    bore: s.slice(...at('قطر فتحة المغناطيس لا يقل عن 71 سم')),
    coilA: 'طقم ملفات للرأس',
    coilB: 'والرقبة لا يقل عن 48 قناة',
    conn: s.slice(...at('يتصل بموصل مدمج في طاولة المريض')),
    cool: s.slice(...at('نظام تبريد لا يفقد الهيليوم')),
  };
}

export function SpecPage({ label }: { label: string }) {
  const c = clauseParts();
  const no = CLAUSE.no;
  const title = c.head.slice(no.length + 1).replace(/:\s*$/, '');
  return (
    <Paper look="scan" dir="rtl" label={label}>
      <MohHead
        unit="قسم الأجهزة الطبية"
        right={
          <>
            <span>المناقصة العامة رقم</span>
            <b dir="ltr">{T1162.id}</b>
            <span>دفتر المواصفات الفنية — الجزء الثاني</span>
          </>
        }
      />
      <div className="dc9-body">
        <Ln n={1} className="is-h">
          القسم الثاني: أجهزة التصوير الطبي
        </Ln>
        <Ln n={2}>2.3 يُجهَّز كل موقع من المواقع الستة المبيّنة في الملحق (أ) بجهاز رنين</Ln>
        <Ln n={3}>مغناطيسي واحد وجهاز مفراس واحد وفق جدول الكميات في الملحق (ب)، ويشمل</Ln>
        <Ln n={4}>التجهيز النقل والنصب والتشغيل والتدريب والصيانة لمدة خمس سنوات.</Ln>
        <Ln n={5}>2.3.1 تُرفق مع العطاء النشرات الفنية الأصلية للطراز المعروض وتخويل نافذ</Ln>
        <Ln n={6}>من الشركة المصنّعة، ويُستبعد كل عطاء لا يتضمنهما.</Ln>
        <Ln n={7}>2.3.2 تكون جميع الأجهزة جديدة غير مستعملة ومن إنتاج سنة 2026، مع شهادة</Ln>
        <Ln n={8}>منشأ مصدّقة أصولياً.</Ln>
        <Rg id="spec.clause" block className="dc9-cl">
          <Ln n={9}>
            <b>{no}</b> {title}: <Rg id="spec.field">{c.field}</Rg>،
          </Ln>
          <Ln n={10}>
            و<Rg id="spec.bore">{c.bore}</Rg>، مع <Rg id="spec.coil">{c.coilA}</Rg>
          </Ln>
          <Ln n={11}>
            <Rg id="spec.coil">{c.coilB}</Rg> <Rg id="spec.connector">{c.conn}</Rg>،
          </Ln>
          <Ln n={12}>
            و<Rg id="spec.cooling">{c.cool}</Rg>.
          </Ln>
        </Rg>
        <Ln n={13}>
          2.4.1 المبرّر: توفير <Rg id="spec.reason">فتحة واسعة تتيح فحص المرضى ذوي الأوزان الكبيرة</Rg>
        </Ln>
        <Ln n={14}>
          <Rg id="spec.reason">والأطفال</Rg> دون الحاجة إلى التخدير، وتقليل شعور المريض بالضيق.
        </Ln>
        <Ln n={15}>2.5 جهاز المفراس: 128 مقطعاً في الدورة الواحدة على الأقل، وزمن دوران لا</Ln>
        <Ln n={16}>يزيد على 0.35 ثانية، مع برمجيات لخفض الجرعة الإشعاعية وفق المعايير الدولية.</Ln>
        <Ln n={17}>2.5.1 تُقدَّم شهادة فحص قبول لكل جهاز بعد النصب بحضور لجنة الاستلام.</Ln>
      </div>
      <footer className="dc9-pf">
        <div className="dc9-initials">
          <span>لجنة إعداد المواصفات</span>
          <span className="dc9-inits">
            <Sig v={0} />
            <Sig v={3} />
            <Sig v={1} />
          </span>
        </div>
        <Stamp ring="وزارة الصحة · لجنة إعداد المواصفات" mid="2026" rtl className="dc9-st-spec" />
        <span className="dc9-pno">- 23 -</span>
        <span className="dc9-pof">ص 23 من 64</span>
      </footer>
    </Paper>
  );
}

/* ───────────────────────── the clarification minutes, page 2 ───────────────────────── */

export function ClarPage({ label }: { label: string }) {
  return (
    <Paper look="scan" dir="rtl" label={label}>
      <MohHead
        unit={`لجنة المناقصة ${T1162.short}`}
        right={
          <>
            <span>
              العدد: <span dir="ltr">ل م/1162/7</span>
            </span>
            <span>
              التاريخ: <span dir="ltr">22/10/2026</span>
            </span>
          </>
        }
      />
      <div className="dc9-body">
        <Ln className="is-h">محضر اجتماع الإجابة على الاستيضاحات (تتمة)</Ln>
        <Ln n={1}>السؤال (2): هل يجوز تقديم أكثر من طراز واحد لجهاز المفراس؟</Ln>
        <Ln n={2}>الجواب: يُقدَّم طراز واحد لكل جهاز، وفق الفقرة 2.3.1 من دفتر المواصفات.</Ln>
        <Ln n={3}>
          <Rg id="clar.asker">السؤال (3)</Rg>: <Rg id="clar.q">هل تُقبل أجهزة رنين مغناطيسي بقطر فتحة 70 سم بدلاً من</Rg>
        </Ln>
        <Ln n={4}>
          <Rg id="clar.q">71 سم الواردة في الفقرة 2.4؟</Rg>
        </Ln>
        <Ln n={5}>
          الجواب: <Rg id="clar.a">تبقى الفقرة 2.4 من دفتر المواصفات كما وردت دون تعديل.</Rg>
        </Ln>
        <Ln n={6}>السؤال (4): هل يمكن تمديد موعد غلق المناقصة لمدة أسبوعين؟</Ln>
        <Ln n={7}>الجواب: لا، ويبقى موعد الغلق كما ورد في الإعلان.</Ln>
        <Ln n={8}>السؤال (5): هل تُقبل الأسعار بالدولار الأمريكي؟</Ln>
        <Ln n={9}>الجواب: تُقدَّم الأسعار بالدينار العراقي حصراً.</Ln>
        <Ln n={10}>
          نُظِّم هذا المحضر بتاريخ <Rg id="clar.date">22/10/2026</Rg> بأربع نسخ، ويُبلَّغ به جميع المشترين
        </Ln>
        <Ln n={11}>لوثائق المناقصة.</Ln>
        <Rg id="clar.signed" block className="dc9-signs">
          <Ln n={12} className="dc9-sign">
            <span>رئيس اللجنة</span>
            <Sig v={2} />
            <span>م. ج. ك.</span>
          </Ln>
          <Ln n={13} className="dc9-sign">
            <span>عضو</span>
            <Sig v={0} />
            <span>س. ه. ر.</span>
          </Ln>
          <Ln n={14} className="dc9-sign">
            <span>عضو</span>
            <Sig v={1} />
            <span>ع. ب. ن.</span>
          </Ln>
        </Rg>
      </div>
      <footer className="dc9-pf">
        <Stamp ring="وزارة الصحة · لجنة المناقصة" mid="T-1162" rtl className="dc9-st-clar" />
        <span className="dc9-pno">- 2 -</span>
        <span className="dc9-pof">ص 2 من 4</span>
      </footer>
    </Paper>
  );
}

/* ───────────────────────── the bid, page 31: the price schedule ───────────────────────── */

export function BidPage({ label }: { label: string }) {
  return (
    <Paper look="scan" dir="rtl" label={label}>
      <header className="dc9-lh is-firm">
        <div className="dc9-lh-gov">
          <b>شركة لاماسو للأنظمة الطبية المحدودة</b>
          <span>
            بغداد · رقم التسجيل <bdi dir="ltr">2015-B-04417</bdi>
          </span>
        </div>
        <div className="dc9-lh-ref" dir="ltr">
          <b>Lamassu Medical Systems Co.</b>
          <span>Baghdad · Registry no. 2015-B-04417</span>
        </div>
      </header>
      <div className="dc9-body">
        <Ln n={1} className="is-h">
          المناقصة العامة رقم <span dir="ltr">{T1162.id}</span>
        </Ln>
        <Ln n={2} className="is-sub">
          استمارة (4): جدول الأسعار · <span dir="ltr">Form 4: Price schedule</span>
        </Ln>
        <div className="dc9-grid">
          <Ln n={3} className="dc9-tr is-th">
            <span>ت</span>
            <span>
              الفقرة <small dir="ltr">Item</small>
            </span>
            <span>
              الكمية <small dir="ltr">Qty</small>
            </span>
            <span>
              سعر الوحدة (دينار) <small dir="ltr">Unit price, IQD</small>
            </span>
            <span>
              المبلغ (دينار) <small dir="ltr">Amount, IQD</small>
            </span>
          </Ln>
          {LINES.map((l, i) => (
            <Rg key={l.id} id={`bid.${l.id}`} block>
              <Ln n={4 + i} className="dc9-tr">
                <span>{i + 1}</span>
                <span>
                  {BID_PRINTED[l.id].ar}
                  <small dir="ltr">{BID_PRINTED[l.id].en}</small>
                </span>
                <span className="n">{l.qty}</span>
                <span className="n">{dinars(l.unit)}</span>
                <span className="n">{dinars(l.total)}</span>
              </Ln>
            </Rg>
          ))}
          <Ln n={9} className="dc9-tr is-total">
            <span />
            <span>
              المجموع الكلي <small dir="ltr">Total</small>
            </span>
            <span />
            <span />
            <span className="n">
              <Rg id="bid.total">{dinars(T1162.bid)}</Rg>
            </span>
          </Ln>
        </div>
        <Ln n={10}>
          <Rg id="bid.words">فقط أربعة وستون مليار ومئتا مليون دينار عراقي لا غير</Rg>
        </Ln>
        <Ln n={11}>
          مدة نفاذ العطاء: (
          <Rg id="bid.validity">
            <span className="dc9-hand">١٢٠</span>
          </Rg>
          ) يوماً من تاريخ غلق المناقصة.
        </Ln>
        <Ln n={12} className="dc9-covered">
          خطاب الضمان (التأمينات الأولية) المرفق رقم:{' '}
          <span className="dc9-cover">
            <Rg id="bid.security">
              <span dir="ltr">7731/2026</span>
            </Rg>
            <Stamp ring="LAMASSU MEDICAL SYSTEMS · BAGHDAD" mid="لاماسو" tone="blue" className="dc9-st-bid" />
          </span>
        </Ln>
        <Ln n={13} className="dc9-firm-sign">
          <Rg id="bid.signatory">المدير المفوّض: ن. ع. ف.</Rg>
          <Sig v={3} />
        </Ln>
      </div>
      <footer className="dc9-pf">
        <span className="dc9-pno">- 31 -</span>
        <span className="dc9-pof">ص 31 من 38</span>
      </footer>
    </Paper>
  );
}

/* ───────────────────────── the manufacturer’s authorisation ───────────────────────── */

export function AuthPage({ label }: { label: string }) {
  return (
    <Paper look="scan" dir="ltr" label={label}>
      <header className="dc9-lh is-maker">
        <div>
          <b>MANUFACTURER A</b>
          <span>Medical imaging systems</span>
        </div>
        <div className="dc9-lh-ref">
          <span>Ref. MA/IQ/2026/112</span>
        </div>
      </header>
      <div className="dc9-body">
        <Ln n={1}>
          Date: <Rg id="auth.date">28 October 2026</Rg>
        </Ln>
        <Ln n={2}>To: Ministry of Health, Republic of Iraq</Ln>
        <Ln n={3}>
          Subject: <Rg id="auth.tender">Tender {T1162.id}</Rg>, MRI and CT systems
        </Ln>
        <Ln n={4} className="is-h">
          MANUFACTURER’S AUTHORISATION
        </Ln>
        <Ln n={5}>
          We, the manufacturer of the <Rg id="auth.product">Model A 1.5 T MRI system</Rg>, confirm that
        </Ln>
        <Ln n={6}>
          <Rg id="auth.dist">Lamasu Medical Sys.</Rg>, Baghdad, is our <Rg id="auth.sole">sole and exclusive distributor</Rg>
        </Ln>
        <Ln n={7}>
          <Rg id="auth.sole">in the Republic of Iraq</Rg>, authorised to submit a bid and to sign a contract
        </Ln>
        <Ln n={8}>for the supply, installation and maintenance of the system named above.</Ln>
        <Ln n={9}>
          This authorisation is valid until <Rg id="auth.valid">30 June 2027</Rg>.
        </Ln>
        <Rg id="auth.signed" block className="dc9-maker-sign">
          <Ln n={10}>For and on behalf of Manufacturer A</Ln>
          <Ln n={11}>
            <Sig v={1} />
          </Ln>
          <Ln n={12}>Regional director, Middle East</Ln>
          <Stamp ring="MANUFACTURER A · MEDICAL IMAGING" mid="A" tone="blue" className="dc9-st-auth" />
        </Rg>
      </div>
      <footer className="dc9-pf is-ltr">
        <span className="dc9-pof">Page 1 of 1</span>
      </footer>
    </Paper>
  );
}

/* ───────────────────────── the evaluation report, page 9 ───────────────────────── */

export function EvalPage({ label }: { label: string }) {
  return (
    <Paper look="scan" dir="rtl" label={label}>
      <MohHead
        unit="لجنة تحليل وتقييم العطاءات"
        right={
          <>
            <span>المناقصة العامة رقم</span>
            <b dir="ltr">{T1162.id}</b>
            <span>تقرير التحليل والتقييم</span>
          </>
        }
      />
      <div className="dc9-body">
        <Ln n={1} className="is-h">
          سابعاً: التوصية
        </Ln>
        <Ln n={2}>
          بعد تحليل <Rg id="eval.bids">العطاء الوحيد المستلم</Rg> في هذه المناقصة وتدقيق مستمسكاته القانونية
        </Ln>
        <Ln n={3}>
          والفنية والتجارية، تبيّن أنه <Rg id="eval.basis">مستوفٍ للشروط الفنية الواردة في دفتر المواصفات</Rg>،
        </Ln>
        <Ln n={4}>
          وعليه توصي اللجنة بإحالة المناقصة على <Rg id="eval.bidder">شركة لاماسو للأنظمة الطبية المحدودة</Rg>
        </Ln>
        <Ln n={5}>
          بمبلغ إجمالي قدره <Rg id="eval.amount">(64,200,000,000)</Rg> أربعة وستون مليار ومئتا مليون دينار
        </Ln>
        <Ln n={6}>
          عراقي، علماً أن الكلفة التخمينية المعتمدة <Rg id="eval.estimate">(52,000,000,000)</Rg> دينار، وأن مبلغ
        </Ln>
        <Ln n={7}>
          <Rg id="eval.estimate">العطاء يزيد عليها بنسبة (23%)</Rg>.
        </Ln>
        <Ln n={8}>تُرفع التوصية إلى الجهة المختصة للمصادقة عليها.</Ln>
        <Ln n={9} className="is-gap" />
        <div className="dc9-signs is-row">
          <div className="dc9-sign">
            <Ln n={10}>رئيس اللجنة</Ln>
            <Ln n={11}>
              <Sig v={2} />
              <Rg id="eval.date">
                <span className="dc9-hand">٢٣/١١</span>
              </Rg>
            </Ln>
            <Ln n={12}>م. ج. ك.</Ln>
          </div>
          <div className="dc9-sign">
            <Ln>عضو</Ln>
            <Ln>
              <Sig v={0} />
            </Ln>
            <Ln>س. ه. ر.</Ln>
          </div>
          <Rg id="eval.sig3" block className="dc9-sign">
            <Ln>عضو</Ln>
            <Ln>
              <Sig v={3} className="is-faint" />
            </Ln>
            <Ln className="is-blank">&nbsp;</Ln>
          </Rg>
        </div>
      </div>
      <footer className="dc9-pf">
        <Stamp ring="وزارة الصحة · لجنة تحليل وتقييم العطاءات" mid="2026" rtl className="dc9-st-eval" />
        <span className="dc9-pno">- 9 -</span>
        <span className="dc9-pof">ص 9 من 9</span>
      </footer>
    </Paper>
  );
}

/* ───────────────────────── a datasheet page ───────────────────────── */

export function SheetPage({ model, label }: { model: ModelId; label: string }) {
  const s = SHEET[model];
  const row = (n: number, k: string, v: string, rg?: string) => (
    <Ln n={n} className="dc9-dr">
      <span>{k}</span>
      <span>{rg ? <Rg id={rg}>{v}</Rg> : v}</span>
    </Ln>
  );
  const id = (r: string) => `sheets.${model}.${r}`;
  return (
    <Paper look="digital" dir="ltr" label={label}>
      <header className="dc9-ds-head">
        <b>Model {model}</b>
        <span>1.5 T MRI system · Technical data</span>
      </header>
      <div className="dc9-body">
        <Ln n={1} className="is-h">
          Model {model}
        </Ln>
        <Ln n={2} className="is-sub">
          Specifications are typical values and may change without notice.
        </Ln>
        <Ln n={3} className="dc9-ds-sec">
          Magnet
        </Ln>
        {row(4, 'Field strength', s.field, id('field'))}
        {row(5, 'Bore diameter', s.bore, id('bore'))}
        {row(6, 'Cryogen', s.cooling, id('cooling'))}
        <Ln n={7} className="dc9-ds-sec">
          Gradients
        </Ln>
        {row(8, 'Amplitude', s.amplitude)}
        {row(9, 'Slew rate', s.slew)}
        <Ln n={10} className="dc9-ds-sec">
          Coils
        </Ln>
        {row(11, 'Head and neck coil', s.coil, id('coil'))}
        {row(12, 'Coil connection', s.connector, id('connector'))}
        <Ln n={13} className="dc9-ds-sec">
          Patient table and siting
        </Ln>
        {row(14, 'Maximum patient weight', s.weight)}
        {row(15, 'Minimum room area', s.room)}
      </div>
      <footer className="dc9-pf is-ltr">
        <span className="dc9-pof">
          Datasheets, Models A to D · page {SHEET_PAGE[model]} of 16
        </span>
      </footer>
    </Paper>
  );
}
