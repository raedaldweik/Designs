/**
 * Ooredoo Data Shield — API contract.
 *
 * Single source of truth for the JSON shapes exchanged between the FastAPI
 * backend (`backend/app`) and the Next.js frontend. Keys are snake_case.
 * Every error response is `{ detail: { code, message, extra? } }`.
 */

/* ───────────────────────────── vocabulary ───────────────────────────── */

export type InfoType =
  | 'PERSON_NAME'
  | 'PHONE_NUMBER'
  | 'EMAIL_ADDRESS'
  | 'CREDIT_CARD_NUMBER'
  | 'DATE_OF_BIRTH'
  | 'IP_ADDRESS'
  | 'CUSTOM_QATAR_ID'
  | 'CUSTOM_SUBSCRIBER_ID'
  | 'CUSTOM_IMEI'
  | 'CUSTOM_IMSI'
  | 'CUSTOM_PAYMENT_REFERENCE'
  | 'LOCATION'
  | 'NON_SENSITIVE'
  | 'UNKNOWN_REVIEW'
  /** residual (non-sensitive) text of a mixed free-text column */
  | 'FREE_TEXT';

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';
export type Action = 'REDACT' | 'HASH' | 'ENCRYPT' | 'RETAIN';

export type RunState =
  | 'DRAFT'
  | 'SOURCE_READY'
  | 'SCANNING'
  | 'SCANNED'
  | 'POLICY_PROPOSED'
  | 'AWAITING_APPROVAL'
  | 'APPROVED'
  | 'TRANSFORMING'
  | 'VALIDATING'
  | 'VALIDATION_FAILED'
  | 'READY_TO_PUBLISH'
  | 'PUBLISHING'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'FAILED'
  | 'CANCELLED';

export type StageKey = 'source' | 'scan' | 'recommend' | 'review' | 'transform' | 'publish';
export type ObjectiveId =
  | 'churn_analytics'
  | 'network_optimization'
  | 'revenue_analytics'
  | 'support_analytics'
  | 'custom';
export type DestinationType = 'sqlite' | 'file' | 'bigquery';

/** How sure a detector is. Never a fabricated percentage. */
export type Certainty = 'deterministic' | 'validated' | 'contextual' | 'heuristic';

export interface ApiErrorBody {
  detail: { code: string; message: string; extra?: Record<string, unknown> };
}

/* ───────────────────────────── health / config ───────────────────────────── */

export interface AiStatus {
  mode: 'rules' | 'gemini';
  /** true only when a model call has actually succeeded in this process */
  active: boolean;
  /** "Privacy Assistant — local rules mode" | "Gemini Privacy Assistant" */
  label: string;
  model: string | null;
  detail: string;
}

export interface IntegrationStatus {
  status: 'active' | 'not_configured' | 'simulated' | 'error';
  label: string;
  detail: string;
}

export interface Limits {
  max_upload_mb: number;
  max_rows: number;
  max_columns: number;
  allowed_extensions: string[];
}

export interface Health {
  status: 'ok';
  version: string;
  environment: { label: string; simulated_on_prem: boolean; synthetic_only: boolean };
  ai: AiStatus;
  limits: Limits;
  reviewer: { name: string; role: string };
  integrations: {
    sqlite: IntegrationStatus;
    bigquery: IntegrationStatus;
    gemini: IntegrationStatus;
    gemma: IntegrationStatus;
    on_prem: IntegrationStatus;
  };
}

/* ───────────────────────────── sources ───────────────────────────── */

export interface TableSummary {
  name: string;
  display_name: string;
  row_count: number;
  column_count: number;
  description: string;
}

export interface Relationship {
  from_table: string;
  from_column: string;
  to_table: string;
  to_column: string;
}

