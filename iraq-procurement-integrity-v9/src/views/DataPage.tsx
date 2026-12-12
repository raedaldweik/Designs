import { Combine, Database, ShieldCheck, Table2, Workflow } from 'lucide-react';
import { Metric, PageHead } from '../components/ui';
import { GCP } from '../data/imaging';
import { DATASET_IDS, TABLES, TOTAL_ROWS } from '../data/foundation';
import { tr } from '../lib/i18n';
import { DATA_VIEWS, useNav, type DataView, type Query } from '../lib/route';
import { Lineage } from './data/Lineage';
import { Tables } from './data/Tables';
import { Matching } from './data/Matching';
import { Governance } from './data/Governance';

const VIEWS: { v: DataView; label: string; icon: typeof Database }[] = [
  { v: 'lineage', label: tr('Lineage'), icon: Workflow },
  { v: 'tables', label: tr('Tables and query'), icon: Table2 },
  { v: 'matching', label: tr('Record matching'), icon: Combine },
  { v: 'governance', label: tr('Access and audit'), icon: ShieldCheck },
];

const HEAD: Record<DataView, { title: string; lede: string }> = {
  lineage: {
    title: tr('Data foundation'),
    lede: tr('Ministry systems and scanned files land in Cloud Storage, are read into fields, and are joined in BigQuery, where every page of this app reads them.'),
  },
  tables: {
    title: tr('Tables and query'),
    lede: tr('Four datasets in BigQuery, and the query that sets the T-1162 bid against nine comparable contracts.'),
  },
  matching: {
    title: tr('Record matching'),
    lede: tr('One company spelled six ways in Arabic and English, resolved into one record with the identifiers that join it.'),
  },
  governance: {
    title: tr('Access and audit'),
    lede: tr('Who may see what, enforced in BigQuery by role, by ministry and by column, and every query logged.'),
  },
};

/** The data behind every page: where it comes from, how it is stored and queried, matched and governed. */
export function DataPage({ view }: { view: DataView; q: Query }) {
  const { stay } = useNav();
  const cur = VIEWS.find((x) => x.v === view) ?? VIEWS[0];
  const head = HEAD[cur.v];
  return (
    <div className={`view dt9 is-${cur.v}`}>
      <PageHead icon={Database} crumb={[tr('Data'), cur.label]} title={head.title} lede={head.lede}>
        <Metric label={tr('Datasets')} value={DATASET_IDS.length} />
        <Metric label={tr('Tables')} value={TABLES.length} />
        <Metric
          label={tr('Table rows')}
          value={
            <>
              {(TOTAL_ROWS / 1e6).toFixed(1)}
              <small className="unit">{tr('M')}</small>
            </>
          }
        />
        <Metric label={tr('Region')} value={<span className="dt9-mono dt9-region">{GCP.region}</span>} />
      </PageHead>

      <nav className="an-tabs dt9-tabs" aria-label={tr('Data views')}>
        {VIEWS.map(({ v, label, icon: I }) => (
          <button key={v} aria-current={v === cur.v ? 'page' : undefined} onClick={() => stay('data', v === DATA_VIEWS[0] ? null : v)}>
            <I size={15} strokeWidth={1.9} />
            {label}
          </button>
        ))}
      </nav>

      {cur.v === 'lineage' && <Lineage />}
      {cur.v === 'tables' && <Tables />}
      {cur.v === 'matching' && <Matching />}
      {cur.v === 'governance' && <Governance />}
    </div>
  );
}
