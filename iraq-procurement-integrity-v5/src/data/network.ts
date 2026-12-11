import { L } from '../lib/i18n';

/** Synthetic. Every company, person, address and account here is invented for the demonstration. */
export type NodeKind = 'company' | 'person' | 'address' | 'phone' | 'account' | 'tender';
export type LinkKind = 'director' | 'owner' | 'address' | 'phone' | 'account' | 'won' | 'bid' | 'committee';
export type GNode = { id: string; kind: NodeKind; label: string; short?: string; sub?: string; ring?: string; size?: number; key?: boolean };
export type GLink = { s: string; t: string; kind: LinkKind };

export type Ring = {
  id: string;
  name: string;
  where: string;
  firms: number;
  tenders: number;
  awarded: number; // IQD bn
  score: number;
  pattern: string;
  cx: number; // layout anchor, 0–1 of the canvas
  cy: number;
};

export const RINGS: Ring[] = [
  { id: 'south', name: L('Southern substations', 'محطات الجنوب الثانوية'), where: L('Basra · Maysan · Dhi Qar', 'البصرة · ميسان · ذي قار'), firms: 4, tenders: 6, awarded: 423.2, score: 93, pattern: L('Rotation with cover bids', 'تناوب مع عطاءات صورية'), cx: 0.41, cy: 0.52 },
  { id: 'pump', name: L('Pumping stations', 'محطات الضخ'), where: L('Dhi Qar · Muthanna', 'ذي قار · المثنى'), firms: 4, tenders: 4, awarded: 96.8, score: 77, pattern: L('Rotation', 'تناوب'), cx: 0.84, cy: 0.28 },
  { id: 'imaging', name: L('Medical imaging', 'التصوير الطبي'), where: L('Baghdad', 'بغداد'), firms: 3, tenders: 3, awarded: 131.5, score: 81, pattern: L('One distributor, three bidders', 'موزّع واحد وثلاثة مقدّمي عطاءات'), cx: 0.85, cy: 0.74 },
  { id: 'milling', name: L('Flour milling', 'طحن الحبوب'), where: L('Babil', 'بابل'), firms: 1, tenders: 1, awarded: 33.6, score: 74, pattern: L('Committee link', 'صلة بلجنة التحليل والتقييم'), cx: 0.09, cy: 0.3 },
];

const co = (id: string, label: string, short: string, sub: string, ring: string | undefined, size = 1, key = false): GNode => ({ id, kind: 'company', label, short, sub, ring, size, key });
const pe = (id: string, label: string, sub: string, ring: string): GNode => ({ id, kind: 'person', label, sub, ring });
const at = (id: string, kind: 'address' | 'phone' | 'account', label: string, ring: string): GNode => ({ id, kind, label, ring });
const te = (id: string, label: string, sub: string, ring: string | undefined, size = 1, key = false): GNode => ({ id, kind: 'tender', label, sub, ring, size, key });
const reg = (y: string) => L(`Registered ${y}`, `مسجّلة ${y}`);
const NONE = L('No links found', 'لا صلات ظاهرة');
const bn = (en: string, ar: string, v: string) => L(`${en} · ${v} bn`, `${ar} · ${v} مليار`);

