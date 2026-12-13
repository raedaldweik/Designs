import { L } from '../lib/i18n';
import { stageGroup, TENDERS, type StageGroup, type Tender } from './tenders';

/**
 * Synthetic. The tenders the Tenders page lists: the twelve built out in full, and twenty-eight more with the
 * fields the list, its filters and the pop-up need. Scores of the added rows stay below the samples that the
 * Overview names, so the three it shows are still the top three not yet signed.
 */
export type Row = {
  id: string;
  title: string;
  ministry: string;
  place: string;
  value: number; // IQD bn
  score: number;
  flags: string[];
  price: number; // against similar contracts, 100 is their median
  bids: number;
  group: StageGroup;
  published: string; // ISO date of the notice
  sample?: Tender;
};

/** the notice date and number of bids of the twelve samples, as their records give them */
const SAMPLE: Record<number, [string, number]> = {
  1: ['2026-11-02', 3], 2: ['2026-10-12', 1], 3: ['2025-01-12', 5], 4: ['2026-09-07', 1], 5: ['2026-08-24', 3], 6: ['2026-09-21', 4],
  7: ['2026-11-09', 3], 8: ['2026-10-21', 1], 9: ['2026-10-05', 4], 10: ['2025-07-13', 6], 11: ['2026-10-25', 4], 12: ['2026-10-26', 3],
};

const R = (
  id: string, en: string, ar: string, ministry: string, placeEn: string, placeAr: string, value: number, score: number, flags: string[], price: number, bids: number,
  group: StageGroup, published: string,
): Row => ({ id, title: L(en, ar), ministry, place: L(placeEn, placeAr), value, score, flags, price, bids, group, published });

