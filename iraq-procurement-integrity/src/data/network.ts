/** Synthetic. Every company, person, address and account here is invented for the demonstration. */
export type NodeKind = 'company' | 'person' | 'address' | 'phone' | 'account' | 'tender';
export type LinkKind = 'director' | 'owner' | 'address' | 'phone' | 'account' | 'won' | 'bid' | 'committee';
export type GNode = { id: string; kind: NodeKind; label: string; sub?: string; ring?: string; size?: number; key?: boolean };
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
  { id: 'south', name: 'Southern substations', where: 'Basra · Maysan · Dhi Qar', firms: 4, tenders: 6, awarded: 423.2, score: 93, pattern: 'Rotation with cover bids', cx: 0.41, cy: 0.52 },
  { id: 'pump', name: 'Pumping stations', where: 'Dhi Qar · Muthanna', firms: 4, tenders: 4, awarded: 96.8, score: 77, pattern: 'Rotation', cx: 0.84, cy: 0.28 },
  { id: 'imaging', name: 'Medical imaging', where: 'Baghdad', firms: 3, tenders: 3, awarded: 131.5, score: 81, pattern: 'One distributor, three bidders', cx: 0.85, cy: 0.74 },
  { id: 'milling', name: 'Flour milling', where: 'Babil', firms: 1, tenders: 1, awarded: 33.6, score: 74, pattern: 'Committee link', cx: 0.09, cy: 0.3 },
];

const co = (id: string, label: string, sub: string, ring: string | undefined, size = 1, key = false): GNode => ({ id, kind: 'company', label, sub, ring, size, key });
const pe = (id: string, label: string, sub: string, ring: string): GNode => ({ id, kind: 'person', label, sub, ring });
const at = (id: string, kind: 'address' | 'phone' | 'account', label: string, ring: string): GNode => ({ id, kind, label, ring });
const te = (id: string, label: string, sub: string, ring: string | undefined, size = 1, key = false): GNode => ({ id, kind: 'tender', label, sub, ring, size, key });

export const NODES: GNode[] = [
  // ── southern substations
  co('zaq', 'Zaqurah Power Engineering', 'Registered Jun 2026', 'south', 2.2, true),
  co('saw', 'Sawari Al-Khaleej Contracting', 'Registered 2019', 'south', 1.6, true),
  co('barq', 'Barq Al-Janoub Electrical', 'Registered 2017', 'south', 1.7, true),
  co('mash', 'Mashhoof General Trading', 'Registered 2021', 'south', 1.2, true),
  pe('p1', 'H. J. A.', 'Director of two firms', 'south'),
  pe('p2', 'M. R. S.', 'Shareholder in two firms', 'south'),
  at('a1', 'address', 'Al-Ashar, Basra · Bldg 14', 'south'),
  at('ph1', 'phone', '+964 7•• ••• 4471', 'south'),
  at('ac1', 'account', 'Account •••• 0926', 'south'),
  te('t0417', 'T-0417', 'Basra North GIS · 186.4 bn', 'south', 2.2, true),
  te('t0296', 'T-0296', 'Zubair switchgear · 44.6 bn', 'south', 1.2),
  te('t0203', 'T-0203', 'Basra South substation · 71.9 bn', 'south', 1.5),
  te('t0981', 'T-0981', 'Dhi Qar transformers · 29.4 bn', 'south', 1),
  te('t0874', 'T-0874', 'Basra 33 kV ring · 52.7 bn', 'south', 1.3),
  te('t0655', 'T-0655', 'Maysan feeders · 38.2 bn', 'south', 1.1),
  // ── pumping stations
  co('hor', 'Hor Al-Hammar Works', 'Registered 2016', 'pump', 1.1),
  co('tall', 'Tall Al-Lahm Contracting', 'Registered 2018', 'pump', 1.1),
  co('sumer', 'Sumer Canal Engineering', 'Registered 2014', 'pump', 1.2),
  co('ghar', 'Gharraf Pumps and Services', 'Registered 2020', 'pump', 1),
  pe('p3', 'S. K. D.', 'Owner of two firms', 'pump'),
  at('a2', 'address', 'Nasiriyah, Sumer Sq. · Office 3', 'pump'),
  te('w0388', 'T-0388', 'Dhi Qar pumping stations', 'pump', 1.2),
  te('w0291', 'T-0291', 'Shatra lift station', 'pump'),
  te('w0177', 'T-0177', 'Samawah intake works', 'pump'),
  te('w0940', 'T-0940', 'Gharraf regulators', 'pump'),
  // ── medical imaging
  co('lam', 'Lamassu Medical Systems', 'Distributor', 'imaging', 1.6),
  co('nim', 'Nimrud Scientific Supplies', 'Registered 2022', 'imaging', 1),
  co('ash', 'Ashur Diagnostics Trading', 'Registered 2023', 'imaging', 1),
  pe('p4', 'N. A. F.', 'Signatory for three firms', 'imaging'),
  at('ph2', 'phone', '+964 7•• ••• 1180', 'imaging'),
  te('h1162', 'T-1162', 'MRI and CT systems · 64.2 bn', 'imaging', 1.5),
  te('h0871', 'T-0871', 'Cath-lab equipment', 'imaging'),
  te('h0644', 'T-0644', 'Digital radiography', 'imaging'),
  // ── flour milling
  co('san', 'Sanabil Babil Milling', 'Lead bidder', 'milling', 1.2),
  pe('p5', 'T. H. R.', 'Tender committee member', 'milling'),
  pe('p6', 'A. H. R.', 'Shareholder · same family name', 'milling'),
  te('r0096', 'T-0096', 'Flour milling and transport', 'milling', 1.2),
  // ── unconnected bidders, for contrast
  co('i1', 'Anwar Lagash Industries', 'No links found', undefined, 0.9),
  co('i2', 'Eridu Power Systems', 'No links found', undefined, 0.9),
  co('i3', 'Hatra Electromechanical', 'No links found', undefined, 0.9),
  co('i4', 'Kish Cable Works', 'No links found', undefined, 0.9),
  co('i5', 'Nippur Hydraulics', 'No links found', undefined, 0.9),
  co('i6', 'Girsu Health Technologies', 'No links found', undefined, 0.9),
];

