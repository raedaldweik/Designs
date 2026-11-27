'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  ChevronRight,
  CloudUpload,
  Database,
  Fingerprint,
  KeyRound,
  Link2,
  LoaderCircle,
  Mail,
  Play,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Table2,
  Target,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { Donut, type Segment } from '@/components/charts';
import { PipelineDiagram } from '@/components/PipelineDiagram';
import { UploadDropzone } from '@/components/UploadDropzone';
import { ActionChip, Card, CardHead, Chip, CountUp, Empty, InfoTag, SkeletonRows } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp, useAsync } from '@/lib/app-context';
import { useRunActions } from '@/lib/actions';
import { compact, cx, num, pct } from '@/lib/format';
import { CERTAINTY_LABEL, INFO_TYPES, OTHER_COLOR, STAGE_ROUTE, STATE_LABEL, infoTypeLabel, reached, stateTone } from '@/lib/meta';
import type { InfoType, PolicyRule } from '@/lib/types';

const REC_ICON: Partial<Record<InfoType, LucideIcon>> = {
  PERSON_NAME: UserRound,
  CUSTOM_SUBSCRIBER_ID: Link2,
  EMAIL_ADDRESS: Mail,
  CUSTOM_QATAR_ID: Fingerprint,
  CREDIT_CARD_NUMBER: KeyRound,
};

function pickRecommendations(rules: PolicyRule[]): PolicyRule[] {
  const sensitive = rules.filter((r) => r.info_type !== 'NON_SENSITIVE' && r.info_type !== 'FREE_TEXT');
  const rank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, NONE: 4 } as const;
  const sorted = [...sensitive].sort((a, b) => rank[a.severity] - rank[b.severity] || b.findings - a.findings);
  const out: PolicyRule[] = [];
  // show one example of each protection method first, like the storyboard
  for (const action of ['REDACT', 'HASH', 'ENCRYPT'] as const) {
    const hit = sorted.find((r) => r.action === action && !out.includes(r));
    if (hit) out.push(hit);
  }
  for (const r of sorted) {
    if (out.length >= 3) break;
    if (!out.includes(r)) out.push(r);
  }
  return out.slice(0, 3);
}

