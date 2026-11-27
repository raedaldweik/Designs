/**
 * SYNTHETIC — scripted agent run for the hero incident (TUR-EQ).
 * In production this is the event log of an orchestrated agent team: each step is a model call or a
 * tool call, and every outbound action is a pending approval until a human signs it off.
 */
export type AgentId = 'coordinator' | 'sentinel' | 'exposure' | 'consular' | 'logistics' | 'relief' | 'briefing' | 'human';
export type StepKind = 'ml' | 'genai' | 'agent' | 'sql' | 'human';

export interface AgentDef {
  id: AgentId;
  name: string;
  role: string;
  color: string;
  tools: string[];
}

export const AGENTS: AgentDef[] = [
  { id: 'coordinator', name: 'Crisis Coordinator', role: 'Plans the response and delegates to specialists', color: '#e3cfa0', tools: ['playbook.load', 'delegate'] },
  { id: 'sentinel', name: 'Sentinel', role: 'Detects and verifies events across feeds', color: '#e24d8b', tools: ['emsc.stream', 'usgs.event', 'gdacs.alert', 'news.search'] },
  { id: 'exposure', name: 'Exposure Analyst', role: 'Sizes impact; locates citizens and missions', color: '#338ced', tools: ['run_sql', 'registry.lookup', 'predict_impact'] },
  { id: 'consular', name: 'Consular Liaison', role: 'Citizen outreach, check-ins and case triage', color: '#00a888', tools: ['draft_message', 'sms.send', 'hotline.triage'] },
  { id: 'logistics', name: 'Logistics Planner', role: 'Evacuation routes, airports and aircraft', color: '#d9a13a', tools: ['airport.status', 'flights.search', 'routes.drive_time'] },
  { id: 'relief', name: 'Relief Planner', role: 'Matches needs to funding and deployable assets', color: '#e76624', tools: ['needs.search', 'ledger.query'] },
  { id: 'briefing', name: 'Briefing Officer', role: 'Writes SITREPs in Arabic and English', color: '#b9c2cf', tools: ['generate_brief', 'translate'] },
];

export const HUMAN: AgentDef = { id: 'human', name: 'Duty officer', role: 'Human decision', color: '#f6f2f5', tools: [] };
export const agentById = (id: AgentId) => (id === 'human' ? HUMAN : AGENTS.find((a) => a.id === id)!);

export interface TraceStep {
  /** minutes after the first signal */
  t: number;
  agent: AgentId;
  kind: StepKind;
  title: string;
  detail: string;
  tools?: string[];
  out?: [string, string][];
  /** links this step to an item in the approval queue */
  approval?: string;
  sql?: string;
}

export const EXPOSURE_SQL = `-- People exposed, by shaking intensity
SELECT s.mmi_band,
       SUM(p.population) AS people
FROM   ref.worldpop_grid      AS p
JOIN   ops.shaking_footprint  AS s
  ON   ST_INTERSECTS(p.cell_geog, s.band_geog)
WHERE  s.crisis_id = 'TUR-EQ'
GROUP  BY s.mmi_band
ORDER  BY s.mmi_band DESC;`;

export const CITIZEN_SQL = `-- Registered citizens within 100 km of the epicentre
SELECT c.city,
       COUNT(*) AS citizens
FROM   consular.registrations AS c
JOIN   ops.crises             AS k
  ON   k.crisis_id = 'TUR-EQ'
WHERE  c.status = 'ABROAD'
  AND  ST_DWITHIN(c.last_known_geog, k.epicentre_geog, 100000)
GROUP  BY c.city
ORDER  BY citizens DESC;`;

