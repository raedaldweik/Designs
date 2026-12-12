import { ScanText } from 'lucide-react';
import { PageHead } from '../components/ui';
import { tr } from '../lib/i18n';
import type { Query } from '../lib/route';

/** Document intelligence: the Arabic tender documents of T-1162, read, cited and compared. (Placeholder.) */
export function Documents({ doc, view, q }: { doc: string | null; view: string | null; q: Query }) {
  void doc;
  void view;
  void q;
  return (
    <div className="view v9-docs">
      <PageHead icon={ScanText} crumb={[tr('Documents')]} title={tr('Document intelligence')} />
    </div>
  );
}
