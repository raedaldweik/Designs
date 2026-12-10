import { useState } from 'react';
import { ArrowRight, Layers, ShieldCheck } from 'lucide-react';
import { AiTag, ImplTag, PageHead, Panel, Seg, SimTag, type AiKind } from '../components/ui';
import { GUARDRAILS, LEDGER, MODELS, PIPELINE, SOURCES } from '../data/fabric';
import { INDICATORS, METHOD_LABEL, PHASE_LABEL, PHASES, TOTAL_FLAGS, type Method } from '../data/indicators';
import { fmtInt } from '../lib/format';
import { tr } from '../lib/i18n';

const KIND: Record<Method, AiKind> = { rule: 'sql', stat: 'sql', ml: 'ml', graph: 'graph', genai: 'genai' };
const METHOD_ORDER: Method[] = ['rule', 'stat', 'ml', 'graph', 'genai'];
const MAX_COUNT = Math.max(...INDICATORS.map((i) => i.count));
const KINDS = [...new Set(SOURCES.map((s) => s.kind))];

export function Fabric() {
  const [mode, setMode] = useState<'what' | 'gcp'>('what');
  const [method, setMethod] = useState<Method | 'all'>('all');
  const live = LEDGER.filter((l) => l.live).length;

  return (
    <div className="view fabric">
      <PageHead
        icon={Layers}
        crumb={[tr('Data and models'), tr('How a score is made')]}
        title={tr('From a scanned page')}
        quiet={tr('to an explained score')}
        lede={tr('Six stages turn ministry records into leads an officer can act on. This page also states plainly which parts of the demonstration are running and which are scripted.')}
      >
        <Seg
          label={tr('Pipeline view')}
          value={mode}
          onChange={setMode}
          options={[
            { v: 'what', label: tr('What it does') },
            { v: 'gcp', label: tr('On Google Cloud') },
          ]}
        />
      </PageHead>

      {/* ── pipeline ── */}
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

      {/* ── indicator library ── */}
      <Panel
        className="fb-card"
        serif
        title={tr('Indicator library')}
        sub={tr('{a} indicators · {b} raised in 2026', { a: INDICATORS.length, b: fmtInt(TOTAL_FLAGS) })}
        right={
          <Seg
            label={tr('Method')}
            value={method}
            onChange={setMethod}
            options={[{ v: 'all' as const, label: tr('All methods') }, ...METHOD_ORDER.map((m) => ({ v: m, label: METHOD_LABEL[m] }))]}
          />
        }
      >
        <div className="fb-ind">
          {PHASES.map((p, pi) => {
            const list = INDICATORS.filter((i) => i.phase === p);
            return (
              <section key={p}>
                <header>
                  <span className="num">{pi + 1}</span>
                  <h4>{PHASE_LABEL[p]}</h4>
                  <b className="num">{fmtInt(list.reduce((a, i) => a + i.count, 0))}</b>
                </header>
                <ul>
                  {list.map((i) => (
                    <li key={i.id} className={method !== 'all' && method !== i.method ? 'dim' : ''}>
                      <div className="ind-top">
                        <b>{i.name}</b>
                        <span className="num">{i.count}</span>
                      </div>
                      <p>{i.what}</p>
                      <div className="ind-foot">
                        <AiTag kind={KIND[i.method]} label={METHOD_LABEL[i.method]} />
                        <span className="ind-bar">
                          <i style={{ width: `${(i.count / MAX_COUNT) * 100}%` }} />
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </Panel>

      {/* ── models and sources ── */}
      <div className="fb-two">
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

      {/* ── honesty ledger and guardrails ── */}
      <div className="fb-two ledger">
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
          </div>
        </Panel>
        <section className="panel raised fb-guard">
          <header>
            <ShieldCheck size={18} strokeWidth={1.7} />
            <h3>{tr('How the platform is meant to be used')}</h3>
          </header>
          <ol>
            {GUARDRAILS.map((g, i) => (
              <li key={g.title}>
                <span className="fb-n num">{i + 1}</span>
                <div>
                  <b>{g.title}</b>
                  <p>{g.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="fb-fine">{tr('Product names describe the proposed build. Nothing on this page calls a cloud service.')}</p>
        </section>
      </div>
    </div>
  );
}