export const TRACE: TraceStep[] = [
  {
    t: 0, agent: 'sentinel', kind: 'ml', title: 'First signal: preliminary M6.8 off Seferihisar',
    detail: 'The seismic stream reports a preliminary M6.8 at 14 km depth. Classified as an earthquake with relevance 0.99.',
    tools: ['emsc.stream', 'classify_signal'], out: [['Magnitude', '6.8 prelim.'], ['Depth', '14 km'], ['Relevance', '0.99']],
  },
  {
    t: 1.3, agent: 'sentinel', kind: 'ml', title: 'Corroborated by three independent sources',
    detail: 'The national seismic agency confirms M6.9. News volume: 37 articles in six minutes, in Turkish, English and Arabic. Incident TUR-EQ opened.',
    tools: ['news.search', 'fuse_incident'], out: [['Sources', '3'], ['Confidence', '0.97']],
  },
  {
    t: 2.4, agent: 'coordinator', kind: 'agent', title: 'Earthquake playbook started',
    detail: 'Plan: size the impact → locate citizens and missions → alert the duty officer → prepare outreach, evacuation and relief options for approval.',
    tools: ['playbook.load · SOP-NAT-02'],
  },
  {
    t: 3.1, agent: 'exposure', kind: 'sql', title: 'Impact sized: 3.24 million people exposed',
    detail: 'Intersected the modelled shaking footprint with gridded population. 310,000 people are in the severe-shaking zone.',
    tools: ['run_sql'], out: [['MMI VI+', '3.24M'], ['MMI VIII+', '310K'], ['Hospitals in zone', '46']], sql: EXPOSURE_SQL,
  },
  {
    t: 3.6, agent: 'exposure', kind: 'sql', title: '412 registered citizens within 100 km',
    detail: 'İzmir 268 · Çeşme 97 · Kuşadası 47. Nearest mission is the Consulate General in Istanbul, 330 km away. No mission premises in the affected area.',
    tools: ['registry.lookup', 'run_sql'], out: [['Citizens', '412'], ['Cities', '3'], ['Missions at risk', '0']], sql: CITIZEN_SQL,
  },
  {
    t: 4.2, agent: 'exposure', kind: 'ml', title: 'Severity Critical · est. 86,000 displaced',
    detail: 'Impact estimator range 60,000–118,000 (80% interval). Priority score 94 — the highest on the board.',
    tools: ['predict_impact'], out: [['Displaced', '86K'], ['80% interval', '60–118K'], ['Priority', '94']],
  },
  {
    t: 5.0, agent: 'briefing', kind: 'genai', title: 'Flash SITREP #1 issued in Arabic and English',
    detail: 'Sent to the Operations Room and the duty officer, with five cited sources.',
    tools: ['generate_brief', 'translate'],
  },
  {
    t: 8.5, agent: 'human', kind: 'human', title: 'Duty officer acknowledged the alert',
    detail: 'Crisis cell activated. Consular outreach authorised to proceed to draft.',
  },
  {
    t: 9.4, agent: 'consular', kind: 'genai', title: 'Safety check-in drafted for 412 citizens',
    detail: 'Bilingual SMS and app notification with a one-tap “I am safe / I need help” reply.',
    tools: ['draft_message'],
  },
  {
    t: 12.8, agent: 'human', kind: 'human', title: 'Check-in approved and sent',
    detail: 'Approved by the duty officer. Delivered to 398 of 412 handsets.',
    tools: ['sms.send'], out: [['Delivered', '398'], ['Failed', '14']],
  },
  {
    t: 20, agent: 'sentinel', kind: 'ml', title: 'Official impact models agree',
    detail: 'GDACS issues a Red alert and USGS PAGER is orange — both in line with the internal estimate. Confidence raised to 0.99.',
    tools: ['gdacs.alert', 'usgs.event'],
  },
  {
    t: 41, agent: 'logistics', kind: 'agent', title: 'Airports and roads assessed',
    detail: 'İzmir (ADB): relief and state flights only. Bodrum (BJV): fully open, 240 km by road. The İzmir–Çeşme motorway is open.',
    tools: ['airport.status', 'routes.drive_time'], out: [['ADB', 'Restricted'], ['BJV', 'Open'], ['Road', 'Open']],
  },
  {
    t: 58, agent: 'logistics', kind: 'agent', title: 'Three evacuation options prepared',
    detail: 'Estimated demand: 180–240 citizens wish to return. Recommended: charter from İzmir, with Bodrum as the fallback.',
    tools: ['flights.search', 'estimate_demand'], approval: 'evac',
  },
  {
    t: 74, agent: 'relief', kind: 'agent', title: 'Needs: shelter, trauma care, search and rescue',
    detail: 'Read 14 reports from national authorities and partners. Proposed a US$12.0M package matched to stated needs and deployable assets.',
    tools: ['needs.search', 'ledger.query'], approval: 'aid',
  },
  {
    t: 96, agent: 'consular', kind: 'agent', title: '18 assistance requests triaged',
    detail: '5 medical · 9 accommodation · 4 lost documents. Routed to the Istanbul consular duty team with case notes.',
    tools: ['hotline.triage'], out: [['Medical', '5'], ['Accommodation', '9'], ['Documents', '4']],
  },
  {
    t: 131, agent: 'consular', kind: 'genai', title: 'Travel advisory drafted',
    detail: 'Level 3 — reconsider travel — for İzmir, Aydın and Manisa provinces. The rest of Türkiye is unchanged.',
    tools: ['draft_advisory', 'translate'], approval: 'advisory',
  },
  {
    t: 160, agent: 'briefing', kind: 'genai', title: 'SITREP #3 ready for the Minister’s office',
    detail: 'Two pages, Arabic first: citizen status, the decisions awaiting approval and a 72-hour outlook.',
    tools: ['generate_brief'], approval: 'sitrep',
  },
];

