import { L } from '../lib/i18n';
import { LINKS, NODES, RINGS, type TenderState } from './network';

/** Supplier risk register: one row per supplier, with the same groups and awards the network view shows. Synthetic. */
export type Screening = 'clear' | 'debar' | 'review';
export type SupplierRow = {
  id: string;
  name: string;
  reg: string; // registration year or month
  city: string;
  ring?: string; // connected group, if any
  bids: number; // tenders bid for, 2025–26
  wins: number; // signed awards among them
  value: number; // IQD bn awarded, 2025–26
  /** a tender where this supplier is recommended, or is the lowest bidder in evaluation: not an award */
  pending?: { kind: TenderState; ref: string; value: number };
  flags: string[]; // indicator ids raised on the supplier's tenders
  screening: Screening;
  score: number;
  /** its id in the network sample, where that differs */
  node?: string;
  /** payment requests on its contracts that the sample holds (PAY_ROWS in contracts.ts) */
  pay?: string[];
  /** what the register search reads: names in both languages, people on its record, tender references */
  find: string;
};
export const SCREENING_LABEL: Record<Screening, string> = {
  clear: L('No match', 'لا تطابق'),
  debar: L('Debarment match', 'تطابق مع القائمة السوداء'),
  review: L('Under verification', 'قيد التحقّق'),
};

const C = {
  basra: L('Basra', 'البصرة'), baghdad: L('Baghdad', 'بغداد'), nasiriyah: L('Nasiriyah', 'الناصرية'), hillah: L('Hillah', 'الحلة'),
  najaf: L('Najaf', 'النجف'), mosul: L('Mosul', 'الموصل'), diwaniyah: L('Diwaniyah', 'الديوانية'),
};

export type TenderOutcome = 'won' | 'rec' | 'eval' | 'notrec' | 'lost';
/** One tender on a supplier's record. `tid` is set where the sample holds the tender file. */
export type SupplierTender = { ref: string; what: string; tid?: string; outcome: TenderOutcome };

/** Tenders on record for suppliers that sit outside the network sample. */
const OWN_TENDERS: Record<string, SupplierTender[]> = {
  kufa: [
    { ref: 'T-0127', what: L('University dormitories, Najaf · 18.9 bn', 'أقسام داخلية جامعية، النجف · 18.9 مليار'), tid: 'MOHE-2026-T-0127', outcome: 'rec' },
    { ref: 'T-0093', what: L('School annex, Kufa · 6.2 bn', 'ملحق مدرسي، الكوفة · 6.2 مليار'), outcome: 'lost' },
  ],
  san: [
    { ref: 'T-0721', what: L('Grain silo handling, Babil · 19.8 bn', 'مناولة الحبوب في سايلو بابل · 19.8 مليار'), outcome: 'won' },
    { ref: 'T-0544', what: L('Flour transport, Karbala · 11.3 bn', 'نقل الطحين، كربلاء · 11.3 مليار'), outcome: 'lost' },
  ],
};

/** Names of the people on a supplier's record, in both languages, so a search in either finds the firm. */
const PEOPLE: Record<string, string> = {
  zaq: 'H. J. A. ح. ج. ع.', saw: 'H. J. A. ح. ج. ع.', barq: 'M. R. S. م. ر. س.', mash: 'M. R. S. م. ر. س.',
  hor: 'S. K. D. س. ك. د.', ghar: 'S. K. D. س. ك. د.', lam: 'N. A. F. ن. ع. ف.', nim: 'N. A. F. ن. ع. ف.', ash: 'N. A. F. ن. ع. ف.',
  san: 'A. H. R. ع. ح. ر. T. H. R. ط. ح. ر.',
};

type Seed = {
  id: string; en: string; ar: string; reg: string; city: string; ring?: string; bids: number; wins: number; value: number;
  flags: string[]; score: number; screening?: Screening; pending?: SupplierRow['pending']; node?: string; pay?: string[];
};
const S = (x: Seed): SupplierRow => {
  const row = { ...x, name: L(x.en, x.ar), screening: x.screening ?? 'clear' } as Omit<SupplierRow, 'find'> & { en: string; ar: string };
  const tenders = tendersOf(row).map((t) => `${t.ref} ${t.tid ?? ''}`).join(' ');
  return { ...row, find: [x.en, x.ar, x.city, RINGS.find((r) => r.id === x.ring)?.name ?? '', PEOPLE[x.id] ?? '', tenders].join(' ') };
};