export interface SourceSummary {
  /** `seeded` for the demo database, `upl_xxxxxxxx` for uploads */
  id: string;
  kind: 'sqlite_seeded' | 'upload';
  name: string;
  description: string;
  status: 'connected' | 'missing' | 'error';
  /** e.g. "SQLite (Demo)", "XLSX upload", "CSV upload" */
  engine_label: string;
  table_count: number;
  row_count: number;
  created_at: string;
  file: { original_name: string; size_bytes: number; format: 'xlsx' | 'csv'; sheets: number } | null;
  tables: TableSummary[];
  relationships: Relationship[];
}

export interface UploadResponse {
  source: SourceSummary;
  warnings: string[];
}

export interface ColumnClassification {
  info_types: { info_type: InfoType; findings: number; severity: Severity }[];
  findings: number;
  records: number;
  scope: 'COLUMN' | 'SPAN' | 'NONE';
}

export interface ColumnSchema {
  name: string;
  display_name: string;
  data_type: string;
  nullable: boolean;
  primary_key: boolean;
  foreign_key: { table: string; column: string } | null;
  /** Schema-name heuristic hypothesis only — never proof of contents. */
  schema_hint: InfoType | null;
  /** Present when `run_id` was supplied and that run has scan results. */
  classification: ColumnClassification | null;
}

export interface TableSchema {
  source_id: string;
  table: string;
  display_name: string;
  row_count: number;
  columns: ColumnSchema[];
  relationships: Relationship[];
  classified: boolean;
}

export interface Span {
  start: number;
  end: number;
  info_type: InfoType;
  severity: Severity;
}

export interface PreviewCell {
  /** Display value. Length-preserving mask applied to detected spans unless revealed. */
  value: string | number | null;
  spans: Span[];
  masked: boolean;
}

export interface PreviewRow {
  row_id: number;
  cells: PreviewCell[];
}

export interface PreviewPage {
  table: string;
  page: number;
  page_size: number;
  total_rows: number;
  filtered_rows: number;
  revealed: boolean;
  columns: { name: string; display_name: string; data_type: string }[];
  rows: PreviewRow[];
}

export interface Objective {
  id: ObjectiveId;
  label: string;
  description: string;
  rationale: string;
  default_dataset: string;
  highlights: string[];
}

export interface DestinationOption {
  type: DestinationType;
  label: string;
  description: string;
  status: 'active' | 'not_configured';
  detail: string;
}

/* ───────────────────────────── runs ───────────────────────────── */

export interface CreateRunRequest {
  source_id: string;
  /** omitted → all tables / sheets */
  tables?: string[];
  objective: ObjectiveId;
  /** bounded (≤ 280 chars) description, only for `custom` */
  custom_objective?: string;
  destination: { type: DestinationType; dataset?: string };
  options?: {
    /** explicit demo scenario: authorises reversible ENCRYPT for e-mail */
    allow_email_recovery?: boolean;
    scan_mode?: 'full' | 'sample';
    sample_size?: number;
  };
}

export type TableJobStatus = 'pending' | 'running' | 'done' | 'failed' | 'cancelled';

export interface RunTable {
  name: string;
  display_name: string;
  row_count: number;
  scanned_rows: number;
  findings: number;
  scan_status: TableJobStatus;
  transformed_rows: number;
  transform_status: TableJobStatus;
}

export type StageVisualStatus =
  | 'completed'
  | 'current'
  | 'running'
  | 'needs_review'
  | 'queued'
  | 'failed'
  | 'cancelled'
  | 'blocked';

export interface StageStatus {
  key: StageKey;
  index: number;
  label: string;
  status: StageVisualStatus;
  /** short chip text, e.g. "Connected", "Running", "Needs review", "Queued" */
  status_label: string;
  detail: string;
}

export type CtaAction =
  | 'scan'
  | 'recommend'
  | 'review'
  | 'transform'
  | 'publish'
  | 'retry'
  | 'revise'
  | 'view_validation'
  | 'view_destination'
  | 'none';

export interface Cta {
  action: CtaAction;
  label: string;
}

