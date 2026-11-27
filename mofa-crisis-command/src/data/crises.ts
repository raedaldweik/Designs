/**
 * SYNTHETIC — active crisis register.
 * Mirrors a future BigQuery table `ops.crises` (one row per fused, analyst-visible crisis) plus its
 * child tables (updates, source lineage, forecasts). All events, figures and timings are illustrative.
 */
import { rng } from '../lib/rng';
import { citizensInCountry, citizensInCrisis } from './citizens';
import { aidForCountry } from './aid';

export type CrisisType = 'earthquake' | 'conflict' | 'flood' | 'cyclone' | 'drought' | 'epidemic' | 'unrest' | 'volcano' | 'storm' | 'displacement';
export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type Trend = 'escalating' | 'stable' | 'easing';
export type TypeGroup = 'natural' | 'conflict' | 'health';

export const TYPE_META: Record<CrisisType, { label: string; group: TypeGroup }> = {
  earthquake: { label: 'Earthquake', group: 'natural' },
  flood: { label: 'Flood', group: 'natural' },
  cyclone: { label: 'Tropical cyclone', group: 'natural' },
  drought: { label: 'Drought & food insecurity', group: 'natural' },
  volcano: { label: 'Volcanic eruption', group: 'natural' },
  storm: { label: 'Severe storm', group: 'natural' },
  conflict: { label: 'Armed conflict', group: 'conflict' },
  unrest: { label: 'Civil unrest', group: 'conflict' },
  displacement: { label: 'Displacement', group: 'conflict' },
  epidemic: { label: 'Disease outbreak', group: 'health' },
};

export const SEV_META: Record<Severity, { label: string; color: string; rank: number }> = {
  critical: { label: 'Critical', color: '#f85b7a', rank: 3 },
  high: { label: 'High', color: '#ff9a62', rank: 2 },
  medium: { label: 'Medium', color: '#ffc55c', rank: 1 },
  low: { label: 'Low', color: '#72ddb5', rank: 0 },
};

export const STAGES = ['Assess', 'Coordinate', 'Mobilize', 'Deliver', 'Recover'] as const;

export const DOHA = { lat: 25.2854, lng: 51.531 };

/** Explainable priority score: five factors that add up to the 0–100 score. */
export const FACTORS = [
  { key: 'hazard', label: 'Hazard severity', max: 30 },
  { key: 'population', label: 'Population exposure', max: 20 },
  { key: 'citizens', label: 'Citizen & mission exposure', max: 25 },
  { key: 'trend', label: 'Escalation trend', max: 15 },
  { key: 'access', label: 'Access constraints', max: 10 },
] as const;

export interface SourceHit {
  /** id in data/sources.ts */
  src: string;
  /** minutes after the first signal */
  after: number;
  note: string;
  confidence: number;
}

export interface Update {
  minsAgo: number;
  text: string;
  src: string;
}

export interface Forecast {
  label: string;
  unit: string;
  model: string;
  metric: string;
  stepLabel: string;
  history: number[];
  mean: number[];
  lo: number[];
  hi: number[];
}

interface CrisisSeed {
  id: string;
  iso2: string;
  isoNum: string;
  country: string;
  title: string;
  place: string;
  type: CrisisType;
  severity: Severity;
  trend: Trend;
  lat: number;
  lng: number;
  /** minutes since the first signal (sudden-onset) or since the last material change (protracted) */
  detectedMinsAgo: number;
  since: string;
  firstSource: string;
  affected: number;
  affectedLabel: string;
  displaced: number;
  factors: [number, number, number, number, number];
  citizenStatus: { safe: number; contacted: number; assist: number };
  mission: { name: string; status: 'Operational' | 'Limited' | 'Relocated' | 'Non-resident'; distanceKm?: number; note: string };
  stage: number;
  summary: string;
  summaryAr: string;
  bullets: string[];
  sources: SourceHit[];
  updates: Update[];
  response: string[];
  actions: string[];
  footprintKm: number[];
  route: 'aid' | 'evac' | 'both' | null;
  fc: { kind: 'displaced' | 'events' | 'cases' | 'flights'; base: number; slope: number; curve?: number };
}

