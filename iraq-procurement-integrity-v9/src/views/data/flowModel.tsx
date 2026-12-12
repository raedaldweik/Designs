import {
  Bot, Building2, Combine, Database, FileSearch, FileText, Image as ImageIcon, Landmark, LayoutDashboard, MessagesSquare, Satellite, ScanText, Server, ShieldCheck, TrendingUp, Waypoints, Download,
} from 'lucide-react';
import { SOURCES, type Source } from '../../data/spend';
import { OUT_IDS, OUTPUTS, SOURCE_STEPS, STEP_IDS, type OutId, type StepId } from '../../data/foundation';
import { HERO_ID } from '../../data/tenders';
import { WASIT } from '../../data/story';
import { AR } from '../../lib/i18n';
import { fmtInt } from '../../lib/format';
import type { Query, Tab } from '../../lib/route';

/** One node of the flow: a source, a step, or a page that uses the joined record. */
export type NodeKey = `src.${string}` | `step.${StepId}` | `out.${OutId}`;
export const kindOf = (k: NodeKey) => k.split('.')[0] as 'src' | 'step' | 'out';
export const idOf = (k: NodeKey) => k.slice(k.indexOf('.') + 1);
export const isNode = (k: string | undefined): k is NodeKey => {
  if (!k) return false;
  const [kind, id] = [k.split('.')[0], k.slice(k.indexOf('.') + 1)];
  if (kind === 'src') return SOURCES.some((s) => s.id === id);
  if (kind === 'step') return (STEP_IDS as string[]).includes(id);
  if (kind === 'out') return (OUT_IDS as string[]).includes(id);
  return false;
};

export const SRC_ICON: Record<Source['kind'], typeof Server> = { system: Server, documents: FileText, imagery: ImageIcon, registry: Building2, bank: Landmark };
export const STEP_ICON: Record<StepId, typeof Server> = { ingest: Download, quality: ShieldCheck, extract: ScanText, match: Combine, join: Database };
export const OUT_ICON: Record<OutId, typeof Server> = { overview: LayoutDashboard, spending: TrendingUp, projects: Satellite, tenders: FileSearch, suppliers: Waypoints, ask: MessagesSquare, agents: Bot };

/** where each page opens: the Wasit record wherever the page can show it */
export const OUT_TO: Record<OutId, { tab: Tab; id?: string; sub?: string; q?: Query }> = {
  overview: { tab: 'overview' },
  spending: { tab: 'spending' },
  projects: { tab: 'projects', id: WASIT.project },
  tenders: { tab: 'tender', id: HERO_ID, sub: 'bids' },
  suppliers: { tab: 'networks' },
  ask: { tab: 'ask', q: { q: 'exposure' } },
  agents: { tab: 'agents', q: { run: 'wasit' } },
};

/** the path of certificate 6: the scan, every step, and three pages */
export const WASIT_SOURCE = 'docs';
export const WASIT_OUTS: OutId[] = ['projects', 'ask', 'agents'];

/** what lights up when a node is pointed at or chosen; null lights nothing and dims nothing */
export type Lit = { lanes: Set<string>; steps: Set<StepId>; outs: Set<OutId> } | null;

const outsFed = (lanes: Set<string>) => new Set(OUT_IDS.filter((o) => OUTPUTS[o].feeds.some((s) => lanes.has(s))));

export function litOf(k: NodeKey | 'wasit' | null): Lit {
  if (!k) return null;
  if (k === 'wasit') return { lanes: new Set([WASIT_SOURCE]), steps: new Set(STEP_IDS), outs: new Set(WASIT_OUTS) };
  const id = idOf(k);
  const kind = kindOf(k);
  if (kind === 'src') {
    const lanes = new Set([id]);
    return { lanes, steps: new Set(SOURCE_STEPS[id]), outs: outsFed(lanes) };
  }
  if (kind === 'step') {
    if (id === 'join') return null;
    const lanes = new Set(SOURCES.filter((s) => SOURCE_STEPS[s.id].includes(id as StepId)).map((s) => s.id));
    return { lanes, steps: new Set([id as StepId, 'join']), outs: outsFed(lanes) };
  }
  const feeds = OUTPUTS[id as OutId].feeds;
  return { lanes: new Set(feeds), steps: new Set(feeds.flatMap((s) => SOURCE_STEPS[s])), outs: new Set([id as OutId]) };
}

/** IQD 900,000,000 · 900,000,000 د.ع */
export const iqdFull = (n: number) => (AR ? `${fmtInt(n)} د.ع` : `IQD ${fmtInt(n)}`);