export interface Approval {
  policy_version: number;
  reviewer: string;
  role: string;
  approved_at: string;
  /** SHA-256 over the canonical rule set — not a secret */
  policy_digest: string;
  snapshot_hash: string;
  destination: string;
  note: string | null;
}

export interface RunStats {
  records_total: number;
  records_scanned: number;
  /** number of matches (a record can have several) */
  findings_total: number;
  /** distinct records with ≥ 1 finding */
  records_with_findings: number;
  /** distinct records with ≥ 1 HIGH or CRITICAL finding */
  records_with_high_risk: number;
  fields_with_findings: number;
  fields_total: number;
  info_types_detected: number;
  needs_review_open: number;
  /** 0..1 */
  scan_coverage: number;
  transform: {
    rows_processed: number;
    rows_total: number;
    action_counts: Record<Action, number>;
    quarantined: number;
  } | null;
  validation: {
    status: 'passed' | 'failed' | 'not_run' | 'running';
    passed: number;
    failed: number;
    warnings: number;
    total: number;
  };
  publish: { tables: number; rows: number; published_at: string } | null;
}

export interface Run {
  id: string;
  short_id: string;
  source: { id: string; name: string; kind: SourceSummary['kind']; engine_label: string };
  tables: RunTable[];
  objective: { id: ObjectiveId; label: string; custom_text: string | null };
  destination: { type: DestinationType; label: string; dataset: string; status: 'active' | 'not_configured' };
  options: { allow_email_recovery: boolean; scan_mode: 'full' | 'sample'; sample_size: number | null };
  state: RunState;
  failed_stage: StageKey | null;
  error: { code: string; message: string } | null;
  snapshot_hash: string;
  /** 0 until a policy has been proposed */
  policy_version: number;
  /** only the approval that is valid for the current policy version */
  approval: Approval | null;
  /** exactly six, in pipeline order */
  stages: StageStatus[];
  waiting_on: { actor: 'system' | 'analyst' | 'none'; message: string; cta: Cta | null };
  stats: RunStats;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
  duration_ms: number | null;
  actor: string;
}

export interface RunEvent {
  id: number;
  /** monotonic per run */
  seq: number;
  run_id: string;
  /** e.g. run.started, table.scan.progress, finding.count.updated, policy.proposed … */
  type: string;
  stage: StageKey;
  ts: string;
  /** safe, metadata-only message — never raw values */
  message: string;
  level: 'info' | 'success' | 'warning' | 'error';
  counts: Record<string, number>;
  table: string | null;
}

/* ───────────────────────────── findings ───────────────────────────── */

export interface DetectorInfo {
  id: string;
  version: string;
  kind: 'pattern' | 'checksum' | 'dictionary' | 'context' | 'schema_heuristic';
  label: string;
}

export interface Finding {
  id: string;
  table: string;
  column: string;
  row_id: number;
  /** e.g. "ticket_id = TCK-000123" or "row 12" (never a sensitive value) */
  record_locator: string;
  info_type: InfoType;
  severity: Severity;
  /** COLUMN → the span covers the whole value; SPAN → substring of a longer text */
  scope: 'COLUMN' | 'SPAN';
  span_start: number;
  span_end: number;
  /** masked context, ≤ 140 chars */
  masked_excerpt: string;
  /** spans relative to `masked_excerpt` (this finding first) */
  excerpt_spans: Span[];
  detector: DetectorInfo;
  certainty: Certainty;
  needs_review: boolean;
  note: string | null;
}

export interface FindingsPage {
  page: number;
  page_size: number;
  total: number;
  findings: Finding[];
}

export interface InfoTypeStat {
  info_type: InfoType;
  label: string;
  severity: Severity;
  custom: boolean;
  findings: number;
  records: number;
  fields: number;
  /** share of all findings, 0..1 */
  share: number;
}