export const NODES: GNode[] = [
  // ── southern substations
  co('zaq', L('Zaqurah Power Engineering', 'زقورة لهندسة الطاقة'), L('Zaqurah', 'زقورة'), L('Registered Jun 2026', 'مسجّلة حزيران 2026'), 'south', 2.2, true),
  co('saw', L('Sawari Al-Khaleej Contracting', 'صواري الخليج للمقاولات'), L('Sawari', 'صواري'), reg('2019'), 'south', 1.6, true),
  co('barq', L('Barq Al-Janoub Electrical', 'برق الجنوب الكهربائية'), L('Barq', 'برق'), reg('2017'), 'south', 1.7, true),
  co('mash', L('Mashhoof General Trading', 'المشحوف للتجارة العامة'), L('Mashhoof', 'المشحوف'), reg('2021'), 'south', 1.2, true),
  pe('p1', L('H. J. A.', 'ح. ج. ع.'), L('Director of two firms', 'مدير مفوّض لشركتين'), 'south'),
  pe('p2', L('M. R. S.', 'م. ر. س.'), L('Shareholder in two firms', 'مساهم في شركتين'), 'south'),
  at('a1', 'address', L('Al-Ashar, Basra · Bldg 14', 'العشّار، البصرة · بناية 14'), 'south'),
  at('ph1', 'phone', '+964 7•• ••• 4471', 'south'),
  at('ac1', 'account', L('Account •••• 0926', 'حساب •••• 0926'), 'south'),
  te('t0417', 'T-0417', bn('Basra North GIS', 'محطات شمال البصرة', '186.4'), 'south', 2.2, true),
  te('t0296', 'T-0296', bn('Zubair switchgear', 'قواطع الزبير', '44.6'), 'south', 1.2),
  te('t0203', 'T-0203', bn('Basra South substation', 'محطة جنوب البصرة', '71.9'), 'south', 1.5),
  te('t0981', 'T-0981', bn('Dhi Qar transformers', 'محوّلات ذي قار', '29.4'), 'south', 1),
  te('t0874', 'T-0874', bn('Basra 33 kV ring', 'حلقة البصرة 33 ك.ف', '52.7'), 'south', 1.3),
  te('t0655', 'T-0655', bn('Maysan feeders', 'مغذّيات ميسان', '38.2'), 'south', 1.1),
  // ── pumping stations
  co('hor', L('Hor Al-Hammar Works', 'هور الحمّار للأعمال'), L('Hor Al-Hammar', 'هور الحمّار'), reg('2016'), 'pump', 1.1),
  co('tall', L('Tall Al-Lahm Contracting', 'تل اللحم للمقاولات'), L('Tall Al-Lahm', 'تل اللحم'), reg('2018'), 'pump', 1.1),
  co('sumer', L('Sumer Canal Engineering', 'سومر لهندسة القنوات'), L('Sumer', 'سومر'), reg('2014'), 'pump', 1.2),
  co('ghar', L('Gharraf Pumps and Services', 'الغرّاف للمضخات والخدمات'), L('Gharraf', 'الغرّاف'), reg('2020'), 'pump', 1),
  pe('p3', L('S. K. D.', 'س. ك. د.'), L('Owner of two firms', 'مالك شركتين'), 'pump'),
  at('a2', 'address', L('Nasiriyah, Sumer Sq. · Office 3', 'الناصرية، ساحة سومر · مكتب 3'), 'pump'),
  te('w0388', 'T-0388', L('Dhi Qar pumping stations', 'محطات ضخ ذي قار'), 'pump', 1.2),
  te('w0291', 'T-0291', L('Shatra lift station', 'محطة رفع الشطرة'), 'pump'),
  te('w0177', 'T-0177', L('Samawah intake works', 'مأخذ مياه السماوة'), 'pump'),
  te('w0940', 'T-0940', L('Gharraf regulators', 'نواظم الغرّاف'), 'pump'),
  // ── medical imaging
  co('lam', L('Lamassu Medical Systems', 'لاماسو للأنظمة الطبية'), L('Lamassu', 'لاماسو'), L('Distributor', 'موزّع'), 'imaging', 1.6),
  co('nim', L('Nimrud Scientific Supplies', 'نمرود للتجهيزات العلمية'), L('Nimrud', 'نمرود'), reg('2022'), 'imaging', 1),
  co('ash', L('Ashur Diagnostics Trading', 'آشور لتجارة أجهزة التشخيص'), L('Ashur', 'آشور'), reg('2023'), 'imaging', 1),
  pe('p4', L('N. A. F.', 'ن. ع. ف.'), L('Signatory for three firms', 'مخوّل بالتوقيع عن ثلاث شركات'), 'imaging'),
  at('ph2', 'phone', '+964 7•• ••• 1180', 'imaging'),
  te('h1162', 'T-1162', bn('MRI and CT systems', 'أجهزة رنين ومفراس', '64.2'), 'imaging', 1.5),
  te('h0871', 'T-0871', L('Cath-lab equipment', 'أجهزة قسطرة القلب'), 'imaging'),
  te('h0644', 'T-0644', L('Digital radiography', 'أشعة رقمية'), 'imaging'),
  // ── flour milling
  co('san', L('Sanabil Babil Milling', 'سنابل بابل للمطاحن'), L('Sanabil', 'سنابل بابل'), L('Lead bidder', 'مقدّم العطاء الأول'), 'milling', 1.2),
  pe('p5', L('T. H. R.', 'ط. ح. ر.'), L('Tender committee member', 'عضو لجنة تحليل وتقييم العطاءات'), 'milling'),
  pe('p6', L('A. H. R.', 'ع. ح. ر.'), L('Shareholder · same family name', 'مساهم · اللقب نفسه'), 'milling'),
  te('r0096', 'T-0096', L('Flour milling and transport', 'طحن ونقل الطحين'), 'milling', 1.2),
  // ── unconnected bidders, for contrast
  co('i1', L('Anwar Lagash Industries', 'أنوار لكش للصناعات'), L('Anwar Lagash', 'أنوار لكش'), NONE, undefined, 0.9),
  co('i2', L('Eridu Power Systems', 'أريدو لأنظمة الطاقة'), L('Eridu', 'أريدو'), NONE, undefined, 0.9),
  co('i3', L('Hatra Electromechanical', 'الحضر للأعمال الكهروميكانيكية'), L('Hatra', 'الحضر'), NONE, undefined, 0.9),
  co('i4', L('Kish Cable Works', 'كيش لصناعة القابلوات'), L('Kish', 'كيش'), NONE, undefined, 0.9),
  co('i5', L('Nippur Hydraulics', 'نفّر للهيدروليك'), L('Nippur', 'نفّر'), NONE, undefined, 0.9),
  co('i6', L('Girsu Health Technologies', 'كرسو للتقنيات الصحية'), L('Girsu', 'كرسو'), NONE, undefined, 0.9),
];