const MORE: Row[] = [
  R('MOE-2025-C-0188', '400 kV transmission line, Nasiriyah to Samawah', 'خط نقل 400 ك.ف، الناصرية – السماوة', 'moe', 'Nasiriyah', 'الناصرية', 142.0, 83, ['amend', 'extend'], 109, 4, 'signed', '2025-03-10'),
  R('MOO-2026-D-0061', 'Crude storage tank refurbishment, Zubair depot', 'تأهيل خزانات النفط الخام، مستودع الزبير', 'moo', 'Zubair', 'الزبير', 64.5, 80, ['direct', 'price'], 127, 1, 'signed', '2026-02-16'),
  R('MOH-2026-T-1240', 'Laundry and sterilisation equipment for nine health sites', 'معدات الغسيل والتعقيم لتسعة مواقع صحية', 'moh', 'Baghdad', 'بغداد', 21.4, 76, ['price', 'window'], 124, 2, 'award', '2026-10-19'),
  R('MOCH-2026-T-0655', 'Sewer network extension, eastern Karbala', 'توسعة شبكة المجاري، شرق كربلاء', 'moch', 'Karbala', 'كربلاء', 58.3, 75, ['cover', 'linked'], 112, 3, 'open', '2026-11-03'),
  R('MOED-2026-T-2310', 'Printing of primary school textbooks for 2027', 'طباعة الكتب المدرسية للمرحلة الابتدائية لعام 2027', 'moed', 'Baghdad', 'بغداد', 36.9, 73, ['single', 'window'], 118, 1, 'award', '2026-10-27'),
  R('MOT-2026-T-0241', 'Runway resurfacing, Najaf airport', 'إعادة إكساء المدرج، مطار النجف', 'mot', 'Najaf', 'النجف', 47.2, 72, ['spec', 'single'], 116, 1, 'open', '2026-11-10'),
  R('MOA-2026-P-0093', 'Centre-pivot irrigation systems, Anbar', 'منظومات ري محوري، الأنبار', 'moa', 'Ramadi', 'الرمادي', 19.8, 70, ['split'], 106, 5, 'signed', '2026-04-13'),
  R('MOWR-2025-C-0274', 'Canal lining, Hillah branch', 'تبطين قناة شط الحلة', 'mowr', 'Hillah', 'الحلة', 31.5, 68, ['lowball', 'amend'], 84, 6, 'signed', '2025-09-08'),
  R('MOC-2026-T-0118', 'Data centre cooling upgrade', 'تحديث منظومة تبريد مركز البيانات', 'moc', 'Baghdad', 'بغداد', 9.6, 67, ['spec'], 121, 2, 'award', '2026-10-14'),
  R('MOIM-2026-D-0052', 'Refractory lining for the cement plant kiln', 'تبطين حراري لفرن معمل السمنت', 'moim', 'Samawah', 'السماوة', 16.3, 65, ['direct'], 113, 1, 'signed', '2026-06-22'),
  R('MOHE-2026-T-0163', 'Laboratory equipment for engineering colleges', 'أجهزة مختبرية لكليات الهندسة', 'mohe', 'Mosul', 'الموصل', 13.7, 64, ['price'], 129, 3, 'open', '2026-11-16'),
  R('MOE-2026-T-0502', 'Diesel generator sets for 30 substations', 'مولدات ديزل لثلاثين محطة ثانوية', 'moe', 'Baqubah', 'بعقوبة', 24.8, 63, ['newco', 'window'], 111, 3, 'award', '2026-10-06'),
  R('MOT-2026-D-0229', 'Crane maintenance, Khor Al-Zubair port', 'صيانة رافعات ميناء خور الزبير', 'mot', 'Khor Al-Zubair', 'خور الزبير', 18.1, 62, ['direct', 'single'], 119, 1, 'award', '2026-10-20'),
  R('MOH-2026-T-1305', 'Ambulance fleet, 120 vehicles', 'أسطول إسعاف، 120 عجلة', 'moh', 'Baghdad', 'بغداد', 17.9, 61, ['single'], 114, 1, 'open', '2026-11-18'),
  R('MOTR-2026-T-0131', 'Sugar supply for public distribution, first quarter 2027', 'تجهيز السكر لنظام البطاقة التموينية، الربع الأول 2027', 'motr', 'Umm Qasr', 'أم قصر', 52.6, 60, ['rotation'], 107, 4, 'open', '2026-11-23'),
  R('MOCH-2026-P-0418', 'Asphalt works, Kut municipal roads', 'أعمال تبليط شوارع بلدية الكوت', 'moch', 'Kut', 'الكوت', 8.4, 59, ['split', 'late'], 105, 3, 'signed', '2026-05-11'),
  R('MOO-2025-C-0497', 'Fire-fighting systems, Baiji products depot', 'منظومات إطفاء الحريق، مستودع منتجات بيجي', 'moo', 'Baiji', 'بيجي', 27.1, 57, ['extend'], 103, 4, 'signed', '2025-11-17'),
  R('MOT-2026-T-0017', 'Railway sleepers, Baghdad to Basra line', 'عوارض سكة حديد خط بغداد – البصرة', 'mot', 'Baghdad', 'بغداد', 38.0, 56, ['lowball'], 86, 5, 'signed', '2026-01-19'),
  R('MOED-2026-T-2344', 'Science laboratories for 60 secondary schools', 'مختبرات علمية لستين مدرسة ثانوية', 'moed', 'Baqubah', 'بعقوبة', 7.2, 55, ['window'], 108, 3, 'award', '2026-10-28'),
  R('MOWR-2026-T-0421', 'Flood protection embankments, Tigris at Amarah', 'سداد حماية من الفيضان، دجلة عند العمارة', 'mowr', 'Amarah', 'العمارة', 22.9, 54, ['withdraw'], 110, 3, 'open', '2026-11-04'),
  R('MOA-2026-T-0140', 'Veterinary vaccines, national programme', 'لقاحات بيطرية للبرنامج الوطني', 'moa', 'Baghdad', 'بغداد', 6.8, 52, ['single'], 112, 1, 'signed', '2026-07-06'),
  R('MOC-2026-T-0152', 'Mobile coverage towers for rural Nineveh', 'أبراج تغطية الهاتف النقال لقرى نينوى', 'moc', 'Mosul', 'الموصل', 15.5, 51, ['newco'], 104, 4, 'open', '2026-11-11'),
  R('MOIM-2026-T-0029', 'Steel billets for the rolling mill', 'كتل حديد لمعمل الدرفلة', 'moim', 'Basra', 'البصرة', 29.4, 50, ['price'], 117, 2, 'signed', '2026-03-16'),
  R('MOHE-2026-T-0098', 'Student transport buses for eight universities', 'حافلات نقل الطلبة لثماني جامعات', 'mohe', 'Baghdad', 'بغداد', 10.9, 48, ['window'], 106, 3, 'signed', '2026-08-10'),
  R('MOE-2025-C-0611', 'Smart meters, Karkh distribution', 'عدادات ذكية، توزيع الكرخ', 'moe', 'Baghdad', 'بغداد', 44.0, 47, ['amend'], 102, 4, 'signed', '2025-12-08'),
  R('MOH-2026-T-0704', 'Oxygen plants for twelve hospitals', 'معامل أوكسجين لاثني عشر مستشفى', 'moh', 'Hillah', 'الحلة', 14.6, 45, ['late'], 99, 3, 'signed', '2026-04-20'),
  R('MOCH-2025-C-0580', 'Water network renewal, Tikrit', 'تجديد شبكة الماء، تكريت', 'moch', 'Tikrit', 'تكريت', 12.2, 44, ['extend'], 101, 5, 'signed', '2025-10-13'),
  R('MOTR-2026-P-0177', 'Warehouse racking and forklifts', 'رفوف مخازن ورافعات شوكية', 'motr', 'Baghdad', 'بغداد', 5.3, 42, ['split'], 107, 3, 'signed', '2026-09-14'),
];

export const ROWS: Row[] = [
  ...TENDERS.map((t): Row => ({
    id: t.id, title: t.title, ministry: t.ministry, place: t.place, value: t.value, score: t.score, flags: t.flags, price: t.price,
    bids: SAMPLE[t.n][1], group: stageGroup(t), published: SAMPLE[t.n][0], sample: t,
  })),
  ...MORE,
].sort((a, b) => b.score - a.score);

export const rowById = (id: string) => ROWS.find((r) => r.id === id);
/** the demonstration's clock */
export const TODAY = '2026-12-09';
