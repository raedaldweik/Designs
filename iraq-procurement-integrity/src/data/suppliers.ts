import { L } from '../lib/i18n';

/** Supplier risk register: one row per supplier, with the same groups and awards the network view shows. Synthetic. */
export type Screening = 'clear' | 'debar' | 'review';
export type SupplierRow = {
  id: string;
  name: string;
  reg: string; // registration year or month
  city: string;
  ring?: string; // connected group, if any
  bids: number; // tenders bid for, 2025–26
  wins: number;
  value: number; // IQD bn awarded, 2025–26
  flags: string[]; // indicator ids raised on the supplier's tenders
  screening: Screening;
  score: number;
};
export const SCREENING_LABEL: Record<Screening, string> = {
  clear: L('No match', 'لا تطابق'),
  debar: L('Debarment match', 'تطابق مع القائمة السوداء'),
  review: L('Under verification', 'قيد التحقق'),
};

const C = {
  basra: L('Basra', 'البصرة'), baghdad: L('Baghdad', 'بغداد'), nasiriyah: L('Nasiriyah', 'الناصرية'), hillah: L('Hillah', 'الحلة'),
  najaf: L('Najaf', 'النجف'), mosul: L('Mosul', 'الموصل'), diwaniyah: L('Diwaniyah', 'الديوانية'),
};
const S = (id: string, name: string, reg: string, city: string, ring: string | undefined, bids: number, wins: number, value: number, flags: string[], score: number, screening: Screening = 'clear'): SupplierRow =>
  ({ id, name, reg, city, ring, bids, wins, value, flags, screening, score });

export const SUPPLIERS: SupplierRow[] = [
  S('zaq', L('Zaqurah Power Engineering', 'زقورة لهندسة الطاقة'), L('Jun 2026', 'حزيران 2026'), C.basra, 'south', 1, 1, 186.4, ['newco', 'linked', 'spec'], 93),
  S('barq', L('Barq Al-Janoub Electrical', 'برق الجنوب الكهربائية'), '2017', C.basra, 'south', 6, 2, 110.1, ['linked', 'rotation', 'cover'], 88),
  S('saw', L('Sawari Al-Khaleej Contracting', 'صواري الخليج للمقاولات'), '2019', C.basra, 'south', 6, 2, 97.3, ['linked', 'rotation', 'cover'], 86),
  S('lam', L('Lamassu Medical Systems', 'لاماسو للأنظمة الطبية'), '2015', C.baghdad, 'imaging', 3, 2, 98.6, ['price', 'linked', 'single'], 84),
  S('kufa', L('Dar Al-Kufa Construction', 'دار الكوفة للمقاولات'), '2025', C.najaf, undefined, 2, 1, 18.9, ['debar', 'newco'], 82, 'debar'),
  S('mash', L('Mashhoof General Trading', 'المشحوف للتجارة العامة'), '2021', C.basra, 'south', 4, 1, 29.4, ['rotation', 'linked'], 79),
  S('sumer', L('Sumer Canal Engineering', 'سومر لهندسة القنوات'), '2014', C.nasiriyah, 'pump', 4, 1, 41.2, ['rotation', 'cover'], 77),
  S('san', L('Sanabil Babil Milling', 'سنابل بابل للمطاحن'), '2018', C.hillah, 'milling', 3, 1, 33.6, ['coi', 'window'], 74, 'review'),
  S('nim', L('Nimrud Scientific Supplies', 'نمرود للتجهيزات العلمية'), '2022', C.baghdad, 'imaging', 3, 1, 32.9, ['linked', 'price'], 72),
  S('hor', L('Hor Al-Hammar Works', 'هور الحمّار للأعمال'), '2016', C.nasiriyah, 'pump', 4, 1, 22.4, ['rotation'], 69),
  S('tall', L('Tall Al-Lahm Contracting', 'تل اللحم للمقاولات'), '2018', C.nasiriyah, 'pump', 4, 1, 18.6, ['rotation'], 66),
  S('ghar', L('Gharraf Pumps and Services', 'الغرّاف للمضخات والخدمات'), '2020', C.nasiriyah, 'pump', 4, 1, 14.6, ['rotation'], 63),
  S('ash', L('Ashur Diagnostics Trading', 'آشور لتجارة أجهزة التشخيص'), '2023', C.baghdad, 'imaging', 3, 0, 0, ['linked'], 58),
  S('nip', L('Nippur Hydraulics', 'نفّر للهيدروليك'), '2013', C.diwaniyah, undefined, 5, 1, 12.1, ['lowball'], 31),
  S('eri', L('Eridu Power Systems', 'أريدو لأنظمة الطاقة'), '2011', C.baghdad, undefined, 9, 2, 61.3, [], 24),
  S('hat', L('Hatra Electromechanical', 'الحضر للأعمال الكهروميكانيكية'), '2009', C.mosul, undefined, 7, 1, 27.8, [], 19),
];
