import { useState } from 'react';
import { ArrowRight, Check, CircleCheck, CircleDashed, Clock3, Contrast, Info, Layers } from 'lucide-react';
import { MinistryLogo } from '../components/ministry';
import { AiTag, ImplTag, Metric, PageHead, Panel, Seg, SimTag, useTip, type AiKind } from '../components/ui';
import { COVERAGE, COVERAGE_OVERALL, coverageOf, FEED_NOTE, FEED_STATE, FEEDS, GUARDRAILS, LEDGER, MODELS, PIPELINE, SOURCES, type FeedState } from '../data/fabric';
import { INDICATORS, METHOD_LABEL, PHASE_LABEL, PHASES, TOTAL_FLAGS, UPHELD_OVERALL, upheldOf, type Method, type Phase } from '../data/indicators';
import { ministryById } from '../data/ministries';
import { ago, fmtInt, fmtPct } from '../lib/format';
import { tr } from '../lib/i18n';

const KIND: Record<Method, AiKind> = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' };
const METHOD_ORDER: Method[] = ['rule', 'stat', 'ml', 'graph', 'genai'];
const KINDS = [...new Set(SOURCES.map((s) => s.kind))];
const MAX_PHASE = Math.max(...PHASES.map((p) => INDICATORS.filter((i) => i.phase === p).reduce((a, i) => a + i.count, 0)));
const STATE_ORDER: FeedState[] = ['ok', 'late', 'part', 'none'];
const STATE_ICON = { ok: CircleCheck, late: Clock3, part: Contrast, none: CircleDashed } as const;

/**
 * Method and data. Three questions, in the order a reader asks them:
 * what is checked, which records it rests on, and how it is built.
 */