export interface EvacOption {
  id: string;
  name: string;
  detail: string;
  eta: string;
  cost: string;
  risk: string;
  score: number;
  recommended?: boolean;
}

export const EVAC_OPTIONS: EvacOption[] = [
  { id: 'A', name: 'Charter from İzmir (ADB)', detail: 'Wide-body charter · 297 seats · coach pick-ups in Çeşme and Kuşadası', eta: 'Doha in 16 h', cost: '$190K', risk: 'Runway inspection result due 22:00', score: 86, recommended: true },
  { id: 'B', name: 'Road to Bodrum (BJV) + charter', detail: '240 km by coach (3 h 15) · same aircraft', eta: 'Doha in 21 h', cost: '$230K', risk: 'Longer night road move', score: 74 },
  { id: 'C', name: 'Commercial rebooking via Istanbul', detail: 'Seats blocked on scheduled services · citizens travel independently', eta: '30–48 h', cost: '$95K', risk: 'Depends on domestic connections', score: 58 },
];

export const AID_PACKAGE = [
  { item: 'Urban search & rescue team', detail: '120 personnel, 4 canine units · Amiri Air Force C-17', usd: 1.8 },
  { item: 'Level-2 field hospital', detail: '50 beds with surgical capacity · Qatar Red Crescent', usd: 3.4 },
  { item: 'Shelter & winterisation kits', detail: '4,000 families, 40 t · Qatar Fund for Development', usd: 2.3 },
  { item: 'Cash assistance', detail: 'Through the national Red Crescent society', usd: 4.0 },
  { item: 'Logistics reserve', detail: 'Fuel, handling and ground transport', usd: 0.5 },
];

export const ADVISORY = {
  en: 'The Ministry of Foreign Affairs advises citizens to reconsider travel to İzmir, Aydın and Manisa provinces in Türkiye following today’s earthquake. Citizens in the area should follow the instructions of local authorities, stay away from damaged buildings and confirm their safety through the consular app or the hotline. Advice for the rest of Türkiye is unchanged.',
  ar: 'تنصح وزارة الخارجية المواطنين بإعادة النظر في السفر إلى ولايات إزمير وأيدن ومانيسا في الجمهورية التركية إثر الزلزال الذي وقع اليوم. وعلى المواطنين الموجودين في المنطقة اتباع تعليمات السلطات المحلية والابتعاد عن المباني المتضررة وتأكيد سلامتهم عبر التطبيق القنصلي أو الخط الساخن. ولا تغيير على إرشادات السفر لبقية مناطق تركيا.',
};

export const SMS = {
  en: 'MOFA: An earthquake has struck near İzmir. Are you safe? Reply 1 = I am safe, 2 = I need help. Hotline: +974 0000 0000',
  ar: 'وزارة الخارجية: وقع زلزال قرب إزمير. هل أنت بخير؟ أرسل 1 = أنا بخير، 2 = أحتاج مساعدة. الخط الساخن: \u2066+974 0000 0000\u2069',
};