const L = (s: string, t: string, kind: LinkKind): GLink => ({ s, t, kind });
export const LINKS: GLink[] = [
  // ownership and shared attributes
  L('p1', 'zaq', 'director'), L('p1', 'saw', 'director'), L('p2', 'barq', 'owner'), L('p2', 'mash', 'owner'),
  L('zaq', 'a1', 'address'), L('saw', 'a1', 'address'), L('mash', 'a1', 'address'),
  L('saw', 'ph1', 'phone'), L('barq', 'ph1', 'phone'), L('zaq', 'ac1', 'account'), L('mash', 'ac1', 'account'),
  // six tenders, wins in rotation
  L('zaq', 't0417', 'won'), L('saw', 't0417', 'bid'), L('barq', 't0417', 'bid'),
  L('saw', 't0296', 'won'), L('barq', 't0296', 'bid'), L('mash', 't0296', 'bid'),
  L('barq', 't0203', 'won'), L('saw', 't0203', 'bid'),
  L('mash', 't0981', 'won'), L('saw', 't0981', 'bid'), L('barq', 't0981', 'bid'),
  L('saw', 't0874', 'won'), L('barq', 't0874', 'bid'), L('mash', 't0874', 'bid'),
  L('barq', 't0655', 'won'), L('saw', 't0655', 'bid'), L('mash', 't0655', 'bid'),
  // pumping
  L('p3', 'hor', 'owner'), L('p3', 'ghar', 'owner'), L('tall', 'a2', 'address'), L('sumer', 'a2', 'address'),
  L('hor', 'w0388', 'won'), L('tall', 'w0388', 'bid'), L('sumer', 'w0388', 'bid'),
  L('tall', 'w0291', 'won'), L('hor', 'w0291', 'bid'), L('ghar', 'w0291', 'bid'),
  L('sumer', 'w0177', 'won'), L('ghar', 'w0177', 'bid'), L('tall', 'w0177', 'bid'),
  L('ghar', 'w0940', 'won'), L('sumer', 'w0940', 'bid'), L('hor', 'w0940', 'bid'),
  // imaging
  L('p4', 'lam', 'director'), L('p4', 'nim', 'director'), L('p4', 'ash', 'director'), L('nim', 'ph2', 'phone'), L('ash', 'ph2', 'phone'),
  L('lam', 'h1162', 'won'), L('nim', 'h1162', 'bid'), L('lam', 'h0871', 'won'), L('ash', 'h0871', 'bid'), L('nim', 'h0871', 'bid'),
  L('lam', 'h0644', 'won'), L('ash', 'h0644', 'bid'),
  // milling
  L('p5', 'r0096', 'committee'), L('p6', 'san', 'owner'), L('p5', 'p6', 'address'), L('san', 'r0096', 'bid'),
  // unconnected bidders
  L('i1', 't0203', 'bid'), L('i2', 't0874', 'bid'), L('i2', 'w0177', 'bid'), L('i3', 't0655', 'bid'), L('i4', 't0296', 'bid'),
  L('i5', 'w0940', 'bid'), L('i5', 'w0388', 'bid'), L('i6', 'h0644', 'bid'), L('i6', 'h1162', 'bid'), L('i1', 'r0096', 'bid'),
];

