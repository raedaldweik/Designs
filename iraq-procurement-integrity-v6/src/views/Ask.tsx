import { MessagesSquare } from 'lucide-react';
import { PageHead } from '../components/ui';
import { SECTION_PHOTO } from '../data/photos';
import { tr } from '../lib/i18n';
import type { Query } from '../lib/route';
/** Questions in Arabic or English, answered with charts and sources. Placeholder until built. */
export function Ask({ q }: { q: Query }) {
  return (
    <div className="view ask">
      <PageHead photo={SECTION_PHOTO.ask} icon={MessagesSquare} crumb={[tr('Ask')]} title={tr('Ask')} lede="Placeholder: being built." />
    </div>
  );
}