export const SITREP = {
  en: [
    'Situation: M6.9 earthquake; about 3.2 million people in the strong-shaking zone; early estimate of 86,000 displaced.',
    'Citizens: 412 in the area — 231 safe, 18 requesting help, 126 not yet reached.',
    'Decisions needed: travel advisory, evacuation plan (Option A) and a US$12.0M relief package.',
  ],
  ar: [
    'الوضع: زلزال بقوة 6.9 درجات، ونحو 3.2 مليون شخص في نطاق الهزة القوية، وتقدير أولي بنزوح 86 ألف شخص.',
    'المواطنون: 412 مواطناً في المنطقة؛ 231 بخير، 18 يطلبون المساعدة، 126 لم يتم الوصول إليهم بعد.',
    'القرارات المطلوبة: إرشادات السفر، وخطة الإجلاء (الخيار أ)، وحزمة إغاثة بقيمة 12 مليون دولار.',
  ],
};

export interface Approval {
  id: 'advisory' | 'evac' | 'aid' | 'sitrep';
  title: string;
  agent: AgentId;
  summary: string;
  effect: string;
  /** trace entry appended once a human approves */
  after: { agent: AgentId; title: string; detail: string; tools?: string[] };
}

export const APPROVALS: Approval[] = [
  {
    id: 'evac', title: 'Evacuation plan — Option A', agent: 'logistics',
    summary: 'Charter from İzmir with Bodrum as fallback, for an estimated 180–240 returning citizens.',
    effect: 'Books the aircraft and notifies 412 citizens of pick-up points',
    after: { agent: 'logistics', title: 'Charter requested · departure 06:30 local', detail: 'Aircraft and crew confirmed. Pick-up points sent to citizens in Çeşme, Kuşadası and İzmir. Manifest opened.', tools: ['flights.book', 'sms.send'] },
  },
  {
    id: 'advisory', title: 'Travel advisory — Level 3, three provinces', agent: 'consular',
    summary: 'Reconsider travel to İzmir, Aydın and Manisa. Arabic and English text attached.',
    effect: 'Publishes to the ministry website, the consular app and 2,870 citizens in Türkiye',
    after: { agent: 'consular', title: 'Advisory published', detail: 'Live on the ministry website and consular app; pushed to 2,870 registered citizens in Türkiye.', tools: ['advisory.publish'] },
  },
  {
    id: 'aid', title: 'Relief package — US$12.0M', agent: 'relief',
    summary: 'Search and rescue team, field hospital, shelter kits and cash assistance.',
    effect: 'Commits funds and tasks the first relief rotation',
    after: { agent: 'relief', title: 'Relief package committed', detail: 'US$12.0M recorded in the aid ledger. First C-17 rotation tasked: search and rescue team wheels-up in 3 h 40.', tools: ['ledger.commit', 'flightops.task'] },
  },
  {
    id: 'sitrep', title: 'SITREP #3 to the Minister’s office', agent: 'briefing',
    summary: 'Two-page brief, Arabic first, with the three decisions above and a 72-hour outlook.',
    effect: 'Sends to the Minister’s office distribution list',
    after: { agent: 'briefing', title: 'SITREP #3 delivered', detail: 'Sent to the Minister’s office distribution list. Next scheduled update in 3 hours or on material change.', tools: ['brief.send'] },
  },
];

/** Assets and milestones for the next 24 hours (hours from now). */
export const GANTT = [
  { key: 'Search & rescue team', from: 3.7, to: 8.2, lane: 'relief', note: 'C-17 · Doha → İzmir' },
  { key: 'Field hospital', from: 9, to: 19, lane: 'relief', note: 'Two rotations' },
  { key: 'Shelter kits (40 t)', from: 12, to: 17.5, lane: 'relief', note: 'C-17 · Doha → İzmir' },
  { key: 'Coach pick-ups', from: 10.5, to: 13.5, lane: 'evac', note: 'Çeşme · Kuşadası → ADB' },
  { key: 'Charter flight', from: 14, to: 18.3, lane: 'evac', note: 'ADB → DOH' },
  { key: 'Arrival & reception', from: 18.3, to: 20, lane: 'evac', note: 'Hamad International' },
];

export const READINESS = {
  pct: 0.92,
  items: [
    { k: 'Wide-body charter', v: 'On standby · 2 h call' },
    { k: 'C-17 relief aircraft', v: '2 of 3 available' },
    { k: 'Crews within duty limits', v: '4 crews' },
    { k: 'Landing slots', v: 'ADB pending · BJV confirmed' },
  ],
};