const SEEDS: CrisisSeed[] = [
  {
    id: 'TUR-EQ', iso2: 'TR', isoNum: '792', country: 'Türkiye',
    title: 'M6.9 earthquake — Aegean coast', place: 'İzmir Province, Türkiye',
    type: 'earthquake', severity: 'critical', trend: 'escalating', lat: 38.21, lng: 26.72,
    detectedMinsAgo: 172, since: 'Sudden onset', firstSource: 'emsc',
    affected: 3_240_000, affectedLabel: 'exposed to strong shaking (MMI VI+)', displaced: 86_000,
    factors: [29, 18, 22, 15, 10],
    citizenStatus: { safe: 231, contacted: 37, assist: 18 },
    mission: { name: 'Consulate General — Istanbul', status: 'Operational', distanceKm: 330, note: 'All staff accounted for · Embassy Ankara 520 km' },
    stage: 1,
    summary:
      'A magnitude 6.9 earthquake struck 14 km south-west of Seferihisar, İzmir Province, at a depth of 12 km. Strong shaking was felt across İzmir city and an estimated 3.2 million people are exposed to MMI VI or above. Building collapses are reported in Bayraklı and Bornova, and aftershocks up to M5.1 continue. 412 registered Qatari citizens are within 100 km of the epicentre; 231 have confirmed they are safe.',
    summaryAr:
      'ضرب زلزال بقوة 6.9 درجات منطقة تبعد 14 كم جنوب غرب سفري حصار في ولاية إزمير على عمق 12 كم. شعر سكان مدينة إزمير بهزة قوية، ويُقدَّر عدد المعرّضين لها بنحو 3.2 مليون شخص. أُبلغ عن انهيار مبانٍ في بايراكلي وبورنوفا مع استمرار الهزات الارتدادية. يوجد 412 مواطناً قطرياً مسجلاً ضمن نطاق 100 كم من مركز الزلزال، وأكّد 231 منهم سلامتهم.',
    bullets: [
      'İzmir Adnan Menderes airport (ADB) open for relief flights; commercial operations suspended pending runway inspection',
      'Mobile networks congested in Bayraklı, Bornova and Seferihisar — 126 citizens not yet reachable',
      'Türkiye has activated its national disaster plan and signalled it will accept international urban search-and-rescue teams',
    ],
    sources: [
      { src: 'emsc', after: 0, note: 'Preliminary M6.8, 14 km SW of Seferihisar, depth 14 km', confidence: 0.93 },
      { src: 'gdelt', after: 4, note: '37 articles in 6 minutes (Turkish, English, Arabic)', confidence: 0.82 },
      { src: 'usgs', after: 12, note: 'M6.9 reviewed solution · ShakeMap v1 · PAGER orange', confidence: 0.99 },
      { src: 'gdacs', after: 20, note: 'Red alert · 3.2M people exposed to MMI VI+', confidence: 0.97 },
      { src: 'cables', after: 34, note: 'Consulate General Istanbul: staff safe, crisis cell activated', confidence: 1 },
      { src: 'reliefweb', after: 71, note: 'Flash update #1 — national authorities and Red Crescent', confidence: 0.95 },
    ],
    updates: [
      { minsAgo: 6, text: 'M5.1 aftershock recorded 9 km from the mainshock', src: 'emsc' },
      { minsAgo: 19, text: 'Check-in responses: 231 citizens confirmed safe, 18 request assistance', src: 'registry' },
      { minsAgo: 44, text: 'İzmir airport restricted to relief and state flights', src: 'notam' },
      { minsAgo: 101, text: 'ReliefWeb flash update published; shelter and trauma care flagged as priority needs', src: 'reliefweb' },
      { minsAgo: 152, text: 'GDACS raises alert to Red', src: 'gdacs' },
    ],
    response: [
      'US$5.0M released from the standing emergency allocation',
      'Qatar International Search & Rescue Group on 2-hour notice to move',
      'Amiri Air Force C-17 slot requested for first relief rotation',
    ],
    actions: [
      'Approve Level 3 travel advisory for İzmir, Aydın and Manisa provinces',
      'Authorise charter evacuation from İzmir (ADB) with Bodrum as fallback',
      'Approve US$12.0M relief package: USAR team, field hospital, shelter kits',
    ],
    footprintKm: [25, 60, 100],
    route: 'both',
    fc: { kind: 'displaced', base: 86_000, slope: 0.32, curve: 0.55 },
  },
  {
    id: 'SDN-CF', iso2: 'SD', isoNum: '729', country: 'Sudan',
    title: 'Armed conflict & mass displacement', place: 'North Darfur · Khartoum corridor, Sudan',
    type: 'conflict', severity: 'critical', trend: 'escalating', lat: 13.63, lng: 25.35,
    detectedMinsAgo: 46, since: 'Protracted · since Apr 2023', firstSource: 'acled',
    affected: 24_800_000, affectedLabel: 'people in need of assistance', displaced: 11_600_000,
    factors: [30, 20, 9, 15, 10],
    citizenStatus: { safe: 9, contacted: 0, assist: 0 },
    mission: { name: 'Embassy — relocated to Port Sudan', status: 'Relocated', note: 'Khartoum chancery closed · 9 staff and dependants in Port Sudan' },
    stage: 3,
    summary:
      'Fighting continues around El Fasher and along the Khartoum–Kordofan corridor, driving new displacement toward Tawila and across the border into Chad. Humanitarian access remains constrained and Port Sudan is the only reliable entry point for relief cargo. The relocated embassy team in Port Sudan reports all 9 registered citizens are accounted for.',
    summaryAr:
      'تتواصل الاشتباكات في محيط الفاشر وعلى امتداد محور الخرطوم–كردفان، ما يدفع بموجات نزوح جديدة نحو طويلة وعبر الحدود إلى تشاد. لا يزال وصول المساعدات الإنسانية مقيّداً، وتبقى بورتسودان المنفذ الوحيد الموثوق لشحنات الإغاثة. أفاد فريق السفارة في بورتسودان بأن جميع المواطنين المسجلين التسعة بخير.',
    bullets: [
      'Conflict events in North Darfur up 34% week-on-week',
      'An estimated 62,000 people newly displaced toward Tawila in the past 10 days',
      'The UN response plan is 38% funded; health and food security carry the largest gaps',
    ],
    sources: [
      { src: 'acled', after: 0, note: '41 events in North Darfur in the past 7 days', confidence: 0.94 },
      { src: 'dtm', after: 180, note: 'Flash alert: 62,000 displaced toward Tawila', confidence: 0.91 },
      { src: 'gdelt', after: 12, note: 'Coverage volume 2.3× the 30-day baseline', confidence: 0.78 },
      { src: 'reliefweb', after: 420, note: 'Situation report — access constraints update', confidence: 0.95 },
      { src: 'cables', after: 55, note: 'Port Sudan team: airport and seaport operating normally', confidence: 1 },
    ],
    updates: [
      { minsAgo: 46, text: 'Renewed clashes reported on the northern approach to El Fasher', src: 'acled' },
      { minsAgo: 210, text: 'Relief flight QAF-31 unloaded 42 t of medical supplies at Port Sudan', src: 'flightops' },
      { minsAgo: 540, text: 'Displacement tracking flash alert for Tawila locality', src: 'dtm' },
    ],
    response: [
      'Air bridge Doha → Port Sudan: 31 rotations, 1,240 t delivered this year',
      'Qatar Red Crescent mobile clinics operating in River Nile and Gedaref states',
      'Funding for nutrition and health channelled through UN partners',
    ],
    actions: [
      'Pre-position 60 t of nutrition supplies in Port Sudan before the expected surge',
      'Raise the health-sector allocation by US$4.0M to cover the cholera-season gap',
      'Brief leadership on access constraints ahead of the next donor coordination call',
    ],
    footprintKm: [80, 200],
    route: 'aid',
    fc: { kind: 'events', base: 41, slope: 0.045 },
  },
  {
    id: 'LBN-SE', iso2: 'LB', isoNum: '422', country: 'Lebanon',
    title: 'Security escalation', place: 'South Lebanon · Beirut, Lebanon',
    type: 'conflict', severity: 'high', trend: 'escalating', lat: 33.56, lng: 35.37,
    detectedMinsAgo: 12, since: 'Escalation · day 3', firstSource: 'gdelt',
    affected: 1_200_000, affectedLabel: 'people in affected districts', displaced: 96_000,
    factors: [22, 12, 25, 14, 6],
    citizenStatus: { safe: 804, contacted: 196, assist: 23 },
    mission: { name: 'Embassy — Beirut', status: 'Limited', distanceKm: 42, note: 'Operating with reduced public hours' },
    stage: 2,
    summary:
      'Cross-border exchanges intensified overnight in southern Lebanon, with strikes reported near Nabatieh and Tyre and precautionary school closures across the South governorate. Beirut airport remains open with intermittent cancellations. 1,120 citizens are registered in the country and the embassy is operating with reduced public hours.',
    summaryAr:
      'تصاعدت حدة التبادل عبر الحدود ليلاً في جنوب لبنان، مع ورود تقارير عن غارات قرب النبطية وصور وإغلاق احترازي للمدارس في محافظة الجنوب. لا يزال مطار بيروت مفتوحاً مع إلغاءات متقطعة للرحلات. يبلغ عدد المواطنين المسجلين في البلاد 1,120 مواطناً، وتعمل السفارة بساعات استقبال مخفّضة.',
    bullets: [
      '18% of departures from Beirut (BEY) cancelled in the past 24 hours',
      '97 registered citizens have not yet responded to the safety check-in',
      'The escalation-risk model puts the 30-day probability of a further step-up at 66% (+12 pts)',
    ],
    sources: [
      { src: 'gdelt', after: 0, note: 'Tone −6.8, volume 3.1× baseline for South Lebanon', confidence: 0.8 },
      { src: 'acled', after: 95, note: '27 events in Nabatieh and South governorates this week', confidence: 0.93 },
      { src: 'opensky', after: 30, note: 'BEY departures: 18% cancelled, 6 diversions', confidence: 0.88 },
      { src: 'advisories', after: 140, note: 'Two partner governments raised their advisory level', confidence: 0.96 },
      { src: 'cables', after: 20, note: 'Embassy Beirut: reduced public hours, hotline surge', confidence: 1 },
    ],
    updates: [
      { minsAgo: 12, text: 'Travel advisory for Lebanon updated to Level 3 — reconsider travel', src: 'advisories' },
      { minsAgo: 61, text: 'Embassy in Beirut issues safety guidance to registered citizens', src: 'cables' },
      { minsAgo: 148, text: 'Six flights diverted from Beirut overnight', src: 'opensky' },
    ],
    response: [
      'Safety check-in sent to 1,120 citizens; 804 confirmed safe',
      'Two commercial seat blocks held on Beirut → Doha services for the next 72 hours',
      'Medical supplies delivered to public hospitals through Qatar Red Crescent',
    ],
    actions: [
      'Extend the seat-block arrangement for a further 7 days',
      'Send a second check-in to the 97 unreachable citizens through embassy wardens',
      'Prepare an assisted-departure plan in case the airport closes',
    ],
    footprintKm: [30, 70],
    route: 'both',
    fc: { kind: 'events', base: 27, slope: 0.06 },
  },
  {
    id: 'PAK-FL', iso2: 'PK', isoNum: '586', country: 'Pakistan',
    title: 'River floods', place: 'Sindh & southern Punjab, Pakistan',
    type: 'flood', severity: 'high', trend: 'stable', lat: 26.9, lng: 68.4,
    detectedMinsAgo: 190, since: 'Ongoing · week 5', firstSource: 'gdacs',
    affected: 3_100_000, affectedLabel: 'people affected', displaced: 410_000,
    factors: [23, 18, 9, 8, 8],
    citizenStatus: { safe: 36, contacted: 5, assist: 0 },
    mission: { name: 'Consulate General — Karachi', status: 'Operational', distanceKm: 360, note: 'Embassy Islamabad coordinating with national authorities' },
    stage: 3,
    summary:
      'The Indus remains above the high-flood mark at the Sukkur and Kotri barrages, and standing water covers large parts of Khairpur, Dadu and Jacobabad districts. An estimated 3.1 million people are affected and 410,000 displaced, with water-borne disease rising in relief camps.',
    summaryAr:
      'لا يزال منسوب نهر السند فوق مستوى الفيضان المرتفع عند سدَّي سكر وكوتري، وتغمر المياه مساحات واسعة من مناطق خيربور ودادو وجاكوب آباد. يُقدَّر عدد المتضررين بنحو 3.1 مليون شخص والنازحين بنحو 410 آلاف، مع ارتفاع الأمراض المنقولة بالمياه في مخيمات الإغاثة.',
    bullets: [
      'Flood extent of 14,200 km² mapped from satellite radar, down 6% on last week',
      'Acute watery diarrhoea cases in camps up 22% week-on-week',
      'The flood response plan is 29% funded',
    ],
    sources: [
      { src: 'gdacs', after: 0, note: 'Orange flood alert — Indus basin', confidence: 0.95 },
      { src: 'glofas', after: 60, note: 'Discharge above the 20-year return level at Sukkur', confidence: 0.9 },
      { src: 'reliefweb', after: 300, note: 'Situation report #9', confidence: 0.95 },
      { src: 'who', after: 900, note: 'Disease surveillance bulletin: AWD trend', confidence: 0.92 },
    ],
    updates: [
      { minsAgo: 190, text: 'River forecast: Indus at Sukkur to fall below the high-flood mark in 6 days', src: 'glofas' },
      { minsAgo: 620, text: 'Relief flight delivered 78 t of shelter kits to Sukkur', src: 'flightops' },
    ],
    response: [
      '386 t of shelter and WASH supplies delivered on 5 relief flights',
      'Qatar Charity operating 14 water-purification units in Khairpur and Dadu',
    ],
    actions: [
      'Shift US$1.5M from shelter to WASH and health as flood waters recede',
      'Schedule the next relief rotation with cholera kits and water-treatment supplies',
    ],
    footprintKm: [70, 160],
    route: 'aid',
    fc: { kind: 'displaced', base: 410_000, slope: -0.035 },
  },
  {
    id: 'BGD-TC', iso2: 'BD', isoNum: '050', country: 'Bangladesh',
    title: 'Tropical Cyclone 05B — landfall', place: "Chattogram & Cox's Bazar, Bangladesh",
    type: 'cyclone', severity: 'high', trend: 'escalating', lat: 21.6, lng: 91.9,
    detectedMinsAgo: 28, since: 'Landfall in ~18 h', firstSource: 'gdacs',
    affected: 2_200_000, affectedLabel: 'people in the forecast wind and surge zone', displaced: 780_000,
    factors: [24, 17, 5, 15, 7],
    citizenStatus: { safe: 6, contacted: 0, assist: 0 },
    mission: { name: 'Embassy — Dhaka', status: 'Operational', distanceKm: 250, note: 'Monitoring; no consular cases open' },
    stage: 2,
    summary:
      "Tropical Cyclone 05B is forecast to make landfall between Chattogram and Cox's Bazar within 18 hours, with sustained winds near 150 km/h and a 2–3 m storm surge. Authorities have moved 780,000 people to cyclone shelters, and the refugee camps in Cox's Bazar lie in the most exposed sector of the track.",
    summaryAr:
      'يُتوقَّع أن يضرب الإعصار المداري 05B اليابسة بين شيتاغونغ وكوكس بازار خلال 18 ساعة برياح تقارب 150 كم/س وارتفاع في منسوب البحر بين مترين وثلاثة أمتار. نقلت السلطات 780 ألف شخص إلى ملاجئ الأعاصير، وتقع مخيمات اللاجئين في كوكس بازار ضمن القطاع الأشد تعرضاً من مسار الإعصار.',
    bullets: [
      'Intensity forecast: Category 2–3 at landfall; the track cone is narrowing',
      'An estimated 930,000 refugees in camps are exposed to wind and landslide risk',
      'Chattogram port and airport will suspend operations from 18:00 local time',
    ],
    sources: [
      { src: 'gdacs', after: 0, note: 'Orange → Red tropical-cyclone alert', confidence: 0.95 },
      { src: 'jtwc', after: 15, note: 'Warning #11: 80 kt at landfall', confidence: 0.92 },
      { src: 'reliefweb', after: 200, note: 'Anticipatory action framework activated', confidence: 0.95 },
      { src: 'gdelt', after: 40, note: 'Evacuation coverage in Bangla and English', confidence: 0.76 },
    ],
    updates: [
      { minsAgo: 28, text: 'Cyclone alert raised to Red; landfall window narrowed to 16–20 hours', src: 'gdacs' },
      { minsAgo: 260, text: 'Anticipatory funding released to partners ahead of landfall', src: 'reliefweb' },
    ],
    response: [
      'US$6.5M committed, including anticipatory cash through UN partners',
      '48 t of tarpaulins and shelter kits pre-positioned in Chattogram',
    ],
    actions: [
      'Hold a relief rotation on standby for a post-landfall needs assessment',
      'Confirm warehouse stock with Qatar Red Crescent in Chattogram',
    ],
    footprintKm: [60, 140],
    route: 'aid',
    fc: { kind: 'displaced', base: 780_000, slope: 0.07, curve: 0.5 },
  },
  {
    id: 'SOM-DR', iso2: 'SO', isoNum: '706', country: 'Somalia',
    title: 'Drought & acute food insecurity', place: 'Bay & Bakool, Somalia',
    type: 'drought', severity: 'high', trend: 'escalating', lat: 3.1, lng: 43.6,
    detectedMinsAgo: 1500, since: 'Slow onset · IPC Phase 4', firstSource: 'ipc',
    affected: 4_400_000, affectedLabel: 'people facing acute food insecurity', displaced: 620_000,
    factors: [22, 17, 4, 11, 9],
    citizenStatus: { safe: 0, contacted: 0, assist: 0 },
    mission: { name: 'Embassy — Mogadishu', status: 'Operational', distanceKm: 245, note: '22 citizens registered in Mogadishu, outside the affected area' },
    stage: 3,
    summary:
      'A fourth consecutive below-average rainy season has pushed Bay and Bakool into IPC Phase 4 (Emergency). 4.4 million people face acute food insecurity, pastoral displacement toward Baidoa is accelerating, and the 2026 response plan is 31% funded.',
    summaryAr:
      'دفع موسم الأمطار الرابع على التوالي دون المعدل منطقتَي باي وبكول إلى المرحلة الرابعة (الطوارئ) من التصنيف المرحلي المتكامل للأمن الغذائي. يواجه 4.4 مليون شخص انعداماً حاداً في الأمن الغذائي، ويتسارع نزوح الرعاة نحو بيدوا، فيما لم تُموَّل خطة الاستجابة لعام 2026 إلا بنسبة 31%.',
    bullets: [
      'Rainfall for the season is 38% below the long-term average',
      'Admissions for severe acute malnutrition up 27% on the same period last year',
      'Displacement forecast: a further 90,000 arrivals in Baidoa over the next 30 days',
    ],
    sources: [
      { src: 'ipc', after: 0, note: 'IPC Phase 4 classification for Bay and Bakool', confidence: 0.96 },
      { src: 'hdx', after: 600, note: 'People-in-need figures revised to 4.4M', confidence: 0.94 },
      { src: 'dtm', after: 1200, note: 'Arrivals in Baidoa: 21,000 in the past month', confidence: 0.9 },
      { src: 'fts', after: 2000, note: 'Response plan 31% funded', confidence: 0.98 },
    ],
    updates: [
      { minsAgo: 1500, text: 'Food security outlook: Phase 4 expected to persist through February', src: 'ipc' },
      { minsAgo: 2900, text: 'Funding snapshot: response plan 31% funded', src: 'fts' },
    ],
    response: [
      'US$31.0M committed this year, 72% disbursed',
      'Qatar Charity water trucking and therapeutic feeding in Baidoa',
    ],
    actions: [
      'Consider a US$5.0M top-up for nutrition before the January lean season',
      'Coordinate with UN partners on the Baidoa reception-site expansion',
    ],
    footprintKm: [120, 260],
    route: 'aid',
    fc: { kind: 'displaced', base: 620_000, slope: 0.012 },
  },
  {
    id: 'AFG-DP', iso2: 'AF', isoNum: '004', country: 'Afghanistan',
    title: 'Returnee influx & winter needs', place: 'Herat & Nangarhar, Afghanistan',
    type: 'displacement', severity: 'medium', trend: 'stable', lat: 34.35, lng: 62.2,
    detectedMinsAgo: 320, since: 'Ongoing · seasonal peak', firstSource: 'dtm',
    affected: 2_600_000, affectedLabel: 'returnees and host-community members in need', displaced: 540_000,
    factors: [17, 16, 6, 8, 7],
    citizenStatus: { safe: 8, contacted: 0, assist: 0 },
    mission: { name: 'Embassy — Kabul', status: 'Operational', distanceKm: 640, note: 'Regular operations' },
    stage: 3,
    summary:
      'Large-scale returns through the Islam Qala and Torkham crossings continue ahead of winter, with 540,000 arrivals this quarter straining shelter and health services in Herat and Nangarhar. Winterisation kits and cash assistance are the priority gaps.',
    summaryAr:
      'تتواصل عودة أعداد كبيرة عبر معبرَي إسلام قلعة وطورخم قبيل فصل الشتاء، حيث وصل 540 ألف عائد خلال هذا الربع، ما يضغط على خدمات المأوى والصحة في هرات وننغرهار. تتمثل أبرز الفجوات في مستلزمات الشتاء والمساعدات النقدية.',
    bullets: [
      'Daily arrivals average 5,900, down 8% on last week',
      'Night temperatures in Herat forecast to fall below freezing within 10 days',
      'The winterisation plan is 41% funded',
    ],
    sources: [
      { src: 'dtm', after: 0, note: 'Border monitoring: 5,900 arrivals per day', confidence: 0.92 },
      { src: 'unhcr', after: 400, note: 'Returnee dashboard updated', confidence: 0.95 },
      { src: 'meteo', after: 60, note: 'Sub-zero night temperatures forecast for Herat', confidence: 0.85 },
      { src: 'reliefweb', after: 900, note: 'Winterisation needs overview', confidence: 0.95 },
    ],
    updates: [
      { minsAgo: 320, text: 'Border monitoring: 5,900 arrivals recorded yesterday', src: 'dtm' },
      { minsAgo: 1300, text: 'Relief rotation delivered 46 t of winter kits to Herat', src: 'flightops' },
    ],
    response: [
      'US$36.8M committed this year, 82% disbursed',
      '410 t delivered on 9 relief flights, including winterisation kits',
    ],
    actions: ['Bring forward the December winterisation shipment by one week'],
    footprintKm: [90, 220],
    route: 'aid',
    fc: { kind: 'displaced', base: 540_000, slope: 0.02 },
  },
  {
    id: 'PHL-TY', iso2: 'PH', isoNum: '608', country: 'Philippines',
    title: 'Typhoon 28W — post-landfall', place: 'Northern Luzon, Philippines',
    type: 'cyclone', severity: 'medium', trend: 'easing', lat: 17.6, lng: 121.7,
    detectedMinsAgo: 410, since: 'Landfall 2 days ago', firstSource: 'gdacs',
    affected: 1_400_000, affectedLabel: 'people affected', displaced: 212_000,
    factors: [18, 14, 8, 5, 5],
    citizenStatus: { safe: 12, contacted: 0, assist: 0 },
    mission: { name: 'Embassy — Manila', status: 'Operational', distanceKm: 340, note: 'Hotline receiving welfare enquiries from residents of Qatar' },
    stage: 3,
    summary:
      'Typhoon 28W crossed northern Luzon as a Category 3 system and is now weakening over the South China Sea. Cagayan and Isabela report widespread flooding and power outages, and 212,000 people remain in evacuation centres. Manila airports have resumed normal operations.',
    summaryAr:
      'عبر الإعصار 28W شمال جزيرة لوزون بقوة من الفئة الثالثة ويضعف الآن فوق بحر الصين الجنوبي. تشهد مقاطعتا كاغايان وإيزابيلا فيضانات واسعة وانقطاعاً للكهرباء، ولا يزال 212 ألف شخص في مراكز الإيواء. استأنفت مطارات مانيلا عملياتها الاعتيادية.',
    bullets: [
      'People in evacuation centres down from a peak of 318,000',
      'Power restored to 61% of affected households',
      'Welfare enquiries to the hotline from Qatar residents with family in Luzon: 146 in 48 hours',
    ],
    sources: [
      { src: 'gdacs', after: 0, note: 'Red alert at landfall, now Orange', confidence: 0.95 },
      { src: 'jtwc', after: 30, note: 'Final warning issued', confidence: 0.92 },
      { src: 'reliefweb', after: 500, note: 'Situation report #3', confidence: 0.95 },
      { src: 'hotline', after: 120, note: '146 welfare enquiries in 48 hours', confidence: 1 },
    ],
    updates: [
      { minsAgo: 410, text: 'Typhoon alert lowered to Orange as the system moves offshore', src: 'gdacs' },
      { minsAgo: 980, text: 'Relief flight delivered 36 t of family kits to Clark', src: 'flightops' },
    ],
    response: ['US$4.0M committed through Qatar Red Crescent and UN partners', '36 t of family kits delivered'],
    actions: ['Close the hotline surge line once daily enquiries fall below 20'],
    footprintKm: [70, 150],
    route: 'aid',
    fc: { kind: 'displaced', base: 212_000, slope: -0.09 },
  },
  {
    id: 'COD-EP', iso2: 'CD', isoNum: '180', country: 'DR Congo',
    title: 'Cholera outbreak', place: 'North Kivu, DR Congo',
    type: 'epidemic', severity: 'medium', trend: 'stable', lat: -1.67, lng: 29.22,
    detectedMinsAgo: 760, since: 'Outbreak · week 9', firstSource: 'who',
    affected: 1_900_000, affectedLabel: 'people in affected health zones', displaced: 0,
    factors: [16, 12, 3, 9, 9],
    citizenStatus: { safe: 2, contacted: 0, assist: 0 },
    mission: { name: 'No resident mission', status: 'Non-resident', note: 'Covered regionally · 2 citizens registered in Goma' },
    stage: 3,
    summary:
      'A cholera outbreak in North Kivu has reached 12,400 suspected cases across the Goma, Nyiragongo and Masisi health zones, concentrated in displacement sites with limited safe water. The case fatality rate is 1.8% and oral vaccination campaigns began this week.',
    summaryAr:
      'بلغ تفشي الكوليرا في شمال كيفو 12,400 حالة مشتبه بها في المناطق الصحية غوما ونييراغونغو وماسيسي، ويتركّز في مواقع النزوح التي تفتقر إلى المياه المأمونة. يبلغ معدل الوفيات 1.8%، وبدأت حملات التطعيم الفموي هذا الأسبوع.',
    bullets: [
      '1,340 new suspected cases this week, down 4%',
      'Oral cholera vaccine: 410,000 doses allocated for the first round',
      'Safe-water coverage in displacement sites is 43% of the emergency standard',
    ],
    sources: [
      { src: 'who', after: 0, note: 'Disease Outbreak News update', confidence: 0.97 },
      { src: 'reliefweb', after: 300, note: 'Health cluster bulletin', confidence: 0.95 },
      { src: 'hdx', after: 800, note: 'Health-zone case counts dataset refreshed', confidence: 0.93 },
    ],
    updates: [{ minsAgo: 760, text: 'Outbreak update: 12,400 suspected cases, vaccination under way', src: 'who' }],
    response: ['US$3.8M committed for WASH and case management', '28 t of cholera kits delivered'],
    actions: ['Fund two additional water-treatment units for displacement sites near Goma'],
    footprintKm: [60, 130],
    route: 'aid',
    fc: { kind: 'cases', base: 1340, slope: -0.03 },
  },
  {
    id: 'ETH-CF', iso2: 'ET', isoNum: '231', country: 'Ethiopia',
    title: 'Armed clashes', place: 'Amhara region, Ethiopia',
    type: 'conflict', severity: 'medium', trend: 'stable', lat: 11.59, lng: 37.39,
    detectedMinsAgo: 205, since: 'Ongoing', firstSource: 'acled',
    affected: 2_300_000, affectedLabel: 'people in affected zones', displaced: 190_000,
    factors: [16, 13, 5, 8, 5],
    citizenStatus: { safe: 5, contacted: 0, assist: 0 },
    mission: { name: 'Embassy — Addis Ababa', status: 'Operational', distanceKm: 320, note: 'Regular operations' },
    stage: 1,
    summary:
      'Sporadic clashes continue in parts of the Amhara region, with road movement restricted between Bahir Dar and Gondar. Humanitarian partners report 190,000 newly displaced people this quarter. Addis Ababa is unaffected.',
    summaryAr:
      'تتواصل اشتباكات متفرقة في أجزاء من إقليم أمهرة مع تقييد الحركة على الطريق بين بحر دار وغوندار. أفاد الشركاء الإنسانيون بنزوح 190 ألف شخص خلال هذا الربع، فيما لم تتأثر أديس أبابا.',
    bullets: ['19 conflict events this week, in line with the 8-week average', 'Bahir Dar airport operating normally'],
    sources: [
      { src: 'acled', after: 0, note: '19 events in Amhara in the past 7 days', confidence: 0.92 },
      { src: 'gdelt', after: 20, note: 'Coverage volume at baseline', confidence: 0.7 },
      { src: 'reliefweb', after: 700, note: 'Access snapshot', confidence: 0.95 },
    ],
    updates: [{ minsAgo: 205, text: 'Road movement restricted between Bahir Dar and Gondar', src: 'acled' }],
    response: ['US$7.2M committed for health and protection through UN partners'],
    actions: ['Keep the advisory at Level 2 for the Amhara region; review in 7 days'],
    footprintKm: [80, 180],
    route: null,
    fc: { kind: 'events', base: 19, slope: 0.0 },
  },
  {
    id: 'IDN-VO', iso2: 'ID', isoNum: '360', country: 'Indonesia',
    title: 'Volcanic ash — flight disruption', place: 'East Nusa Tenggara · Bali airspace, Indonesia',
    type: 'volcano', severity: 'low', trend: 'escalating', lat: -8.54, lng: 122.78,
    detectedMinsAgo: 95, since: 'Eruption 9 h ago', firstSource: 'vaac',
    affected: 64_000, affectedLabel: 'people within the 8 km hazard zone', displaced: 13_500,
    factors: [9, 4, 19, 8, 6],
    citizenStatus: { safe: 112, contacted: 51, assist: 14 },
    mission: { name: 'Embassy — Jakarta', status: 'Operational', distanceKm: 960, note: 'Honorary consul in Bali assisting stranded travellers' },
    stage: 1,
    summary:
      "An eruption of Mount Lewotobi Laki-laki sent ash to 12 km. The aviation colour code is red, and ash drift has triggered rolling cancellations at Bali's Ngurah Rai airport. 186 registered citizens are in Bali, most on leisure travel with onward bookings in the next 72 hours.",
    summaryAr:
      'قذف ثوران جبل ليوتوبي لاكي-لاكي الرماد إلى ارتفاع 12 كم، ورُفع رمز تحذير الطيران إلى الأحمر، وأدى انجراف الرماد إلى إلغاءات متتالية في مطار نغوراه راي في بالي. يوجد 186 مواطناً مسجلاً في بالي، معظمهم في رحلات سياحية ولديهم حجوزات مغادرة خلال الـ72 ساعة المقبلة.',
    bullets: [
      '41% of departures from Bali (DPS) cancelled today',
      '14 citizens have asked for help with rebooking or accommodation',
      'Ash forecast: clearing over Bali within 24–36 hours',
    ],
    sources: [
      { src: 'vaac', after: 0, note: 'Volcanic ash advisory — code red', confidence: 0.96 },
      { src: 'gdacs', after: 25, note: 'Orange volcano alert', confidence: 0.94 },
      { src: 'opensky', after: 50, note: 'DPS departures: 41% cancelled', confidence: 0.9 },
      { src: 'hotline', after: 70, note: '14 assistance requests from Bali', confidence: 1 },
    ],
    updates: [
      { minsAgo: 95, text: 'Ash advisory extended; Bali airport cancellations continue', src: 'vaac' },
      { minsAgo: 130, text: '14 stranded travellers request rebooking assistance', src: 'hotline' },
    ],
    response: ['Honorary consul in Bali coordinating accommodation for stranded travellers'],
    actions: ['Notify 186 citizens in Bali of the ash forecast and rebooking options', 'Hold seats on the first Doha service after the airspace reopens'],
    footprintKm: [40, 120],
    route: 'evac',
    fc: { kind: 'flights', base: 41, slope: -0.16 },
  },
  {
    id: 'HTI-UN', iso2: 'HT', isoNum: '332', country: 'Haiti',
    title: 'Civil unrest & armed-group violence', place: 'Port-au-Prince, Haiti',
    type: 'unrest', severity: 'medium', trend: 'stable', lat: 18.54, lng: -72.34,
    detectedMinsAgo: 64, since: 'Protracted', firstSource: 'acled',
    affected: 1_600_000, affectedLabel: 'people in need in the metropolitan area', displaced: 362_000,
    factors: [17, 11, 2, 7, 8],
    citizenStatus: { safe: 3, contacted: 0, assist: 0 },
    mission: { name: 'No resident mission', status: 'Non-resident', note: 'Covered regionally · 3 citizens registered' },
    stage: 3,
    summary:
      'Armed-group violence in the Port-au-Prince metropolitan area continues to disrupt the port, fuel distribution and the main airport. 362,000 people are displaced in the capital, and commercial flights remain limited to Cap-Haïtien.',
    summaryAr:
      'يواصل عنف الجماعات المسلحة في منطقة بورت أو برنس الكبرى تعطيل الميناء وتوزيع الوقود والمطار الرئيسي. يبلغ عدد النازحين في العاصمة 362 ألف شخص، وتقتصر الرحلات التجارية على مطار كاب هايتيان.',
    bullets: ['Incidents this week are within the 8-week range', 'The humanitarian response plan is 24% funded'],
    sources: [
      { src: 'acled', after: 0, note: '33 events in Ouest department this week', confidence: 0.92 },
      { src: 'dtm', after: 500, note: 'Displacement round: 362,000 in the capital', confidence: 0.9 },
      { src: 'fts', after: 1500, note: 'Response plan 24% funded', confidence: 0.98 },
    ],
    updates: [{ minsAgo: 64, text: 'Fuel terminal access disrupted for a second day', src: 'gdelt' }],
    response: ['US$5.5M committed through UN partners for food and protection'],
    actions: ['No change recommended; next review in 14 days'],
    footprintKm: [30, 70],
    route: null,
    fc: { kind: 'events', base: 33, slope: 0.01 },
  },
  {
    id: 'GBR-WS', iso2: 'GB', isoNum: '826', country: 'United Kingdom',
    title: 'Windstorm — transport disruption', place: 'London & south-east England, United Kingdom',
    type: 'storm', severity: 'low', trend: 'easing', lat: 51.507, lng: -0.128,
    detectedMinsAgo: 135, since: 'Amber wind warning', firstSource: 'meteo',
    affected: 900_000, affectedLabel: 'households under an amber wind warning', displaced: 0,
    factors: [6, 5, 25, 3, 2],
    citizenStatus: { safe: 5210, contacted: 0, assist: 0 },
    mission: { name: 'Embassy — London', status: 'Operational', distanceKm: 3, note: 'Regular operations · advisory notice only' },
    stage: 0,
    summary:
      'A deep Atlantic low is bringing gusts of 110–130 km/h to southern England. Rail services are suspended on several routes, and Heathrow and Gatwick are operating reduced schedules. Severity is low, but London hosts the largest concentration of registered citizens abroad (5,210).',
    summaryAr:
      'يجلب منخفض أطلسي عميق هبات رياح تتراوح بين 110 و130 كم/س إلى جنوب إنجلترا. عُلّقت خدمات القطارات على عدة خطوط، ويعمل مطارا هيثرو وغاتويك بجداول مخفّضة. مستوى الخطورة منخفض، لكن لندن تضم أكبر تجمّع للمواطنين المسجلين في الخارج (5,210).',
    bullets: [
      '12% of Heathrow departures cancelled; all three Doha services operating with delays',
      'Winds forecast to ease below warning thresholds within 9 hours',
      'No assistance requests received',
    ],
    sources: [
      { src: 'meteo', after: 0, note: 'Gusts 110–130 km/h forecast for southern England', confidence: 0.88 },
      { src: 'opensky', after: 45, note: 'LHR departures: 12% cancelled', confidence: 0.9 },
      { src: 'advisories', after: 10, note: 'National weather service amber warning', confidence: 0.97 },
    ],
    updates: [{ minsAgo: 135, text: 'Amber wind warning in force for London and the south-east', src: 'meteo' }],
    response: ['Advisory notice pushed to 5,210 registered citizens in London'],
    actions: ['No action required; auto-close when the warning expires'],
    footprintKm: [50, 110],
    route: null,
    fc: { kind: 'flights', base: 12, slope: -0.22 },
  },
];