export interface FindingsSummary {
  totals: {
    records_total: number;
    records_scanned: number;
    findings: number;
    records_with_findings: number;
    records_with_high_risk: number;
    fields_with_findings: number;
    fields_total: number;
    info_types: number;
    needs_review: number;
  };
  by_info_type: InfoTypeStat[];
  by_table: {
    table: string;
    rows: number;
    scanned: number;
    findings: number;
    records_with_findings: number;
    status: TableJobStatus;
  }[];
  by_field: {
    table: string;
    column: string;
    info_type: InfoType;
    severity: Severity;
    scope: 'COLUMN' | 'SPAN';
    findings: number;
    records: number;
  }[];
  /** findings discovered inside free text / innocuously named fields */
  free_text_highlights: Finding[];
  detectors: (DetectorInfo & { info_type: InfoType; custom: boolean; description: string })[];
  coverage: { mode: 'full' | 'sample'; rows_scanned: number; rows_total: number; note: string };
}

/* ───────────────────────────── policy ───────────────────────────── */

export interface AllowedAction {
  action: Action;
  allowed: boolean;
  /** why it is (dis)allowed by the hard policy */
  reason: string;
  requires_rationale: boolean;
}

export interface PolicyRule {
  id: string;
  table: string;
  column: string;
  info_type: InfoType;
  /** COLUMN = whole values, SPAN = substrings in mixed text, FIELD = residual free text */
  scope: 'COLUMN' | 'SPAN' | 'FIELD';
  severity: Severity;
  findings: number;
  records: number;
  evidence: string;
  sample_masked: string[];
  recommended_action: Action;
  action: Action;
  allowed: AllowedAction[];
  explanation: string;
  provenance: 'rules' | 'gemini';
  certainty: Certainty;
  needs_review: boolean;
  review_status: 'not_required' | 'pending' | 'accepted';
  rationale: string | null;
  overridden: boolean;
  /** resulting value format, e.g. "TEXT · psn:v1 pseudonym" */
  output_type: string;
}

export interface PolicyCheck {
  id: string;
  label: string;
  status: 'pass' | 'fail' | 'warn';
  detail: string;
}

export interface Policy {
  run_id: string;
  version: number;
  state: RunState;
  editable: boolean;
  objective: { id: ObjectiveId; label: string };
  destination: string;
  provider: { mode: 'rules' | 'gemini'; label: string };
  rules: PolicyRule[];
  summary: {
    /** number of sensitive rules per decided action */
    actions: Record<Action, number>;
    /** number of findings covered per decided action */
    findings_by_action: Record<Action, number>;
    rules_total: number;
    sensitive_rules: number;
    unresolved: number;
    overrides: number;
  };
  checks: PolicyCheck[];
  can_approve: boolean;
  blocking: string[];
  approval: Approval | null;
  rejected: { reason: string; at: string; reviewer: string } | null;
  rationale: string;
}

export interface PolicyPatchRequest {
  changes: { rule_id: string; action?: Action; rationale?: string; accept_review?: boolean }[];
}

/* ───────────────────────────── transform / validate / publish ───────────────────────────── */

export interface ProtectedCell {
  /** full stored value */
  value: string | number | null;
  /** shortened for preview (pseudonyms / envelopes are truncated) */
  display: string | null;
  action: Action | 'MIXED';
  tokens: { start: number; end: number; action: Action; info_type: InfoType }[];
}

export interface Comparison {
  available: boolean;
  table: string;
  tables: string[];
  page: number;
  page_size: number;
  total_rows: number;
  revealed: boolean;
  columns: {
    name: string;
    data_type: string;
    action: Action | 'MIXED';
    info_types: InfoType[];
    output_type: string;
  }[];
  rows: { row_id: number; original: PreviewCell[]; protected: ProtectedCell[] }[];
}

export interface ValidationCheck {
  id: string;
  label: string;
  category: 'integrity' | 'policy' | 'crypto' | 'residual' | 'governance';
  status: 'pass' | 'fail' | 'warn';
  expected: string;
  actual: string;
  detail: string;
}