export function Fabric() {
  const [mode, setMode] = useState<'what' | 'gcp'>('what');
  const [method, setMethod] = useState<Method | 'all'>('all');
  const [phase, setPhase] = useState<Phase | 'all'>('all');
  const live = LEDGER.filter((l) => l.live).length;
  const tip = useTip();

  return (
    <div className="view fabric">
      <PageHead
        icon={Layers}
        crumb={[tr('Method and data'), tr('What is checked')]}
        title={tr('What is checked,')}
        quiet={tr('and how far to trust it.')}
        lede={tr('Sixteen indicators run on the records the ministries send. This page shows what each one looks for, how often officers agreed with it, and where the records are incomplete.')}
      >
        <Metric label={tr('Indicators')} value={INDICATORS.length} />
        <Metric label={tr('Upheld on review')} value={fmtPct(UPHELD_OVERALL)} />
        <Metric label={tr('Record coverage')} value={fmtPct(COVERAGE_OVERALL)} />
      </PageHead>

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
        title={tr('What it checks')}
        sub={tr('{a} indicators · {b} raised in 2026 · {c} upheld on review', { a: INDICATORS.length, b: fmtInt(TOTAL_FLAGS), c: fmtPct(UPHELD_OVERALL) })}
        right={
          <Seg
            label={tr('Method')}
            value={method}
            onChange={setMethod}
            options={[{ v: 'all' as const, label: tr('All methods') }, ...METHOD_ORDER.map((m) => ({ v: m, label: METHOD_LABEL[m] }))]}
          />
        }
      >
        {/* the five stages a tender passes through; click one to isolate its indicators */}
        <ol className="fb-phases">
          {PHASES.map((p, pi) => {
            const n = INDICATORS.filter((i) => i.phase === p).reduce((a, i) => a + i.count, 0);
            return (
              <li key={p}>
                <button aria-pressed={phase === p} onClick={() => setPhase(phase === p ? 'all' : p)}>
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
            <li key={i.id} className={(method !== 'all' && method !== i.method) || (phase !== 'all' && phase !== i.phase) ? 'dim' : ''}>
              <div className="ind-phase">
                <span>
                  <span className="fb-pn num">{PHASES.indexOf(i.phase) + 1}</span>
                  {PHASE_LABEL[i.phase]}
                </span>
                <AiTag kind={KIND[i.method]} label={METHOD_LABEL[i.method]} />
              </div>
              <b>{i.name}</b>
              <p>{i.what}</p>
              <div className="ind-foot">
                <span className="ind-stat">
                  <b className="num">{i.count}</b> {tr('raised')}
                </span>
                <span className="ind-bar" aria-hidden>
                  <i style={{ width: `${upheldOf(i.id) * 100}%` }} />
                </span>
                <span className="ind-stat">
                  <b className="num">{fmtPct(upheldOf(i.id))}</b> {tr('upheld')}
                </span>
              </div>
            </li>
          ))}
        </ul>
        <p className="fb-fine">
          <Info size={13} />
          {tr('Upheld means the reviewing officer agreed the indicator was a fair reason to look. It is not a finding of wrongdoing.')}
        </p>
      </Panel>

      {/* ── which records it rests on ── */}
      <div className="fb-two">
        <Panel
          className="fb-cov"
          serif
          title={tr('Which records are connected')}
          sub={tr('{n} ministries · six record types', { n: COVERAGE.length })}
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
                  <th>{tr('Ministry')}</th>
                  {FEEDS.map((f) => (
                    <th key={f} className="c">
                      {f}
                    </th>
                  ))}
                  <th>{tr('Coverage')}</th>
                  <th className="r">{tr('Last received')}</th>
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
                              <span>{tr('State')}</span>
                              <span>{FEED_STATE[st]}</span>
                            </div>
                            <div>{FEED_NOTE[st]}</div>
                          </>
                        );
                        return (
                          <td key={i} className="c">
                            <span className={`cov ${st}`} role="img" aria-label={`${FEEDS[i]}: ${FEED_STATE[st]}`} onMouseMove={(e) => tip.show(e, node)} onMouseLeave={tip.hide}>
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
              {tr('Where a record type is missing, the indicators that need it do not run. A low score there means less was checked, not that less is wrong.')}
            </p>
          </div>
          {tip.el}
        </Panel>

        <Panel title={tr('Sources')} sub={tr('{n} feeds, each owned by the body that keeps the record', { n: SOURCES.length })}>
          <div className="pb">
            <table className="fb-table">
              <thead>
                <tr>
                  <th>{tr('Feed')}</th>
                  <th>{tr('Held by')}</th>
                  <th>{tr('Arrives')}</th>
                  <th className="r">{tr('Volume')}</th>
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

      {/* ── how it is built ── */}
      <header className="fb-sechead">
        <div>
          <h2 className="display">{tr('How it is built')}</h2>
          <p>{tr('Six stages turn ministry records into leads an officer can act on.')}</p>
        </div>
        <Seg
          label={tr('Pipeline view')}
          value={mode}
          onChange={setMode}
          options={[
            { v: 'what', label: tr('What it does') },
            { v: 'gcp', label: tr('On Google Cloud') },
          ]}
        />
      </header>

      <ol className={`fb-pipe ${mode}`}>
        {PIPELINE.map((s, i) => (
          <li key={s.n} className={`panel ${i === PIPELINE.length - 1 ? 'last' : ''}`}>
            <div className="fb-node">
              <span className="num">{s.n}</span>
              {i < PIPELINE.length - 1 && <ArrowRight size={14} className="flip" />}
            </div>
            <h4>{s.name}</h4>
            <p>{s.what}</p>
            <div className="fb-metric num">{s.metric}</div>
            {mode === 'gcp' && (
              <div className="fb-gcp">
                {s.gcp.split(' · ').map((g) => (
                  <span key={g}>{g}</span>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>

      <div className="fb-two built">
        <Panel title={tr('Models')} sub={tr('What each one is for, and how it is judged')} right={<SimTag label={tr('Illustrative metrics')} />}>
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
        <Panel serif title={tr('What is real in this demonstration')} sub={tr('{a} running · {b} scripted', { a: live, b: LEDGER.length - live })}>
          <div className="pb">
            <table className="fb-table led">
              <thead>
                <tr>
                  <th>{tr('Capability')}</th>
                  <th>{tr('In this build')}</th>
                  <th />
                  <th>{tr('Production path')}</th>
                </tr>
              </thead>
              <tbody>
                {LEDGER.map((l) => (
                  <tr key={l.cap}>
                    <td>
                      <b>{l.cap}</b>
                    </td>
                    <td className="t2 wrap">{l.here}</td>
                    <td>{l.live ? <ImplTag label={tr('Running')} /> : <SimTag label={tr('Scripted')} />}</td>
                    <td className="path">{l.path}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="fb-fine">
              <Check size={13} />
              {tr('Product names describe the proposed build. Nothing on this page calls a cloud service.')}
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
