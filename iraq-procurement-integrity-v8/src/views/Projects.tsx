import { projectById } from '../data/spend';
import type { Query } from '../lib/route';
import { ProjectDetail } from './projects/ProjectDetail';
import { ProjectList } from './projects/ProjectList';

/** Public projects and what satellite imagery shows of them: the national picture, or one project's site. */
export function Projects({ id, q }: { id: string | null; q: Query }) {
  const p = id ? projectById(id) : undefined;
  // keyed by project, so moving to another project starts at its latest scene
  return p ? <ProjectDetail key={p.id} p={p} /> : <ProjectList q={q} />;
}
