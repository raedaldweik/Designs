import { AR, L } from '../lib/i18n';
import { arCount, dayMonth, iqd, SEV_LABEL } from '../lib/format';
import type { Hold, Ruling } from '../lib/session';
import { OPEN_PROPOSALS, NEXT_SITTING, showSetting } from '../views/IndicatorSettings';
import { coverageById, PARTIAL_MINISTRIES, pendingAwards } from './analytics';
import { APPROVALS, heroStanding, outcomeOf, REGISTER } from './cases';
import { CONTRACTS, DUE_IN, PAY_ROWS } from './contracts';
import { COMMITTEE, COVERAGE_OVERALL, HOSTING, PERMISSIONS, ROLE_RULES, ROLES } from './fabric';
import { BANDS, indicatorById, INDICATORS, SCORING, settingOf, upheldOf } from './indicators';
import { ministryById, TOTALS } from './ministries';
import { NODES, RINGS, ringTally } from './network';
import { fold, SUPPLIERS } from './suppliers';
import { tenderRecord } from './tenderRecords';
import { HERO, HERO_ID, TENDERS, tenderById } from './tenders';

/**
 * Scripted. The assistant in this build answers from the sample records and the Method pages: prepared
 * answers where a question is foreseen, a search of the records otherwise. Nothing is generated.
 */
export type Cite = {
  label: string;
  to:
    | { kind: 'tender'; id: string; tab?: string }
    | { kind: 'network' }
    | { kind: 'worklist'; scope: Record<string, string> }
    | { kind: 'case'; id: string }
    | { kind: 'contract'; id: string }
    | { kind: 'request'; id: string }
    | { kind: 'supplier'; id: string }
    | { kind: 'method'; view?: 'data' | 'architecture' };
};
export type Turn = {
  q: string;
  /** asked and answered in the other language */
  other?: boolean;
  a: { lead: string; points?: string[]; close?: string };
  cites: Cite[];
  /** questions the answer suggests asking next; each one is sent as typed */
  next?: string[];
};
/** What an answer may read: the record in view and what the officer has done today. */
export type Ctx = { focus: string | null; rulings: Partial<Record<string, Ruling>>; holds: Partial<Record<string, Hold>> };

const file = (id: string, label: string = id, tab?: string): Cite => ({ label, to: { kind: 'tender', id, tab } });
const LIBRARY: Cite = { label: L('Method · Indicator library', 'المنهجية · مكتبة المؤشرات'), to: { kind: 'method' } };
const ROLES_PAGE: Cite = { label: L('Method · Roles and permissions', 'المنهجية · الأدوار والصلاحيات'), to: { kind: 'method', view: 'architecture' } };
const HOSTING_PAGE: Cite = { label: L('Method · Hosting', 'المنهجية · الاستضافة'), to: { kind: 'method', view: 'architecture' } };
const DATA_PAGE: Cite = { label: L('Method · Data coverage', 'المنهجية · تغطية البيانات'), to: { kind: 'method', view: 'data' } };
const REVIEW_ONLY = L('These are indicators for review. They do not establish wrongdoing.', 'هذه مؤشرات تستدعي المراجعة، ولا تثبت مخالفة.');
const pct = (v: number) => `${Math.round(v * 100)}%`;

/* ───────────────────────── Prepared answers ───────────────────────── */

const WHY: Turn = {
  q: L('Why is the Basra substation tender scored 94?', 'لماذا حصلت مناقصة محطات البصرة على الدرجة 94؟'),
  a: {
    lead: L('Six indicators were raised by four detection methods:', 'ستة مؤشرات صدرت عن أربع طرائق كشف:'),
    points: [
      L('**Document.** Clauses 4.2.3 and 4.2.4 require one model and one laboratory.', '**الوثيقة.** الفقرتان 4.2.3 و4.2.4 تشترطان طرازاً واحداً ومختبراً واحداً.'),
      L('**Network.** The winner and the second bidder share a director and an address.', '**الشبكة.** الفائز وصاحب العطاء الثاني يشتركان في المدير المفوّض والعنوان.'),
      L('**Pricing.** The losing bids track the winner across 212 lines; the price is 31% over benchmark.', '**التسعير.** العطاءان الخاسران يتبعان الفائز في 212 فقرة، والسعر أعلى من المرجعي بنسبة 31%.'),
      L('**Timeline.** Nine days to bid and one day to evaluate; the winner was registered five months earlier.', '**التوقيتات.** تسعة أيام للتقديم ويوم واحد للتحليل، والشركة الفائزة سُجّلت قبل خمسة أشهر.'),
    ],
    close: REVIEW_ONLY,
  },
  cites: [file(HERO_ID), file(HERO_ID, L('Clause 4.2.3', 'الفقرة 4.2.3'), 'doc'), { label: L('Group · Southern substations', 'مجموعة · محطات الجنوب'), to: { kind: 'network' } }],
};

