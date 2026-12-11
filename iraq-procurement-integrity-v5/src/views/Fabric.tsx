import { useState, type CSSProperties, type FocusEvent, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  CircleCheck,
  CircleDashed,
  Clock3,
  Contrast,
  Database,
  FileSearch,
  Info,
  Layers,
  ListChecks,
  ListFilter,
  Minus,
  ScrollText,
  SearchCheck,
  SlidersHorizontal,
  UserCheck,
  Workflow,
  X,
} from "lucide-react";
import { MinistryLogo } from "../components/ministry";
import {
  AiTag,
  Empty,
  ImplTag,
  Metric,
  PageHead,
  Panel,
  Rich,
  Seg,
  SimTag,
  useTip,
  type AiKind,
} from "../components/ui";
import {
  ACCESS_ACT,
  ACCESS_LOG,
  COMMITTEE,
  COVERAGE,
  COVERAGE_FLOOR,
  COVERAGE_OVERALL,
  coverageOf,
  FEED_KEYS,
  FEED_NOTE,
  FEED_STATE,
  FEEDS,
  gapsOf,
  GUARDRAILS,
  LEDGER,
  LEGAL,
  MODELS,
  PAY_FEED,
  PERMISSIONS,
  PIPELINE,
  recordLabel,
  recordNeeded,
  RETENTION,
  ROLE_RULES,
  ROLES,
  SOURCES,
  type FeedState,
  type RecordType,
  type RuleLink,
  HOSTING,
  AVAIL,
} from "../data/fabric";
import {
  BANDS,
  FAMILY_LABEL,
  FAMILY_ORDER,
  familyOf,
  indicatorById,
  INDICATORS,
  METHOD_LABEL,
  PHASE_LABEL,
  PHASES,
  reviewedOf,
  SCORING,
  settingOf,
  TOTAL_FLAGS,
  TOTAL_REVIEWED,
  UPHELD_OVERALL,
  upheldOf,
  type Method,
  type Phase,
} from "../data/indicators";
import { ministryById } from "../data/ministries";
import { HERO, HERO_ID, TENDERS, tenderById } from "../data/tenders";
import {
  ago,
  arCount,
  fmtInt,
  fmtPct,
  SEV_LABEL,
  sevOf,
  stamp,
} from "../lib/format";
import { AR, L, tr } from "../lib/i18n";
import { OFFICER } from "../lib/session";
import { SECTION_PHOTO } from "../data/photos";
import {
  IndicatorSettings,
  NEXT_SITTING,
  OPEN_PROPOSALS,
  showSetting,
  signed,
  type Proposal,
} from "./IndicatorSettings";

export type FabricView = "indicators" | "data" | "architecture";
export const FABRIC_VIEWS: FabricView[] = [
  "indicators",
  "data",
  "architecture",
];

/** the section carries one name in the navigation, the breadcrumb and the page title */
const SECTION = L("Method", "المنهجية");

const TABS: {
  id: FabricView;
  label: string;
  icon: typeof Layers;
  lede: string;
}[] = [
  {
    id: "indicators",
    label: tr("Indicator library"),
    icon: ListChecks,
    lede: tr(
      "{n} indicators across six procurement stages, with the share upheld on review. Each one opens its threshold and back-test.",
      { n: INDICATORS.length },
    ),
  },
  {
    id: "data",
    label: tr("Data coverage"),
    icon: Database,
    lede: tr(
      "The record types each ministry supplies, how current they are, and which indicators the gaps leave out.",
    ),
  },
  {
    id: "architecture",
    label: tr("Architecture"),
    icon: Workflow,
    lede: tr(
      "Processing stages, hosting and data residency, roles and permissions, the legal basis, the models and what runs in this build.",
    ),
  },
];

const KIND: Record<Method, AiKind> = {
  rule: "sql",
  stat: "sql",
  ml: "ml",
  graph: "graph",
  genai: "genai",
};
const METHOD_ORDER: Method[] = ["rule", "stat", "ml", "graph", "genai"];
const KINDS = [...new Set(SOURCES.map((s) => s.kind))];
const raisedIn = (p: Phase) =>
  INDICATORS.filter((i) => i.phase === p).reduce((a, i) => a + i.count, 0);
const MAX_PHASE = Math.max(...PHASES.map(raisedIn));
const STATE_ORDER: FeedState[] = ["ok", "late", "part", "none"];
const STATE_ICON = {
  ok: CircleCheck,
  late: Clock3,
  part: Contrast,
  none: CircleDashed,
} as const;
const RULE_ICON: Record<RuleLink, typeof Layers> = {
  worklist: SearchCheck,
  decisions: UserCheck,
  file: FileSearch,
  audit: ScrollText,
};
/** how many tenders in the sample worklist carry each indicator */
const IN_SAMPLE: Record<string, number> = Object.fromEntries(
  INDICATORS.map((i) => [
    i.id,
    TENDERS.filter((t) => t.flags.includes(i.id)).length,
  ]),
);
const LOW = COVERAGE.filter((c) => coverageOf(c.feeds) < COVERAGE_FLOOR);
/** the indicators calculated from one record type */
const FED_BY = (r: RecordType) => INDICATORS.filter((i) => recordNeeded(i.id) === r);
/** Four to a row, or three where four would leave one card alone on the last row. */
const colsFor = (n: number) => (n > 1 && n % 4 === 1 ? 3 : 4);
/** where a tooltip opens for a mark reached by keyboard: over its middle */
const above = (e: FocusEvent<Element> | Element) => {
  const r = ("currentTarget" in e ? e.currentTarget : e).getBoundingClientRect();
  return { clientX: r.left + r.width / 2, clientY: r.top };
};
/** "3 indicators" · "3 مؤشرات" */
const indicators = (n: number) =>
  AR
    ? arCount(n, "مؤشر واحد", "مؤشران", "مؤشرات", "مؤشراً")
    : `${n} ${n === 1 ? "indicator" : "indicators"}`;