export interface ValidationReport {
  run_id: string;
  attempt: number;
  status: 'passed' | 'failed' | 'not_run' | 'running';
  ran_at: string | null;
  checks: ValidationCheck[];
  quarantine: {
    count: number;
    items: { table: string; row_id: number; reason_code: string; detail: string }[];
  };
  residual: {
    unprotected_findings: number;
    accepted_findings: number;
    items: { table: string; column: string; info_type: InfoType; count: number; accepted: boolean; note: string }[];
    statement: string;
  };
  limitations: string[];
  fault_injected: boolean;
}

export interface DestinationView {
  published: boolean;
  destination: { type: DestinationType; label: string; dataset: string; location: string };
  tables: {
    name: string;
    dest_table: string;
    source_rows: number;
    staged_rows: number | null;
    published_rows: number | null;
    columns: number;
  }[];
  preview: {
    table: string;
    columns: { name: string; data_type: string; action: Action | 'MIXED' }[];
    rows: (string | number | null)[][];
    page: number;
    page_size: number;
    total_rows: number;
  } | null;
  publish: {
    published_at: string;
    rows: number;
    tables: number;
    verified: boolean;
    idempotent_replay: boolean;
    transaction: string;
  } | null;
  exports: { format: 'xlsx' | 'csv'; label: string; available: boolean; href: string }[];
}

/* ───────────────────────────── audit / assistant / analytics / settings ───────────────────────────── */

export interface AuditEvent {
  id: number;
  ts: string;
  run_id: string | null;
  actor: string;
  role: string;
  /** e.g. source.selected, scan.completed, policy.proposed, policy.approved … */
  type: string;
  label: string;
  status: 'ok' | 'blocked' | 'failed' | 'info';
  policy_version: number | null;
  message: string;
  counts: Record<string, number>;
}

export type AssistantIntent =
  | 'summary'
  | 'why_recommendation'
  | 'explain_detection'
  | 'what_blocks_publish'
  | 'next_step'
  | 'free_text';

export interface AssistantRequest {
  intent: AssistantIntent;
  rule_id?: string;
  finding_id?: string;
  info_type?: InfoType;
  question?: string;
}

export interface AssistantResponse {
  answer: string;
  bullets: string[];
  provider: 'rules' | 'gemini';
  /** which real run facts the answer was built from */
  grounded_on: string[];
  suggestions: { label: string; intent: AssistantIntent }[];
}

export interface ChurnAnalytics {
  available: boolean;
  reason: string | null;
  run_id: string | null;
  dataset: string | null;
  source_tables: string[];
  method_note: string;
  kpis: {
    customers: number;
    churn_rate: number;
    avg_spend_churned: number;
    avg_spend_retained: number;
    /** rows that joined across protected tables on the hashed subscriber key */
    pseudonymous_join_matches: number;
    tables_joined: number;
  } | null;
  by_plan: { label: string; customers: number; churn_rate: number }[];
  by_tenure: { label: string; customers: number; churn_rate: number }[];
  by_region: { label: string; customers: number; churn_rate: number }[];
  /** descriptive comparisons, not model feature importance */
  drivers: {
    label: string;
    description: string;
    churn_rate_high: number;
    churn_rate_low: number;
    lift: number;
  }[];
  pseudonym_example: { table: string; pseudonym_short: string; rows: number }[];
}

export interface Settings {
  ai_mode: 'rules' | 'gemini';
  gemini_configured: boolean;
  scan_mode: 'full' | 'sample';
  sample_size: number;
  chunk_size: number;
  fault_injection_enabled: boolean;
  detectors: (DetectorInfo & {
    info_type: InfoType;
    enabled: boolean;
    custom: boolean;
    description: string;
  })[];
  limits: Limits;
  keys: { encryption_key_id: string; hmac_key_id: string; source: 'env' | 'generated_demo_file' };
}

export interface Overview {
  latest_run: Run | null;
  sources: SourceSummary[];
  activity: AuditEvent[];
  totals: { runs: number; published: number };
}