export default function HomePage() {
  const router = useRouter();
  const { run, runLoading, backend, setGuide } = useApp();
  const actions = useRunActions();
  const [hot, setHot] = useState<string | null>(null);

  const scanned = reached(run?.state, 'SCANNING');
  const proposed = reached(run?.state, 'POLICY_PROPOSED');
  const scanBucket = run?.state === 'SCANNING' ? Math.floor((run?.stats.records_scanned ?? 0) / 6000) : -1;

  const { data: overview } = useAsync(() => api.overview(), [run?.id, run?.state], backend === 'up');
  const { data: summary } = useAsync(
    () => api.findingsSummary(run!.id),
    [run?.id, run?.state, scanBucket],
    !!run && scanned && backend === 'up',
  );
  const { data: policy } = useAsync(() => api.policy(run!.id), [run?.id, run?.policy_version, run?.state], !!run && proposed);
  const { data: objectives } = useAsync(() => api.objectives(), [], backend === 'up');
  const { data: destinations } = useAsync(() => api.destinations(), [], backend === 'up');

  const source = useMemo(() => {
    const all = overview?.sources ?? [];
    return (run && all.find((s) => s.id === run.source.id)) || all.find((s) => s.id === 'seeded') || all[0] || null;
  }, [overview, run]);

  const segments: Segment[] = useMemo(() => {
    if (!summary || !scanned) return [];
    const owned = summary.by_info_type.filter((t) => INFO_TYPES[t.info_type]?.chart && t.findings > 0);
    const top = [...owned].sort((a, b) => b.findings - a.findings).slice(0, 5);
    const topKeys = new Set(top.map((t) => t.info_type));
    const other = summary.by_info_type.filter((t) => !topKeys.has(t.info_type)).reduce((a, t) => a + t.findings, 0);
    const segs: Segment[] = top.map((t) => ({
      key: t.info_type,
      label: infoTypeLabel(t.info_type),
      value: t.findings,
      color: INFO_TYPES[t.info_type].chart as string,
    }));
    if (other > 0) segs.push({ key: 'OTHER', label: 'Other', value: other, color: OTHER_COLOR });
    return segs;
  }, [summary, scanned]);
  const segTotal = segments.reduce((a, s) => a + s.value, 0);

  const recs = useMemo(() => (policy ? pickRecommendations(policy.rules) : []), [policy]);
  const stats = run?.stats;
  const objective = objectives?.find((o) => o.id === (run?.objective.id ?? 'churn_analytics'));
  const destActive = destinations?.find((d) => d.type === (run?.destination.type ?? 'sqlite'));

  const watchDemo = async () => {
    setGuide(true);
    if (!run || run.state === 'PUBLISHED' || run.state === 'CANCELLED' || run.state === 'FAILED') await actions.startDemo();
    else router.push('/pipeline');
  };

  return (
    <>
      {/* ───── hero ───── */}
      <section className="card hero" aria-label="Protecting what matters">
        <div className="hero-art" aria-hidden>
          <div className="sky" />
        </div>
        <div className="overline">OOREDOO DATA SHIELD</div>
        <h1>
          Protecting What
          <br />
          <em>Matters</em>
        </h1>
        <p className="lead">AI-assisted data discovery, classification and protection for a safer, smarter tomorrow.</p>
        <div className="hero-bottom">
        <div className="cta">
          <Link href="/sources" className="btn btn-primary btn-lg">
            Start New Scan <ArrowRight size={17} />
          </Link>
          <button className="btn btn-ghost btn-lg" onClick={watchDemo} disabled={actions.busy === 'demo' || backend !== 'up'}>
            {actions.busy === 'demo' ? <LoaderCircle size={16} className="spin" /> : <Play size={16} />}
            Watch Demo
          </button>
        </div>

        <div className="hero-metrics" aria-label="Latest run metrics">
          <div className="hero-metric">
            <span className="ico">
              <Database size={17} />
            </span>
            <div>
              <div className="k">Records scanned</div>
              {stats && stats.records_scanned > 0 ? (
                <div className="v">
                  <CountUp value={stats.records_scanned} />
                  {stats.records_scanned < stats.records_total && <small style={{ color: 'var(--muted)' }}>/ {num(stats.records_total)}</small>}
                </div>
              ) : (
                <div className="v idle">Not started</div>
              )}
            </div>
          </div>
          <div className="hero-metric">
            <span className="ico">
              <ShieldAlert size={17} />
            </span>
            <div>
              <div className="k"><span className="long">Records with findings</span><span className="short">With findings</span></div>
              {stats && stats.records_scanned > 0 ? (
                <div className="v">
                  <CountUp value={stats.records_with_findings} />
                  <small>({pct(stats.records_with_findings / Math.max(1, stats.records_scanned))})</small>
                </div>
              ) : (
                <div className="v idle">Not started</div>
              )}
            </div>
          </div>
          <div className="hero-metric">
            <span className="ico">
              <BadgeCheck size={17} />
            </span>
            <div>
              <div className="k"><span className="long">Validation checks passed</span><span className="short">Checks passed</span></div>
              {stats && stats.validation.total > 0 ? (
                <div className="v">
                  {num(stats.validation.passed)}
                  <small style={{ color: stats.validation.failed ? '#ff6b8f' : 'var(--success)' }}>/ {num(stats.validation.total)}</small>
                </div>
              ) : (
                <div className="v idle">Not run</div>
              )}
            </div>
          </div>
        </div>
        </div>
      </section>

      {/* ───── pipeline ───── */}
      <Card>
        <CardHead
          icon={ScanSearch}
          title="Data Protection Pipeline"
          sub="End-to-end workflow from data discovery to protected output."
          chip={
            run ? (
              <Chip tone={stateTone(run.state)} pulse={run.waiting_on.actor === 'system' && run.state !== 'PUBLISHED'}>
                {run.state === 'PUBLISHED' ? 'Completed' : STATE_LABEL[run.state]}
              </Chip>
            ) : (
              <Chip tone="muted">Not started</Chip>
            )
          }
          right={
            <Link href="/pipeline" className="link">
              View Details <ArrowRight size={14} />
            </Link>
          }
        />
        <div className="inset" style={{ margin: '14px 20px 18px' }}>
          <PipelineDiagram stages={run?.stages} onSelect={(s) => router.push(STAGE_ROUTE[s.key])} />
        </div>
      </Card>

      {/* ───── source · overview · recommendations ───── */}
      <div className="home-row">
        <Card>
          <CardHead
            icon={Database}
            title="Data Source"
            right={
              source && (
                <span className="cq-hide-262">
                  <Chip tone="info">{source.engine_label}</Chip>
                </span>
              )
            }
          />
          <div className="card-body" style={{ paddingTop: 12 }}>
            {!source ? (
              <SkeletonRows rows={6} />
            ) : (
              <>
                <div className="src-name">{source.name}</div>
                <div className="src-meta tnum">
                  {num(source.table_count)} {source.kind === 'upload' ? 'sheets' : 'tables'} &nbsp;•&nbsp; {num(source.row_count)} records
                </div>
                <ul className="tbl-list inset">
                  {source.tables.slice(0, 5).map((t) => (
                    <li key={t.name}>
                      <Link href={`/explorer?source=${source.id}&table=${encodeURIComponent(t.name)}`}>
                        <Table2 size={15} />
                        <span className="mono ellipsis" style={{ fontSize: 12 }}>
                          {t.name}
                        </span>
                        <span className="cnt">{num(t.row_count)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
                  <Link href={`/explorer?source=${source.id}`} className="btn btn-ghost btn-sm">
                    View Schema <ChevronRight size={14} />
                  </Link>
                </div>
              </>
            )}
          </div>
        </Card>

        <Card>
          <CardHead
            icon={ShieldCheck}
            iconTone="plain"
            title="Sensitive Data Overview"
            right={
              <Link href="/pipeline?tab=discovery" className="link" aria-label="Findings by infoType">
                <span className="cq-hide-345">By InfoType</span> <ArrowRight size={14} />
              </Link>
            }
          />
          {segments.length === 0 ? (
            <Empty icon={ScanSearch} title={run && run.state === 'SCANNING' ? 'Scanning…' : 'No scan results yet'}>
              {runLoading
                ? 'Loading the latest run…'
                : 'Findings by infoType appear here from the real scan — nothing is pre-computed.'}
            </Empty>
          ) : (
            <>
              <div className="inset overview-body">
                <Donut segments={segments} size={126} thickness={14} hot={hot} onHot={setHot} label="Share of findings by infoType">
                  <div className="big">{compact(segTotal)}</div>
                  <div className="cap">findings</div>
                </Donut>
                <div className="legend" role="list">
                  {segments.map((s) => (
                    <div
                      key={s.key}
                      role="listitem"
                      className={cx('legend-row', hot === s.key && 'hot')}
                      onMouseEnter={() => setHot(s.key)}
                      onMouseLeave={() => setHot(null)}
                    >
                      <i className="dot" style={{ background: s.color }} />
                      <span className="name">{s.label}</span>
                      <span className="v">{num(s.value)}</span>
                      <span className="p">{pct(s.value / Math.max(1, segTotal))}</span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="overview-foot">
                <b>{pct((stats?.records_with_high_risk ?? 0) / Math.max(1, stats?.records_scanned ?? 1))}</b> of scanned records hold a
                high- or critical-severity identifier · {num(stats?.info_types_detected)} infoTypes across{' '}
                {num(stats?.fields_with_findings)} fields.
              </p>
            </>
          )}
        </Card>

        <Card>
          <CardHead
            icon={Sparkles}
            iconTone="ai"
            title="AI Recommendations"
            right={
              <Link href="/review" className="link" aria-label="View all recommendations">
                <span className="cq-hide-292">View All</span> <ArrowRight size={14} />
              </Link>
            }
          />
          {recs.length === 0 ? (
            <Empty icon={Sparkles} title="No plan proposed yet">
              A protection plan is proposed after the scan and always needs analyst approval.
            </Empty>
          ) : (
            <div className="rec-list">
              {recs.map((r) => {
                const Icon = REC_ICON[r.info_type] ?? ShieldCheck;
                return (
                  <Link key={r.id} href={`/review?rule=${r.id}`} className="rec">
                    <span className="ico">
                      <Icon size={18} strokeWidth={1.7} />
                    </span>
                    <div className="grow">
                      <div className="ttl">
                        <span className="ellipsis">{INFO_TYPES[r.info_type]?.name ?? r.info_type}</span>
                        <ActionChip action={r.action} />
                      </div>
                      <div className="why">{r.explanation}</div>
                      <div className="conf">
                        {CERTAINTY_LABEL[r.certainty]} · {num(r.findings)} findings
                      </div>
                    </div>
                    <ChevronRight size={16} />
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* ───── upload · destination · art ───── */}
      <div className="home-row bottom">
        <Card>
          <CardHead
            icon={CloudUpload}
            title={
              <>
                Upload a File <span className="muted" style={{ fontWeight: 400 }}>(Optional)</span>
              </>
            }
            sub="Try a novel synthetic spreadsheet — same engine, no canned results."
          />
          <div className="card-body">
            <UploadDropzone compact onUploaded={(s) => router.push(`/sources?source=${s.id}`)} />
          </div>
        </Card>

        <Card>
          <CardHead icon={Target} title="Destination" />
          <div className="dest-row">
            <span className="ico">
              <Database size={18} />
            </span>
            <div className="grow">
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>{run?.objective.label ?? objective?.label ?? 'Customer Churn Analytics'}</div>
              <div className="muted clamp-2" style={{ fontSize: 12.5, marginTop: 2 }}>
                {objective?.description ?? 'Protected analytics on pseudonymised customer data.'}
              </div>
            </div>
          </div>
          <div className="card-body" style={{ paddingTop: 12 }}>
            <div className="inset row between" style={{ padding: '9px 12px', fontSize: 12.5 }}>
              <span className="mono ellipsis">
                {run ? `${run.destination.label} · ${run.destination.dataset}` : `${destActive?.label ?? 'SQLite (protected)'} · ${objective?.default_dataset ?? 'churn_analytics'}`}
              </span>
              <Chip tone={(run?.destination.status ?? destActive?.status) === 'active' ? 'ok' : 'muted'}>
                {(run?.destination.status ?? destActive?.status) === 'active' ? 'Active' : 'Not configured'}
              </Chip>
            </div>
            <div className="row between" style={{ marginTop: 12 }}>
              <span className="hint">BigQuery is optional and shown as not configured until it is.</span>
              <Link href="/sources#destination" className="btn btn-ghost btn-sm">
                Configure
              </Link>
            </div>
          </div>
        </Card>

        <Card className="art-tile" lift>
          <div className="img" role="img" aria-label="Concept artwork of a protected data centre" />
          <div className="cap">
            <span style={{ whiteSpace: 'nowrap' }}>Secure infrastructure</span>
            <Chip tone="warn" title="The on-premises boundary is simulated in this demo">Simulated</Chip>
          </div>
        </Card>
      </div>
    </>
  );
}
