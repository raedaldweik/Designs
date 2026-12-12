import { ArrowLeft, ArrowRight, Check, FileText, MessagesSquare, ScanText, Waypoints, X } from 'lucide-react';
import { CLAUSE, CLARIFICATION, DOCS, MODELS, REQUIREMENTS, T1162 } from '../data/imaging';
import { ministryById } from '../data/ministries';
import { nextStep, PRICE_RANGE, stageGroup, tenderById, type Tender } from '../data/tenders';
import { arCount, iqd } from '../lib/format';
import { L } from '../lib/i18n';
import { useNav } from '../lib/route';
import { askAbout } from './chat/askAbout';
import { signedIdx } from './tenders/data';
import { factsOf, similarOf, WHY } from './tenders/plain';

const STATUS = {
  open: L('Being evaluated', 'قيد التحليل'),
  award: L('Awaiting signature', 'بانتظار التوقيع'),
  signed: L('Signed', 'موقَّع'),
};
/** what the suppliers page shows for the group a tender belongs to */
const RING_LINE: Record<string, string> = {
  imaging: L('The only bidder shares a signatory with two other companies.', 'مقدّم العطاء الوحيد يشترك في المخوَّل بالتوقيع مع شركتين أخريين.'),
  south: L('Two rival bidders share a director and an address.', 'متنافسان يشتركان في المدير المفوّض والعنوان.'),
  pump: L('Four companies have taken turns winning these tenders.', 'أربع شركات تناوبت على الفوز بهذه المناقصات.'),
  milling: L('A committee member is linked to the lead bidder.', 'عضو في اللجنة تربطه صلة بمقدّم العطاء الأول.'),
};
const PAGES = DOCS.reduce((s, d) => s + d.pages, 0);
const LANG = { ar: L('Arabic', 'عربي'), en: L('English', 'إنجليزي'), 'ar+en': L('Arabic and English', 'عربي وإنجليزي') };

function Head({ t, back, onBack, title, lede }: { t: Tender; back: string; onBack: () => void; title: string; lede?: string }) {
  const f = factsOf(t);
  const g = stageGroup(t);
  return (
    <header className="h13">
      <div className="h13-t">
        <button className="h13-back" onClick={onBack}>
          <ArrowLeft size={14} className="flip13" aria-hidden="true" />
          {back}
        </button>
        <h1>{title}</h1>
        {lede ? (
          <p>{lede}</p>
        ) : (
          <div className="h13-meta">
            <b>{ministryById(t.ministry)?.name}</b>
            <i className="dot" />
            <span>{t.place}</span>
            <i className="dot" />
            <span>{f.method}</span>
            <i className="dot" />
            <span>{STATUS[g]}</span>
            {g !== 'signed' && (
              <>
                <i className="dot" />
                <span className="is-due">{nextStep(t)}</span>
              </>
            )}
          </div>
        )}
      </div>
      <dl className="k13">
        <div>
          <dt>{f.valueLabel}</dt>
          <dd className="v num">{iqd(t.value)}</dd>
          <dd className="n num">{f.estimate ? L(`Ministry estimate ${iqd(f.estimate)}`, `الكلفة التخمينية ${iqd(f.estimate)}`) : ' '}</dd>
        </div>
        <div>
          <dt>{L('Price vs similar contracts', 'السعر مقابل العقود المماثلة')}</dt>
          <dd className={`v num ${t.price > PRICE_RANGE.hi ? 'is-bad' : ''}`}>{signedIdx(t.price)}</dd>
          <dd className="n num">{L(`Similar contracts ${iqd(similarOf(t))}`, `العقود المماثلة ${iqd(similarOf(t))}`)}</dd>
        </div>
        <div>
          <dt>{L('Risk score', 'درجة الخطورة')}</dt>
          <dd className={`v num ${t.score >= 80 ? 'is-bad' : 'is-warn'}`}>{t.score}</dd>
          <dd className="n">{L('out of 100', 'من 100')}</dd>
        </div>
      </dl>
    </header>
  );
}