/** A supplier's tenders in the sample: what it won, what it is recommended for, and what it bid for and lost. */
export function tendersOf(s: Pick<SupplierRow, 'id' | 'node'>): SupplierTender[] {
  const me = s.node ?? s.id;
  const fromGraph = LINKS.filter((l) => l.s === me && (l.kind === 'won' || l.kind === 'rec' || l.kind === 'bid')).flatMap((l): SupplierTender[] => {
    const t = NODES.find((n) => n.id === l.t);
    if (!t || t.kind !== 'tender') return [];
    const outcome: TenderOutcome = l.kind === 'won' ? 'won' : l.kind === 'rec' ? 'rec' : t.state === 'evaluation' ? 'eval' : t.state === 'recommended' ? 'notrec' : 'lost';
    return [{ ref: t.label, what: t.sub ?? '', tid: t.tid, outcome }];
  });
  const order: TenderOutcome[] = ['rec', 'eval', 'won', 'notrec', 'lost'];
  return [...(OWN_TENDERS[s.id] ?? []), ...fromGraph].sort((a, b) => order.indexOf(a.outcome) - order.indexOf(b.outcome));
}

export const SUPPLIERS: SupplierRow[] = [
  S({ id: 'zaq', en: 'Zaqurah Power Engineering', ar: 'زقورة لهندسة الطاقة', reg: L('Jun 2026', 'حزيران 2026'), city: C.basra, ring: 'south', bids: 1, wins: 0, value: 0, pending: { kind: 'recommended', ref: 'T-0417', value: 186.4 }, flags: ['newco', 'linked', 'spec'], score: 93 }),
  S({ id: 'barq', en: 'Barq Al-Janoub Electrical', ar: 'برق الجنوب الكهربائية', reg: '2017', city: C.basra, ring: 'south', bids: 6, wins: 2, value: 110.1, flags: ['linked', 'rotation', 'cover'], score: 88, pay: ['PR-0655-04'] }),
  S({ id: 'saw', en: 'Sawari Al-Khaleej Contracting', ar: 'صواري الخليج للمقاولات', reg: '2019', city: C.basra, ring: 'south', bids: 6, wins: 2, value: 97.3, flags: ['linked', 'rotation', 'cover'], score: 86 }),
  S({ id: 'lam', en: 'Lamassu Medical Systems', ar: 'لاماسو للأنظمة الطبية', reg: '2015', city: C.baghdad, ring: 'imaging', bids: 3, wins: 1, value: 34.4, pending: { kind: 'recommended', ref: 'T-1162', value: 64.2 }, flags: ['price', 'linked', 'single'], score: 84 }),
  S({ id: 'kufa', en: 'Dar Al-Kufa Construction', ar: 'دار الكوفة للمقاولات', reg: L('Jun 2026', 'حزيران 2026'), city: C.najaf, bids: 2, wins: 0, value: 0, pending: { kind: 'recommended', ref: 'T-0127', value: 18.9 }, flags: ['debar', 'newco'], score: 82, screening: 'debar' }),
  S({ id: 'mash', en: 'Mashhoof General Trading', ar: 'المشحوف للتجارة العامة', reg: '2021', city: C.basra, ring: 'south', bids: 4, wins: 1, value: 29.4, flags: ['rotation', 'linked'], score: 79 }),
  S({ id: 'sumer', en: 'Sumer Canal Engineering', ar: 'سومر لهندسة القنوات', reg: '2014', city: C.nasiriyah, ring: 'pump', bids: 4, wins: 1, value: 41.2, flags: ['rotation', 'cover'], score: 77 }),
  S({ id: 'san', en: 'Sanabil Babil Milling', ar: 'سنابل بابل للمطاحن', reg: '2018', city: C.hillah, ring: 'milling', bids: 3, wins: 1, value: 19.8, pending: { kind: 'evaluation', ref: 'T-0096', value: 33.6 }, flags: ['coi', 'window'], score: 74, screening: 'review', pay: ['PR-1304-05'] }),
  S({ id: 'nim', en: 'Nimrud Scientific Supplies', ar: 'نمرود للتجهيزات العلمية', reg: '2022', city: C.baghdad, ring: 'imaging', bids: 2, wins: 1, value: 32.9, flags: ['linked', 'price'], score: 72 }),
  S({ id: 'hor', en: 'Hor Al-Hammar Works', ar: 'هور الحمّار للأعمال', reg: '2016', city: C.nasiriyah, ring: 'pump', bids: 4, wins: 1, value: 22.4, flags: ['rotation'], score: 69 }),
  S({ id: 'tall', en: 'Tall Al-Lahm Contracting', ar: 'تل اللحم للمقاولات', reg: '2018', city: C.nasiriyah, ring: 'pump', bids: 4, wins: 1, value: 18.6, flags: ['rotation'], score: 66 }),
  S({ id: 'ghar', en: 'Gharraf Pumps and Services', ar: 'الغرّاف للمضخات والخدمات', reg: '2020', city: C.nasiriyah, ring: 'pump', bids: 4, wins: 1, value: 14.6, flags: ['rotation'], score: 63 }),
  S({ id: 'ash', en: 'Ashur Diagnostics Trading', ar: 'آشور لتجارة أجهزة التشخيص', reg: '2023', city: C.baghdad, ring: 'imaging', bids: 2, wins: 0, value: 0, flags: ['linked'], score: 58 }),
  S({ id: 'nip', en: 'Nippur Hydraulics', ar: 'نفّر للهيدروليك', reg: '2013', city: C.diwaniyah, bids: 5, wins: 1, value: 12.1, flags: ['lowball'], score: 31, node: 'i5' }),
  S({ id: 'eri', en: 'Eridu Power Systems', ar: 'أريدو لأنظمة الطاقة', reg: '2011', city: C.baghdad, bids: 9, wins: 2, value: 61.3, flags: [], score: 24, node: 'i2' }),
  S({ id: 'hat', en: 'Hatra Electromechanical', ar: 'الحضر للأعمال الكهروميكانيكية', reg: '2009', city: C.mosul, bids: 7, wins: 1, value: 27.8, flags: [], score: 19, node: 'i3' }),
];

