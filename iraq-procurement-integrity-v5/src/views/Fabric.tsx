import { useState } from "react";
import {
  ArrowRight,
  Check,
  CircleCheck,
  CircleDashed,
  Clock3,
  Contrast,
  Database,
  Info,
  Layers,
  ListChecks,
  SlidersHorizontal,
  Workflow,
} from "lucide-react";
import { MinistryLogo } from "../components/ministry";
import {
  AiTag,
  ImplTag,
  Metric,
  PageHead,
  Panel,
  Seg,
  SimTag,
  useTip,
  type AiKind,
} from "../components/ui";
import {
  COVERAGE,
  COVERAGE_OVERALL,
  coverageOf,
  FEED_NOTE,
  FEED_STATE,
  FEEDS,
  GUARDRAILS,
  LEDGER,
  MODELS,
  PIPELINE,
  SOURCES,
  type FeedState,
  HOSTING,
  AVAIL,
} from "../data/fabric";
import {
  INDICATORS,
  METHOD_LABEL,
  PHASE_LABEL,
  PHASES,
  TOTAL_FLAGS,
  UPHELD_OVERALL,
  upheldOf,
  type Method,
  type Phase,
} from "../data/indicators";
import { ministryById } from "../data/ministries";
import { ago, fmtInt, fmtPct } from "../lib/format";
import { tr } from "../lib/i18n";
import { SECTION_PHOTO } from "../data/photos";
import { IndicatorSettings } from "./IndicatorSettings";

