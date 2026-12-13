/**
 * A live answer. The backend sends what the model and its tools produced as plain JSON; this turns it into the
 * same Reply the page draws for a prepared answer, so a live answer has the same figures, chart, table, sources
 * and queries.
 */
import type { BarsSpec } from '../../data/answers';
import type { Place } from '../../data/tour';
import { daysLong, fmtInt, iqd, iqdBare } from '../../lib/format';
import type { Lang } from '../../data/answers';
import { AR } from '../../lib/i18n';
import type { ChatChart, LineSpec, Reply } from './engine';

type Unit = 'iqd_bn' | 'percent' | 'count' | 'index' | 'days' | 'number';
type ServerChart = {
  title: string; type: 'bars' | 'line'; measure?: string; unit: Unit;
  rows?: { label: string; value: number; tender_id?: string }[];
  x?: string[]; series?: { label: string; values: number[] }[];
};
export type ServerReply = {
  text: string;
  figures: { label: string; value: string; note?: string }[];
  chart: ServerChart | null;
  table: { head: string[]; rows: string[][] } | null;
  tableTitle?: string | null;
  sql: { title: string; sql: string; rows: number; mb: number; s: number }[];
  tables: string[];
  steps: string[];
  agents: string[];
  cites: { n: number; name: string; note: string }[];
  links: { label: string; page: string; id?: string }[];
  follow: string[];
  live: NonNullable<Reply['live']>;
};

const trim = (v: number) => String(parseFloat(v.toFixed(Math.abs(v) < 10 ? 1 : 0)));
const FMT: Record<Unit, (v: number) => string> = {
  iqd_bn: (v) => iqd(v),
  percent: (v) => `${trim(v)}%`,
  count: (v) => fmtInt(v),
  index: (v) => String(Math.round(v)),
  days: (v) => daysLong(Math.round(v)),
  number: (v) => (Math.abs(v) >= 1000 ? fmtInt(v) : trim(v)),
};
const COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];

function placeOf(l: { page: string; id?: string }): Place {
  if (l.page === 'tender' && l.id) return { tab: 'tender', id: l.id };
  if (l.page === 'project' && l.id) return { tab: 'projects', id: l.id };
  if (l.page === 'projects' || l.page === 'project') return { tab: 'projects' };
  if (l.page === 'suppliers') return { tab: 'networks' };
  if (l.page === 'spending') return { tab: 'spending' };
  if (l.page === 'overview') return { tab: 'overview' };
  return { tab: 'tender' };
}

function chartOf(c: ServerChart | null): ChatChart | undefined {
  if (!c) return undefined;
  const fmt = FMT[c.unit] ?? FMT.number;
  if (c.type === 'line' && c.x && c.series?.length && c.x.length > 1) {
    const all = c.series.flatMap((s) => s.values);
    const hi = Math.max(...all);
    const lo = Math.min(...all);
    const series = c.series.map((s, i) => ({ key: String(i), label: s.label, values: c.x!.map((_, j) => s.values[j] ?? 0), color: COLORS[i % COLORS.length] }));
    const spec: LineSpec = { kind: 'lines', months: c.x, series, fmt, axis: c.unit === 'iqd_bn' ? (v) => fmtInt(v) : fmt, min: lo >= 0 ? 0 : lo, max: hi * 1.1 || 1 };
    return { title: c.title, spec, legend: series.map((s) => ({ label: s.label, color: s.color })) };
  }
  if (!c.rows?.length) return undefined;
  const spec: BarsSpec = {
    kind: 'bars',
    rows: c.rows.map((r, i) => ({ key: `${i}`, label: r.label, value: r.value, to: r.tender_id ? { tab: 'tender', id: r.tender_id } : undefined })),
    a: c.unit === 'iqd_bn' ? `${c.measure || c.title} · ${AR ? 'د.ع' : 'IQD'}` : c.measure || c.title,
    // the value column is narrow: the currency is said once, in its heading
    fmt: c.unit === 'iqd_bn' ? iqdBare : fmt,
  };
  return { title: c.title, spec };
}

export function toReply(r: ServerReply, lang: Lang): Reply {
  const chart = chartOf(r.chart);
  const table = r.table?.rows.length ? { head: r.table.head, rows: r.table.rows, wide: r.table.head.length > 4 } : undefined;
  return {
    kind: 'answer',
    text: r.text,
    figures: r.figures,
    chart,
    table,
    tableFirst: !chart,
    tableTitle: r.tableTitle ?? undefined,
    sql: r.sql,
    tables: r.tables,
    steps: r.steps,
    agents: r.agents,
    cites: r.cites,
    actions: r.links.map((l) => ({ label: l.label, to: placeOf(l) })),
    follow: r.follow.map((text) => ({ text, lang })),
    live: r.live,
  };
}