/** The Electricity answer in both languages: it is asked in the language it is typed in. */
const ELEC = {
  en: {
    q: 'What are the main risks in Ministry of Electricity contracts this month?',
    lead: '29 Ministry of Electricity tenders carry at least one indicator this month. The main ones:',
    points: [
      '**Basra North substations**, IQD 186.4 bn, score 94: a specification that fits one model, and two rival bidders who share a director.',
      '**A rotation pattern** among four firms that have won five awards in Basra, Maysan and Dhi Qar since March 2025; this recommendation would be the sixth.',
      '**Short submission windows**: 14 tenders allowed less than half the usual time.',
    ],
    close: 'These are indicators for review and do not establish wrongdoing.',
    cite: 'Electricity · flagged tenders',
  },
  ar: {
    q: 'ما أبرز المخاطر في عقود وزارة الكهرباء هذا الشهر؟',
    lead: 'رُصدت هذا الشهر 29 مناقصة لوزارة الكهرباء عليها مؤشر واحد على الأقل، وأبرزها:',
    points: [
      '**محطات شمال البصرة** بقيمة 186.4 مليار دينار ودرجة خطورة 94: مواصفة فنية تنطبق على طراز واحد، ومتنافسان يشتركان في مدير مفوّض.',
      '**نمط تناوب** بين أربع شركات فازت بخمس إحالات في البصرة وميسان وذي قار منذ آذار 2025، وهذه التوصية ستكون السادسة.',
      '**مدد تقديم قصيرة**: 14 مناقصة أُعطيت أقل من نصف المدة المعتادة.',
    ],
    close: 'هذه مؤشرات تستدعي المراجعة وليست استنتاجات.',
    cite: 'الكهرباء · مناقصات عليها مؤشرات',
  },
};
const elecTurn = (lang: 'en' | 'ar'): Turn => {
  const e = ELEC[lang];
  return {
    q: e.q,
    other: (lang === 'ar') !== AR,
    a: { lead: e.lead, points: e.points, close: e.close },
    cites: [file(HERO_ID), { label: e.cite, to: { kind: 'worklist', scope: { min: 'moe' } } }],
  };
};

/** Awards to hold this week, with the figures as they stand after today's decisions. */
function pauseTurn(c: Ctx): Turn {
  const p = pendingAwards(c.rulings);
  const standing = heroStanding(c.rulings);
  const head = L(
    `${p.n} high-risk awards are recommended but not yet signed, with a total value of ${iqd(p.value)}.`,
    `هناك ${p.n} إحالة عالية الخطورة موصى بها ولم تُوقَّع بعد، قيمتها الإجمالية ${iqd(p.value)}.`,
  );
  const basra = L(
    '**Basra North substations**, IQD 186.4 bn, score 94. The specification admits one model and two rival bidders share a director. The objection period closes on 12 December.',
    '**محطات شمال البصرة**، 186.4 مليار د.ع، الدرجة 94. المواصفة لا تقبل إلا طرازاً واحداً، ومتنافسان يشتركان في مدير مفوّض. مدة الاعتراض تنتهي في 12 كانون الأول.',
  );
  const rest = [
    L('**MRI and CT systems**, IQD 64.2 bn, score 88. Unit prices are 42% above comparable contracts and only one bid was received.', '**أجهزة الرنين والمفراس**، 64.2 مليار د.ع، الدرجة 88. أسعار الوحدات أعلى بنسبة 42% من العقود المماثلة، ولم يُستلم سوى عطاء واحد.'),
    L('**Pipeline corrosion inspection**, IQD 22.1 bn, score 71. The only bid was logged 3 h 40 min after the closing time.', '**خدمات فحص تآكل الأنابيب**، 22.1 مليار د.ع، الدرجة 71. العطاء الوحيد سُجّل بعد موعد الغلق بثلاث ساعات و40 دقيقة.'),
  ];
  const restCites = [file('MOH-2026-T-1162'), file('MOO-2026-T-0553')];
  const ends = outcomeOf(APPROVALS[0], 'hold').next[0]?.when ?? '';
  const returned = c.rulings.pause?.verdict === 'returned';
  if (p.held)
    return {
      q: '',
      a: {
        lead: `${head} ${L(`The signature on Basra North was held today until ${ends} and is no longer counted. The two highest-priority awards still open:`, `جرى اليوم التريّث في التوقيع على محطات شمال البصرة حتى ${ends}، فلم تعد محسوبة. أعلى الإحالات المتبقية أولوية اثنتان:`)}`,
        points: rest,
        close: REVIEW_ONLY,
      },
      cites: [...restCites, file(HERO_ID)],
    };
  return {
    q: '',
    a: {
      lead: `${head} ${L('The three highest-priority awards:', 'أعلاها أولوية ثلاث:')}`,
      points: [standing.stage ? `${basra} ${L(`Decided today: ${standing.stage}.`, `قرار اليوم: ${standing.stage}.`)}` : basra, ...rest],
      close: standing.stage
        ? REVIEW_ONLY
        : returned
          ? L('These are indicators for review. The drafted hold on the first was sent back today.', 'هذه مؤشرات تستدعي المراجعة. التريّث المُعدّ في الأولى أُعيد اليوم.')
          : L('These are indicators for review. A hold on the first is drafted and waits for your decision.', 'هذه مؤشرات تستدعي المراجعة. التريّث في الأولى مُعدّ وبانتظار قرارك.'),
    },
    cites: [file(HERO_ID), ...restCites],
  };
}

/** "Why is this tender scored n?", answered from its record: the baseline and each indicator's points. */
export function whyTurn(id: string): Turn | null {
  if (id === HERO_ID) return WHY;
  const t = tenderById(id);
  const rec = tenderRecord(id);
  if (!t || !rec) return null;
  return {
    q: L(`Why is ${id} scored ${t.score}?`, `لماذا حصلت ${id} على الدرجة ${t.score}؟`),
    a: {
      lead: L(`The baseline for this ministry and method is ${rec.base}. ${rec.drivers.length} indicators add the rest:`, `درجة الأساس لهذه الوزارة وهذا الأسلوب ${rec.base}، وتضيف ${rec.drivers.length === 2 ? 'مؤشرين' : `${rec.drivers.length} مؤشرات`} الباقي:`),
      points: rec.drivers.map((d) => `**${indicatorById(d.id).name}, +${d.pts}.** ${d.note}`),
      close: `${rec.stake.label}: ${iqd(rec.stake.amount)}. ${REVIEW_ONLY}`,
    },
    cites: [{ label: id, to: { kind: 'tender', id } }],
  };
}

