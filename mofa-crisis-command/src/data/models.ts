/**
 * Model registry. Every model here is buildable with open training data and standard tooling;
 * the metrics are SYNTHETIC but deliberately set at realistic (not flattering) levels.
 */
import { walk } from '../lib/rng';

export type ModelKind = 'ml' | 'genai' | 'agent' | 'sql';

export interface ModelCard {
  id: string;
  name: string;
  kind: ModelKind;
  task: string;
  approach: string;
  training: string;
  metricLabel: string;
  metricValue: string;
  note: string;
  status: 'Healthy' | 'Watch';
  retrained: string;
  gcp: string;
  /** recent trend of the headline metric, for the sparkline */
  trend: number[];
}

export const MODELS: ModelCard[] = [
  {
    id: 'classifier', name: 'Signal classifier', kind: 'ml',
    task: 'Is this signal crisis-relevant, and which of 10 crisis types is it?',
    approach: 'Multilingual text embeddings + gradient-boosted classifier',
    training: '310K labelled reports — ReliefWeb disaster tags, HumAID, CrisisNLP',
    metricLabel: 'Macro F1', metricValue: '0.91', note: 'Arabic 0.89 · Turkish 0.88 · English 0.93',
    status: 'Healthy', retrained: '6 days ago', gcp: 'Vertex AI embeddings + BigQuery ML',
    trend: walk(11, 16, 0.895, 0.001, 0.006),
  },
  {
    id: 'fusion', name: 'Incident fusion', kind: 'ml',
    task: 'Which signals describe the same real-world event?',
    approach: 'Embedding similarity + space-time clustering (ST-DBSCAN)',
    training: '18K analyst-merged incident pairs from 2023–2026',
    metricLabel: 'Pairwise F1', metricValue: '0.88', note: '92 signals collapse into 1 incident on average',
    status: 'Healthy', retrained: '13 days ago', gcp: 'BigQuery vector search',
    trend: walk(12, 16, 0.87, 0.0008, 0.007),
  },
  {
    id: 'impact', name: 'Impact estimator', kind: 'ml',
    task: 'How many people are affected and displaced by a sudden-onset disaster?',
    approach: 'Gradient-boosted trees on hazard intensity × exposed population × vulnerability',
    training: '9,400 historical events — EM-DAT, GDACS, WorldPop, INFORM',
    metricLabel: 'Median abs. % error', metricValue: '34%', note: 'Always reported with an 80% interval — early estimates are uncertain',
    status: 'Watch', retrained: '41 days ago', gcp: 'BigQuery ML (boosted trees) + Earth Engine',
    trend: walk(13, 16, 0.36, -0.001, 0.012),
  },
  {
    id: 'escalation', name: 'Escalation-risk model', kind: 'ml',
    task: 'Probability that a conflict steps up in severity within 30 days',
    approach: 'Temporal gradient boosting on event counts, news tone, prices and displacement',
    training: 'Country-months 2015–2026 — ACLED, GDELT, WFP prices, IOM DTM',
    metricLabel: 'AUC', metricValue: '0.87', note: 'Brier score 0.09 · benchmarked against public early-warning forecasts',
    status: 'Healthy', retrained: '9 days ago', gcp: 'Vertex AI (custom training)',
    trend: walk(14, 16, 0.86, 0.0006, 0.006),
  },
  {
    id: 'displacement', name: 'Displacement forecaster', kind: 'ml',
    task: 'Displaced population over the next 10 days, with an uncertainty band',
    approach: 'Time-series foundation model with event covariates',
    training: 'IOM DTM and UNHCR series for 61 displacement situations',
    metricLabel: 'MAPE', metricValue: '11.8%', note: '10-day horizon · widens sharply for brand-new events',
    status: 'Healthy', retrained: '3 days ago', gcp: 'BigQuery AI.FORECAST (TimesFM)',
    trend: walk(15, 16, 0.125, -0.0005, 0.005),
  },
  {
    id: 'priority', name: 'Priority score', kind: 'sql',
    task: 'Rank crises for the duty officer on a 0–100 scale',
    approach: 'Transparent weighted sum of five factors — tunable by the operations room, no black box',
    training: 'Weights calibrated on 240 historical triage decisions',
    metricLabel: 'Agreement with analysts', metricValue: '86%', note: 'Top-5 overlap with duty-officer ranking',
    status: 'Healthy', retrained: 'Weights reviewed quarterly', gcp: 'BigQuery SQL view',
    trend: walk(16, 16, 0.85, 0.0005, 0.008),
  },
  {
    id: 'gemini', name: 'Situation writer', kind: 'genai',
    task: 'Draft SITREPs, advisories and answers in Arabic and English, with citations',
    approach: 'Large language model grounded on the incident record and retrieved reports',
    training: 'No fine-tuning — retrieval over ReliefWeb reports, mission cables and SOPs',
    metricLabel: 'Grounded statements', metricValue: '97%', note: 'Auto-evaluated nightly on 400 held-out incidents; ungrounded sentences are flagged',
    status: 'Healthy', retrained: 'Prompt v14 · 5 days ago', gcp: 'Gemini on Vertex AI + Vertex AI Search',
    trend: walk(17, 16, 0.965, 0.0003, 0.004),
  },
  {
    id: 'agents', name: 'Response agent team', kind: 'agent',
    task: 'Plan and execute the response playbook; every external action waits for a human',
    approach: 'Coordinator agent delegating to six specialists with scoped tools',
    training: 'Evaluated on 60 replayed historical incidents and tabletop exercises',
    metricLabel: 'Plans accepted unedited', metricValue: '78%', note: '100% of outbound actions require human approval',
    status: 'Healthy', retrained: 'Release 0.9 · 2 days ago', gcp: 'Agent Development Kit on Vertex AI Agent Engine',
    trend: walk(18, 16, 0.74, 0.003, 0.012),
  },
];

export const KIND_LABEL: Record<ModelKind, string> = { ml: 'Predictive ML', genai: 'Generative AI', agent: 'Agentic AI', sql: 'Analytics' };