/** The outcomes that are not a result yet: the tender is in evaluation, or its award is recommended and not signed. */
const OPEN_OUTCOMES: TenderOutcome[] = ['rec', 'eval', 'notrec'];
/** Bids on tenders with no signed award yet, whoever is recommended: they count neither for nor against the win rate. */
export const openBids = (s: SupplierRow) => tendersOf(s).filter((t) => OPEN_OUTCOMES.includes(t.outcome));
/**
 * Bids with a result. One base for every supplier: a bid on a tender still in evaluation or awaiting signature is left
 * out, whether this supplier is the one recommended or not.
 */
export const decidedBids = (s: SupplierRow) => s.bids - openBids(s).length;

/**
 * What a screening result rests on. A match is a lead for the officer to verify with the registrar.
 * It is not a finding against the supplier.
 */
export type ScreenEvidence = {
  list: string; // the list the supplier was screened against
  entity: string; // the entry it matched
  listed: string; // when that entry was made, or since when it is being verified
  basis: string[]; // what the two records have in common
  screened: string; // when the screening ran
  tender: string; // the tender the supplier is bidding on, by its full reference
  tenderWhat: string;
};
export const SCREEN_EVIDENCE: Record<string, ScreenEvidence> = {
  kufa: {
    list: L('Debarred suppliers list, Ministry of Planning', 'القائمة السوداء للشركات، وزارة التخطيط'),
    entity: L('Dar Al-Kufa General Construction', 'دار الكوفة للمقاولات العامة'),
    listed: L('Listed on 17 September 2024', 'أُدرجت في 17 أيلول 2024'),
    basis: [
      L('Name match of 93%; the two names differ by one word', 'تطابق الاسم بنسبة 93%، والاسمان يختلفان بكلمة واحدة'),
      L('The same authorised director on both company records', 'المدير المفوّض نفسه في سجلّي الشركتين'),
      L('The same contact number on both records', 'رقم الاتصال نفسه في السجلّين'),
    ],
    screened: L('8 December 2026, when the award was recommended', '8 كانون الأول 2026، عند التوصية بالإحالة'),
    tender: 'MOHE-2026-T-0127',
    tenderWhat: L('University dormitories, Najaf · IQD 18.9 bn recommended · signature planned for 21 December', 'أقسام داخلية جامعية، النجف · 18.9 مليار د.ع موصى بإحالتها · موعد التوقيع 21 كانون الأول'),
  },
  san: {
    list: L('Declared interests of evaluation committee members', 'إقرارات المصالح لأعضاء لجان تحليل وتقييم العطاءات'),
    entity: L('A. H. R., shareholder in the supplier', 'ع. ح. ر.، مساهم في الشركة'),
    listed: L('Under verification since 7 December 2026', 'قيد التحقق منذ 7 كانون الأول 2026'),
    basis: [
      L('The same family name as a member of the evaluation committee', 'اللقب نفسه لأحد أعضاء لجنة تحليل وتقييم العطاءات'),
      L('Both are registered at one home address', 'الاثنان مسجّلان في عنوان سكن واحد'),
    ],
    screened: L('7 December 2026, when the committee was formed', '7 كانون الأول 2026، عند تشكيل اللجنة'),
    tender: 'MOTR-2026-T-0096',
    tenderWhat: L('Flour milling and transport · lowest bid of IQD 33.6 bn in evaluation · report due on 18 December', 'طحن ونقل الطحين · أوطأ عطاء بمبلغ 33.6 مليار د.ع قيد التحليل · موعد محضر التحليل 18 كانون الأول'),
  },
};

/** Folds a search term or a name so that spelling habits do not hide a match: case, Arabic marks and letter variants, dots. */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[.·]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/** True where every word of the search is found; initials match with or without their spaces. */
export function matches(s: SupplierRow, q: string): boolean {
  const needle = fold(q);
  if (!needle) return true;
  const hay = fold(s.find);
  return hay.includes(needle) || hay.replace(/ /g, '').includes(needle.replace(/ /g, ''));
}