/* ── answers from the Method pages ── */

/** The roles that hold a permission, named as a sentence names them: "a duty officer", "the head of oversight". */
const holders = (cap: string) => {
  const row = PERMISSIONS.find((p) => p.cap === cap);
  const one = (r: (typeof ROLES)[number]) => (AR ? r.name : `${r.id === 'head' || r.id === 'committee' ? 'the' : /^[aeiou]/i.test(r.name) ? 'an' : 'a'} ${r.name.toLowerCase()}`);
  return row ? ROLES.filter((_, i) => row.grants[i] === true).map(one) : [];
};
const orList = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(L(', ', '، '))} ${L('or', 'أو')} ${names[names.length - 1]}` : (names[0] ?? ''));

/** The change waiting for the committee on one indicator, or on any, as one line. */
function pendingLine(id?: string): string | null {
  const p = OPEN_PROPOSALS.find((x) => !id || x.id === id);
  if (!p) return null;
  const s = settingOf(p.id);
  return L(
    `**Waiting for the committee.** ${indicatorById(p.id).name}: from ${showSetting(s, p.from)} to ${showSetting(s, p.value)}, proposed by ${p.by} on ${dayMonth(p.at)}. The committee sits on ${NEXT_SITTING}.`,
    `**بانتظار اللجنة.** ${indicatorById(p.id).name}: من ${showSetting(s, p.from)} إلى ${showSetting(s, p.value)}، اقترحه ${p.by} في ${dayMonth(p.at)}. تنعقد اللجنة في ${NEXT_SITTING}.`,
  );
}

function thresholdWhoTurn(): Turn {
  const propose = holders(L('Proposes a threshold change', 'يقترح تغيير عتبة'));
  const approve = holders(L('Approves a threshold change', 'يصادق على تغيير عتبة'));
  const pend = pendingLine();
  return {
    q: '',
    a: {
      lead: L('Thresholds belong to the methodology committee. A change goes through three steps:', 'العتبات من مسؤولية لجنة المنهجية، ويمرّ أي تغيير فيها بثلاث خطوات:'),
      points: [
        L(
          `**Proposed** by ${orList(propose.length ? propose : ['a duty officer', 'the head of oversight'])}, with a reason and a back-test of the new value on this year's records.`,
          `**يقترحه** ${orList(propose.length ? propose : ['الموظف المناوب', 'رئيس جهة الرقابة'])}، مع بيان السبب واختبار القيمة الجديدة على سجلات هذا العام.`,
        ),
        L(`**Approved** by ${approve[0] ?? 'the methodology committee'}: ${COMMITTEE} Nobody approves their own proposal.`, `**تصادق عليه** ${approve[0] ?? 'لجنة المنهجية'}: ${COMMITTEE} ولا يصادق أحد على مقترح قدّمه بنفسه.`),
        L(
          "**Recorded** in the indicator's version history with who proposed it, who approved it, the reason and the date. The earlier value stays in the record.",
          '**يُدوَّن** في سجل إصدارات المؤشر مع من اقترحه ومن صادق عليه والسبب والتاريخ. وتبقى القيمة السابقة في السجل.',
        ),
        ...(pend ? [pend] : []),
      ],
      close: L('Your role, duty officer, may propose a change and may not approve one.', 'دورك، الموظف المناوب، يتيح لك اقتراح التغيير ولا يتيح لك المصادقة عليه.'),
    },
    cites: [LIBRARY, ROLES_PAGE],
    next: [L('What is the threshold for price outlier?', 'ما عتبة مؤشر السعر الشاذ؟')],
  };
}

function thresholdOfTurn(id: string): Turn {
  const i = indicatorById(id);
  const s = settingOf(id);
  const pend = pendingLine(id);
  return {
    q: '',
    a: {
      lead: L(`The threshold for **${i.name}**: ${s.label.charAt(0).toLowerCase()}${s.label.slice(1)} ${showSetting(s, s.value)}.`, `عتبة مؤشر **${i.name}**: ${s.label} ${showSetting(s, s.value)}.`),
      points: [
        L(`**Definition.** ${i.what}.`, `**التعريف.** ${i.what}.`),
        ...(i.note ? [L(`**Measured.** ${i.note}`, `**القياس.** ${i.note}`)] : []),
        L(
          `**Range.** The committee can set it from ${showSetting(s, s.min)} to ${showSetting(s, s.max)}.`,
          `**المدى.** يمكن للجنة ضبطها بين ${showSetting(s, s.min)} و${showSetting(s, s.max)}.`,
        ),
        L(
          `**This year.** ${i.count.toLocaleString('en-US')} alerts raised; ${pct(upheldOf(id))} of those reviewed were upheld.`,
          `**هذا العام.** صدر ${i.count.toLocaleString('en-US')} تنبيهاً، وأُيّد ${pct(upheldOf(id))} مما رُوجع منها.`,
        ),
        ...(pend ? [pend] : []),
      ],
      close: L(
        'A duty officer or the head of oversight may propose a new value; the methodology committee approves it.',
        'يقترح الموظف المناوب أو رئيس جهة الرقابة القيمة الجديدة، وتصادق عليها لجنة المنهجية.',
      ),
    },
    cites: [{ label: L(`Method · ${i.name}`, `المنهجية · ${i.name}`), to: { kind: 'method' } }, ROLES_PAGE],
  };
}

function rolesTurn(): Turn {
  return {
    q: '',
    a: {
      lead: L(`${ROLES.length} roles, each with its own limits:`, `${ROLES.length} أدوار، لكل منها حدوده:`),
      points: ROLES.map((r) => `**${r.name}.** ${r.who.replace(/\.$/, '')}.`),
      close: ROLE_RULES.join(' '),
    },
    cites: [ROLES_PAGE],
    next: [L('Who can change a threshold?', 'من يستطيع تغيير عتبة؟')],
  };
}

