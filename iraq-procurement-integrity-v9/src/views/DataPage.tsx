import { Blocks, Combine, Database, ScanText, Workflow } from 'lucide-react';
import { Metric, PageHead } from '../components/ui';
import { SECTION_PHOTO } from '../data/photos';
import { tr } from '../lib/i18n';
import { useNav, type DataView, type Query } from '../lib/route';
import { Sources } from './data/Sources';
import { Reading } from './data/Reading';
import { Matching } from './data/Matching';
import { Uses } from './data/Uses';

const VIEWS: { v: DataView; label: string; icon: typeof Database }[] = [
  { v: 'sources', label: tr('Data flow'), icon: Workflow },
  { v: 'reading', label: tr('Reading documents'), icon: ScanText },
  { v: 'matching', label: tr('Matching records'), icon: Combine },
  { v: 'uses', label: tr('Other uses'), icon: Blocks },
];

const HEAD: Record<DataView, { title: string; lede: string }> = {
  sources: {
    title: tr('Data foundation'),
    lede: tr('10 government systems, checked, read and matched each morning into one record that every page uses.'),
  },
  reading: {
    title: tr('Reading documents'),
    lede: tr('Arabic paperwork, typed or handwritten, read into fields that keep a link to where they were read.'),
  },
  matching: {
    title: tr('Matching records'),
    lede: tr('One company spelled many ways, in Arabic and English, matched into one record with its evidence.'),
  },
  uses: {
    title: tr('Other uses'),
    lede: tr('The same sources, checks and models could serve other parts of government. Examples for discussion.'),
  },
};

/** Where the data comes from and how it is made usable: the sources, reading, matching and other uses. */
export function DataPage({ view, q }: { view: DataView; q: Query }) {
  const { stay } = useNav();
  const cur = VIEWS.find((x) => x.v === view) ?? VIEWS[0];
  const head = HEAD[cur.v];
  return (
    <div className={`view datapage is-${cur.v}`}>
      <PageHead photo={SECTION_PHOTO.data} icon={Database} crumb={[tr('Data'), cur.label]} title={head.title} lede={head.lede}>
        <Metric label={tr('Systems joined')} value="10" />
        <Metric label={tr('Pages read in 2026')} value={tr('1.24 M')} />
        <Metric label={tr('Companies matched')} value="63,000" />
        <Metric
          label={tr('Refreshed')}
          value={
            <>
              06:00<small className="unit">{tr('today')}</small>
            </>
          }
        />
      </PageHead>

      <nav className="an-tabs dt-tabs" aria-label={tr('Data views')}>
        {VIEWS.map(({ v, label, icon: I }) => (
          <button
            key={v}
            aria-current={v === cur.v ? 'page' : undefined}
            onClick={() => stay('data', v === 'sources' ? null : v)}
          >
            <I size={15} strokeWidth={1.9} />
            {label}
          </button>
        ))}
      </nav>

      {cur.v === 'sources' && <Sources q={q} />}
      {cur.v === 'reading' && <Reading />}
      {cur.v === 'matching' && <Matching />}
      {cur.v === 'uses' && <Uses />}
    </div>
  );
}