export type FabricView = "indicators" | "data" | "architecture";
export const FABRIC_VIEWS: FabricView[] = [
  "indicators",
  "data",
  "architecture",
];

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
      "The record types each ministry supplies, how current they are, and the feeds they arrive on.",
    ),
  },
  {
    id: "architecture",
    label: tr("Architecture"),
    icon: Workflow,
    lede: tr(
      "Six processing stages from ingestion to case preparation, the models behind them and what runs in this build.",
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
const MAX_PHASE = Math.max(
  ...PHASES.map((p) =>
    INDICATORS.filter((i) => i.phase === p).reduce((a, i) => a + i.count, 0),
  ),
);
const STATE_ORDER: FeedState[] = ["ok", "late", "part", "none"];
const STATE_ICON = {
  ok: CircleCheck,
  late: Clock3,
  part: Contrast,
  none: CircleDashed,
} as const;

/**
 * Method and data. Three questions, in the order a reader asks them:
 * what is checked, which records it rests on, and how it is built.
 */
export function Fabric({
  view,
  onView,
}: {
  view: FabricView;
  onView: (v: FabricView) => void;
}) {
  const tab = TABS.find((t) => t.id === view) ?? TABS[0];
  const [mode, setMode] = useState<"what" | "gcp">("what");
  const [open, setOpen] = useState<string | null>(null);
  // thresholds sent for approval in this session, by indicator
  const [sent, setSent] = useState<Record<string, number>>({});
  const [method, setMethod] = useState<Method | "all">("all");
  const [phase, setPhase] = useState<Phase | "all">("all");
  const live = LEDGER.filter((l) => l.live).length;
  const tip = useTip();

  return (
    <div className="view fabric">
      <PageHead
        photo={SECTION_PHOTO.fabric}
        icon={Layers}
        crumb={[tr("Methodology"), tab.label]}
        title={tr("Methodology and data")}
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
          {/* ── the four rules of use ── */}
          <ol className="fb-rules">
            {GUARDRAILS.map((g, i) => (
              <li key={g.title} className="panel">
                <span className="fb-n num">{i + 1}</span>
                <b>{g.title}</b>
                <p>{g.text}</p>
              </li>
            ))}
          </ol>

          {/* ── what it checks ── */}
          <Panel
            className="fb-card"
            serif
            title={tr("Indicator library")}
            sub={tr(
              "{a} indicators · {b} raised in 2026 · {c} upheld on review",
              {
                a: INDICATORS.length,
                b: fmtInt(TOTAL_FLAGS),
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
            {/* the six stages a tender passes through; click one to isolate its indicators */}
            <ol className="fb-phases">
              {PHASES.map((p, pi) => {
                const n = INDICATORS.filter((i) => i.phase === p).reduce(
                  (a, i) => a + i.count,
                  0,
                );
                return (
                  <li key={p}>
                    <button
                      aria-pressed={phase === p}
                      onClick={() => setPhase(phase === p ? "all" : p)}
                    >
                      <span className="fb-pn num">{pi + 1}</span>
                      <span className="fb-pt">{PHASE_LABEL[p]}</span>
                      <b className="num">{fmtInt(n)}</b>
                      <span className="ind-bar" aria-hidden>
                        <i style={{ width: `${(n / MAX_PHASE) * 100}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <ul className="fb-ind">
              {INDICATORS.map((i) => (
                <li
                  key={i.id}
                  className={
                    (method !== "all" && method !== i.method) ||
                    (phase !== "all" && phase !== i.phase)
                      ? "dim"
                      : ""
                  }
                >
                  <button
                    className={`ind-card ${open === i.id ? "on" : ""}`}
                    onClick={() => setOpen(i.id)}
                    aria-haspopup="dialog"
                  >
                    <span className="ind-phase">
                      <span>
                        <span className="fb-pn num">
                          {PHASES.indexOf(i.phase) + 1}
                        </span>
                        {PHASE_LABEL[i.phase]}
                      </span>
                      <AiTag
                        kind={KIND[i.method]}
                        label={METHOD_LABEL[i.method]}
                      />
                    </span>
                    <b>{i.name}</b>
                    <span className="ind-what">{i.what}</span>
                    {sent[i.id] !== undefined && (
                      <span className="ind-sent">
                        <SlidersHorizontal size={11} />{" "}
                        {tr("Change awaiting approval")}
                      </span>
                    )}
                    <span className="ind-foot">
                      <span className="ind-stat">
                        <b className="num">{i.count}</b> {tr("raised")}
                      </span>
                      <span className="ind-bar" aria-hidden>
                        <i style={{ width: `${upheldOf(i.id) * 100}%` }} />
                      </span>
                      <span className="ind-stat">
                        <b className="num">{fmtPct(upheldOf(i.id))}</b>{" "}
                        {tr("upheld")}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="fb-fine">
              <Info size={13} />
              {tr(
                "Upheld: the reviewing officer confirmed the indicator as valid grounds for review. It does not mean wrongdoing was established.",
              )}
            </p>
            <p className="fb-fine bands">
              <Info size={13} />
              {tr(
                "Score bands: Critical 85 to 100, High 70 to 84, Medium 50 to 69, Low under 50. A band sets the order of review; it is not a finding.",
              )}
            </p>
          </Panel>
          {open && (
            <IndicatorSettings
              key={open}
              id={open}
              sent={sent[open]}
              onSend={(v) => setSent((s) => ({ ...s, [open]: v }))}
              onStep={setOpen}
              onClose={() => setOpen(null)}
            />
          )}
        </>
      )}

      {/* ── which records it rests on ── */}
      {tab.id === "data" && (
        <div className="fb-two">
          <Panel
            className="fb-cov"
            serif
            title={tr("Data coverage by ministry")}
            sub={tr("{n} ministries · six record types", {
              n: COVERAGE.length,
            })}
          >
            <div className="pb">
              <ul className="cov-legend">
                {STATE_ORDER.map((st) => {
                  const I = STATE_ICON[st];
                  return (
                    <li key={st}>
                      <span className={`cov ${st}`}>
                        <I size={15} strokeWidth={2} />
                      </span>
                      {FEED_STATE[st]}
                    </li>
                  );
                })}
              </ul>
              <table className="fb-table cov-table">
                <thead>
                  <tr>
                    <th>{tr("Ministry")}</th>
                    {FEEDS.map((f) => (
                      <th key={f} className="c">
                        {f}
                      </th>
                    ))}
                    <th>{tr("Coverage")}</th>
                    <th className="r">{tr("Last received")}</th>
                  </tr>
                </thead>
                <tbody>
                  {COVERAGE.map((c) => {
                    const m = ministryById(c.ministry);
                    const cov = coverageOf(c.feeds);
                    return (
                      <tr key={c.ministry}>
                        <td>
                          <span className="cov-min">
                            <MinistryLogo id={c.ministry} size={24} />
                            {m.short}
                          </span>
                        </td>
                        {c.feeds.map((st, i) => {
                          const I = STATE_ICON[st];
                          const node = (
                            <>
                              <b>
                                {m.short} · {FEEDS[i]}
                              </b>
                              <div className="tip-row">
                                <span>{tr("State")}</span>
                                <span>{FEED_STATE[st]}</span>
                              </div>
                              <div>{FEED_NOTE[st]}</div>
                            </>
                          );
                          return (
                            <td key={i} className="c">
                              <span
                                className={`cov ${st}`}
                                role="img"
                                aria-label={`${FEEDS[i]}: ${FEED_STATE[st]}`}
                                onMouseMove={(e) => tip.show(e, node)}
                                onMouseLeave={tip.hide}
                              >
                                <I size={16} strokeWidth={2} />
                              </span>
                            </td>
                          );
                        })}
                        <td>
                          <span className="cov-pct">
                            <b className="num">{fmtPct(cov)}</b>
                            <span className="ind-bar" aria-hidden>
                              <i style={{ width: `${cov * 100}%` }} />
                            </span>
                          </span>
                        </td>
                        <td className="r t2">{ago(c.lastMins)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="fb-fine">
                <Info size={13} />
                {tr(
                  "Indicators that depend on a missing record type are not calculated. A low score in those ministries reflects reduced coverage.",
                )}
              </p>
            </div>
            {tip.el}
          </Panel>

          <Panel
            title={tr("Data sources")}
            sub={tr("{n} feeds, each owned by the body that keeps the record", {
              n: SOURCES.length,
            })}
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
      )}

      {/* ── how it is built ── */}
      {tab.id === "architecture" && (
        <>
          <header className="fb-sechead">
            <div>
              <h2 className="display">{tr("Processing stages")}</h2>
              <p>
                {tr(
                  "Six processing stages, from ingestion to case preparation.",
                )}
              </p>
            </div>
            <Seg
              label={tr("Pipeline view")}
              value={mode}
              onChange={setMode}
              options={[
                { v: "what", label: tr("What it does") },
                { v: "gcp", label: tr("On Google Cloud") },
              ]}
            />
          </header>

          <ol className={`fb-pipe ${mode}`}>
            {PIPELINE.map((s, i) => (
              <li
                key={s.n}
                className={`panel ${i === PIPELINE.length - 1 ? "last" : ""}`}
              >
                <div className="fb-node">
                  <span className="num">{s.n}</span>
                  {i < PIPELINE.length - 1 && (
                    <ArrowRight size={14} className="flip" />
                  )}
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

          {mode === "gcp" && (
            <section
              className="fb-host panel"
              aria-label={tr("Hosting and data residency")}
            >
              <header>
                <h3>{tr("Hosting and data residency")}</h3>
                <p>
                  {tr(
                    "Google Cloud has no region in Iraq. Two routes are open as of December 2026; availability is confirmed with Google before design.",
                  )}
                </p>
              </header>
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
            </section>
          )}

          <div className="fb-two built">
            <Panel
              title={tr("Models")}
              sub={tr("Purpose and evaluation metric")}
              right={<SimTag label={tr("Illustrative metrics")} />}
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
          </div>
        </>
      )}
    </div>
  );
}