/** One tender on one screen: why it stands out, its price against similar contracts, and what happened when. */
function Summary({ t, onBack }: { t: Tender; onBack: () => void }) {
  const { go } = useNav();
  const f = factsOf(t);
  const similar = similarOf(t);
  const max = Math.max(t.value, f.estimate ?? 0, similar);
  const w = (v: number) => `${(v / max) * 100}%`;
  const high = t.price > PRICE_RANGE.hi;
  const low = t.price < PRICE_RANGE.lo;
  const hasDocs = t.id === T1162.id;

  return (
    <div className="view v13">
      <Head t={t} back={L('All tenders', 'كل المناقصات')} onBack={onBack} title={t.title} />

      <div className="row13 tp13-cards is-auto">
        <section className="c13">
          <header>
            <h2>{L('Why it is flagged', 'أسباب الملاحظات')}</h2>
          </header>
          <div className="c13-body is-scroll fit-scroll" tabIndex={0}>
            <ol className="tp13-why">
              {f.drivers.map((d, i) => (
                <li key={d.id}>
                  <span className="n num">{i + 1}</span>
                  <b>{WHY[d.id]}</b>
                  <span>{d.note}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="c13">
          <header>
            <h2>{L('Price', 'السعر')}</h2>
            <span>{L('IQD billions', 'مليار دينار')}</span>
          </header>
          <div className="c13-body">
            <p className="tp13-price-big">
              <b className={`num ${high ? '' : 'is-flat'}`}>{signedIdx(t.price)}</b>
              <span>
                {high
                  ? L('above similar contracts', 'أعلى من العقود المماثلة')
                  : low
                    ? L('below similar contracts', 'أقل من العقود المماثلة')
                    : L('against similar contracts: within the usual range', 'مقابل العقود المماثلة: ضمن المدى المعتاد')}
              </span>
            </p>
            <div className="b13 tp13-bars">
              <span className="bl">{f.valueLabel}</span>
              <span className="bt">
                <i className={high ? 'is-bad' : 'is-cta'} style={{ width: w(t.value) }} />
              </span>
              <span className="bv num">{t.value.toFixed(1)}</span>
              {f.estimate && (
                <>
                  <span className="bl">{L('Ministry estimate', 'الكلفة التخمينية')}</span>
                  <span className="bt">
                    <i className="is-mute" style={{ width: w(f.estimate) }} />
                  </span>
                  <span className="bv num">{f.estimate.toFixed(1)}</span>
                </>
              )}
              <span className="bl">{L('Similar contracts', 'العقود المماثلة')}</span>
              <span className="bt">
                <i style={{ width: w(similar) }} />
              </span>
              <span className="bv num">{similar.toFixed(1)}</span>
            </div>
            <p className="tp13-note">
              {L(
                'Similar contracts: what the same items cost in past government purchases, adjusted for date and region.',
                'العقود المماثلة: كلفة المواد نفسها في مشتريات حكومية سابقة، معدّلة بحسب التاريخ والمنطقة.',
              )}
            </p>
          </div>
        </section>

        <section className="c13">
          <header>
            <h2>{L('What happened, and when', 'ماذا جرى ومتى')}</h2>
            <span>{f.bids}</span>
          </header>
          <div className="c13-body is-scroll fit-scroll" tabIndex={0}>
            <ol className="tp13-steps">
              {f.timeline.map((s) => (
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

      <div className="row13 tp13-next">
        {hasDocs && (
          <button className="c13 go13" onClick={() => go('tender', t.id, 'documents')}>
            <span className="ic">
              <ScanText size={18} aria-hidden="true" />
            </span>
            <span>
              <b>{L('What the documents say', 'ماذا تقول الوثائق')}</b>
              <span>
                {L(
                  `Gemini read all ${DOCS.length} documents, ${PAGES} pages. One clause can be met by one model only.`,
                  `قرأ Gemini الوثائق كلها، ${PAGES} صفحة. وفقرة واحدة لا يستوفيها إلا طراز واحد.`,
                )}
              </span>
            </span>
            <ArrowRight size={18} className="arrow flip13" aria-hidden="true" />
          </button>
        )}
        {f.ring && (
          <button className="c13 go13" onClick={() => go('networks', null, null, { ring: f.ring! })}>
            <span className="ic">
              <Waypoints size={18} aria-hidden="true" />
            </span>
            <span>
              <b>{L('Who is behind the bidder', 'من يقف وراء مقدّم العطاء')}</b>
              <span>{RING_LINE[f.ring]}</span>
            </span>
            <ArrowRight size={18} className="arrow flip13" aria-hidden="true" />
          </button>
        )}
        <button className="c13 go13" onClick={() => go('ask', null, null, askAbout(t.id))}>
          <span className="ic">
            <MessagesSquare size={18} aria-hidden="true" />
          </span>
          <span>
            <b>{L('Ask Gemini about this tender', 'اسأل Gemini عن هذه المناقصة')}</b>
            <span>{L('Ask in plain words. The answer shows where each figure comes from.', 'اسأل بكلمات بسيطة، والجواب يبيّن مصدر كل رقم.')}</span>
          </span>
          <ArrowRight size={18} className="arrow flip13" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

const Src = ({ children }: { children: string }) => <span className="dc13-src">{children}</span>;
const p = (n: number) => L(`p. ${n}`, `ص ${n}`);
const docTitle = (id: string) => DOCS.find((d) => d.id === id)!.title;

/**
 * The documents of the MRI and CT tender. Nobody at this level reads 132 pages of scanned Arabic: Gemini does, says
 * what they contain in plain words with the page each fact is on, and puts the one thing that stands out beside it.
 */
function TenderDocuments({ t, onBack }: { t: Tender; onBack: () => void }) {
  const met = (m: (typeof MODELS)[number]) => REQUIREMENTS.filter((r) => m.meets[r.id]).length;
  return (
    <div className="view v13">
      <Head
        t={t}
        back={t.title}
        onBack={onBack}
        title={L('What the documents say', 'ماذا تقول الوثائق')}
        lede={L(
          `Gemini read the ${DOCS.length} documents of this tender, ${PAGES} pages, most of them scanned Arabic. This is what they say, and the one thing that stands out.`,
          `قرأ Gemini وثائق هذه المناقصة كلها: ${DOCS.length} وثائق في ${PAGES} صفحة، أغلبها عربي ممسوح ضوئياً. هذا ما تقوله، وهذا ما يلفت النظر فيها.`,
        )}
      />

      <div className="row13 dc13 is-auto">
        <section className="c13">
          <header>
            <h2>{L('Documents read', 'الوثائق المقروءة')}</h2>
          </header>
          <div className="c13-body is-scroll fit-scroll" tabIndex={0}>
            <ul className="dc13-docs">
              {DOCS.map((d) => (
                <li key={d.id}>
                  <FileText size={15} aria-hidden="true" />
                  <b>{d.title}</b>
                  <small>
                    {LANG[d.lang]} · {L(`${d.pages} ${d.pages === 1 ? 'page' : 'pages'}`, arCount(d.pages, 'صفحة واحدة', 'صفحتان', 'صفحات', 'صفحة'))}
                  </small>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="c13">
          <header>
            <h2>{L('In plain words', 'بكلمات بسيطة')}</h2>
            <span>{L('Each fact with its page', 'كل معلومة مع صفحتها')}</span>
          </header>
          <div className="c13-body is-scroll fit-scroll" tabIndex={0}>
            <dl className="dc13-facts">
              <div>
                <dt>{L('What is being bought', 'ما الذي يُشترى')}</dt>
                <dd>
                  {L(
                    '6 MRI systems and 6 CT scanners for six teaching hospitals, with installation, training and five years of maintenance.',
                    '6 أجهزة رنين مغناطيسي و6 أجهزة مفراس لستة مستشفيات تعليمية، مع النصب والتدريب وصيانة لخمس سنوات.',
                  )}
                  <Src>{`${docTitle('bid')} · ${p(31)}`}</Src>
                </dd>
              </div>
              <div>
                <dt>{L('Price', 'السعر')}</dt>
                <dd>
                  {L(
                    `${iqd(T1162.bid)} from the only bidder. The ministry’s own estimate was ${iqd(T1162.estimate)}.`,
                    `${iqd(T1162.bid)} من مقدّم العطاء الوحيد. وكانت الكلفة التخمينية للوزارة ${iqd(T1162.estimate)}.`,
                  )}
                  <Src>{`${docTitle('eval')} · ${p(9)}`}</Src>
                </dd>
              </div>
              <div>
                <dt>{L('Who bid', 'من تقدّم')}</dt>
                <dd>
                  {L(
                    `${T1162.bidderName}, the sole distributor of MRI Model A in Iraq.`,
                    `${T1162.bidderName}، الموزّع الحصري لجهاز الرنين من الطراز A في العراق.`,
                  )}
                  <Src>{`${docTitle('auth')} · ${p(1)}`}</Src>
                </dd>
              </div>
              <div>
                <dt>{L('What the MRI must have', 'ما يجب أن يتوفر في جهاز الرنين')}</dt>
                <dd>
                  {L(
                    'A magnet opening of at least 71 cm, a 48-channel head coil that plugs into the table, and cooling that loses no helium.',
                    'فتحة مغناطيس لا تقل عن 71 سم، وملف رأس بـ48 قناة يتصل بالطاولة، وتبريد بلا فقدان للهيليوم.',
                  )}
                  <Src>{`${L('Clause', 'الفقرة')} ${CLAUSE.no} · ${p(CLAUSE.page)}`}</Src>
                  <p className="dc13-ar" lang="ar">
                    {CLAUSE.ar}
                  </p>
                </dd>
              </div>
              <div>
                <dt>{L('A question from a supplier', 'سؤال من أحد المجهّزين')}</dt>
                <dd>
                  {CLARIFICATION}
                  <Src>{`${docTitle('clar')} · ${p(2)}`}</Src>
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
          <div className="c13-body is-scroll fit-scroll" tabIndex={0}>
            <p className="dc13-find">
              <b>{L('Only one model can meet the specification.', 'طراز واحد فقط يستوفي المواصفة.')}</b>{' '}
              {L(
                'It is Model A, and the only bidder is its sole distributor. Two other models miss by 1 cm.',
                'هو الطراز A، ومقدّم العطاء الوحيد هو موزّعه الحصري. وطرازان آخران يقصّران بسنتيمتر واحد.',
              )}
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
                {REQUIREMENTS.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      {r.label}
                      <br />
                      <b>
                        <bdi>{r.need}</bdi>
                      </b>
                    </th>
                    {MODELS.map((m) => (
                      <td key={m.id} className={`${m.meets[r.id] ? 'ok' : 'no'} ${m.id === 'A' ? 'is-a' : ''}`}>
                        {m.meets[r.id] ? <Check size={14} aria-label={L('Meets', 'يستوفي')} /> : <X size={14} aria-label={L('Does not meet', 'لا يستوفي')} />}
                        <bdi>{m.values[r.id]}</bdi>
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
            <p className="tp13-note">
              {L(
                'This is a question for the committee to answer before the contract is signed. It is not a finding of wrongdoing.',
                'هذا سؤال تجيب عنه اللجنة قبل توقيع العقد، وليس إثباتاً لمخالفة.',
              )}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

export function TenderPage({ id, sub, onBack }: { id: string; sub: string | null; onBack: () => void }) {
  const { go } = useNav();
  const t = tenderById(id)!;
  if (sub === 'documents' && id === T1162.id) return <TenderDocuments t={t} onBack={() => go('tender', id)} />;
  return <Summary t={t} onBack={onBack} />;
}
