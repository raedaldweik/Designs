import type { Action, Classification, InfoType, Method, RunState, Severity } from './types';

export const INFO_TYPES: Record<InfoType, { label: string; name: string; custom: boolean }> = {
  PERSON_NAME: { label: 'PERSON_NAME', name: 'Person name', custom: false },
  EMAIL_ADDRESS: { label: 'EMAIL', name: 'E-mail address', custom: false },
  PHONE_NUMBER: { label: 'PHONE', name: 'Phone number', custom: false },
  CREDIT_CARD_NUMBER: { label: 'CREDIT_CARD', name: 'Card number', custom: false },
  DATE_OF_BIRTH: { label: 'DATE_OF_BIRTH', name: 'Date of birth', custom: false },
  IP_ADDRESS: { label: 'IP_ADDRESS', name: 'IP address', custom: false },
  LOCATION: { label: 'LOCATION', name: 'Location', custom: false },
  CUSTOM_QATAR_ID: { label: 'QATAR_ID', name: 'Qatar ID', custom: true },
  CUSTOM_SUBSCRIBER_ID: { label: 'SUBSCRIBER_ID', name: 'Subscriber ID', custom: true },
  CUSTOM_IMEI: { label: 'IMEI', name: 'Device IMEI', custom: true },
  CUSTOM_IMSI: { label: 'IMSI', name: 'SIM IMSI', custom: true },
  CUSTOM_PAYMENT_REFERENCE: { label: 'PAYMENT_REF', name: 'Payment reference', custom: true },
  UNKNOWN_REVIEW: { label: 'UNKNOWN', name: 'Unclassified value', custom: false },
  NON_SENSITIVE: { label: 'NOT SENSITIVE', name: 'Not sensitive', custom: false },
  FREE_TEXT: { label: 'FREE_TEXT', name: 'Free text', custom: false },
};
export const infoTypeLabel = (t: string) => INFO_TYPES[t as InfoType]?.label ?? t;
export const infoTypeName = (t: string) => INFO_TYPES[t as InfoType]?.name ?? t;

export const METHODS: Method[] = ['HASH', 'MASK', 'ENCRYPT'];

export const METHOD_META: Record<Method, { label: string; done: string; blurb: string; traits: string }> = {
  HASH: {
    label: 'Hash',
    done: 'Hashed',
    blurb: 'Replaced by a keyed pseudonym. The same input always gives the same token, so tables still join.',
    traits: 'Joinable · not reversible',
  },
  MASK: {
    label: 'Mask',
    done: 'Masked',
    blurb: 'Characters are starred out while the shape stays readable — good for eyeballing, not for joining.',
    traits: 'Readable shape · not reversible',
  },
  ENCRYPT: {
    label: 'Encrypt',
    done: 'Encrypted',
    blurb: 'AES-256 ciphertext. Only someone holding the on-prem key can ever get the value back.',
    traits: 'Reversible with the key',
  },
};

export const ACTION_LABEL: Record<Action, string> = {
  HASH: 'Hash',
  MASK: 'Mask',
  ENCRYPT: 'Encrypt',
  RETAIN: 'Keep',
  REDACT: 'Remove',
};
export const ACTION_DONE: Record<Action, string> = {
  HASH: 'Hashed',
  MASK: 'Masked',
  ENCRYPT: 'Encrypted',
  RETAIN: 'Kept',
  REDACT: 'Removed',
};

export const SEVERITY_LABEL: Record<Severity, string> = {
  CRITICAL: 'Critical',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
  NONE: 'None',
};

export const CLASSIFICATIONS: { id: Classification; label: string }[] = [
  { id: 'C0', label: 'C0 · Public' },
  { id: 'C1', label: 'C1 · Internal' },
  { id: 'C2', label: 'C2' },
  { id: 'C3', label: 'C3' },
  { id: 'C4', label: 'C4' },
];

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
  const norm: RunState = state === 'REJECTED' ? 'AWAITING_APPROVAL' : state === 'VALIDATION_FAILED' ? 'VALIDATING' : state;
  const a = ORDER.indexOf(norm);
  const b = ORDER.indexOf(target);
  return a >= 0 && b >= 0 && a >= b;
}

export const STATE_LABEL: Record<RunState, string> = {
  DRAFT: 'Draft',
  SOURCE_READY: 'Ready to scan',
  SCANNING: 'Reading',
  SCANNED: 'Classifying',
  POLICY_PROPOSED: 'Classifying',
  AWAITING_APPROVAL: 'Waiting for you',
  APPROVED: 'Approved',
  TRANSFORMING: 'Writing',
  VALIDATING: 'Checking',
  VALIDATION_FAILED: 'Checks failed',
  READY_TO_PUBLISH: 'Checked',
  PUBLISHING: 'Writing',
  PUBLISHED: 'Written',
  REJECTED: 'Sent back',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
};

export function stateTone(s: RunState): 'ok' | 'warn' | 'bad' | 'info' | 'muted' {
  if (s === 'PUBLISHED' || s === 'READY_TO_PUBLISH' || s === 'APPROVED') return 'ok';
  if (s === 'AWAITING_APPROVAL' || s === 'REJECTED') return 'warn';
  if (s === 'FAILED' || s === 'VALIDATION_FAILED') return 'bad';
  if (s === 'CANCELLED' || s === 'DRAFT') return 'muted';
  return 'info';
}
