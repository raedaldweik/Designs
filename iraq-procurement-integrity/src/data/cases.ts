import { HERO, HERO_ID } from './tenders';

/** Synthetic. The agent run, approvals and case register are scripted for the demonstration. */
export const STAGES = ['Detect', 'Triage', 'Review', 'Refer', 'Resolve'] as const;
export const ACTIVE_STAGE = 2;

export const STAGE_COUNTS = [
  { stage: 'Awaiting triage', n: 13 },
  { stage: 'In triage', n: 41 },
  { stage: 'Under review', n: 58 },
  { stage: 'Referred', n: 31 },
];
export const OPEN_CASES = STAGE_COUNTS.reduce((a, s) => a + s.n, 0); // 143
export const RESOLVED_YTD = 96;

export type AgentKind = 'agent' | 'genai' | 'ml' | 'graph' | 'doc';
export const AGENTS: { id: string; name: string; role: string; state: string; tone: 'run' | 'idle' | 'wait' | 'watch'; tools: string[]; icon: string }[] = [
  { id: 'coord', name: 'Case Coordinator', role: 'Plans the review and delegates to specialists', state: 'Orchestrating', tone: 'run', tools: ['playbook.load', 'delegate'], icon: 'workflow' },
  { id: 'sentinel', name: 'Sentinel', role: 'Watches tender, award and payment events', state: 'Watching 212 tenders', tone: 'watch', tools: ['tenders.stream', 'score_tender'], icon: 'radar' },
  { id: 'reader', name: 'Document Analyst', role: 'Reads tender documents in Arabic, Kurdish and English', state: 'Idle', tone: 'idle', tools: ['docai.parse', 'extract_clauses'], icon: 'scan' },
  { id: 'price', name: 'Price Benchmarker', role: 'Compares unit prices with comparable contracts', state: 'Idle', tone: 'idle', tools: ['bq.comparables', 'price_model'], icon: 'scale' },
  { id: 'graph', name: 'Network Analyst', role: 'Resolves entities and traces links between bidders', state: 'Idle', tone: 'idle', tools: ['entity.resolve', 'graph.paths'], icon: 'network' },
  { id: 'writer', name: 'Case Writer', role: 'Drafts memos and letters, Arabic first', state: 'Awaiting approval', tone: 'wait', tools: ['draft_memo', 'translate'], icon: 'pen' },
];

export type Step = {
  t: string;
  agent: string;
  kind: AgentKind;
  title: string;
  body: string;
  tools: string[];
  facts?: { k: string; v: string }[];
  needs?: boolean;
};
export const STEPS: Step[] = [
  { t: 'T+00:00', agent: 'Sentinel', kind: 'agent', title: 'Award recommendation detected', body: `${HERO_ID}, IQD 186.4 bn. Already at 71 on tender-stage indicators; rescored with the award data.`, tools: ['tenders.stream', 'score_tender'] },
  { t: 'T+00:02', agent: 'Case Coordinator', kind: 'agent', title: `Case ${HERO.caseId} opened`, body: 'Loaded the pre-signature playbook. Four tasks delegated; the objection period sets the deadline.', tools: ['playbook.load', 'delegate'] },
  { t: 'T+00:06', agent: 'Document Analyst', kind: 'genai', title: '214 pages read, three clauses raised', body: 'Clauses 4.2.3 and 4.2.4 admit a single model and a single laboratory. Clause 4.2.5 gives nine days to bid.', tools: ['docai.parse', 'extract_clauses'], facts: [{ k: 'Pages', v: '214' }, { k: 'Language', v: 'Arabic' }, { k: 'Clause match', v: '96%' }] },
  { t: 'T+00:09', agent: 'Price Benchmarker', kind: 'ml', title: 'Price 31% above benchmark', body: 'Twelve comparable substations since 2023. The two losing bids track the winner line by line.', tools: ['bq.comparables', 'price_model'], facts: [{ k: 'Comparables', v: '12' }, { k: 'Line items', v: '212' }, { k: 'Correlation', v: '0.998' }] },
  { t: 'T+00:14', agent: 'Network Analyst', kind: 'graph', title: 'Bidders are connected', body: 'The winner and the second bidder share a director and an address. Four firms have rotated six awards since March 2025.', tools: ['entity.resolve', 'graph.paths'], facts: [{ k: 'Firms', v: '4' }, { k: 'Awards', v: '6' }, { k: 'Value', v: 'IQD 423 bn' }] },
  { t: 'T+00:19', agent: 'Case Coordinator', kind: 'agent', title: 'Score raised to 94', body: 'Six indicators from four independent methods agree. Three actions prepared for an officer.', tools: ['score_tender'] },
  { t: 'T+00:21', agent: 'Case Writer', kind: 'genai', title: 'Memo drafted, Arabic first', body: 'Two pages for the contracts department with 14 exhibits attached. Nothing has been sent.', tools: ['draft_memo', 'translate'], needs: true },
];

