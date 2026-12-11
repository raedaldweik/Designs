import { ChartColumn, GitFork, SlidersHorizontal } from 'lucide-react';
import { PageHead } from '../components/ui';
import { tr } from '../lib/i18n';
import { Ministries } from './Ministries';
import { RootCause } from './RootCause';
import { Simulation } from './Simulation';
import { SECTION_PHOTO } from '../data/photos';

export type AnalyticsView = 'benchmarking' | 'rootcause' | 'simulation';
export const ANALYTICS_VIEWS: AnalyticsView[] = ['benchmarking', 'rootcause', 'simulation'];

const TABS: { id: AnalyticsView; label: string; icon: typeof ChartColumn; lede: string }[] = [
  { id: 'benchmarking', label: tr('Ministry benchmarking'), icon: ChartColumn, lede: tr('Competition, pricing, timing and risk measures for the 12 ministries, 2026 to date, with the weekly brief.') },
  { id: 'rootcause', label: tr('Change analysis'), icon: GitFork, lede: tr('Breakdown of the change in flagged value between two periods by ministry, procurement method, indicator and supplier group.') },
  { id: 'simulation', label: tr('Scenario simulation'), icon: SlidersHorizontal, lede: tr('Projected effect of the case threshold, review capacity and hold policy on workload, review outcomes and value protected.') },
];

/** Three analytical views that share one page: how ministries compare, why a figure moved, and what a policy change would do. */
export function Analytics({
  view, onView, onOpenFile, onOpenNetwork, onOpenTenders, onOpenBrief,
}: { view: AnalyticsView; onView: (v: AnalyticsView) => void; onOpenFile: (tid: string) => void; onOpenNetwork: () => void; onOpenTenders: () => void; onOpenBrief: () => void }) {
  const tab = TABS.find((t) => t.id === view) ?? TABS[0];
  return (
    <div className="view analytics">
      <PageHead photo={SECTION_PHOTO.analytics} icon={ChartColumn} crumb={[tr('Analytics'), tab.label]} title={tr('Analytics')} lede={tab.lede} />
      <nav className="an-tabs" aria-label={tr('Analytics views')}>
        {TABS.map((t) => (
          <button key={t.id} aria-current={t.id === tab.id ? 'page' : undefined} onClick={() => onView(t.id)}>
            <t.icon size={15} strokeWidth={1.9} />
            {t.label}
          </button>
        ))}
      </nav>
      {tab.id === 'benchmarking' && <Ministries onOpenFile={onOpenFile} onOpenBrief={onOpenBrief} />}
      {tab.id === 'rootcause' && <RootCause onOpenFile={onOpenFile} onOpenNetwork={onOpenNetwork} onOpenTenders={onOpenTenders} />}
      {tab.id === 'simulation' && <Simulation />}
    </div>
  );
}
