/**
 * Ooredoo Data Protection: API contract.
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
/**
 * The three protection methods the analyst chooses between are HASH, MASK and
 * ENCRYPT. RETAIN keeps a value as-is (non-sensitive fields, or an explicit
 * reviewed decision). REDACT (full removal) is still accepted by the API but
 * the UI does not offer it.
 */
export type Action = 'HASH' | 'MASK' | 'ENCRYPT' | 'REDACT' | 'RETAIN';
export type Method = 'HASH' | 'MASK' | 'ENCRYPT';
/** Qatar National Data Classification Policy tier declared for a dataset by its owner. */
export type Classification = 'C0' | 'C1' | 'C2' | 'C3' | 'C4';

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
  /** rules = deterministic detectors only; slm = a local small language model endpoint is assisting */
  mode: 'rules' | 'slm';
  /** true only when a call to the local model has actually succeeded in this process */
  active: boolean;
  /** e.g. "Rules only" | "Gemma 3 · local" */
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
    /** local small language model (OpenAI-compatible endpoint, e.g. Ollama / vLLM / llama.cpp) */
    slm: IntegrationStatus;
    on_prem: IntegrationStatus;
    bigquery: IntegrationStatus;
    /** the planner behind Ask on the analyst side: rules until a model key is configured */
    analyst_model?: IntegrationStatus;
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
  /** connector this dataset came through, e.g. `sqlite_demo`, `file`, `postgres` */
  connector_id: string;
  /** owner-declared classification tier; null when not declared */
  classification: Classification | null;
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
    /** chain the recommendation step after a successful scan (run lands in AWAITING_APPROVAL) */
    auto_recommend?: boolean;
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
  /** set when this approval was applied from a standing approval, not given by a person for this run */
  standing: { from_run: string; plan_digest: string; scope_digest: string; given_by: string; given_at: string } | null;
}

/** What a refresh of a written copy found and did. */
export interface RefreshInfo {
  from_run: string;
  standing_approval: boolean;
  standing_available: boolean;
  drift: { kind: string; table: string; column: string | null; info_type: string | null; detail: string }[];
  rows_before: number;
  rows_after: number;
  new_rows: number;
  tables: { name: string; rows_before: number; rows_after: number; new_rows: number }[];
  status: 'running' | 'published' | 'needs_review' | 'validation_failed' | 'failed' | 'cancelled';
  reason: string | null;
  trigger: 'manual' | 'schedule';
  started_at: string | null;
  finished_at: string | null;
}

export interface StandingApproval {
  enabled: boolean;
  by: string;
  at: string;
  plan_digest: string;
  ended: string | null;
  moved_to: string | null;
}

export interface RunSchedule {
  every: 'off' | 'hourly' | 'daily';
  next_run_at: string | null;
  last_run_at: string | null;
  last_result: string | null;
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
  /** a written copy that was reopened to change methods: the earlier copy stays in place until the next write */
  previous_publication: { published_at: string; policy_version: number; rows: number; tables: number; in_place: boolean } | null;
  /** set on a run that was made by refreshing an earlier copy */
  refresh: RefreshInfo | null;
  /** the newer run that replaced this copy, if any */
  refreshed_by: string | null;
  standing_approval: StandingApproval | null;
  schedule: RunSchedule;
}