function hostingTurn(): Turn {
  return {
    q: '',
    a: {
      lead: L('Google Cloud has no region in Iraq, so where the platform runs is decided at deployment. Two routes:', 'لا توجد لـ Google Cloud منطقة في العراق، فمكان تشغيل المنصة يُقرَّر عند التشغيل. هناك مساران:'),
      points: HOSTING.map((h) => L(`**${h.name}.** ${h.where}. Runs ${h.runs}. ${h.limit}.`, `**${h.name}.** ${h.where}. يشغّل ${h.runs}. ${h.limit}.`)),
      close: L(
        "Availability as read from Google's location pages in December 2026; to be confirmed with Google before design.",
        'التوفر بحسب صفحات المواقع لدى Google في كانون الأول 2026، ويُؤكَّد مع Google قبل التصميم.',
      ),
    },
    cites: [HOSTING_PAGE],
  };
}

function scoreTurn(): Turn {
  const t = tenderById(HERO_ID)!;
  const band = BANDS.map((b) => `${SEV_LABEL[b.sev]} ${b.from}–${b.to}`).join(L(' · ', ' · '));
  return {
    q: '',
    a: {
      lead: L(`Every tender is scored the same way, from 0 to ${SCORING.cap}:`, `تُحتسب درجة كل مناقصة بالطريقة نفسها، من 0 إلى ${SCORING.cap}:`),
      points: [
        L(`**Baseline.** ${SCORING.baseMin} to ${SCORING.baseMax} points, set by the ministry and the value band.`, `**درجة الأساس.** من ${SCORING.baseMin} إلى ${SCORING.baseMax} نقطة، بحسب الوزارة وفئة القيمة.`),
        L(`**Indicator points.** Each indicator that fires adds points, at most ${SCORING.perIndicator} from any one.`, `**نقاط المؤشرات.** يضيف كل مؤشر يصدر نقاطاً، بحد أقصى ${SCORING.perIndicator} من مؤشر واحد.`),
        L(`**Bands.** The total is capped at ${SCORING.cap}: ${band}.`, `**الفئات.** المجموع لا يتجاوز ${SCORING.cap}: ${band}.`),
        L(
          `**Example.** ${HERO_ID}: ${HERO.base} + ${HERO.drivers.map((d) => d.pts).join(' + ')} = ${t.score}.`,
          `**مثال.** ${HERO_ID}: ${HERO.base} + ${HERO.drivers.map((d) => d.pts).join(' + ')} = ${t.score}.`,
        ),
      ],
      close: L('A score ranks tenders for review. It is not a finding.', 'الدرجة ترتّب المناقصات للمراجعة، وليست استنتاجاً.'),
    },
    cites: [{ label: L('Method · How a score is made', 'المنهجية · كيف تُحتسب الدرجة'), to: { kind: 'method' } }, file(HERO_ID)],
    next: [L(`Why is ${HERO_ID} scored 94?`, `لماذا حصلت ${HERO_ID} على الدرجة 94؟`)],
  };
}

function protectedTurn(c: Ctx): Turn {
  const held = heroStanding(c.rulings).held;
  return {
    q: '',
    a: {
      lead: L(`Value protected in 2026 to date: ${iqd(TOTALS.protectedValue)}.`, `القيمة المحمية في 2026 حتى الآن: ${iqd(TOTALS.protectedValue)}.`),
      points: [
        L(
          '**What counts.** The value of awards held before signature, cancelled and re-tendered, or repriced after an officer reviewed them.',
          '**ما يُحتسب.** قيمة الإحالات التي جرى التريّث فيها قبل التوقيع، أو أُلغيت وأُعيد إعلانها، أو أُعيد تسعيرها بعد مراجعة الموظف المختص.',
        ),
        L('**When.** A case adds to the figure when it is resolved, at the value that did not go ahead.', '**متى.** يُضاف الملف إلى الرقم عند حسمه، بقيمة ما لم يُمضَ فيه.'),
        ...(held
          ? [L('**Today.** The hold on Basra North is not counted yet; it is counted if the award is cancelled or repriced.', '**اليوم.** التريّث في محطات شمال البصرة لم يُحتسب بعد، ويُحتسب إذا أُلغيت الإحالة أو أُعيد تسعيرها.')]
          : []),
      ],
      close: L('This demonstration holds the total, not the cases behind it.', 'يحمل هذا العرض المجموع وحده، لا الملفات التي يتكوّن منها.'),
    },
    cites: [{ label: L('Cases', 'الملفات'), to: { kind: 'case', id: REGISTER[0].id } }],
  };
}

function coverageTurn(): Turn {
  return {
    q: '',
    a: {
      lead: L(
        `Data coverage averages ${pct(COVERAGE_OVERALL)} across the 12 ministries. ${PARTIAL_MINISTRIES.length} are below 70% and are marked "Not comparable" in the ministry comparison:`,
        `متوسط تغطية البيانات ${pct(COVERAGE_OVERALL)} في الوزارات الاثنتي عشرة. ${PARTIAL_MINISTRIES.length} منها دون 70%، وتُعلَّم بعبارة «غير قابلة للمقارنة» في مقارنة الوزارات:`,
      ),
      points: PARTIAL_MINISTRIES.map((m) => `**${m.short}.** ${L('Coverage', 'التغطية')} ${pct(coverageById(m.id))}`),
      close: L('Indicators that need a missing record type are not calculated for that ministry.', 'المؤشرات التي تحتاج إلى نوع سجل غير متوفر لا تُحتسب لتلك الوزارة.'),
    },
    cites: [DATA_PAGE],
  };
}