export interface Crisis extends Omit<CrisisSeed, 'fc' | 'citizenStatus'> {
  score: number;
  group: TypeGroup;
  citizens: { inCountry: number; inArea: number; safe: number; contacted: number; assist: number; unreachable: number };
  aid: ReturnType<typeof aidForCountry>;
  forecast: Forecast;
}

function buildForecast(seed: CrisisSeed, i: number): Forecast {
  const r = rng(977 + i * 131);
  const { kind, base, slope, curve = 1 } = seed.fc;
  const H = 14;
  const F = 10;
  const noise = kind === 'displaced' ? 0.012 : 0.07;
  const history: number[] = [];
  for (let k = 0; k < H; k++) {
    const t = (k - (H - 1)) / (H - 1); // -1 … 0
    let v: number;
    if (seed.type === 'earthquake') v = k < H - 3 ? 0 : base * [0.22, 0.61, 1][k - (H - 3)];
    else if (seed.id === 'BGD-TC') v = base * Math.max(0, 1 + t * 2.6) ** 1.4;
    else v = base * (1 + slope * t * H * 0.55) * (1 + (r() - 0.5) * noise * 2);
    history.push(Math.max(0, v));
  }
  history[H - 1] = base;
  const mean: number[] = [];
  const lo: number[] = [];
  const hi: number[] = [];
  for (let k = 1; k <= F; k++) {
    const g = slope >= 0 ? 1 + slope * Math.pow(k, curve) : Math.pow(1 + slope, k);
    const m = Math.max(0, base * g);
    const spread = (kind === 'displaced' ? 0.045 : 0.09) * Math.sqrt(k) * (seed.type === 'earthquake' ? 2.4 : 1);
    mean.push(m);
    lo.push(Math.max(0, m * (1 - spread)));
    hi.push(m * (1 + spread));
  }
  const meta = {
    displaced: { label: 'Displaced people', unit: 'people', model: 'Displacement forecaster', metric: 'MAPE 11.8% · 10-day horizon', stepLabel: 'day' },
    events: { label: 'Conflict events per week', unit: 'events', model: 'Escalation-risk model', metric: 'AUC 0.87 · 30-day horizon', stepLabel: 'week' },
    cases: { label: 'New suspected cases per week', unit: 'cases', model: 'Outbreak trend model', metric: 'MAPE 14.2% · 10-week horizon', stepLabel: 'week' },
    flights: { label: 'Departures cancelled', unit: '%', model: 'Disruption nowcast', metric: 'MAE 4.1 pts · 60-hour horizon', stepLabel: '6 h' },
  }[kind];
  return { ...meta, history, mean, lo, hi };
}

