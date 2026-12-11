import type { ReactNode } from 'react';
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

/** A figure beside the page title: what the view in hand adds up to. */
export type HeadFig = { label: ReactNode; value: ReactNode; note?: ReactNode; key?: boolean; title?: string };
/** Each view hands its own figures to the page head, so they sit beside the title instead of taking a row. */
export type Head = (figs: HeadFig[]) => ReactNode;

export type AnalyticsLinks = {
  onOpenFile: (tid: string) => void;
  onOpenNetwork: () => void;
  /** the worklist, optionally narrowed: { min }, { gov }, { stage } or { q } */
  onOpenTenders: (scope?: Record<string, string>) => void;
  onOpenBrief: () => void;
  onOpenCase: (caseId?: string | null, view?: string | null) => void;
  /** Method > Data sources */
  onOpenData: () => void;
  onOpenMethod: () => void;
};

/** Three analytical views that share one page: how ministries compare, why a figure moved, and what a policy change would do. */
export function Analytics({
  view, onView, ministry, onMinistry, onOpenFile, onOpenNetwork, onOpenTenders, onOpenBrief, onOpenCase, onOpenData, onOpenMethod,
}: {
  view: AnalyticsView;
  onView: (v: AnalyticsView) => void;
  /** the ministry selected in the scorecard, kept in the address */
  ministry?: string | null;
  onMinistry?: (id: string | null) => void;
} & AnalyticsLinks) {
  const tab = TABS.find((t) => t.id === view) ?? TABS[0];
  const head: Head = (figs) => (
    <>
      <PageHead photo={SECTION_PHOTO.analytics} icon={ChartColumn} crumb={[tr('Analytics'), tab.label]} title={tr('Analytics')} lede={tab.lede}>
        {figs.length > 0 && (
          <div className={`an-figs n${figs.length}`}>
            {figs.map((f, i) => (
              <div key={i} className={`an-fig ${f.key ? 'is-key' : ''}`} title={f.title}>
                <span className="an-fig-label">{f.label}</span>
                <b className="num">{f.value}</b>
                {f.note && <span className="an-fig-note">{f.note}</span>}
              </div>
            ))}
          </div>
        )}
      </PageHead>
      <nav className="an-tabs" aria-label={tr('Analytics views')}>
        {TABS.map((t) => (
          <button key={t.id} aria-current={t.id === tab.id ? 'page' : undefined} onClick={() => onView(t.id)}>
            <t.icon size={15} strokeWidth={1.9} />
            {t.label}
          </button>
        ))}
      </nav>
    </>
  );
  return (
    <div className={`view analytics an-${tab.id}`}>
      {tab.id === 'benchmarking' && (
        <Ministries head={head} ministry={ministry ?? null} onMinistry={onMinistry} onOpenFile={onOpenFile} onOpenBrief={onOpenBrief} onOpenCase={onOpenCase} onOpenData={onOpenData} onOpenTenders={onOpenTenders} />
      )}
      {tab.id === 'rootcause' && <RootCause head={head} onOpenFile={onOpenFile} onOpenNetwork={onOpenNetwork} onOpenTenders={onOpenTenders} />}
      {tab.id === 'simulation' && <Simulation head={head} onOpenMethod={onOpenMethod} />}
    </div>
  );
}