function paymentsTurn(c: Ctx): Turn {
  const heldToday = PAY_ROWS.filter((r) => c.holds[r.id]);
  const due = PAY_ROWS.filter((r) => DUE_IN[r.id] != null && !c.holds[r.id]).sort((a, b) => DUE_IN[a.id] - DUE_IN[b.id]).slice(0, 3);
  return {
    q: '',
    a: {
      lead: heldToday.length
        ? L(`${heldToday.length === 1 ? 'One payment request was' : `${heldToday.length} payment requests were`} held today. The sample requests due soonest:`, `${arCount(heldToday.length, 'جرى التريّث اليوم في معاملة صرف واحدة', 'جرى التريّث اليوم في معاملتَي صرف', 'معاملات صرف جرى التريّث فيها اليوم', 'معاملة صرف جرى التريّث فيها اليوم')}. أقرب المعاملات موعداً في العيّنة:`)
        : L('No payment request has been held today. The sample requests due soonest:', 'لم يجرِ التريّث في أي معاملة صرف اليوم. أقرب المعاملات موعداً في العيّنة:'),
      points: [
        ...heldToday.map((r) => L(`**Held today: ${r.id}.** ${r.title} · ${r.supplier} · ${iqd(r.amount)}`, `**متريَّث فيها اليوم: ${r.id}.** ${r.title} · ${r.supplier} · ${iqd(r.amount)}`)),
        ...due.map((r) => `**${r.id}.** ${r.title} · ${iqd(r.amount)} · ${r.due}. ${r.why}.`),
      ],
      close: REVIEW_ONLY,
    },
    cites: [...heldToday, ...due].map((r) => ({ label: r.id, to: { kind: 'request', id: r.id } })),
  };
}

/* ───────────────────────── Reading a question ───────────────────────── */

const AR_PREFIX = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ب', 'ل', 'ف'];
const EN_SUFFIX = ['ing', 'es', 'ed', 's', 'd'];
const isArabic = (w: string) => /[؀-ۿ]/.test(w);
/** A word with the attachments it may carry taken off: Arabic prefixes, English endings. */
function forms(w: string): string[] {
  const out = new Set([w]);
  if (isArabic(w)) {
    for (const p of AR_PREFIX)
      if (w.startsWith(p) && w.length - p.length >= 2) {
        const r = w.slice(p.length);
        out.add(r);
        if (r.startsWith('ال') && r.length > 3) out.add(r.slice(2));
      }
  } else for (const s of EN_SUFFIX) if (w.endsWith(s) && w.length - s.length >= 3) out.add(w.slice(0, -s.length));
  return [...out];
}
const tokens = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** A question as whole words. A keyword matches a word, never part of one: "threshold" does not contain "hold". */
class Words {
  readonly list: string[];
  private readonly sets: Set<string>[];
  constructor(text: string) {
    this.list = tokens(text);
    this.sets = this.list.map((w) => new Set(forms(w)));
  }
  /** any of the keywords; a keyword of several words matches them in order */
  has(...keys: string[]): boolean {
    return keys.some((k) => {
      const ks = tokens(k);
      if (!ks.length) return false;
      for (let i = 0; i + ks.length <= this.sets.length; i++) if (ks.every((w, j) => this.sets[i + j].has(w))) return true;
      return false;
    });
  }
  /** how many of the words (by their forms) are among the given words */
  count(words: string[]): number {
    const want = new Set(words);
    return this.sets.filter((s) => [...s].some((f) => want.has(f))).length;
  }
}

const K = {
  threshold: ['threshold', 'thresholds', 'cut off', 'cutoff', 'عتبه', 'عتبات'],
  host: ['host', 'hosted', 'hosting', 'residency', 'region', 'sovereignty', 'data centre', 'data center', 'cloud', 'where is the data', 'استضافه', 'مستضافه', 'تستضاف', 'يستضاف', 'سحابه', 'سياده', 'مركز بيانات', 'تحفظ البيانات'],
  role: ['role', 'roles', 'permission', 'permissions', 'access rights', 'who can', 'who may', 'duty officer', 'head of oversight', 'auditor', 'ministry user', 'دور', 'ادوار', 'صلاحيه', 'صلاحيات', 'الموظف المناوب', 'رئيس جهه الرقابه', 'مدقق', 'من يستطيع', 'من يمكنه'],
  how: ['how', 'made', 'calculated', 'computed', 'formula', 'weights', 'weighting', 'works', 'كيف', 'تحسب', 'تحتسب', 'يحسب', 'احتساب', 'حساب', 'معادله', 'اوزان'],
  score: ['score', 'scores', 'scoring', 'scored', 'درجه', 'درجات'],
  why: ['why', 'لماذا'],
  protect: ['protected', 'value protected', 'محميه', 'القيمه المحميه'],
  coverage: ['coverage', 'partial', 'comparable', 'feed', 'feeds', 'data quality', 'تغطيه', 'جزئيه', 'مقارنه', 'جوده البيانات'],
  elec: ['electricity', 'electric', 'power ministry', 'كهرباء', 'الكهرباء'],
  pay: ['payment', 'payments', 'release', 'releases', 'invoice', 'invoices', 'صرف', 'معامله', 'معاملات', 'دفعه', 'دفعات'],
  pause: ['pause', 'paused', 'hold', 'holds', 'held', 'award', 'awards', 'signature', 'sign', 'this week', 'تريث', 'يتريث', 'التريث', 'احاله', 'احالات', 'توقيع', 'هذا الاسبوع'],
};

