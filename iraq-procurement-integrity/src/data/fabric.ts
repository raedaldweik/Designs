/** How the platform would be built. Volumes are synthetic; the Google Cloud mapping is the proposed production path. */
export const PIPELINE: { n: string; name: string; what: string; metric: string; gcp: string }[] = [
  { n: '01', name: 'Ingest', what: 'Notices, bids, awards, contracts and payments arrive from each ministry on their own cadence', metric: '2.4M records / 30 d', gcp: 'Pub/Sub · Datastream · Cloud Storage' },
  { n: '02', name: 'Read', what: 'Scanned tender documents become structured clauses, bills of quantities and committee rosters', metric: '41.3K documents / 30 d', gcp: 'Document AI · Gemini' },
  { n: '03', name: 'Resolve', what: 'One supplier, many spellings: Arabic, Kurdish and Latin names matched to a single entity', metric: '63K suppliers · 9.1K merged', gcp: 'BigQuery · embeddings · vector search' },
  { n: '04', name: 'Link', what: 'Owners, addresses, accounts, bids and awards joined into one graph', metric: '1.9M relationships', gcp: 'Spanner Graph · BigQuery' },
  { n: '05', name: 'Score', what: 'Sixteen indicators from rules, statistics, models and graph patterns give one explained score', metric: '2,140 tenders scored / 30 d', gcp: 'BigQuery ML · Vertex AI' },
  { n: '06', name: 'Reason and act', what: 'Agents assemble the case and draft the paperwork; an officer approves every action', metric: '6 agents · 14 tools', gcp: 'Gemini · Agent Development Kit' },
];

export const LEDGER: { cap: string; here: string; live: boolean; path: string }[] = [
  { cap: 'Interface and workflows', here: 'Navigation, selection, approvals, Arabic and English text', live: true, path: 'Cloud Run behind Identity-Aware Proxy' },
  { cap: 'Map of Iraq', here: 'Night-lights imagery with real governorate boundaries and rivers, projected in the browser', live: true, path: 'BigQuery GIS · Google Maps Platform' },
  { cap: 'Network layout', here: 'Force-directed layout computed live from the sample graph', live: true, path: 'Spanner Graph queries' },
  { cap: 'Tender, award and payment feeds', here: 'Sample records written for the demonstration', live: false, path: 'Pub/Sub · Datastream into BigQuery' },
  { cap: 'Document reading', here: 'One scripted page and three scripted clauses', live: false, path: 'Document AI · Gemini' },
  { cap: 'Entity resolution', here: 'Name variants are authored, not matched', live: false, path: 'BigQuery vector search' },
  { cap: 'Risk scores and drivers', here: 'Authored figures, not model output', live: false, path: 'BigQuery ML · Vertex AI' },
  { cap: 'Assistant and agents', here: 'Scripted answers and a scripted run', live: false, path: 'Gemini · Agent Development Kit on Vertex AI' },
];

export const SOURCES: { name: string; kind: string; cadence: string; owner: string; n: string }[] = [
  { name: 'Tender notices and bid records', kind: 'Procurement', cadence: 'Streaming', owner: 'Each ministry', n: '18.4K tenders' },
  { name: 'Contract registers and amendments', kind: 'Procurement', cadence: 'Daily', owner: 'Each ministry', n: '31.2K contracts' },
  { name: 'Tender documents and evaluation reports', kind: 'Documents', cadence: 'On publication', owner: 'Each ministry', n: '41.3K / 30 d' },
  { name: 'Tender committee rosters', kind: 'Documents', cadence: 'On formation', owner: 'Each ministry', n: '2.9K committees' },
  { name: 'Company registry', kind: 'Entities', cadence: 'Daily', owner: 'Companies registrar', n: '63K suppliers' },
  { name: 'Debarred and suspended suppliers', kind: 'Entities', cadence: 'On change', owner: 'Planning', n: '412 entities' },
  { name: 'Tax clearance', kind: 'Entities', cadence: 'Daily', owner: 'Tax authority', n: '58K files' },
  { name: 'Treasury payments', kind: 'Finance', cadence: 'Daily', owner: 'Finance', n: '1.1M payments' },
  { name: 'Investment budget allocations', kind: 'Finance', cadence: 'Monthly', owner: 'Planning', n: '6.8K projects' },
  { name: 'Customs declarations', kind: 'Finance', cadence: 'Daily', owner: 'Customs', n: '340K lines' },
  { name: 'Satellite imagery of project sites', kind: 'Field', cadence: 'Weekly', owner: 'Earth Engine', n: '1.2K sites' },
  { name: 'Reference prices and indices', kind: 'Market', cadence: 'Weekly', owner: 'Public sources', n: '9.4K items' },
];

export const MODELS: { name: string; job: string; method: string; gcp: string; metric: string; value: string }[] = [
  { name: 'Price benchmark', job: 'Expected unit price for a scope, place and year', method: 'Boosted trees', gcp: 'BigQuery ML', metric: 'Median error', value: '6.8%' },
  { name: 'Bid pattern', job: 'Separates independent bids from coordinated ones', method: 'Classifier', gcp: 'Vertex AI', metric: 'Precision at 100', value: '0.84' },
  { name: 'Entity match', job: 'Same supplier across scripts and spellings', method: 'Embeddings', gcp: 'BigQuery vector search', metric: 'F1', value: '0.93' },
  { name: 'Clause reader', job: 'Finds restrictive clauses in tender documents', method: 'Gemini', gcp: 'Vertex AI', metric: 'Reviewer agreement', value: '91%' },
  { name: 'Ring finder', job: 'Groups of firms that bid together and win in turn', method: 'Community detection', gcp: 'Spanner Graph', metric: 'Rings confirmed', value: '7 of 9' },
  { name: 'Site progress', job: 'Built progress from imagery against payments', method: 'Change detection', gcp: 'Earth Engine', metric: 'Sites covered', value: '1.2K' },
];

export const GUARDRAILS: { title: string; text: string }[] = [
  { title: 'Leads, not findings', text: 'An indicator opens a review. Only an officer can reach a conclusion.' },
  { title: 'A person approves every action', text: 'Agents read, compare and draft. Letters, holds and referrals wait for a named officer.' },
  { title: 'Every figure has a source', text: 'Scores list their drivers; answers cite the tender, clause or record they came from.' },
  { title: 'Access is recorded', text: 'Each view, query and decision is written to an audit trail.' },
];
