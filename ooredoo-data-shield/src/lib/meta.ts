import type { Action, Certainty, InfoType, RunState, Severity, StageKey } from './types';

export interface InfoTypeMeta {
  label: string;
  /** readable name for sentences */
  name: string;
  custom: boolean;
  /** chart slot colour — only the first eight entities own a hue, the rest fold into "Other" */
  chart: string | null;
}

/**
 * Categorical chart palette: eight hues validated for the dark panel surface
 * (lightness band, chroma floor, adjacent CVD separation, ≥ 3:1 contrast).
 * Colour follows the entity, never its rank.
 */
export const OTHER_COLOR = '#6f6c85';

export const INFO_TYPES: Record<InfoType, InfoTypeMeta> = {
  PERSON_NAME: { label: 'PERSON_NAME', name: 'Person name', custom: false, chart: '#eb5a72' },
  EMAIL_ADDRESS: { label: 'EMAIL_ADDRESS', name: 'E-mail address', custom: false, chart: '#338ced' },
  CREDIT_CARD_NUMBER: { label: 'CREDIT_CARD', name: 'Card number', custom: false, chart: '#e76624' },
  CUSTOM_SUBSCRIBER_ID: { label: 'SUBSCRIBER_ID', name: 'Subscriber ID', custom: true, chart: '#00a888' },
  PHONE_NUMBER: { label: 'PHONE_NUMBER', name: 'Phone number', custom: false, chart: '#9887ef' },
  CUSTOM_PAYMENT_REFERENCE: { label: 'PAYMENT_REF', name: 'Payment reference', custom: true, chart: '#d28e05' },
  CUSTOM_QATAR_ID: { label: 'QATAR_ID', name: 'Qatar ID', custom: true, chart: '#e24d8b' },
  CUSTOM_IMEI: { label: 'IMEI', name: 'Device IMEI', custom: true, chart: '#0aac23' },
  CUSTOM_IMSI: { label: 'IMSI', name: 'SIM IMSI', custom: true, chart: null },
  DATE_OF_BIRTH: { label: 'DATE_OF_BIRTH', name: 'Date of birth', custom: false, chart: null },
  IP_ADDRESS: { label: 'IP_ADDRESS', name: 'IP address', custom: false, chart: null },
  LOCATION: { label: 'LOCATION', name: 'Location', custom: false, chart: null },
  UNKNOWN_REVIEW: { label: 'UNKNOWN_REVIEW', name: 'Unclassified value', custom: false, chart: null },
  NON_SENSITIVE: { label: 'NON_SENSITIVE', name: 'Non-sensitive', custom: false, chart: null },
  FREE_TEXT: { label: 'FREE_TEXT', name: 'Residual free text', custom: false, chart: null },
};

export function infoTypeLabel(t: string): string {
  return INFO_TYPES[t as InfoType]?.label ?? t;
}
export function infoTypeName(t: string): string {
  return INFO_TYPES[t as InfoType]?.name ?? t;
}

export const SEVERITY_ORDER: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'NONE'];
export const SEVERITY_LABEL: Record<Severity, string> = {
  CRITICAL: 'Critical',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
  NONE: 'None',
};

export const ACTION_LABEL: Record<Action, string> = {
  REDACT: 'Redact',
  HASH: 'Hash',
  ENCRYPT: 'Encrypt',
  RETAIN: 'Retain',
};
export const ACTION_PAST: Record<Action, string> = {
  REDACT: 'REDACTED',
  HASH: 'HASHED',
  ENCRYPT: 'ENCRYPTED',
  RETAIN: 'RETAINED',
};
export const ACTION_HINT: Record<Action, string> = {
  REDACT: 'Value removed — replaced with [REDACTED]',
  HASH: 'Keyed HMAC-SHA256 pseudonym — stable, not reversible',
  ENCRYPT: 'AES-256-GCM envelope — reversible only with the key',
  RETAIN: 'Copied unchanged — policy-authorised fields only',
};
export const ACTIONS: Action[] = ['REDACT', 'HASH', 'ENCRYPT', 'RETAIN'];

export const CERTAINTY_LABEL: Record<Certainty, string> = {
  deterministic: 'Deterministic match',
  validated: 'Validated match',
  contextual: 'Contextual match',
  heuristic: 'Heuristic — review',
};

export const STAGE_ROUTE: Record<StageKey, string> = {
  source: '/sources',
  scan: '/pipeline?tab=discovery',
  recommend: '/pipeline?tab=recommendations',
  review: '/review',
  transform: '/transform',
  publish: '/deployment',
};

export const ACTIVE_STATES: RunState[] = ['SCANNING', 'TRANSFORMING', 'VALIDATING', 'PUBLISHING'];
export const isActive = (s?: RunState | null) => !!s && ACTIVE_STATES.includes(s);

const ORDER: RunState[] = [
  'DRAFT',
  'SOURCE_READY',
  'SCANNING',
  'SCANNED',
  'POLICY_PROPOSED',
  'AWAITING_APPROVAL',
  'APPROVED',
  'TRANSFORMING',
  'VALIDATING',
  'READY_TO_PUBLISH',
  'PUBLISHING',
  'PUBLISHED',
];
/** true when the run has reached (or passed) `target` on the happy path */
export function reached(state: RunState | undefined | null, target: RunState): boolean {
  if (!state) return false;
  const norm: RunState =
    state === 'REJECTED' ? 'AWAITING_APPROVAL' : state === 'VALIDATION_FAILED' ? 'VALIDATING' : state;
  const a = ORDER.indexOf(norm);
  const b = ORDER.indexOf(target);
  return a >= 0 && b >= 0 && a >= b;
}

export const STATE_LABEL: Record<RunState, string> = {
  DRAFT: 'Draft',
  SOURCE_READY: 'Source ready',
  SCANNING: 'Scanning',
  SCANNED: 'Scan complete',
  POLICY_PROPOSED: 'Policy proposed',
  AWAITING_APPROVAL: 'Awaiting approval',
  APPROVED: 'Approved',
  TRANSFORMING: 'Transforming',
  VALIDATING: 'Validating',
  VALIDATION_FAILED: 'Validation failed',
  READY_TO_PUBLISH: 'Ready to publish',
  PUBLISHING: 'Publishing',
  PUBLISHED: 'Published',
  REJECTED: 'Rejected',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
};

export function stateTone(s: RunState): 'ok' | 'warn' | 'bad' | 'info' | 'ai' | 'muted' {
  switch (s) {
    case 'PUBLISHED':
    case 'READY_TO_PUBLISH':
    case 'APPROVED':
      return 'ok';
    case 'AWAITING_APPROVAL':
    case 'POLICY_PROPOSED':
    case 'REJECTED':
      return 'warn';
    case 'FAILED':
    case 'VALIDATION_FAILED':
      return 'bad';
    case 'SCANNING':
    case 'TRANSFORMING':
    case 'VALIDATING':
    case 'PUBLISHING':
      return 'info';
    case 'CANCELLED':
    case 'DRAFT':
      return 'muted';
    default:
      return 'info';
  }
}