export type Approval = {
  id: string;
  title: string;
  by: string;
  summary: string;
  options?: { k: string; name: string; detail: string; fit: number; rec?: boolean }[];
  effect: string;
  cta: string;
  ar?: string;
};
export const APPROVALS: Approval[] = [
  {
    id: 'pause',
    title: 'Hold the signature',
    by: 'Case Coordinator',
    summary: 'The contract is due for signature on 13 Dec. A hold keeps every option open while the review runs.',
    options: [
      { k: 'A', name: 'Hold for 10 working days', detail: 'Review completes before any commitment · no cost to the ministry', fit: 91, rec: true },
      { k: 'B', name: 'Cancel and re-tender', detail: 'Removes the tailored clauses · adds about 60 days', fit: 63 },
      { k: 'C', name: 'Proceed with monitoring', detail: 'Signature goes ahead · payment milestones watched', fit: 34 },
    ],
    effect: 'Notifies the contracts department and records the hold in the tender file',
    cta: 'Approve hold',
  },
  {
    id: 'clarify',
    title: 'Ask the tender committee to explain',
    by: 'Case Writer',
    summary: 'Three questions: why one model is required, why nine days were given, and how 214 pages were evaluated in one day.',
    ar: 'يُرجى بيان مبررات حصر المواصفة الفنية بطراز واحد، وتحديد مدة تقديم العطاءات بتسعة أيام.',
    effect: 'Sends the letter through the ministry correspondence system',
    cta: 'Approve letter',
  },
  {
    id: 'refer',
    title: 'Refer the network findings',
    by: 'Network Analyst',
    summary: 'A package of 14 exhibits on four connected firms and six awards, for the oversight body to assess.',
    effect: 'Creates a sealed referral with a full evidence trail',
    cta: 'Approve referral',
  },
];

export const REGISTER: { id: string; title: string; ministry: string; stage: string; owner: string; age: number; value: number; score: number; due: string }[] = [
  { id: 'IQ-2026-0417', title: '132 kV GIS substations, Basra North', ministry: 'Electricity', stage: 'Under review', owner: 'R. A.', age: 3, value: 186.4, score: 94, due: '3 days' },
  { id: 'IQ-2026-0409', title: 'MRI and CT systems, teaching hospitals', ministry: 'Health', stage: 'In triage', owner: 'S. M.', age: 5, value: 64.2, score: 88, due: '6 days' },
  { id: 'IQ-2026-0377', title: 'Mosul to Duhok highway, Section 3', ministry: 'Construction & Housing', stage: 'Under review', owner: 'H. K.', age: 19, value: 97.5, score: 86, due: 'Open' },
  { id: 'IQ-2026-0362', title: 'Umm Qasr maintenance dredging', ministry: 'Transport', stage: 'Referred', owner: 'R. A.', age: 27, value: 41.0, score: 81, due: 'With oversight body' },
  { id: 'IQ-2026-0358', title: 'School furniture, 14 directorates', ministry: 'Education', stage: 'Under review', owner: 'Z. F.', age: 31, value: 12.8, score: 79, due: 'Open' },
  { id: 'IQ-2026-0341', title: 'Pumping stations, Dhi Qar', ministry: 'Water Resources', stage: 'In triage', owner: 'S. M.', age: 8, value: 28.3, score: 77, due: '11 days' },
  { id: 'IQ-2026-0339', title: 'Flour milling and transport', ministry: 'Trade', stage: 'In triage', owner: 'H. K.', age: 12, value: 33.6, score: 74, due: '9 days' },
];
