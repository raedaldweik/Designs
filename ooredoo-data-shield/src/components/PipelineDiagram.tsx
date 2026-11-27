'use client';

import { Fragment } from 'react';
import {
  Ban,
  CheckSquare,
  CircleAlert,
  CircleDashed,
  Cloud,
  Database,
  LoaderCircle,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  UserRound,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { cx } from '@/lib/format';
import type { StageKey, StageStatus, StageVisualStatus } from '@/lib/types';

const ICONS: Record<StageKey, LucideIcon> = {
  source: Database,
  scan: ScanSearch,
  recommend: Sparkles,
  review: UserRound,
  transform: ShieldCheck,
  publish: Cloud,
};

export const DEFAULT_STAGES: StageStatus[] = (
  [
    ['source', 'Source'],
    ['scan', 'Scan & Classify'],
    ['recommend', 'Recommend'],
    ['review', 'Human Review'],
    ['transform', 'Transform'],
    ['publish', 'Publish'],
  ] as [StageKey, string][]
).map(([key, label], i) => ({
  key,
  index: i + 1,
  label,
  status: 'queued',
  status_label: 'Not started',
  detail: '',
}));

function StatusIcon({ status }: { status: StageVisualStatus }) {
  switch (status) {
    case 'completed':
      return <CheckSquare size={13} strokeWidth={2.4} />;
    case 'running':
      return <LoaderCircle size={13} strokeWidth={2.4} className="spin" />;
    case 'needs_review':
    case 'blocked':
      return <CircleAlert size={13} strokeWidth={2.4} />;
    case 'failed':
      return <XCircle size={13} strokeWidth={2.4} />;
    case 'cancelled':
      return <Ban size={13} strokeWidth={2.4} />;
    default:
      return <CircleDashed size={13} strokeWidth={2.2} />;
  }
}

export function PipelineDiagram({
  stages,
  size = 'md',
  onSelect,
  selected,
}: {
  stages?: StageStatus[] | null;
  size?: 'md' | 'lg';
  onSelect?: (s: StageStatus) => void;
  selected?: StageKey | null;
}) {
  const list = stages && stages.length === 6 ? stages : DEFAULT_STAGES;
  return (
    <ol className={cx('pipe', size === 'lg' && 'lg')} aria-label="Data protection pipeline">
      {list.map((s, i) => {
        const Icon = ICONS[s.key];
        const next = list[i + 1];
        const flowing = next && (next.status === 'running' || (s.status === 'running' && next.status === 'queued'));
        const done = s.status === 'completed';
        const body = (
          <>
            <span className={cx('pipe-tile', `k-${s.key}`, `s-${s.status}`)}>
              <Icon size={size === 'lg' ? 30 : 26} strokeWidth={1.7} />
              {(s.status === 'running' || s.status === 'current' || s.status === 'needs_review') && <i className="halo" aria-hidden />}
            </span>
            <span className="pipe-label">
              <span className="n tnum">{s.index}.</span> {s.label}
            </span>
            <span className={cx('pipe-status', `s-${s.status}`)}>
              <StatusIcon status={s.status} />
              {s.status_label}
            </span>
          </>
        );
        return (
          <Fragment key={s.key}>
            <li className={cx('pipe-node', selected === s.key && 'selected')} title={s.detail || undefined}>
              {onSelect ? (
                <button type="button" className="pipe-btn" onClick={() => onSelect(s)} aria-label={`${s.label}: ${s.status_label}`}>
                  {body}
                </button>
              ) : (
                <div className="pipe-btn">{body}</div>
              )}
            </li>
            {next && (
              <li className={cx('pipe-link', done && 'done', flowing && 'flow')} aria-hidden>
                <svg viewBox="0 0 60 12" preserveAspectRatio="none">
                  <line x1="0" y1="6" x2="52" y2="6" />
                </svg>
                <svg className="head" viewBox="0 0 10 12">
                  <path d="M1 1.5 6.5 6 1 10.5" />
                </svg>
              </li>
            )}
          </Fragment>
        );
      })}
    </ol>
  );
}
