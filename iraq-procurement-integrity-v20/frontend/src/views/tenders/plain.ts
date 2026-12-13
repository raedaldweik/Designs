import { HERO, HERO_ID, type Tender } from '../../data/tenders';
import { tenderRecord, type RecordStep } from '../../data/tenderRecords';
import { L } from '../../lib/i18n';

/** Why a tender is flagged, in plain words. */
export const WHY: Record<string, string> = {
  price: L('Price above similar contracts', 'السعر أعلى من عقود مماثلة'),
  single: L('Only one bidder', 'مقدّم عطاء واحد'),
  spec: L('Specification fits one supplier', 'مواصفة تناسب مجهّزاً واحداً'),
  linked: L('Bidders connected to each other', 'مقدّمو عطاءات مرتبطون ببعضهم'),
  cover: L('Bids priced in step with each other', 'عطاءات مسعّرة بنسق واحد'),
  window: L('Very short time to bid', 'مدة تقديم قصيرة جداً'),
  newco: L('New company, large contract', 'شركة حديثة وعقد كبير'),
  amend: L('Value grew after signing', 'زادت القيمة بعد التوقيع'),
  lowball: L('Unusually low bid', 'عطاء منخفض على غير المعتاد'),
  extend: L('Deadline extended repeatedly', 'تمديدات متكررة للمدة'),
  direct: L('Direct award, no competition', 'دعوة مباشرة بلا منافسة'),
  prepay: L('Paid ahead of delivery', 'صرف يسبق الإنجاز'),
  split: L('Orders split under the approval limit', 'تجزئة الأوامر تحت سقف الصلاحية'),
  rotation: L('Same firms take turns winning', 'الشركات نفسها تتناوب على الفوز'),
  coi: L('Committee member linked to a bidder', 'عضو لجنة مرتبط بمقدّم عطاء'),
  late: L('Bid accepted after closing', 'قبول عطاء بعد الغلق'),
  debar: L('Matches a debarred company', 'تطابق مع شركة في القائمة السوداء'),
  withdraw: L('Lowest bidder withdrew', 'انسحاب صاحب أوطأ عطاء'),
};

export type TenderFacts = {
  method: string;
  valueLabel: string;
  estimate: number | null;
  bids: string;
  drivers: { id: string; note: string }[];
  timeline: RecordStep[];
  /** the linked group of suppliers this tender belongs to, where there is one */
  ring?: string;
};

const RING_OF: Record<string, string> = { 'MOE-2026-T-0417': 'south', 'MOH-2026-T-1162': 'imaging', 'MOWR-2026-T-0388': 'pump', 'MOTR-2026-T-0096': 'milling' };
const CONTRACT = L('Contract value', 'قيمة العقد');

/** One shape for every tender in the sample, whichever file its details sit in. */
export function factsOf(t: Tender): TenderFacts {
  if (t.id === HERO_ID)
    return { method: HERO.method, valueLabel: L('Recommended bid', 'العطاء الموصى به'), estimate: HERO.estimate, bids: L('3 bids', '3 عطاءات'), drivers: HERO.drivers, timeline: HERO.timeline, ring: RING_OF[t.id] };
  const r = tenderRecord(t.id)!;
  return { method: r.method, valueLabel: r.valueLabel ?? CONTRACT, estimate: r.estimate, bids: r.bids, drivers: r.drivers, timeline: r.timeline, ring: RING_OF[t.id] };
}

/** What the same purchase costs at the prices of similar contracts, IQD bn. */
export const similarOf = (t: Tender) => (t.value * 100) / t.price;