const K = (s: string, t: string, kind: LinkKind): GLink => ({ s, t, kind });
export const LINKS: GLink[] = [
  // ownership and shared attributes
  K('p1', 'zaq', 'director'), K('p1', 'saw', 'director'), K('p2', 'barq', 'owner'), K('p2', 'mash', 'owner'),
  K('zaq', 'a1', 'address'), K('saw', 'a1', 'address'), K('mash', 'a1', 'address'),
  K('saw', 'ph1', 'phone'), K('barq', 'ph1', 'phone'), K('zaq', 'ac1', 'account'), K('mash', 'ac1', 'account'),
  // six tenders, wins in rotation
  K('zaq', 't0417', 'won'), K('saw', 't0417', 'bid'), K('barq', 't0417', 'bid'),
  K('saw', 't0296', 'won'), K('barq', 't0296', 'bid'), K('mash', 't0296', 'bid'),
  K('barq', 't0203', 'won'), K('saw', 't0203', 'bid'),
  K('mash', 't0981', 'won'), K('saw', 't0981', 'bid'), K('barq', 't0981', 'bid'),
  K('saw', 't0874', 'won'), K('barq', 't0874', 'bid'), K('mash', 't0874', 'bid'),
  K('barq', 't0655', 'won'), K('saw', 't0655', 'bid'), K('mash', 't0655', 'bid'),
  // pumping
  K('p3', 'hor', 'owner'), K('p3', 'ghar', 'owner'), K('tall', 'a2', 'address'), K('sumer', 'a2', 'address'),
  K('hor', 'w0388', 'won'), K('tall', 'w0388', 'bid'), K('sumer', 'w0388', 'bid'),
  K('tall', 'w0291', 'won'), K('hor', 'w0291', 'bid'), K('ghar', 'w0291', 'bid'),
  K('sumer', 'w0177', 'won'), K('ghar', 'w0177', 'bid'), K('tall', 'w0177', 'bid'),
  K('ghar', 'w0940', 'won'), K('sumer', 'w0940', 'bid'), K('hor', 'w0940', 'bid'),
  // imaging
  K('p4', 'lam', 'director'), K('p4', 'nim', 'director'), K('p4', 'ash', 'director'), K('nim', 'ph2', 'phone'), K('ash', 'ph2', 'phone'),
  K('lam', 'h1162', 'won'), K('nim', 'h1162', 'bid'), K('lam', 'h0871', 'won'), K('ash', 'h0871', 'bid'), K('nim', 'h0871', 'bid'),
  K('lam', 'h0644', 'won'), K('ash', 'h0644', 'bid'),
  // milling
  K('p5', 'r0096', 'committee'), K('p6', 'san', 'owner'), K('p5', 'p6', 'address'), K('san', 'r0096', 'bid'),
  // unconnected bidders
  K('i1', 't0203', 'bid'), K('i2', 't0874', 'bid'), K('i2', 'w0177', 'bid'), K('i3', 't0655', 'bid'), K('i4', 't0296', 'bid'),
  K('i5', 'w0940', 'bid'), K('i5', 'w0388', 'bid'), K('i6', 'h0644', 'bid'), K('i6', 'h1162', 'bid'), K('i1', 'r0096', 'bid'),
];

export const LINK_LABEL: Record<LinkKind, string> = {
  director: L('Director', 'مدير مفوّض'), owner: L('Owner', 'مالك'), address: L('Same address', 'العنوان نفسه'), phone: L('Same phone', 'الهاتف نفسه'),
  account: L('Same account', 'الحساب نفسه'), won: L('Won', 'فاز'), bid: L('Bid', 'تقدّم'), committee: L('On committee', 'عضو لجنة'),
};