export const LINK_LABEL: Record<LinkKind, string> = {
  director: 'Director', owner: 'Owner', address: 'Same address', phone: 'Same phone', account: 'Same account', won: 'Won', bid: 'Bid', committee: 'On committee',
};

/** The southern ring, tender by tender: who won, who lost and by how much. */
export const ROTATION = {
  firms: [
    { id: 'saw', short: 'Sawari' },
    { id: 'barq', short: 'Barq' },
    { id: 'mash', short: 'Mashhoof' },
    { id: 'zaq', short: 'Zaqurah' },
  ],
  rows: [
    { id: 'T-0655', when: 'Mar 2025', what: 'Maysan feeders', value: 38.2, cells: ['L', 'W', 'L', '·'], margin: 4.6 },
    { id: 'T-0874', when: 'Jul 2025', what: 'Basra 33 kV ring', value: 52.7, cells: ['W', 'L', 'L', '·'], margin: 5.3 },
    { id: 'T-0981', when: 'Oct 2025', what: 'Dhi Qar transformers', value: 29.4, cells: ['L', 'L', 'W', '·'], margin: 4.8 },
    { id: 'T-0203', when: 'Feb 2026', what: 'Basra South substation', value: 71.9, cells: ['L', 'W', '—', '·'], margin: 5.0 },
    { id: 'T-0296', when: 'May 2026', what: 'Zubair switchgear', value: 44.6, cells: ['W', 'L', 'L', '·'], margin: 4.7 },
    { id: 'T-0417', when: 'Nov 2026', what: 'Basra North GIS', value: 186.4, cells: ['L', 'L', '—', 'W'], margin: 4.9 },
  ],
};

/** Evidence behind each link in the southern ring, with the confidence of the match. */
export const EVIDENCE: { kind: LinkKind; text: string; source: string; conf: number }[] = [
  { kind: 'director', text: 'H. J. A. is a registered director of Zaqurah and of Sawari', source: 'Company registry', conf: 0.97 },
  { kind: 'address', text: 'Zaqurah, Sawari and Mashhoof file from one address in Al-Ashar', source: 'Company registry · tax file', conf: 0.94 },
  { kind: 'account', text: 'Zaqurah and Mashhoof receive payments into one account', source: 'Treasury payments', conf: 0.99 },
  { kind: 'phone', text: 'Sawari and Barq list the same contact number in bid forms', source: 'Bid documents', conf: 0.91 },
  { kind: 'owner', text: 'M. R. S. holds shares in Barq and in Mashhoof', source: 'Company registry', conf: 0.88 },
];

/** One entity, many spellings: how the same firm appears across sources. */
export const VARIANTS: { text: string; ar?: boolean; source: string; score: number }[] = [
  { text: 'شركة زقورة لهندسة الطاقة المحدودة', ar: true, source: 'Company registry', score: 1.0 },
  { text: 'Zaqurah Power Engineering Ltd', source: 'Bid form', score: 0.98 },
  { text: 'Al-Zaqoura Power Eng. Co.', source: 'Bank guarantee', score: 0.93 },
  { text: 'زقوره للهندسة والطاقة', ar: true, source: 'Tax clearance', score: 0.91 },
  { text: 'ZAQURA POWER ENGINEERING', source: 'Customs declaration', score: 0.89 },
];
