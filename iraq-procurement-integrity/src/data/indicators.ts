/** The indicator library: what the platform looks for, at which stage, and by which method. Counts are synthetic. */
export type Method = 'rule' | 'stat' | 'ml' | 'graph' | 'genai';
export type Phase = 'Planning' | 'Tender' | 'Evaluation' | 'Award' | 'Contract';
export type Indicator = { id: string; name: string; phase: Phase; method: Method; count: number; what: string };

export const PHASES: Phase[] = ['Planning', 'Tender', 'Evaluation', 'Award', 'Contract'];
export const METHOD_LABEL: Record<Method, string> = { rule: 'Rule', stat: 'Statistics', ml: 'ML model', graph: 'Graph', genai: 'Gemini' };

export const INDICATORS: Indicator[] = [
  { id: 'split', name: 'Split purchases', phase: 'Planning', method: 'stat', count: 312, what: 'Orders sized just under an approval threshold' },
  { id: 'spec', name: 'Tailored specification', phase: 'Planning', method: 'genai', count: 148, what: 'Requirements only one product or bidder can meet' },
  { id: 'window', name: 'Short submission window', phase: 'Tender', method: 'rule', count: 264, what: 'Days to bid far below the norm for the value band' },
  { id: 'single', name: 'Single bidder', phase: 'Tender', method: 'stat', count: 402, what: 'One bid in a market with many active suppliers' },
  { id: 'direct', name: 'Unjustified direct award', phase: 'Tender', method: 'genai', count: 221, what: 'Direct invitation with no recorded justification' },
  { id: 'cover', name: 'Cover-bid pattern', phase: 'Evaluation', method: 'ml', count: 96, what: 'Losing bids priced in lockstep with the winner' },
  { id: 'rotation', name: 'Bid rotation', phase: 'Evaluation', method: 'graph', count: 74, what: 'The same firms take turns to win' },
  { id: 'late', name: 'Late bid accepted', phase: 'Evaluation', method: 'rule', count: 41, what: 'A bid logged after the closing time' },
  { id: 'lowball', name: 'Abnormally low bid', phase: 'Evaluation', method: 'stat', count: 133, what: 'Winning price far below estimate, amended later' },
  { id: 'price', name: 'Price outlier', phase: 'Award', method: 'ml', count: 287, what: 'Unit prices above comparable contracts' },
  { id: 'linked', name: 'Connected bidders', phase: 'Award', method: 'graph', count: 119, what: 'Rival bidders share owners, address or account' },
  { id: 'coi', name: 'Conflict of interest', phase: 'Award', method: 'graph', count: 38, what: 'A committee member is linked to a bidder' },
  { id: 'debar', name: 'Debarment match', phase: 'Award', method: 'ml', count: 27, what: 'Supplier matches an excluded entity or a name variant' },
  { id: 'newco', name: 'New company, large award', phase: 'Award', method: 'rule', count: 164, what: 'A recently registered firm wins a major contract' },
  { id: 'amend', name: 'Amendment creep', phase: 'Contract', method: 'stat', count: 352, what: 'Contract value grows through variation orders' },
  { id: 'prepay', name: 'Payment ahead of delivery', phase: 'Contract', method: 'rule', count: 192, what: 'Payments released before milestones are certified' },
];
export const indicatorById = (id: string) => INDICATORS.find((i) => i.id === id)!;
export const TOTAL_FLAGS = INDICATORS.reduce((a, i) => a + i.count, 0); // 2,870

/** Monitoring funnel, last 30 days. */
export const FUNNEL = [
  { n: 41300, label: 'Documents read', note: 'Arabic, Kurdish, English' },
  { n: 2140, label: 'Tenders scored', note: '16 indicators' },
  { n: 212, label: 'Flagged', note: 'At least one indicator' },
  { n: 86, label: 'High risk', note: 'Score 70 or more' },
  { n: 37, label: 'Cases opened', note: 'After officer triage' },
];