/** Threshold changes waiting for the committee. Kept for the sitting, so they are still there after leaving the page. */
let PROPOSALS: Record<string, Proposal> = Object.fromEntries(
  OPEN_PROPOSALS.map((p) => [p.id, p]),
);

/**
 * Method and data. Three questions, in the order a reader asks them:
 * what is checked, which records it rests on, and how it is built.
 */
export function Fabric({
  view,
  onView,
  onOpenFile,
  onOpenTenders,
  onOpenCase,
}: {
  view: FabricView;
  onView: (v: FabricView) => void;
  onOpenFile: (tid: string) => void;
  onOpenTenders: (scope: Record<string, string>) => void;
  onOpenCase?: (caseId?: string | null, view?: string | null) => void;
}) {
  const tab = TABS.find((t) => t.id === view) ?? TABS[0];
  const [mode, setMode] = useState<"what" | "gcp">("what");
  const [open, setOpen] = useState<string | null>(null);
  const [sent, setSent] = useState(PROPOSALS);
  const [method, setMethod] = useState<Method | "all">("all");
  const [phase, setPhase] = useState<Phase | "all">("all");
  const live = LEDGER.filter((l) => l.live).length;
  const tip = useTip();
  const [hot, setHot] = useState<string | null>(null); // the part of the worked example in view
  /** Hover and keyboard focus open the same tooltip. */
  const tipOn = (node: ReactNode) => ({
    onMouseMove: (e: { clientX: number; clientY: number }) => tip.show(e, node),
    onMouseLeave: tip.hide,
    onFocus: (e: FocusEvent<Element>) => tip.show(above(e), node),
    onBlur: tip.hide,
  });
  /** the access log sample, on the architecture tab */
  const toLog = () => {
    onView("architecture");
    setTimeout(() => document.getElementById("fb-access")?.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
  };

  const keep = (next: Record<string, Proposal>) => {
    PROPOSALS = next;
    setSent(next);
  };
  const withdraw = (id: string) =>
    keep(Object.fromEntries(Object.entries(sent).filter(([k]) => k !== id)));
  const queue = Object.values(sent).sort((a, b) => b.at - a.at);

  const shown = INDICATORS.filter(
    (i) =>
      (method === "all" || i.method === method) &&
      (phase === "all" || i.phase === phase),
  );
  const filtered = method !== "all" || phase !== "all";
  const clear = () => {
    setMethod("all");
    setPhase("all");
  };
  const follow = (to: RuleLink) => {
    if (to === "worklist") onOpenTenders({});
    else if (to === "file") onOpenFile(HERO_ID);
    else onOpenCase?.(HERO.caseId, to);
  };
  const hero = tenderById(HERO_ID)!;
  const committee = ROLES.find((r) => r.id === "committee")!;
  const sum: { id: string; pts: number; name: string; src: string; how?: Method }[] = [
    {
      id: "base",
      pts: HERO.base,
      name: tr("Baseline"),
      src: tr("Set by its ministry and value band"),
    },
    ...HERO.drivers.map((d) => ({
      id: d.id,
      pts: d.pts,
      name: indicatorById(d.id).name,
      src: d.note,
      how: indicatorById(d.id).method,
    })),
  ];
  const termTip = (t: (typeof sum)[number]) => (
    <>
      <b>{t.name}</b>
      <div className="tip-row">
        <span>{tr("Points")}</span>
        <span>{t.pts}</span>
      </div>
      {t.how && (
        <div className="tip-row">
          <span>{tr("Method")}</span>
          <span>{METHOD_LABEL[t.how]}</span>
        </div>
      )}
      <div style={{ color: "var(--text-2)" }}>{t.src}</div>
      {t.how && <div className="tip-hint">{tr("Select to open the indicator")}</div>}
    </>
  );
  /** a term of the worked example: its tooltip opens over its part of the bar */
  const termAt = (id: string) => document.querySelector(`[data-seg="${id}"]`);

  return (
    <div className="view fabric">
      <PageHead
        photo={SECTION_PHOTO.fabric}
        icon={Layers}
        crumb={[SECTION, tab.label]}
        title={tr("Method and data sources")}
        lede={tab.lede}
      >
        <Metric label={tr("Indicators")} value={INDICATORS.length} />
        <Metric label={tr("Upheld on review")} value={fmtPct(UPHELD_OVERALL)} />
        <Metric
          label={tr("Record coverage")}
          value={fmtPct(COVERAGE_OVERALL)}
        />
      </PageHead>
      <nav className="an-tabs" aria-label={tr("Methodology views")}>
        {TABS.map((t) => (
          <button
            key={t.id}
            aria-current={t.id === tab.id ? "page" : undefined}
            onClick={() => onView(t.id)}
          >
            <t.icon size={15} strokeWidth={1.9} />
            {t.label}
          </button>
        ))}
      </nav>

      {tab.id === "indicators" && (
        <>
          {/* ── how a score is made: the rule, then one tender worked through ── */}
          <Panel
            className="fb-card fb-score"
            serif
            title={tr("How a score is made")}
            sub={tr("The same arithmetic on every tender, from 0 to {n}", {
              n: SCORING.cap,
            })}
          >
            <div className="fb-score-in">
              <ol className="fb-steps">
                <li>
                  <span className="fb-n num">1</span>
                  <div>
                    <b>{tr("Baseline")}</b>
                    <p>
                      {tr(
                        "Every tender starts at {a} to {b} points, set by its ministry and value band.",
                        { a: SCORING.baseMin, b: SCORING.baseMax },
                      )}
                    </p>
                  </div>
                </li>
                <li>
                  <span className="fb-n num">2</span>
                  <div>
                    <b>{tr("Indicator points")}</b>
                    <p>
                      {tr(
                        "Each indicator that fires adds points. The further the tender is past the indicator's threshold, the more it adds, up to {n} for one indicator.",
                        { n: SCORING.perIndicator },
                      )}
                    </p>
                  </div>
                </li>
                <li>
                  <span className="fb-n num">3</span>
                  <div>
                    <b>{tr("Ceiling and band")}</b>
                    <p>
                      {tr(
                        "The total stops at {n}. Its band sets the order of review. A band is not a finding.",
                        { n: SCORING.cap },
                      )}
                    </p>
                    <ul className="fb-bands">
                      {BANDS.map((b) => (
                        <li key={b.sev}>
                          <span className={`chip sev ${b.sev}`}>
                            {SEV_LABEL[b.sev]}
                          </span>
                          <span className="num en">
                            {b.from}–{b.to}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              </ol>

              <div className="fb-ex">
                <div className="fb-ex-h">
                  <span className="fb-ex-k">{tr("Worked example")}</span>
                  <b>{hero.title}</b>
                  <span className="mono">{HERO_ID}</span>
                </div>
                <div
                  className={`fb-sumbar ${hot ? "is-hot" : ""}`}
                  role="group"
                  aria-label={tr(
                    "Baseline {a} plus {b} from six indicators gives {c} of {d}",
                    {
                      a: HERO.base,
                      b: hero.score - HERO.base,
                      c: hero.score,
                      d: SCORING.cap,
                    },
                  )}
                >
                  {sum.map((t) => (
                    <i
                      key={t.id}
                      data-seg={t.id}
                      className={`${t.id === "base" ? "base" : "can"} ${hot === t.id ? "on" : ""}`}
                      style={{ flexGrow: t.pts }}
                      onMouseEnter={() => setHot(t.id)}
                      onMouseMove={(e) => tip.show(e, termTip(t))}
                      onMouseLeave={() => {
                        setHot(null);
                        tip.hide();
                      }}
                      onClick={() => t.how && setOpen(t.id)}
                    />
                  ))}
                  <i
                    className="rest"
                    style={{ flexGrow: SCORING.cap - hero.score }}
                  />
                  {BANDS.slice(0, 3).map((b) => (
                    <span
                      key={b.sev}
                      className="fb-tick"
                      style={{ insetInlineStart: `${b.from}%` }}
                    >
                      <span className="num">{b.from}</span> {SEV_LABEL[b.sev]}
                    </span>
                  ))}
                </div>
                <ol className="fb-terms">
                  {sum.map((t) => (
                    <li key={t.id} className={hot === t.id ? "on" : undefined}>
                      <button
                        type="button"
                        className={t.how ? "can" : undefined}
                        aria-haspopup={t.how ? "dialog" : undefined}
                        aria-label={`${t.name}: ${t.pts} · ${t.src}`}
                        onMouseEnter={() => setHot(t.id)}
                        onMouseMove={(e) => tip.show(e, termTip(t))}
                        onMouseLeave={() => {
                          setHot(null);
                          tip.hide();
                        }}
                        onFocus={() => {
                          setHot(t.id);
                          const el = termAt(t.id);
                          if (el) tip.show(above(el), termTip(t));
                        }}
                        onBlur={() => {
                          setHot(null);
                          tip.hide();
                        }}
                        onClick={() => t.how && setOpen(t.id)}
                      >
                        <b className="num">{t.pts}</b>
                        <span>{t.name}</span>
                      </button>
                    </li>
                  ))}
                  <li className="tot">
                    <b className={`num score ${sevOf(hero.score)}`}>
                      {hero.score}
                    </b>
                    <span>{SEV_LABEL[sevOf(hero.score)]}</span>
                  </li>
                </ol>
                <div className="fb-ex-f">
                  <span>
                    {tr(
                      "Each term is listed with its evidence on the tender file.",
                    )}
                  </span>
                  <button
                    className="btn sm"
                    onClick={() => onOpenFile(HERO_ID)}
                  >
                    {tr("Open this tender file")}
                    <ArrowRight size={13} className="flip" />
                  </button>
                </div>
              </div>
            </div>
          </Panel>

          {/* ── the four rules of use, each with the screen where it can be seen at work ── */}
          <ul className="fb-rules" aria-label={tr("Rules of use")}>
            {GUARDRAILS.map((g) => {
              const I = RULE_ICON[g.go];
              const can = g.go === "worklist" || g.go === "file" || !!onOpenCase;
              return (
                <li key={g.title} className="panel">
                  <span className="fb-ri">
                    <I size={15} strokeWidth={1.9} />
                  </span>
                  <b>{g.title}</b>
                  <p>{g.text}</p>
                  {can && (
                    <button className="fb-go" onClick={() => follow(g.go)}>
                      {g.action}
                      <ArrowRight size={13} className="flip" />
                    </button>
                  )}
                  {g.go === "audit" && (
                    <button className="fb-go" onClick={toLog}>
                      {tr("Access log sample and retention")}
                      <ArrowRight size={13} className="flip" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {/* ── what it checks ── */}
          <Panel
            className="fb-card"
            serif
            title={tr("Indicator library")}
            sub={tr(
              "{a} indicators · {b} raised in 2026 · {r} reviewed · {c} of those upheld",
              {
                a: INDICATORS.length,
                b: fmtInt(TOTAL_FLAGS),
                r: fmtInt(TOTAL_REVIEWED),
                c: fmtPct(UPHELD_OVERALL),
              },
            )}
            right={
              <Seg
                label={tr("Method")}
                value={method}
                onChange={setMethod}
                options={[
                  { v: "all" as const, label: tr("All methods") },
                  ...METHOD_ORDER.map((m) => ({
                    v: m,
                    label: METHOD_LABEL[m],
                  })),
                ]}
              />
            }
          >
            {/* the six stages a tender passes through; choosing one leaves only its indicators */}
            <ol className="fb-phases" aria-label={tr("Filter by stage")}>
              {PHASES.map((p, pi) => {
                const n = raisedIn(p);
                return (
                  <li key={p}>
                    <button
                      aria-pressed={phase === p}
                      onClick={() => setPhase(phase === p ? "all" : p)}
                      {...tipOn(
                        <>
                          <b>{PHASE_LABEL[p]}</b>
                          <div className="tip-row">
                            <span>{tr("Indicators")}</span>
                            <span>{INDICATORS.filter((i) => i.phase === p).length}</span>
                          </div>
                          <div className="tip-row">
                            <span>{tr("Raised in 2026")}</span>
                            <span>{fmtInt(n)}</span>
                          </div>
                          <div className="tip-hint">
                            {phase === p ? tr("Select to show every stage") : tr("Select to show this stage only")}
                          </div>
                        </>,
                      )}
                    >
                      <span className="fb-pn num">{pi + 1}</span>
                      <span className="fb-pt">{PHASE_LABEL[p]}</span>
                      <span className="fb-pc">
                        <b className="num">{fmtInt(n)}</b> {tr("raised")}
                      </span>
                      <span className="ind-bar" aria-hidden>
                        <i style={{ width: `${(n / MAX_PHASE) * 100}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            <div className="fb-count" role="status">
              <ListFilter size={14} />
              {filtered ? (
                <>
                  <b>
                    {tr("{a} of {b} indicators", {
                      a: shown.length,
                      b: INDICATORS.length,
                    })}
                  </b>
                  <span>
                    {[
                      method !== "all" && METHOD_LABEL[method],
                      phase !== "all" && PHASE_LABEL[phase],
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <button className="btn ghost sm" onClick={clear}>
                    <X size={13} /> {tr("Clear filters")}
                  </button>
                </>
              ) : (
                <b>
                  {tr("All {n} indicators, by stage", {
                    n: INDICATORS.length,
                  })}
                </b>
              )}
            </div>

            {/* what is before the committee: one proposal per indicator, from a named officer, with its reason */}
            {queue.length > 0 && (
              <section className="fb-queue">
                <h3>
                  {tr("Threshold changes awaiting approval")}
                  <span className="num">{queue.length}</span>
                  <small>
                    {tr("Methodology committee · next sitting {date}", {
                      date: NEXT_SITTING,
                    })}
                  </small>
                </h3>
                <ul>
                  {queue.map((q) => {
                    const s = settingOf(q.id);
                    return (
                      <li key={q.id}>
                        <button onClick={() => setOpen(q.id)} aria-haspopup="dialog">
                          <b>{indicatorById(q.id).name}</b>
                          <span className="fb-q-ch">
                            {tr("From {a} to {b}", {
                              a: showSetting(s, q.from),
                              b: showSetting(s, q.value),
                            })}
                          </span>
                          <span className="fb-q-why">{q.reason}</span>
                          <span className="fb-q-by">
                            {signed({ name: q.by, role: q.role })}
                            <small className="num">{stamp(q.at)}</small>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {PHASES.map((p, pi) => {
              const all = INDICATORS.filter((i) => i.phase === p);
              const rows = shown.filter((i) => i.phase === p);
              if (!rows.length) return null;
              return (
                <section key={p} className="fb-stage">
                  <h3>
                    <span className="fb-pn num">{pi + 1}</span>
                    {PHASE_LABEL[p]}
                    <small>
                      {rows.length === all.length
                        ? indicators(all.length)
                        : tr("{a} of {b}", { a: rows.length, b: all.length })}
                    </small>
                  </h3>
                  <ul className="fb-ind" style={{ "--cols": colsFor(rows.length) } as CSSProperties}>
                    {rows.map((i) => (
                      <li
                        key={i.id}
                        className={`ind-card ${open === i.id ? "on" : ""}`}
                      >
                        <button
                          className="ind-main"
                          onClick={() => setOpen(i.id)}
                          aria-haspopup="dialog"
                          {...tipOn(
                            <>
                              <b>{i.name}</b>
                              <div className="tip-row">
                                <span>{tr("Raised in 2026")}</span>
                                <span>{fmtInt(i.count)}</span>
                              </div>
                              <div className="tip-row">
                                <span>{tr("Reviewed")}</span>
                                <span>{fmtInt(reviewedOf(i.id))}</span>
                              </div>
                              <div className="tip-row">
                                <span>{tr("Upheld")}</span>
                                <span>
                                  {fmtInt(Math.round(reviewedOf(i.id) * upheldOf(i.id)))} · {fmtPct(upheldOf(i.id))}
                                </span>
                              </div>
                              <div className="tip-hint">{tr("Select for its threshold and back-test")}</div>
                            </>,
                          )}
                        >
                          <span className="ind-phase">
                            <AiTag
                              kind={KIND[i.method]}
                              label={METHOD_LABEL[i.method]}
                            />
                          </span>
                          <b>{i.name}</b>
                          <span className="ind-what">{i.what}</span>
                          {sent[i.id] && (
                            <span className="ind-sent">
                              <SlidersHorizontal size={11} />
                              {tr("Change awaiting approval")}
                            </span>
                          )}
                          <span className="ind-foot">
                            <span className="ind-bar" aria-hidden>
                              <i
                                style={{ width: `${upheldOf(i.id) * 100}%` }}
                              />
                            </span>
                            <span className="ind-stat">
                              <b className="num">{fmtInt(i.count)}</b>{" "}
                              {tr("raised")}
                            </span>
                            <span className="ind-stat">
                              <Rich
                                text={tr(
                                  "**{p}** upheld of {n} reviewed",
                                  {
                                    p: fmtPct(upheldOf(i.id)),
                                    n: fmtInt(reviewedOf(i.id)),
                                  },
                                )}
                              />
                            </span>
                          </span>
                        </button>
                        {IN_SAMPLE[i.id] > 0 ? (
                          <button
                            className="ind-link"
                            onClick={() => onOpenTenders({ q: i.name })}
                          >
                            {tr("Tenders with this indicator")}
                            <span className="num">{IN_SAMPLE[i.id]}</span>
                            <ArrowRight size={13} className="flip" />
                          </button>
                        ) : (
                          <span className="ind-link none">
                            {tr("No tender in the sample worklist carries it")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {shown.length === 0 && (
              <Empty
                icon={ListFilter}
                title={tr("No indicator matches both filters")}
                text={tr(
                  "No {a} indicator is used at the {b} stage.",
                  {
                    a: method !== "all" ? METHOD_LABEL[method] : "",
                    b: phase !== "all" ? PHASE_LABEL[phase] : "",
                  },
                )}
                action={tr("Clear filters")}
                onAction={clear}
              />
            )}
            <p className="fb-fine">
              <Info size={13} />
              {tr(
                "Upheld: the reviewing officer confirmed the indicator as valid grounds for review. It does not mean wrongdoing was established.",
              )}
            </p>
          </Panel>
          {open && (
            <IndicatorSettings
              key={open}
              id={open}
              pending={sent[open]}
              onSend={(p) => keep({ ...sent, [p.id]: p })}
              onWithdraw={() => withdraw(open)}
              onStep={setOpen}
              onClose={() => setOpen(null)}
            />
          )}
        </>
      )}

      {/* ── which records it rests on ── */}
      {tab.id === "data" && (
        <>
          <Panel
            className="fb-cov"
            serif
            title={tr("Data coverage by ministry")}
            sub={tr(
              "{n} ministries · six record types from each ministry, payments from the Treasury",
              { n: COVERAGE.length },
            )}
          >
            <div className="pb">
              <ul className="cov-legend" aria-label={tr("State of a record type")}>
                {STATE_ORDER.map((st) => {
                  const I = STATE_ICON[st];
                  return (
                    <li key={st}>
                      <span className={`cov ${st}`}>
                        <I size={15} strokeWidth={2} />
                      </span>
                      <b>{FEED_STATE[st]}</b>
                      <span>{FEED_NOTE[st]}</span>
                    </li>
                  );
                })}
              </ul>
              <div className="cov-scroll">
                <table className="fb-table cov-table">
                  <thead>
                    <tr className="cov-grp">
                      <td />
                      <th colSpan={FEEDS.length} scope="colgroup">
                        {tr("Supplied by the ministry")}
                      </th>
                      <th scope="colgroup">{tr("From the Treasury")}</th>
                      <td colSpan={3} />
                    </tr>
                    <tr>
                      <th scope="col">{tr("Ministry")}</th>
                      {FEEDS.map((f) => (
                        <th key={f} scope="col">
                          {f}
                        </th>
                      ))}
                      <th scope="col" className="pay">
                        {PAY_FEED}
                      </th>
                      <th scope="col">{tr("Coverage")}</th>
                      <th scope="col">{tr("Indicators not calculated")}</th>
                      <th scope="col" className="r">
                        {tr("Last received")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {COVERAGE.map((c) => {
                      const m = ministryById(c.ministry);
                      const cov = coverageOf(c.feeds);
                      const gaps = gapsOf(c.ministry);
                      const cell = (st: FeedState, type: RecordType, pay = false) => {
                        const I = STATE_ICON[st];
                        const name = recordLabel(type);
                        const fed = FED_BY(type);
                        const node = (
                          <>
                            <b>
                              {m.short} · {name}
                            </b>
                            <div className="tip-row">
                              <span>{tr("Coverage")}</span>
                              <span>{FEED_STATE[st]}</span>
                            </div>
                            <div className="tip-row">
                              <span>{tr("Last received")}</span>
                              <span>{st === "none" ? "—" : ago(c.lastMins)}</span>
                            </div>
                            <div style={{ color: "var(--text-2)" }}>{FEED_NOTE[st]}</div>
                            <div className="tip-row">
                              <span>
                                {st === "none"
                                  ? tr("Indicators blocked")
                                  : st === "part"
                                    ? tr("On part of the records")
                                    : tr("Indicators it feeds")}
                              </span>
                              <span>{fed.length}</span>
                            </div>
                            <div>{fed.map((x) => x.name).join(AR ? "، " : ", ")}</div>
                          </>
                        );
                        return (
                          <td key={type} className={pay ? "pay" : undefined}>
                            <span
                              className={`cov ${st}`}
                              tabIndex={0}
                              aria-label={`${m.short}, ${name}: ${FEED_STATE[st]}`}
                              {...tipOn(node)}
                            >
                              <I size={16} strokeWidth={2} />
                              <span className={st === "ok" ? "vh" : undefined}>
                                {FEED_STATE[st]}
                              </span>
                            </span>
                          </td>
                        );
                      };
                      return (
                        <tr
                          key={c.ministry}
                          className={cov < COVERAGE_FLOOR ? "low" : undefined}
                        >
                          <th scope="row">
                            <span className="cov-min">
                              <MinistryLogo id={c.ministry} size={24} />
                              {m.short}
                            </span>
                          </th>
                          {c.feeds.map((st, i) => cell(st, FEED_KEYS[i]))}
                          {cell(c.pay, "payments", true)}
                          <td>
                            <span
                              className="cov-pct"
                              tabIndex={0}
                              {...tipOn(
                                <>
                                  <b>
                                    {m.short} · {tr("Coverage")}
                                  </b>
                                  {STATE_ORDER.map((st) => (
                                    <div className="tip-row" key={st}>
                                      <span>{FEED_STATE[st]}</span>
                                      <span>{c.feeds.filter((f) => f === st).length}</span>
                                    </div>
                                  ))}
                                  <div className="tip-row">
                                    <span>{tr("Weighted coverage")}</span>
                                    <span>{fmtPct(cov)}</span>
                                  </div>
                                </>,
                              )}
                            >
                              <b className="num">{fmtPct(cov)}</b>
                              <span className="ind-bar" aria-hidden>
                                <i style={{ width: `${cov * 100}%` }} />
                              </span>
                            </span>
                          </td>
                          <td>
                            {gaps.off.length ? (
                              <span
                                className="cov-off"
                                tabIndex={0}
                                {...tipOn(
                                  <>
                                    <b>
                                      {m.short} · {tr("Indicators not calculated")}
                                    </b>
                                    {gaps.off.map((id) => (
                                      <div key={id}>{indicatorById(id).name}</div>
                                    ))}
                                  </>,
                                )}
                              >
                                <b className="num">{gaps.off.length}</b>{" "}
                                {tr("of {n}", { n: INDICATORS.length })}
                              </span>
                            ) : (
                              <span className="t2">{tr("None")}</span>
                            )}
                          </td>
                          <td className="r t2">{ago(c.lastMins)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="fb-fine">
                <Info size={13} />
                {tr(
                  "Coverage is the share of the six record types a ministry supplies, weighted by state: up to date 100%, delayed 85%, partial 50%, not connected 0%. Payments reach the platform from the Treasury and are matched to each ministry's contracts.",
                )}
              </p>
            </div>
          </Panel>

          <div className="fb-two">
            {/* what the gaps cost, for the ministries where they are widest */}
            <Panel
              serif
              title={tr("Ministries under {n} coverage", {
                n: fmtPct(COVERAGE_FLOOR),
              })}
              sub={tr("{a} of {b} · scores read as a lower bound", {
                a: LOW.length,
                b: COVERAGE.length,
              })}
            >
              <ul className="fb-low">
                {LOW.map((c) => {
                  const m = ministryById(c.ministry);
                  const gaps = gapsOf(c.ministry);
                  return (
                    <li key={c.ministry}>
                      <div className="fb-low-h">
                        <span className="cov-min">
                          <MinistryLogo id={c.ministry} size={24} />
                          {m.short}
                        </span>
                        <b className="num">{fmtPct(coverageOf(c.feeds))}</b>
                      </div>
                      <dl>
                        <div>
                          <dt>{FEED_STATE.none}</dt>
                          <dd>{gaps.missing.map(recordLabel).join(AR ? "، " : ", ")}</dd>
                        </div>
                        <div>
                          <dt>
                            {tr("Not calculated")}
                            <span className="num">{gaps.off.length}</span>
                          </dt>
                          <dd>
                            {FAMILY_ORDER.filter((f) =>
                              gaps.off.some((id) => familyOf(id) === f),
                            ).map((f) => (
                              <span key={f}>
                                <b>{FAMILY_LABEL[f]}</b>
                                {gaps.off
                                  .filter((id) => familyOf(id) === f)
                                  .map((id) => indicatorById(id).name)
                                  .join(AR ? "، " : ", ")}
                              </span>
                            ))}
                          </dd>
                        </div>
                        {gaps.part.length > 0 && (
                          <div>
                            <dt>
                              {tr("On partial records")}
                              <span className="num">{gaps.part.length}</span>
                            </dt>
                            <dd>
                              {tr("Indicators calculated from {list}", {
                                list: gaps.partial
                                  .map(recordLabel)
                                  .join(AR ? "، " : ", "),
                              })}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </li>
                  );
                })}
              </ul>
              <p className="fb-fine in">
                <Info size={13} />
                {tr(
                  "An indicator that is not calculated adds no points. A low score in these ministries therefore reflects reduced coverage as well as fewer flags, and is read as a lower bound.",
                )}
              </p>
            </Panel>

            <Panel
              serif
              title={tr("Data sources")}
              sub={tr(
                "{n} feeds, each owned by the body that keeps the record",
                {
                  n: SOURCES.length,
                },
              )}
            >
              <div className="pb">
                <table className="fb-table">
                  <thead>
                    <tr>
                      <th>{tr("Feed")}</th>
                      <th>{tr("Held by")}</th>
                      <th>{tr("Arrives")}</th>
                      <th className="r">{tr("Volume")}</th>
                    </tr>
                  </thead>
                  {KINDS.map((k) => (
                    <tbody key={k}>
                      <tr className="grp">
                        <td colSpan={4}>{k}</td>
                      </tr>
                      {SOURCES.filter((s) => s.kind === k).map((s) => (
                        <tr key={s.name}>
                          <td>{s.name}</td>
                          <td className="t2">{s.owner}</td>
                          <td className="t2">{s.cadence}</td>
                          <td className="r num">{s.n}</td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                </table>
              </div>
            </Panel>
          </div>
        </>
      )}

      {/* ── how it is built, where it runs, who may do what ── */}
      {tab.id === "architecture" && (
        <>
          <Panel
            className="fb-card"
            serif
            title={tr("Processing stages")}
            sub={tr("From ingestion to case preparation")}
            right={
              <Seg
                label={tr("Pipeline view")}
                value={mode}
                onChange={setMode}
                options={[
                  { v: "what", label: tr("What it does") },
                  { v: "gcp", label: tr("On Google Cloud") },
                ]}
              />
            }
          >
            <ol className={`fb-pipe ${mode}`}>
              {PIPELINE.map((s, i) => (
                <li
                  key={s.n}
                  className={i === PIPELINE.length - 1 ? "last" : undefined}
                  tabIndex={0}
                  aria-label={`${s.n} ${s.name}: ${s.metric}`}
                  {...tipOn(
                    <>
                      <b>
                        {s.n} · {s.name}
                      </b>
                      <div className="tip-row">
                        <span>{tr("Volume")}</span>
                        <span>{s.metric}</span>
                      </div>
                      <div className="tip-row">
                        <span>{tr("On Google Cloud")}</span>
                        <span>{s.gcp}</span>
                      </div>
                      <div className="tip-hint">{tr("Synthetic volume")}</div>
                    </>,
                  )}
                >
                  <div className="fb-node">
                    <span className="num">{s.n}</span>
                    {i < PIPELINE.length - 1 && <i aria-hidden />}
                  </div>
                  <h3>{s.name}</h3>
                  <p>{s.what}</p>
                  <div className="fb-metric num">{s.metric}</div>
                  {mode === "gcp" && (
                    <div className="fb-gcp">
                      {s.gcp.split(" · ").map((g) => (
                        <span key={g}>{g}</span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </Panel>

          <Panel
            className="fb-card"
            serif
            title={tr("Hosting and data residency")}
            sub={tr("Two routes, as of December 2026")}
          >
            <div className="fb-host">
              <p>
                {tr(
                  "Google Cloud has no region in Iraq. Two routes are open as of December 2026; availability is confirmed with Google before design.",
                )}
              </p>
              <ul>
                {HOSTING.map((h) => (
                  <li key={h.name}>
                    <b>{h.name}</b>
                    <p>{h.where}</p>
                    <dl>
                      <div>
                        <dt>{tr("Runs there")}</dt>
                        <dd className="fb-gcp">
                          {h.runs.split(" · ").map((g) => (
                            <span key={g}>{g}</span>
                          ))}
                        </dd>
                      </div>
                      <div>
                        <dt>{tr("Constraint")}</dt>
                        <dd>{h.limit}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>

          <div className="fb-two gov">
            <Panel
              serif
              title={tr("Roles and permissions")}
              sub={tr("{n} roles · signed in as {name}", {
                n: ROLES.length,
                name: signed(OFFICER),
              })}
            >
              <div className="pb">
                <div className="cov-scroll">
                  <table className="fb-table fb-roles">
                    <thead>
                      <tr>
                        <td />
                        {ROLES.map((r) => (
                          <th
                            key={r.id}
                            scope="col"
                            className={r.name === OFFICER.role ? "me" : undefined}
                          >
                            <b>{r.name}</b>
                            <span>{r.who}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {PERMISSIONS.map((p) => (
                        <tr key={p.cap}>
                          <th scope="row">{p.cap}</th>
                          {p.grants.map((g, i) => (
                            <td
                              key={ROLES[i].id}
                              className={
                                ROLES[i].name === OFFICER.role ? "me" : undefined
                              }
                            >
                              {g === true ? (
                                <span className="fb-yes">
                                  <Check size={15} strokeWidth={2.4} />
                                  <span className="vh">{tr("Allowed")}</span>
                                </span>
                              ) : g === false ? (
                                <span className="fb-no">
                                  <Minus size={14} />
                                  <span className="vh">
                                    {tr("Not allowed")}
                                  </span>
                                </span>
                              ) : (
                                <span className="fb-some">{g}</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="fb-notes">
                  {ROLE_RULES.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            </Panel>

            <div className="fb-col">
              <Panel serif title={LEGAL.heading} sub={tr("Governing text")}>
                <div className="pb fb-legal">
                  <b>{LEGAL.title}</b>
                  <span>{LEGAL.issuer}</span>
                  <ul className="fb-notes">
                    {LEGAL.points.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              </Panel>
              {/* the body that owns the thresholds: who sits on it, when, and what is before it */}
              <Panel serif title={committee.name} sub={committee.who}>
                <div className="pb">
                  <dl className="fb-facts">
                    <div>
                      <dt>{tr("Members")}</dt>
                      <dd>{COMMITTEE}</dd>
                    </div>
                    <div>
                      <dt>{tr("Decides")}</dt>
                      <dd>
                        {tr(
                          "New indicators, threshold changes and retirements, each on a back-test.",
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>{tr("Sits")}</dt>
                      <dd>
                        {tr("Monthly. Next sitting {date}.", {
                          date: NEXT_SITTING,
                        })}
                      </dd>
                    </div>
                    <div>
                      <dt>{tr("Before it now")}</dt>
                      <dd>
                        {queue.length
                          ? queue
                              .map((q) => indicatorById(q.id).name)
                              .join(AR ? "، " : ", ")
                          : tr("No threshold change is waiting.")}
                        <button
                          className="fb-go"
                          onClick={() => onView("indicators")}
                        >
                          {tr("Threshold changes in the indicator library")}
                          <ArrowRight size={13} className="flip" />
                        </button>
                      </dd>
                    </div>
                  </dl>
                </div>
              </Panel>
            </div>
          </div>

          {/* the principle "every view, export and decision is logged", shown on one tender's day */}
          <Panel
              id="fb-access"
              serif
              title={tr("Access log")}
              sub={tr("{t} · {d} · every view and export is logged", {
                t: ACCESS_LOG.tender,
                d: ACCESS_LOG.day,
              })}
            >
              <div className="pb fb-access">
                <table className="fb-table fb-log">
                  <thead>
                    <tr>
                      <th>{tr("Time")}</th>
                      <th>{tr("Who")}</th>
                      <th>{tr("Role")}</th>
                      <th>{tr("Action")}</th>
                      <th>{tr("Record")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ACCESS_LOG.rows.map((r) => (
                      <tr key={r.at}>
                        <td className="num t2">{r.at}</td>
                        <td>
                          <b>
                            <bdi>{r.who}</bdi>
                          </b>
                        </td>
                        <td className="t2">{ROLES.find((x) => x.id === r.role)!.name}</td>
                        <td>
                          <span className={`fb-act ${r.act}`}>{ACCESS_ACT[r.act]}</span>
                        </td>
                        <td className="t2">{r.what}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div>
                <dl className="fb-facts fb-keep">
                  {RETENTION.map((r) => (
                    <div key={r.k}>
                      <dt>{r.k}</dt>
                      <dd>{r.v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="fb-fine">
                  <Info size={13} />
                  {tr(
                    "Illustrative defaults. The retention period and who may delete are set with the oversight body at deployment.",
                  )}
                </p>
                </div>
              </div>
            </Panel>
            <Panel
              serif
              title={tr("Models")}
              sub={tr("Purpose and evaluation metric · illustrative figures")}
            >
              <ul className="fb-models">
                {MODELS.map((m) => (
                  <li key={m.name}>
                    <div>
                      <b>{m.name}</b>
                      <p>{m.job}</p>
                      <span className="fb-how">
                        {m.method} · <em>{m.gcp}</em>
                      </span>
                    </div>
                    <div className="fb-val">
                      <b className="num">{m.value}</b>
                      <span>{m.metric}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          <Panel
              serif
              title={tr("Demonstration scope")}
              sub={tr("{a} running · {b} scripted", {
                a: live,
                b: LEDGER.length - live,
              })}
            >
              <div className="pb">
                <table className="fb-table led">
                  <thead>
                    <tr>
                      <th>{tr("Capability")}</th>
                      <th>{tr("In this build")}</th>
                      <th>
                        <span className="vh">{tr("Status")}</span>
                      </th>
                      <th>{tr("Production path")}</th>
                      <th>{tr("Availability")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {LEDGER.map((l) => (
                      <tr key={l.cap}>
                        <td>
                          <b>{l.cap}</b>
                        </td>
                        <td className="t2 wrap">{l.here}</td>
                        <td>
                          {l.live ? (
                            <ImplTag label={tr("Running")} />
                          ) : (
                            <SimTag label={tr("Scripted")} />
                          )}
                        </td>
                        <td className="path">{l.path}</td>
                        <td className={`avail ${l.avail}`}>{AVAIL[l.avail]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="fb-fine">
                  <Check size={13} />
                  {tr(
                    "Product names and availability describe the proposed build on Google Cloud as of December 2026. Nothing on this page calls a cloud service.",
                  )}
                </p>
              </div>
            </Panel>
        </>
      )}
      {tip.el}
    </div>
  );
}