/** Words that say nothing about which record is meant. */
const STOP = new Set(
  [
    'the', 'a', 'an', 'of', 'and', 'for', 'to', 'in', 'on', 'at', 'by', 'with', 'is', 'are', 'was', 'were', 'what', 'which', 'who', 'how', 'why', 'when', 'where',
    'show', 'find', 'me', 'tell', 'about', 'list', 'open', 'any', 'all', 'this', 'that', 'these', 'those', 'does', 'do', 'did', 'have', 'has', 'can', 'could',
    'would', 'should', 'there', 'their', 'its', 'it', 'be', 'from', 'or', 'not', 'no', 'please', 'record', 'records', 'tender', 'tenders', 'contract', 'contracts',
    'company', 'companies', 'supplier', 'suppliers', 'firm', 'firms', 'case', 'cases', 'file', 'files', 'ministry', 'payment', 'payments', 'request', 'requests',
    'award', 'awards', 'bid', 'bids', 'group', 'groups', 'general', 'al', 'el', 'dar', 'engineering', 'contracting', 'construction', 'works', 'trading', 'systems',
    'services', 'supplies', 'iraq', 'iqd', 'bn', 'risk', 'risks', 'many', 'much', 'more', 'most', 'main',
    'ما', 'ماذا', 'من', 'في', 'على', 'عن', 'الي', 'هل', 'كم', 'هذا', 'هذه', 'ذلك', 'التي', 'الذي', 'او', 'مع', 'كل', 'اعرض', 'ابحث', 'شركه', 'شركات', 'مناقصه',
    'مناقصات', 'عقد', 'عقود', 'ملف', 'ملفات', 'وزاره', 'مجهز', 'مجهزين', 'معامله', 'صرف', 'احاله', 'احالات', 'مجموعه', 'مقاولات', 'عامه', 'تجاره', 'مخاطر',
  ].map(fold),
);

/* ── the records an answer can point to ── */

type Rec = { line: string; cite: Cite; /** words of its names */ names: string[]; /** other words it can be found by */ more: string[]; initials: string[]; refs: string[] };
const initialsIn = (s: string) => (s.match(/(?:\p{L}\.\s?){2,4}/gu) ?? []).map((m) => fold(m).replace(/[^\p{L}]/gu, ''));
const wordsOf = (...s: (string | undefined)[]) => s.flatMap((x) => (x ? tokens(x) : [])).filter((w) => !STOP.has(w));
const short = (id: string) => id.split('-').slice(-2).join('-'); // MOE-2026-T-0417 → T-0417

let INDEX: Rec[] | null = null;
function index(): Rec[] {
  if (INDEX) return INDEX;
  const recs: Rec[] = [];
  for (const s of SUPPLIERS) {
    const ring = RINGS.find((r) => r.id === s.ring);
    const pend = s.pending
      ? s.pending.kind === 'recommended'
        ? L(`recommended for ${s.pending.ref}, ${iqd(s.pending.value)}`, `موصى بإحالة ${s.pending.ref} إليها، ${iqd(s.pending.value)}`)
        : L(`lowest bid on ${s.pending.ref}, in evaluation`, `أوطأ عطاء في ${s.pending.ref}، قيد التحليل`)
      : '';
    const wins = AR ? (s.wins ? arCount(s.wins, 'إحالة واحدة', 'إحالتان', 'إحالات', 'إحالة') : 'لا إحالات') : `${s.wins} ${s.wins === 1 ? 'award' : 'awards'}`;
    recs.push({
      line: `**${s.name}.** ${L('Supplier register', 'سجل المجهّزين')} · ${L('registered', 'مسجّلة في')} ${s.reg} · ${s.city}${ring ? ` · ${ring.name}` : ''} · ${wins}${pend ? ` · ${pend}` : ''} · ${L('score', 'الدرجة')} ${s.score}`,
      cite: { label: s.name, to: { kind: 'supplier', id: s.id } },
      names: wordsOf(s.name),
      more: wordsOf(s.find),
      initials: initialsIn(s.find),
      refs: s.pending ? [s.pending.ref] : [],
    });
  }
  for (const r of RINGS)
    recs.push({
      line: `**${r.name}.** ${L('Supplier group', 'مجموعة مجهّزين')} · ${r.where} · ${ringTally(r)}`,
      cite: { label: L(`Group · ${r.name}`, `مجموعة · ${r.name}`), to: { kind: 'network' } },
      names: wordsOf(r.name),
      more: wordsOf(r.where),
      initials: [],
      refs: [],
    });
  for (const n of NODES.filter((x) => x.kind === 'person'))
    recs.push({
      line: `**${n.label.replace(/\.$/, '')}.** ${n.sub ?? ''} · ${RINGS.find((r) => r.id === n.ring)?.name ?? ''}`,
      cite: { label: L(`Network · ${n.label}`, `الشبكة · ${n.label}`), to: { kind: 'network' } },
      names: [],
      more: [],
      initials: initialsIn(n.label),
      refs: [],
    });
  for (const t of TENDERS)
    recs.push({
      line: `**${t.title}.** ${L('Tender file', 'ملف المناقصة')} ${t.id} · ${ministryById(t.ministry).short} · ${iqd(t.value)} · ${L('score', 'الدرجة')} ${t.score}`,
      cite: { label: t.id, to: { kind: 'tender', id: t.id } },
      names: wordsOf(t.title),
      more: wordsOf(t.place, t.id === HERO_ID ? HERO.bids.map((b) => `${b.name} ${b.alt}`).join(' ') : ''),
      initials: [],
      refs: [t.id, short(t.id)],
    });
  for (const c of REGISTER)
    recs.push({
      line: `**${c.title}.** ${L('Case', 'الملف')} ${c.id} · ${c.stage} · ${c.owner}`,
      cite: { label: c.id, to: { kind: 'case', id: c.id } },
      names: [],
      more: wordsOf(c.title),
      initials: [],
      refs: [c.id],
    });
  for (const c of CONTRACTS)
    recs.push({
      line: `**${c.title}.** ${L('Contract', 'العقد')} ${c.id} · ${c.supplier}`,
      cite: { label: L(`Contract ${c.id}`, `العقد ${c.id}`), to: { kind: 'contract', id: c.id } },
      names: wordsOf(c.supplier),
      more: wordsOf(c.title),
      initials: [],
      refs: [c.id, short(c.id)],
    });
  for (const r of PAY_ROWS)
    recs.push({
      line: `**${r.title}.** ${L('Payment request', 'معاملة الصرف')} ${r.id} · ${r.supplier} · ${iqd(r.amount)}`,
      cite: { label: r.id, to: { kind: 'request', id: r.id } },
      names: wordsOf(r.supplier),
      more: wordsOf(r.title),
      initials: [],
      refs: [r.id],
    });
  INDEX = recs;
  return recs;
}

