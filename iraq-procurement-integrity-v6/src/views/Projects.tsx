import { Satellite } from 'lucide-react';
import { PageHead } from '../components/ui';
import { SECTION_PHOTO } from '../data/photos';
import { tr } from '../lib/i18n';
import type { Query } from '../lib/route';
/** Public projects and what satellite imagery shows of them. Placeholder until built. */
export function Projects({ id, q }: { id: string | null; q: Query }) {
  return (
    <div className="view projects">
      <PageHead photo={SECTION_PHOTO.projects} icon={Satellite} crumb={[tr('Projects')]} title={tr('Projects')} lede="Placeholder: being built." />
    </div>
  );
}