export interface GrowResult {
  ok: boolean;
  customers_added: number;
  rows_added: number;
  added: Record<string, number>;
  row_counts: Record<string, number>;
  rows: number;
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
  provenance: 'rules' | 'slm';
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
  provider: { mode: 'rules' | 'slm'; label: string };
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

/** POST /runs/{id}/policy/apply-all — set every sensitive rule to one method, or back to the agent's pick. */
export interface PolicyApplyAllRequest {
  action: Method | 'RECOMMENDED';
}

/** POST /runs/{id}/transform */
export interface TransformRequest {
  inject_fault?: boolean;
  /** publish automatically once validation passes — the analyst pressed "Approve & write" */
  auto_publish?: boolean;
}

/* ───────────────────────────── live preview (read table → write table) ───────────────────────────── */

export interface PreviewRule {
  id: string;
  info_type: InfoType;
  action: Action;
  recommended_action: Action;
  findings: number;
  needs_review: boolean;
  review_status: PolicyRule['review_status'];
  /** actions the hard policy allows for this rule */
  allowed: Action[];
  explanation: string;
}

export interface PreviewColumn {
  name: string;
  data_type: string;
  /** COLUMN = whole values are sensitive, SPAN = sensitive substrings inside text, NONE = nothing found */
  scope: 'COLUMN' | 'SPAN' | 'NONE';
  info_types: InfoType[];
  severity: Severity;
  action: Action | 'MIXED';
  recommended: Action | 'MIXED';
  /** rules behind this column — one per infoType found in it (the residual free-text rule is excluded) */
  rules: PreviewRule[];
  needs_review: boolean;
  /** primary/foreign key used to link tables — hashing or encrypting keeps joins, masking does not */
  join_key: boolean;
  output_type: string;
  /**
   * How one real value from this page looks under each method, produced by the
   * real transforms (display-shortened). null for non-sensitive columns.
   */
  examples: { original_masked: string; HASH: string; MASK: string; ENCRYPT: string } | null;
}

export interface RunPreview {
  /** preview = dry-run of the current policy, nothing written; written = rows read back from staging/destination */
  mode: 'preview' | 'written';
  available: boolean;
  table: string;
  tables: string[];
  page: number;
  page_size: number;
  total_rows: number;
  revealed: boolean;
  policy_version: number;
  columns: PreviewColumn[];
  rows: { row_id: number; original: PreviewCell[]; protected: ProtectedCell[] }[];
}

/* ───────────────────────────── connectors ───────────────────────────── */

export interface ConnectorField {
  name: string;
  label: string;
  type: 'text' | 'password' | 'number';
  required: boolean;
  placeholder: string;
  /** secret values are used for the snapshot import and never stored or returned */
  secret: boolean;
}

export interface Connector {
  /** `sqlite_demo`, `file`, `postgres`, `mysql`, `bigquery`, `oracle`, `sqlserver`, `protected_sqlite`, `file_export` … */
  id: string;
  name: string;
  category: 'database' | 'warehouse' | 'file';
  roles: ('source' | 'destination')[];
  /**
   * connected = in use now; ready = works, needs connection details;
   * needs_setup = implemented but a driver / credential is missing on this machine;
   * planned = shown for the roadmap, not implemented
   */
  status: 'connected' | 'ready' | 'needs_setup' | 'planned';
  status_detail: string;
  /** true when data never leaves the customer network to use it */
  on_prem: boolean;
  /** how the connector was verified in this build: against a live system, by automated test only, or not at all */
  verified: 'live' | 'tested' | 'unverified';
  description: string;
  fields: ConnectorField[];
}

export interface ConnectorTestResult {
  ok: boolean;
  message: string;
  tables: { name: string; row_count: number | null }[];
}

export interface ConnectorImportRequest {
  params: Record<string, string | number>;
  /** omitted → all tables found */
  tables?: string[];
  name?: string;
  classification?: Classification | null;
}

/* ───────────────────────────── metadata passport ───────────────────────────── */

export interface PassportColumn {
  name: string;
  data_type: string;
  info_types: InfoType[];
  sensitivity: Severity;
  method: Action | 'MIXED';
  output_format: string;
  /** equal inputs give equal outputs, so joins and group-bys still work */
  joinable: boolean;
  /** recoverable by someone holding the key */
  reversible: boolean;
}

/** Travels with the protected dataset: what is in it, how each field was protected, and who approved it. */
export interface DataPassport {
  run_id: string;
  generated_at: string;
  source: { name: string; connector_id: string; classification: Classification | null; snapshot_hash: string };
  destination: { label: string; dataset: string; location: string; published: boolean };
  policy: { version: number; digest: string | null; approved_by: string | null; approved_at: string | null } | null;
  engine: {
    version: string;
    detection: string;
    slm: string | null;
    encryption: string;
    pseudonym: string;
    masking: string;
    key_ids: { encryption: string; pseudonym: string };
  };
  tables: { name: string; dest_table: string; rows: number; columns: PassportColumn[] }[];
  validation: { status: 'passed' | 'failed' | 'not_run'; passed: number; total: number };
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
  /** true while a reopened plan is being changed: what is shown is still the earlier copy */
  under_revision?: boolean;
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
  /** each entry carries the hash of the one before it */
  prev_hash?: string;
  hash?: string;
}

export interface AuditVerify {
  ok: boolean;
  entries: number;
  head: string | null;
  first_broken_id: number | null;
  checked_at: string;
}

/* ───────────────────────────── re-identification risk ───────────────────────────── */

export interface RiskCount {
  combinations: number;
  k: number;
  unique_rows: number;
  unique_pct: number;
  below_5_rows: number;
  below_5_pct: number;
}

export interface RiskTable {
  table: string;
  dest_table: string;
  rows: number;
  subject_level: boolean;
  quasi_identifiers: { column: string; stored_as: string; detail: string | null; distinct: number }[];
  not_counted: { column: string; stored_as: string; detail: string | null }[];
  exact: RiskCount;
  banded: RiskCount & { bands: Record<string, string> };
  drivers: { column: string; k_without: number; unique_pct_without: number; banded_k_without: number; banded_unique_pct_without: number }[];
}

export interface RiskReport {
  available: boolean;
  reason: string | null;
  run_id: string;
  dataset: string | null;
  method_note: string;
  limits: string[];
  small_group: number;
  subject_table: string | null;
  tables: RiskTable[];
  headline: {
    table: string;
    basis: string;
    rows: number;
    quasi_identifiers: number;
    k: number;
    unique_rows: number;
    unique_pct: number;
    below_5_pct: number;
    banded_k: number;
    banded_unique_rows: number;
    banded_unique_pct: number;
    banded_below_5_pct: number;
    top_driver: { column: string; banded_unique_pct_without: number; unique_pct_without: number } | null;
  } | null;
  statement: string | null;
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
  provider: 'rules' | 'slm';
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

/* ───────────── the protected copy as a graph ───────────── */

export type GraphNodeType = 'Subscriber' | 'Device' | 'Ticket' | 'Payment' | 'Plan' | 'Region';

export interface GraphProp {
  k: string;
  v: string | null;
  /** how the column was protected; null for a figure derived from the graph */
  m: Action | 'MIXED' | null;
}

export interface GraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  /** subscriber: plan and region */
  sub?: string | null;
  churned?: boolean | null;
  /** payment: late or failed */
  tone?: 'bad' | 'warn' | null;
  props: GraphProp[];
}

export interface GraphEdge {
  s: string;
  t: string;
  type: string;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphSuggestion {
  intent: string;
  label: string;
}

export interface GraphOverview {
  available: boolean;
  reason: string | null;
  run_id: string | null;
  dataset: string | null;
  graph_name: string;
  schema: {
    nodes: { type: GraphNodeType; table: string; key: string; count: number }[];
    edges: { type: string; from: GraphNodeType; to: GraphNodeType; table: string; count: number }[];
  };
  /** a small fixed neighbourhood for the first view */
  sample: GraphData;
  caption: string | null;
  /** CREATE PROPERTY GRAPH for BigQuery; text only, never executed here */
  ddl: string | null;
  ddl_note: string;
  suggestions: GraphSuggestion[];
  provider: 'rules';
}

export interface GraphAskRequest {
  question?: string;
  intent?: string;
  subscriber?: string;
  run_id?: string;
}

export interface GraphAnswer {
  intent: string;
  question: string;
  answer: string;
  table: { columns: string[]; rows: (string | number)[][]; methods?: boolean } | null;
  /** GQL or DDL for BigQuery; text only, never executed here */
  code: { title: string; text: string; note: string } | null;
  graph: GraphData | null;
  /** node ids the answer is about */
  focus: string[];
  caption: string | null;
  subscriber: string | null;
  suggestions: GraphSuggestion[];
  provider: 'rules';
  run_id: string | null;
  dataset: string | null;
}

export interface Settings {
  ai_mode: 'rules' | 'slm';
  /** local model endpoint configured through DATASHIELD_SLM_URL / DATASHIELD_SLM_MODEL */
  slm: { configured: boolean; url: string | null; model: string | null; reachable: boolean };
  scan_mode: 'full' | 'sample';
  sample_size: number;
  chunk_size: number;
  fault_injection_enabled: boolean;
  /** when on, whoever last edited a plan cannot be the one who approves it */
  four_eyes: boolean;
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

/* ───────────────────────────── policy catalogue (infoTypes · metadata · tiers) ───────────────────────────── */

export interface CatalogDetector {
  id: string;
  label: string;
  /** `model` = the local language model */
  kind: DetectorInfo['kind'] | 'model';
  enabled: boolean;
  description: string;
}

export interface CatalogInfoType {
  info_type: InfoType;
  name: string;
  description: string;
  /** organisation-defined type (e.g. subscriber ID) rather than a general one */
  custom: boolean;
  sensitivity: Severity;
  /** classification tier this sensitivity maps to under the current mapping */
  tier: Classification;
  detection: CatalogDetector[];
  /** what the agent proposes for this type */
  default_method: Action;
  allowed: Action[];
  /** proposals of this type always wait for a reviewer */
  needs_review: boolean;
  /** one built-in sample value run through each method for real */
  example: { input: string; HASH: string; MASK: string; ENCRYPT: string } | null;
}

/** A rule that classifies from metadata alone — names, types and keys — before any value is read. */
export interface MetadataRule {
  id: string;
  label: string;
  target: 'column_name' | 'table_name' | 'data_type' | 'key';
  /** human-readable match, e.g. "phone, mobile, msisdn" */
  pattern: string;
  suggests: InfoType | null;
  /** what the engine does when it matches */
  effect: string;
  enabled: boolean;
}

export interface PolicyCatalog {
  version: number;
  updated_at: string;
  updated_by: string;
  info_types: CatalogInfoType[];
  metadata_rules: MetadataRule[];
  /** sensitivity → classification tier */
  tiers: { sensitivity: Severity; tier: Classification }[];
  /** guarantees the engine enforces regardless of any setting */
  hard_rules: { id: string; label: string; detail: string }[];
}

export interface PolicyCatalogPatch {
  defaults?: { info_type: InfoType; method: Action }[];
  tiers?: { sensitivity: Severity; tier: Classification }[];
  metadata_rules?: { id: string; enabled: boolean }[];
  detectors?: { id: string; enabled: boolean }[];
}

export interface ClassifiedColumn {
  name: string;
  data_type: string;
  key: 'primary' | 'foreign' | null;
  /** what the metadata rules suggest from the name / type alone */
  name_hint: InfoType | null;
  /** what a scan actually found in the values (empty before the first scan) */
  found: InfoType[];
  sensitivity: Severity;
  tier: Classification | null;
  /** content = values were inspected · name = metadata only · none = nothing sensitive */
  signal: 'content' | 'name' | 'none';
}

export interface DatasetClassification {
  source_id: string;
  declared: Classification | null;
  /** highest tier of any column */
  computed: Classification | null;
  /** content = from the latest scan; metadata = names, types and keys only */
  basis: 'content' | 'metadata';
  run_id: string | null;
  /** true when the computed tier is higher than the declared one */
  under_classified: boolean;
  tables: { name: string; computed: Classification | null; columns: ClassifiedColumn[] }[];
}

/* ───────────────────────────── documents (PDF) ───────────────────────────── */

export interface DocTypeRule {
  info_type: InfoType;
  severity: Severity;
  findings: number;
  method: Method;
  recommended: Method;
  needs_review: boolean;
}

export interface DocCheck {
  id: string;
  label: string;
  status: 'pass' | 'fail';
  detail: string;
}

export interface DocumentSummary {
  id: string;
  name: string;
  pages: number;
  size_bytes: number;
  created_at: string;
  state: 'SCANNED' | 'WRITTEN' | 'FAILED';
  /** false for scanned images without text — those need OCR, which is not supported yet */
  has_text_layer: boolean;
  findings_total: number;
  rules: DocTypeRule[];
  policy_version: number;
  approval: { reviewer: string; approved_at: string } | null;
  output: { size_bytes: number; pages: number; written_at: string; checks: DocCheck[] } | null;
  error: { code: string; message: string } | null;
  /** what OCR read: pages without a text layer, and pictures on pages that have one */
  ocr?: DocOcr;
}

export interface DocOcr {
  available: boolean;
  engine: string | null;
  used: boolean;
  pages: number[];
  image_pages: number[];
  images_inspected: number;
  images_skipped: number;
  findings: number;
  needs_review: number;
  unread_regions: number;
  unread_pages: number[];
  empty_pages: number[];
  review_below: number;
  reason: string | null;
}

export interface DocCapabilities {
  max_mb: number;
  max_pages: number;
  ocr: { available: boolean; engine: string | null; reason: string | null; max_pages: number; review_below: number; reads: string; does_not_read: string[] };
}

export interface DocFinding {
  id: string;
  page: number;
  info_type: InfoType;
  severity: Severity;
  /** masked text of the match */
  masked: string;
  /** boxes as fractions of the page: [x0, y0, x1, y1] with the origin at the top-left */
  rects: [number, number, number, number][];
  certainty: Certainty;
  method: Method;
  /** where the value was read from */
  source?: 'text' | 'ocr';
  confidence?: number | null;
  needs_review?: boolean;
}

export interface DocPage {
  page: number;
  width: number;
  height: number;
  findings: DocFinding[];
}

export interface DocPolicyPatch {
  changes?: { info_type: InfoType; method: Method }[];
  apply_all?: Method | 'RECOMMENDED';
}

/* ───────────────────────────── identities ───────────────────────────── */

export type UserId = 'privacy' | 'engineer' | 'analyst';

export interface Identity {
  id: UserId;
  name: string;
  role: 'approver' | 'engineer' | 'analyst';
  role_label: string;
  side: 'on_prem' | 'cloud';
  can: string;
}

export interface IdentityInfo {
  acting: Identity;
  identities: Identity[];
  authentication: 'none';
  note: string;
}

/* ───────────────────────────── analyst side: models ───────────────────────────── */

export interface ChurnBin {
  label: string;
  customers: number;
  churn_rate: number | null;
}

export interface ChurnDriver {
  feature: string;
  label: string;
  unit: string;
  kind: 'num' | 'cat';
  source: string;
  how: string;
  importance: number | null;
  auc_drop: number | null;
  direction: 'higher' | 'lower' | 'mixed' | 'varies';
  bins: ChurnBin[];
  spread: number | null;
}

export interface ChurnGroup {
  label: string;
  customers: number;
  churn_rate: number | null;
  active: number;
  avg_risk: number | null;
  high_risk: number;
  expected_loss: number | null;
}

export interface ChurnCandidate {
  id: string;
  name: string;
  auc: number;
  average_precision: number;
  brier: number;
  chosen: boolean;
}

export interface ChurnSummary {
  available: boolean;
  reason: string | null;
  run_id: string;
  dataset: string;
  trained_at: string;
  customers: number;
  reference_date: string;
  features_missing: { feature: string; label: string; column: string; reason: string }[];
  model: {
    id: string;
    name: string;
    candidates: ChurnCandidate[];
    validation: string;
    auc: number;
    average_precision: number;
    brier: number;
    holdout_auc: number;
    lift_top_decile: number;
    precision_top_decile: number;
    captured_top_2_deciles: number;
    base_rate: number;
    rows: number;
    positives: number;
    features: { feature: string; label: string; source: string; how: string }[];
    seconds: number;
  };
  kpis: {
    customers: number;
    churned: number;
    churn_rate: number;
    active: number;
    high_risk: number;
    medium_risk: number;
    avg_risk: number | null;
    monthly_revenue: number | null;
    monthly_revenue_at_risk: number | null;
    high_risk_monthly_spend: number | null;
  };
  bands: { id: 'high' | 'medium' | 'low'; label: string; customers: number; share: number | null; monthly_spend: number | null; expected_loss: number | null }[];
  risk_histogram: { label: string; from: number; customers: number }[];
  gains: { decile: number; customers: number; churn_rate: number; lift: number | null; captured: number | null }[];
  drivers: ChurnDriver[];
  by_plan: ChurnGroup[];
  by_region: ChurnGroup[];
  by_tenure: ChurnGroup[];
  thresholds: { high: number; medium: number };
  bqml: { note: string; sql: string };
}

export interface Segment {
  id: string;
  rank: number;
  name: string;
  customers: number;
  share: number;
  churn_rate: number | null;
  avg_risk: number | null;
  high_risk: number | null;
  avg_spend: number | null;
  expected_loss: number | null;
  traits: { feature: string; label: string; z: number; value: string; typical: string; text: string }[];
  play: string | null;
}

export interface SegmentSummary {
  available: boolean;
  reason: string | null;
  k: number;
  silhouette: number;
  tried: { k: number; silhouette: number }[];
  features: { feature: string; label: string }[];
  segments: Segment[];
  play_note: string;
  bqml: { note: string; sql: string };
}

export interface RiskRow {
  token: string;
  short: string;
  risk: number;
  plan?: string;
  region?: string;
  tenure?: number | null;
  spend?: number | null;
  tickets?: number | null;
  dropped_calls?: number | null;
  late_payments?: number | null;
  reasons: string[];
}

export interface Insights {
  available: boolean;
  reason: string | null;
  run_id: string | null;
  dataset: string | null;
  churn: ChurnSummary;
  segments: SegmentSummary;
  top_at_risk: RiskRow[];
  copy: { tables: string[]; columns: number; methods: Record<string, number>; joined_on: string; identifiers_readable: number };
  fingerprint: string;
}

export interface CohortSpec {
  top?: number;
  min_risk?: number;
  plan?: string;
  region?: string;
  segment?: string;
}

export interface Cohort {
  available: boolean;
  reason: string | null;
  count: number;
  avg_risk: number | null;
  monthly_spend: number | null;
  expected_loss: number | null;
  rows: RiskRow[];
  tokens: string[];
  run_id?: string;
}

/* ───────────────────────────── analyst side: Ask ───────────────────────────── */

export type ValueFormat = 'text' | 'int' | 'pct' | 'qar' | 'num1' | 'num2' | 'num3' | 'auto' | 'token' | 'risk' | 'months' | 'list' | 'wrap' | 'code' | 'method' | 'chosen';

export interface AskColumn {
  key: string;
  label: string;
  format: ValueFormat;
}

export interface ChartSpec {
  type: 'chart';
  form: 'bar' | 'hbar' | 'line';
  title: string;
  subtitle: string | null;
  x: string;
  y: { key: string; label: string; format: ValueFormat }[];
  data: Record<string, string | number | null>[];
  reference: { value: number; label: string } | null;
  note: string | null;
}

export type AskBlock =
  | { type: 'stats'; items: { label: string; value: string; sub: string | null }[] }
  | ChartSpec
  | { type: 'table'; title: string | null; columns: AskColumn[]; rows: Record<string, unknown>[]; note: string | null }
  | { type: 'graph'; graph: GraphData; focus: string[]; caption: string | null }
  | { type: 'code'; title: string; lang: 'sql' | 'gql'; text: string }
  | { type: 'action'; kind: 'reid'; count: number; cohort: CohortSpec; title: string; text: string }
  | { type: 'note'; tone: 'info' | 'warn'; text: string };

export interface AskStep {
  tool: string;
  title: string;
  args: Record<string, unknown>;
  summary: string;
  ms: number;
  ok: boolean;
  code: { lang: 'sql' | 'gql'; label: string; text: string } | null;
}

export interface AskProvider {
  id: 'rules' | 'gemini';
  label: string;
  model: string | null;
  note: string;
  gate?: string;
  fallback?: string;
}

export interface AskAnswer {
  id: string;
  question: string;
  available: boolean;
  provider: AskProvider;
  answer: string;
  blocks: AskBlock[];
  trace: AskStep[];
  suggestions: string[];
  refused: boolean;
  context: Record<string, unknown> | null;
  run_id: string | null;
  dataset: string | null;
  ms: number;
}

export interface AskStatus {
  available: boolean;
  reason: string | null;
  run_id: string | null;
  dataset: string | null;
  provider: AskProvider;
  gemini: { configured: boolean; model: string | null };
  starters: string[];
  copy: { tables: number; rows: number; columns: number; methods: Record<string, number>; protected: number } | null;
}

/* ───────────────────────────── the way back: keys and re-identification ───────────────────────────── */

export interface ReidRequest {
  id: string;
  created_at: string;
  requested_by: string;
  purpose: string;
  label: string;
  run_id: string;
  run_short_id: string;
  dataset: string;
  count: number;
  status: 'pending' | 'approved' | 'rejected';
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  resolved_count: number | null;
  hmac_key_id: string;
}

export interface ReidResult {
  request: ReidRequest;
  columns: string[];
  rows: Record<string, string | null>[];
  resolved: number;
  unresolved: number;
}

export interface KeyVersion {
  version: number;
  encryption_key_id: string;
  hmac_key_id: string;
  created_at: string | null;
  status: 'active' | 'retired';
  retired_at: string | null;
  runs: number;
}

export interface KeyRing {
  source: 'env' | 'generated_demo_file';
  can_rotate: boolean;
  active: { encryption_key_id: string; hmac_key_id: string };
  versions: KeyVersion[];
  kms: IntegrationStatus;
}

export interface DecryptResult {
  plaintext: string;
  key_id: string;
  deterministic: boolean;
}