/** The southern ring, tender by tender: who won, who lost and by how much. */
export const ROTATION = {
  firms: [
    { id: 'saw', short: L('Sawari', 'صواري') },
    { id: 'barq', short: L('Barq', 'برق') },
    { id: 'mash', short: L('Mashhoof', 'المشحوف') },
    { id: 'zaq', short: L('Zaqurah', 'زقورة') },
  ],
  rows: [
    { id: 'T-0655', when: L('Mar 2025', 'آذار 2025'), what: L('Maysan feeders', 'مغذّيات ميسان'), value: 38.2, cells: ['L', 'W', 'L', '·'], margin: 4.6 },
    { id: 'T-0874', when: L('Jul 2025', 'تموز 2025'), what: L('Basra 33 kV ring', 'حلقة البصرة 33 ك.ف'), value: 52.7, cells: ['W', 'L', 'L', '·'], margin: 5.3 },
    { id: 'T-0981', when: L('Oct 2025', 'ت1 2025'), what: L('Dhi Qar transformers', 'محوّلات ذي قار'), value: 29.4, cells: ['L', 'L', 'W', '·'], margin: 4.8 },
    { id: 'T-0203', when: L('Feb 2026', 'شباط 2026'), what: L('Basra South substation', 'محطة جنوب البصرة'), value: 71.9, cells: ['L', 'W', '—', '·'], margin: 5.0 },
    { id: 'T-0296', when: L('May 2026', 'أيار 2026'), what: L('Zubair switchgear', 'قواطع الزبير'), value: 44.6, cells: ['W', 'L', 'L', '·'], margin: 4.7 },
    { id: 'T-0417', when: L('Nov 2026', 'ت2 2026'), what: L('Basra North GIS', 'محطات شمال البصرة'), value: 186.4, cells: ['L', 'L', '—', 'W'], margin: 4.9 },
  ],
};

const SRC = {
  registry: L('Company registry', 'دائرة تسجيل الشركات'),
  registryTax: L('Company registry · tax file', 'دائرة تسجيل الشركات · الملف الضريبي'),
  treasury: L('Treasury payments', 'مدفوعات الخزينة'),
  bids: L('Bid documents', 'وثائق العطاءات'),
};
/** Evidence behind each link in the southern ring, with the confidence of the match. */
export const EVIDENCE: { kind: LinkKind; link: [string, string]; text: string; source: string; conf: number }[] = [
  { kind: 'director', link: ['p1', 'zaq'], text: L('H. J. A. is a registered director of Zaqurah and of Sawari', 'ح. ج. ع. مدير مفوّض مسجّل لشركتي زقورة وصواري'), source: SRC.registry, conf: 0.97 },
  { kind: 'address', link: ['zaq', 'a1'], text: L('Zaqurah, Sawari and Mashhoof file from one address in Al-Ashar', 'زقورة وصواري والمشحوف مسجّلة على عنوان واحد في العشّار'), source: SRC.registryTax, conf: 0.94 },
  { kind: 'account', link: ['zaq', 'ac1'], text: L('Zaqurah and Mashhoof receive payments into one account', 'زقورة والمشحوف تستلمان المدفوعات في حساب واحد'), source: SRC.treasury, conf: 0.99 },
  { kind: 'phone', link: ['saw', 'ph1'], text: L('Sawari and Barq list the same contact number in bid forms', 'صواري وبرق تدرجان رقم الاتصال نفسه في استمارات العطاء'), source: SRC.bids, conf: 0.91 },
  { kind: 'owner', link: ['p2', 'barq'], text: L('M. R. S. holds shares in Barq and in Mashhoof', 'م. ر. س. يملك أسهماً في برق وفي المشحوف'), source: SRC.registry, conf: 0.88 },
];

/** One entity, many spellings: how the same firm appears across sources. */
export const VARIANTS: { text: string; ar?: boolean; source: string; score: number }[] = [
  { text: 'شركة زقورة لهندسة الطاقة المحدودة', ar: true, source: SRC.registry, score: 1.0 },
  { text: 'Zaqurah Power Engineering Ltd', source: L('Bid form', 'استمارة العطاء'), score: 0.98 },
  { text: 'Al-Zaqoura Power Eng. Co.', source: L('Bank guarantee', 'خطاب الضمان'), score: 0.93 },
  { text: 'زقوره للهندسة والطاقة', ar: true, source: L('Tax clearance', 'براءة الذمة الضريبية'), score: 0.91 },
  { text: 'ZAQURA POWER ENGINEERING', source: L('Customs declaration', 'التصريحة الكمركية'), score: 0.89 },
];