export const CRISES: Crisis[] = SEEDS.map((s, i) => {
  const inArea = citizensInCrisis(s.id);
  const { safe, contacted, assist } = s.citizenStatus;
  const { fc: _fc, citizenStatus: _cs, ...rest } = s;
  return {
    ...rest,
    score: s.factors.reduce((a, b) => a + b, 0),
    group: TYPE_META[s.type].group,
    citizens: {
      inCountry: citizensInCountry(s.iso2),
      inArea,
      safe,
      contacted,
      assist,
      unreachable: Math.max(0, inArea - safe - contacted - assist),
    },
    aid: aidForCountry(s.iso2),
    forecast: buildForecast(s, i),
  };
}).sort((a, b) => b.score - a.score);

export const HERO_ID = 'TUR-EQ';
export const crisisById = (id: string | null | undefined) => CRISES.find((c) => c.id === id);

export const SEV_COUNTS = (['critical', 'high', 'medium', 'low'] as Severity[]).map((s) => ({
  sev: s,
  n: CRISES.filter((c) => c.severity === s).length,
}));

export const TOTALS = {
  crises: CRISES.length,
  affected: CRISES.reduce((s, c) => s + c.affected, 0),
  displaced: CRISES.reduce((s, c) => s + c.displaced, 0),
  citizensAllAreas: CRISES.reduce((s, c) => s + c.citizens.inArea, 0),
  citizensHighRisk: CRISES.filter((c) => SEV_META[c.severity].rank >= 2).reduce((s, c) => s + c.citizens.inArea, 0),
  unreachable: CRISES.filter((c) => SEV_META[c.severity].rank >= 2).reduce((s, c) => s + c.citizens.unreachable, 0),
  aidCommitted: CRISES.reduce((s, c) => s + c.aid.committed, 0),
  flights: CRISES.reduce((s, c) => s + c.aid.flights, 0),
};

/** Merged, time-ordered update feed across all crises. */
export const FEED = CRISES.flatMap((c) => c.updates.map((u) => ({ ...u, crisisId: c.id, iso2: c.iso2, severity: c.severity }))).sort(
  (a, b) => a.minsAgo - b.minsAgo,
);