/** A word of the question against a word of a record: the same word, or the start of a longer one. */
const meets = (q: string[], w: string) => q.some((f) => f === w || (f.length >= 4 && w.startsWith(f)));

/** The records a question names: by reference first, then by the names of firms, people, groups and projects. */
function lookup(text: string): Rec[] {
  const recs = index();
  const raw = text.toUpperCase();
  const refs = new Set<string>([
    ...(raw.match(/\b[A-Z]{2,5}-\d{4}-[A-Z]-\d{4}\b/g) ?? []),
    ...(raw.match(/\bIQ-\d{4}-\d{4}\b/g) ?? []),
    ...(raw.match(/\bPR-\d{4}-\d{2}\b/g) ?? []),
    ...(raw.match(/\b[A-Z]-\d{4}\b/g) ?? []),
  ]);
  const bare = (raw.match(/\b\d{4}\b/g) ?? []).filter((d) => !/^202\d$/.test(d));
  if (refs.size || bare.length) {
    const hit = recs.filter((r) => r.refs.some((x) => refs.has(x)) || (!refs.size && r.refs.some((x) => bare.some((d) => x.includes(`-${d}`)))));
    if (hit.length) return hit;
  }
  const q = tokens(text).filter((w) => !STOP.has(w) && w.length >= 3).map(forms);
  const singles = tokens(text).filter((w) => w.length === 1).join('');
  const scored = recs
    .map((r) => {
      let n = 0;
      for (const f of q) {
        if (r.names.some((w) => meets(f, w))) n += 3;
        else if (r.more.some((w) => meets(f, w))) n += 1;
      }
      if (singles.length >= 2 && r.initials.some((i) => i.length >= 2 && singles.includes(i))) n += 3;
      return { r, n };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  if (!scored.length) return [];
  const top = scored[0].n;
  // a record that shares only one word of several with the question is left out
  return scored.filter((x) => x.n * 2 > top || x.n === top).map((x) => x.r);
}

function recordsTurn(found: Rec[]): Turn {
  const shown = found.slice(0, 6);
  const supplier = shown.some((r) => r.cite.to.kind === 'supplier' || r.cite.to.kind === 'network');
  return {
    q: '',
    a: {
      lead:
        found.length === 1
          ? L('One sample record matches:', 'سجلّ واحد في العيّنة يطابق:')
          : found.length > shown.length
            ? L(`${found.length} sample records match. The first ${shown.length}:`, `${arCount(found.length, '', '', 'سجلات', 'سجلاً')} في العيّنة تطابق، وهذه أول ${shown.length} منها:`)
            : L(`${found.length} sample records match:`, found.length === 2 ? 'سجلّان في العيّنة يطابقان:' : `${arCount(found.length, '', '', 'سجلات', 'سجلاً')} في العيّنة تطابق:`),
      points: shown.map((r) => r.line),
      close: supplier ? REVIEW_ONLY : L('Select a reference below to open the record.', 'اختر مرجعاً أدناه لفتح السجل.'),
    },
    cites: shown.map((r) => r.cite),
  };
}

/** Edit distance, for a name typed nearly right. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}
/** Names in the sample that the question nearly spells, to offer instead of a refusal. */
function nearest(text: string): string[] {
  const q = tokens(text).filter((w) => !STOP.has(w) && w.length >= 4);
  if (!q.length) return [];
  // a supplier is matched on its names in both languages and offered under the name the interface uses
  const names: [string, string][] = [
    ...SUPPLIERS.map((s): [string, string] => [s.name, s.find]),
    ...[...RINGS.map((r) => r.name), ...CONTRACTS.map((c) => c.supplier), ...PAY_ROWS.map((r) => r.supplier)].map((n): [string, string] => [n, n]),
  ];
  const out: string[] = [];
  for (const [n, by] of names) {
    const ws = wordsOf(by).filter((w) => w.length >= 4);
    if (q.some((a) => ws.some((b) => distance(a, b) <= (b.length >= 7 ? 2 : 1))) && !out.includes(n)) out.push(n);
  }
  return out.slice(0, 3);
}

/* ───────────────────────── What the panel offers ───────────────────────── */

export type ChipId = 'pause' | 'why' | 'elec' | 'thresh' | 'host';
/** The suggestions, in both languages, so a label typed word for word is answered as if it were pressed. */
const CHIPS: { id: ChipId; en: string; ar: string; qEn?: string; qAr?: string }[] = [
  { id: 'pause', en: 'Awards to hold this week', ar: 'إحالات يُتريَّث فيها هذا الأسبوع', qEn: 'Which awards should be held this week?', qAr: 'ما الإحالات التي ينبغي التريّث فيها هذا الأسبوع؟' },
  { id: 'why', en: 'Why is T-0417 scored 94?', ar: 'لماذا حصلت T-0417 على الدرجة 94؟', qEn: WHY.q, qAr: 'لماذا حصلت مناقصة محطات البصرة على الدرجة 94؟' },
  { id: 'elec', en: 'Electricity contract risks', ar: 'مخاطر عقود الكهرباء', qEn: ELEC.en.q, qAr: ELEC.ar.q },
  { id: 'thresh', en: 'Who can change a threshold?', ar: 'من يستطيع تغيير عتبة؟' },
  { id: 'host', en: 'Where is the data hosted?', ar: 'أين تُستضاف البيانات؟' },
];
/** The suggestions shown, in the interface language only. */
export const SUGGESTIONS = CHIPS.map((c) => ({ id: c.id, label: AR ? c.ar : c.en }));

/** A suggestion's answer, with the question it stands for. */
export function chipTurn(id: ChipId, c: Ctx): Turn {
  const chip = CHIPS.find((x) => x.id === id)!;
  const q = (AR ? chip.qAr : chip.qEn) ?? (AR ? chip.ar : chip.en);
  if (id === 'pause') return { ...pauseTurn(c), q };
  if (id === 'why') return { ...WHY, q };
  if (id === 'elec') return elecTurn(AR ? 'ar' : 'en');
  if (id === 'thresh') return { ...thresholdWhoTurn(), q };
  return { ...hostingTurn(), q };
}

/** An indicator the question names, by most of the words of its name. */
function indicatorIn(w: Words): string | null {
  let best: { id: string; s: number } | null = null;
  for (const i of INDICATORS) {
    const ws = tokens(i.name).filter((x) => !STOP.has(x) && x.length >= 3);
    if (!ws.length) continue;
    const s = w.count(ws) / ws.length;
    if (s >= 0.5 && (!best || s > best.s)) best = { id: i.id, s };
  }
  return best?.id ?? null;
}

const FALLBACK: Turn['a'] = {
  lead: L(
    'This demonstration has no prepared answer for that and found no sample record by that name. With live data the assistant would answer it from the tender files, supplier records and cases, and cite each one.',
    'لا توجد في هذا العرض إجابة مُعدّة لذلك، ولم يُعثر على سجل في العيّنة بهذا الاسم. مع البيانات الحية يجيب المساعد من ملفات المناقصات وسجلات المجهّزين والملفات، ويذكر مصدر كل معلومة.',
  ),
  close: L('Try a reference, a company name, or one of these:', 'جرّب رقم مرجع، أو اسم شركة، أو أحد هذه الأسئلة:'),
};

/**
 * A typed question: a suggestion typed word for word, then the prepared answers by whole words, then the
 * records by reference or name. A miss offers the names it nearly matched, or questions that have answers.
 */
/** The suggestion a typed question repeats word for word, in either language. */
export function chipOf(text: string): ChipId | undefined {
  const bare = (s: string) => fold(s).replace(/[؟?.!]+$/u, '').trim();
  const f = bare(text);
  return CHIPS.find((x) => [x.en, x.ar, x.qEn, x.qAr].some((s) => s && bare(s) === f))?.id;
}

export function answer(text: string, c: Ctx): Turn {
  const chipId = chipOf(text);
  const chip = chipId && CHIPS.find((x) => x.id === chipId);
  const asTyped = (t: Turn): Turn => ({ ...t, q: text });
  if (chip) {
    // the Electricity question is answered in the language it was typed in
    if (chip.id === 'elec') return asTyped(elecTurn(isArabic(text) ? 'ar' : 'en'));
    return asTyped(chipTurn(chip.id, c));
  }
  const w = new Words(text);
  if (w.has(...K.threshold)) {
    const id = indicatorIn(w);
    return asTyped(id ? thresholdOfTurn(id) : thresholdWhoTurn());
  }
  if (w.has(...K.host)) return asTyped(hostingTurn());
  if (w.has(...K.score) && w.has(...K.how) && !w.has(...K.why)) return asTyped(scoreTurn());
  const found = lookup(text);
  const refd = found.filter((r) => r.cite.to.kind === 'tender');
  if (w.has(...K.why) || (w.has(...K.score) && refd.length)) {
    const id = refd[0]?.cite.to.kind === 'tender' ? refd[0].cite.to.id : c.focus ?? HERO_ID;
    const own = whyTurn(id);
    if (own) return asTyped(own);
  }
  if (w.has(...K.role)) return asTyped(rolesTurn());
  if (w.has(...K.protect)) return asTyped(protectedTurn(c));
  if (w.has(...K.coverage)) return asTyped(coverageTurn());
  if (found.length) return asTyped(recordsTurn(found));
  if (w.has(...K.elec)) return asTyped(elecTurn(isArabic(text) ? 'ar' : 'en'));
  if (w.has(...K.pay)) return asTyped(paymentsTurn(c));
  if (w.has(...K.pause)) return asTyped(pauseTurn(c));
  const near = nearest(text);
  if (near.length)
    return {
      q: text,
      a: { lead: L('No sample record has that name. The nearest names in the sample:', 'لا يوجد في العيّنة سجل بهذا الاسم. أقرب الأسماء في العيّنة:'), close: L('Select one to search for it.', 'اختر أحدها للبحث عنه.') },
      cites: [],
      next: near,
    };
  return { q: text, a: FALLBACK, cites: [], next: [L('Zaqurah Power Engineering', 'زقورة لهندسة الطاقة'), 'PR-1127-03', L('Who can change a threshold?', 'من يستطيع تغيير عتبة؟')] };
}
