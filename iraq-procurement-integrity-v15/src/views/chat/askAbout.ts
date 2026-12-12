import { T1162 } from '../../data/imaging';
import { L } from '../../lib/i18n';

/** The Ask query that starts a conversation about one tender: T-1162 has its prepared answer, the rest are asked by number. */
export const askAbout = (id: string): Record<string, string> =>
  id === T1162.id ? { q: 'imaging' } : { t: L(`Tell me about tender ${id}`, `حدّثني عن المناقصة ${id}`) };
